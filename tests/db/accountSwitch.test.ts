import { randomBytes } from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerSession: async () => null, getServerAuthSession: async () => null, authOptions: {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }), headers: async () => new Headers() }));
import { decideSwitch } from "@/lib/accountSwitch";
import { encodeEntry, encodeKidLock } from "@/lib/accountSwitchRules";
import { createNotification } from "@/lib/notifications";
import { finishKidLogin, KidLoginError } from "@/lib/kidLogin";
import { createSilentCode } from "@/lib/verification";
import { managedChildEmail } from "@/lib/planOfferRules";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("sw");
const ids: string[] = [];
const SECRET = "switch-test-secret";
let saved: string | undefined;

beforeAll(() => {
  saved = process.env.NEXTAUTH_SECRET;
  process.env.NEXTAUTH_SECRET = SECRET;
});

const nowSec = () => Math.floor(Date.now() / 1000);
const DEVICE = "devicedevicedevicedevice1";
const SID = "11111111-2222-4333-8444-555555555555";
const entryFor = (u: { id: string; sessionVersion: number }, sid = SID) => encodeEntry({ userId: u.id, issuedAt: nowSec(), sessionVersion: u.sessionVersion, sid }, SECRET, DEVICE);
type Opts = { accountsCookie?: string | null; currentSid?: string | null; kidLockCookie?: string | null; deviceId?: string | null };
const ask = (targetId: string, currentUserId: string | null, o: Opts = {}) =>
  decideSwitch({ targetId, currentUserId, currentSid: o.currentSid ?? null, accountsCookie: o.accountsCookie ?? null, deviceId: o.deviceId === undefined ? DEVICE : o.deviceId, kidLockCookie: o.kidLockCookie ?? null });

async function person(label: string, name: string, extra: Record<string, unknown> = {}) {
  const u = await makeUser(`${tag}${label}`, name, { emailVerified: new Date(), onboardedAt: new Date(), ...extra });
  ids.push(u.id);
  return u;
}

async function managedKid(parentId: string, name: string) {
  const kid = await prisma.user.create({
    data: { email: managedChildEmail(randomBytes(8).toString("hex")), name, emailVerified: new Date(), onboardedAt: new Date(), parentLinksAsChild: { create: { parentId, status: "ACCEPTED", respondedAt: new Date() } } },
  });
  ids.push(kid.id);
  return kid;
}

afterAll(async () => {
  process.env.NEXTAUTH_SECRET = saved;
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.verificationCode.deleteMany({ where: { userId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
  await prisma.parentLink.deleteMany({ where: { OR: [{ parentId: { in: ids } }, { childId: { in: ids } }] } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

describe("switching accounts on one device", () => {
  it("switches to an account remembered on this device, and only while its session version still matches", async () => {
    const a = await person("a", "Abe Alpha");
    const b = await person("b", "Bea Beta");
    const cookie = entryFor(b);
    expect(await ask(b.id, a.id, { accountsCookie: cookie })).toMatchObject({ ok: true, user: { id: b.id } });
    // Not remembered here, or the entry was made before a password change / "sign out other devices": refused.
    expect(await ask(b.id, a.id, { accountsCookie: null })).toEqual({ ok: false, reason: "not-remembered" });
    await prisma.user.update({ where: { id: b.id }, data: { sessionVersion: { increment: 1 } } });
    expect(await ask(b.id, a.id, { accountsCookie: cookie })).toEqual({ ok: false, reason: "not-remembered" });
    // Nobody signed in at all: nothing to switch from.
    expect(await ask(a.id, null, { accountsCookie: entryFor(a) })).toEqual({ ok: false, reason: "not-remembered" });
  });

  it("never switches into an admin, or into a banned or locked account", async () => {
    const a = await person("c", "Cal Gamma");
    const admin = await person("adm", "Owner Person", { role: "ADMIN" });
    const banned = await person("ban", "Ban Ned", { bannedAt: new Date() });
    const locked = await person("lock", "Lock Ed", { paymentLockedAt: new Date() });
    expect(await ask(admin.id, a.id, { accountsCookie: entryFor(admin) })).toEqual({ ok: false, reason: "admin" });
    expect(await ask(banned.id, a.id, { accountsCookie: entryFor(banned) })).toEqual({ ok: false, reason: "closed" });
    expect(await ask(locked.id, a.id, { accountsCookie: entryFor(locked) })).toEqual({ ok: false, reason: "closed" });
  });

  it("a parent opens their kid's profile; nobody else can, and the kid's profile cannot hop into another account", async () => {
    const parent = await person("p", "Pat Haile");
    const stranger = await person("s", "Sam Stranger");
    const kid = await managedKid(parent.id, "Abel Haile");
    expect(await ask(kid.id, parent.id, { accountsCookie: null })).toMatchObject({ ok: true, user: { id: kid.id } });
    expect(await ask(kid.id, stranger.id, { accountsCookie: null })).toEqual({ ok: false, reason: "not-your-child" });
    // From inside the kid's profile, even with the parent remembered on the device, going back needs the parent's sign-in.
    expect(await ask(parent.id, kid.id, { accountsCookie: entryFor(parent) })).toEqual({ ok: false, reason: "from-kid-profile" });
  });
});

describe("what the security review asked for", () => {
  it("after a kid's profile was opened in this browser, no account can switch until the parent signs in again", async () => {
    const parent = await person("klp", "Kim Lock");
    const sibling = await person("kls", "Sib Lock");
    const lock = encodeKidLock(parent.id, nowSec(), SECRET, DEVICE);
    expect(await ask(parent.id, sibling.id, { accountsCookie: entryFor(parent), kidLockCookie: lock })).toEqual({ ok: false, reason: "from-kid-profile" });
    // A lock cookie that does not read (tampered, another browser) still locks.
    expect(await ask(parent.id, sibling.id, { accountsCookie: entryFor(parent), kidLockCookie: "junk" })).toEqual({ ok: false, reason: "from-kid-profile" });
    expect(await ask(parent.id, sibling.id, { accountsCookie: entryFor(parent) })).toMatchObject({ ok: true });
  });

  it("a child account (with its own email) can never switch, least of all into its parent", async () => {
    const parent = await person("cp", "Cara Parent");
    const child = await person("cc", "Cody Parent");
    await prisma.parentLink.create({ data: { parentId: parent.id, childId: child.id, status: "ACCEPTED", respondedAt: new Date() } });
    expect(await ask(parent.id, child.id, { accountsCookie: entryFor(parent) })).toEqual({ ok: false, reason: "child-account" });
  });

  it("a signed-out session cannot switch, and an entry whose session was signed out does not work", async () => {
    const a = await person("so1", "Sol One");
    const b = await person("so2", "Sol Two");
    const mySid = "99999999-2222-4333-8444-555555555555";
    await prisma.user.update({ where: { id: a.id }, data: { revokedSessionIds: { push: mySid } } });
    expect(await ask(b.id, a.id, { accountsCookie: entryFor(b), currentSid: mySid })).toEqual({ ok: false, reason: "not-remembered" });
    await prisma.user.update({ where: { id: b.id }, data: { revokedSessionIds: { push: SID } } });
    expect(await ask(b.id, a.id, { accountsCookie: entryFor(b) })).toEqual({ ok: false, reason: "not-remembered" });
  });

  it("an entry copied into another browser does not work", async () => {
    const a = await person("cb1", "Copy One");
    const b = await person("cb2", "Copy Two");
    expect(await ask(b.id, a.id, { accountsCookie: entryFor(b), deviceId: "anotherbrowseranotherbrowser" })).toEqual({ ok: false, reason: "not-remembered" });
  });
});

describe("kids with no email", () => {
  it("their class notices also reach the parent who manages them", async () => {
    const parent = await person("np", "Nia Parent");
    const kid = await managedKid(parent.id, "Sara Parent");
    await createNotification({ userId: kid.id, type: "LESSON_BOOKING_CANCELED", title: "A class was canceled", body: "Your class moved.", emailCategory: "classes" });
    const copy = await prisma.notification.findFirst({ where: { userId: parent.id, title: "Sara: A class was canceled" } });
    expect(copy?.href).toBe(`/parent/${kid.id}`);
  });

  it("the parent gives them their own login with a code sent to that email; a code for anyone else does not work", async () => {
    const parent = await person("lp", "Lee Parent");
    const kid = await managedKid(parent.id, "Mia Parent");
    const email = `${tag}mia@example.com`;
    const other = await person("lo", "Other Kid");
    const wrong = await createSilentCode({ email, userId: other.id, purpose: "CHANGE_EMAIL" });
    await expect(finishKidLogin(parent.id, kid.id, email, wrong.code)).rejects.toBeInstanceOf(KidLoginError);
    const right = await createSilentCode({ email, userId: kid.id, purpose: "CHANGE_EMAIL" });
    await finishKidLogin(parent.id, kid.id, email, right.code);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: kid.id } })).email).toBe(email);
    // Not their parent: refused.
    const kid2 = await managedKid(parent.id, "Noah Parent");
    const code2 = await createSilentCode({ email: `${tag}noah@example.com`, userId: kid2.id, purpose: "CHANGE_EMAIL" });
    await expect(finishKidLogin(other.id, kid2.id, `${tag}noah@example.com`, code2.code)).rejects.toThrow();
  });
});

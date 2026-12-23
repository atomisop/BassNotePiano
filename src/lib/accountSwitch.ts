import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { isManagedChildEmail } from "@/lib/planOfferRules";
import {
  ACCOUNTS_COOKIE,
  DEVICE_COOKIE,
  encodeKidLock,
  isDeviceId,
  KID_LOCK_COOKIE,
  readEntries,
  readKidLock,
  REMEMBER_DAYS,
  withEntry,
  withoutEntry,
  writeEntries,
  type RememberedEntry,
  type SwitchRefusal,
} from "@/lib/accountSwitchRules";

/**
 * Switching accounts on one device, and a parent stepping into a kid's profile (the cookie rules are in accountSwitchRules.ts).
 *
 * Who may switch to whom, decided only here and checked again by the "switch" sign-in in auth.ts:
 * - The session doing the switching must itself be good: its account open, and this very session not signed out.
 * - To a kid's profile: that session's account is the ACCEPTED parent of a child it manages (no email of their own, so no other way in).
 *   Opening one locks switching in this browser (the kid lock) until that parent signs in again with their password or Google.
 * - To an account remembered on this device: no kid lock in this browser; the one switching is not inside a kid's profile and is not a
 *   child account (a child must never reach their parent's account this way); the target is not an admin (admins always sign in with
 *   their password and second step) and is open; its entry is genuine for this browser, recent, its session version still matches, and
 *   the session that remembered it was not signed out.
 */

const secret = () => process.env.NEXTAUTH_SECRET ?? "";
const nowSec = () => Math.floor(Date.now() / 1000);
const COOKIE_OPTIONS = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

const targetSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  bannedAt: true,
  paymentLockedAt: true,
  sessionVersion: true,
  revokedSessionIds: true,
  hasCurriculumAccess: true,
  onboardedAt: true,
} as const;

export interface SwitchInput {
  targetId: string;
  currentUserId: string | null;
  /** The switching session's own id: a session that was signed out cannot make another. */
  currentSid: string | null;
  accountsCookie: string | null;
  deviceId: string | null;
  kidLockCookie: string | null;
}

export type SwitchDecision =
  | { ok: true; kind: "remembered" | "kid"; user: { id: string; name: string | null; email: string; role: string; sessionVersion: number; hasCurriculumAccess: boolean; onboardedAt: Date | null } }
  | { ok: false; reason: SwitchRefusal };

export async function decideSwitch(input: SwitchInput): Promise<SwitchDecision> {
  const { targetId, currentUserId } = input;
  if (!currentUserId || targetId === currentUserId) return { ok: false, reason: "not-remembered" };
  const [current, target, childOf] = await Promise.all([
    prisma.user.findUnique({ where: { id: currentUserId }, select: { id: true, email: true, bannedAt: true, paymentLockedAt: true, revokedSessionIds: true } }),
    prisma.user.findUnique({ where: { id: targetId }, select: targetSelect }),
    prisma.parentLink.findFirst({ where: { childId: currentUserId, status: "ACCEPTED" }, select: { id: true } }),
  ]);
  if (!current || current.bannedAt || current.paymentLockedAt) return { ok: false, reason: "not-remembered" };
  if (input.currentSid && current.revokedSessionIds.includes(input.currentSid)) return { ok: false, reason: "not-remembered" };
  if (!target) return { ok: false, reason: "not-remembered" };
  if (target.bannedAt || target.paymentLockedAt || (target.role !== "STUDENT" && target.role !== "ADMIN")) return { ok: false, reason: "closed" };

  // A parent opening their kid's profile.
  if (isManagedChildEmail(target.email)) {
    if (target.role !== "STUDENT" || isManagedChildEmail(current.email) || childOf) return { ok: false, reason: "not-your-child" };
    const link = await prisma.parentLink.findFirst({ where: { parentId: current.id, childId: target.id, status: "ACCEPTED" }, select: { id: true } });
    return link ? { ok: true, kind: "kid", user: target } : { ok: false, reason: "not-your-child" };
  }

  // Everything else: an account remembered on this device.
  if (readKidLock(input.kidLockCookie, secret(), input.deviceId, nowSec()).locked || isManagedChildEmail(current.email)) return { ok: false, reason: "from-kid-profile" };
  if (childOf) return { ok: false, reason: "child-account" };
  if (target.role === "ADMIN") return { ok: false, reason: "admin" };
  const entry = readEntries(input.accountsCookie, secret(), input.deviceId, nowSec()).find((e) => e.userId === target.id);
  if (!entry || entry.sessionVersion !== target.sessionVersion || target.revokedSessionIds.includes(entry.sid)) return { ok: false, reason: "not-remembered" };
  return { ok: true, kind: "remembered", user: target };
}

async function jar() {
  return cookies();
}

/** This browser's random id (made on first use): every remembered entry and the kid lock are signed for it. */
async function deviceId(create: boolean): Promise<string | null> {
  const c = await jar();
  const existing = c.get(DEVICE_COOKIE)?.value;
  if (isDeviceId(existing)) return existing;
  if (!create) return null;
  const made = randomBytes(24).toString("base64url");
  c.set(DEVICE_COOKIE, made, { ...COOKIE_OPTIONS, maxAge: 400 * 86_400 });
  return made;
}

async function readCookie(): Promise<RememberedEntry[]> {
  const c = await jar();
  return readEntries(c.get(ACCOUNTS_COOKIE)?.value ?? null, secret(), await deviceId(false), nowSec());
}

async function saveCookie(entries: RememberedEntry[]): Promise<void> {
  const c = await jar();
  const id = await deviceId(true);
  if (entries.length === 0 || !id) {
    c.delete(ACCOUNTS_COOKIE);
    return;
  }
  c.set(ACCOUNTS_COOKIE, writeEntries(entries, secret(), id), { ...COOKIE_OPTIONS, maxAge: REMEMBER_DAYS * 86_400 });
}

/** Locks switching in this browser: called when a parent opens a kid's profile. */
export async function setKidLock(parentId: string): Promise<void> {
  const id = await deviceId(true);
  if (!id) return;
  const c = await jar();
  c.set(KID_LOCK_COOKIE, encodeKidLock(parentId, nowSec(), secret(), id), { ...COOKIE_OPTIONS, maxAge: REMEMBER_DAYS * 86_400 });
  // The remembered accounts go too: a kid who deletes the lock cookie by hand then finds nothing to switch to. Grown-ups sign in again.
  c.delete(ACCOUNTS_COOKIE);
}

/**
 * Remembers the signed-in account on this device. Never a kid's profile (reached through the parent), and nothing while a kid's profile
 * has locked this browser; the lock itself ends here when the parent who set it has signed in again with their password or Google.
 */
export async function rememberAccount(userId: string, sid: string | null | undefined, via: string | null | undefined): Promise<void> {
  if (!sid) return;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, sessionVersion: true, bannedAt: true, revokedSessionIds: true } });
  if (!user || user.bannedAt || isManagedChildEmail(user.email) || user.revokedSessionIds.includes(sid)) return;
  const c = await jar();
  const lock = readKidLock(c.get(KID_LOCK_COOKIE)?.value ?? null, secret(), await deviceId(false), nowSec());
  if (lock.locked) {
    // Only a sign-in with a password or an emailed code lifts it (Google may already be signed in on a shared device, one tap away).
    if (via !== "credentials") return;
    // The parent who set it, or, for a lock that no longer reads (its browser id was lost), any parent of a kid they manage.
    const mayLift =
      lock.parentId === userId ||
      (lock.parentId === null && (await prisma.parentLink.findMany({ where: { parentId: userId, status: "ACCEPTED" }, select: { child: { select: { email: true } } } })).some((l) => isManagedChildEmail(l.child.email)));
    if (!mayLift) return;
    c.delete(KID_LOCK_COOKIE);
  }
  const entries = await readCookie();
  const mine = entries.find((e) => e.userId === userId);
  // Already remembered from this session at this version, recently: nothing to write.
  if (mine && mine.sid === sid && mine.sessionVersion === user.sessionVersion && nowSec() - mine.issuedAt < 86_400) return;
  await saveCookie(withEntry(entries, { userId, issuedAt: nowSec(), sessionVersion: user.sessionVersion, sid }));
}

export async function forgetAccount(userId: string): Promise<void> {
  const entries = await readCookie();
  if (entries.some((e) => e.userId === userId)) await saveCookie(withoutEntry(entries, userId));
}

export interface SwitchAccountRow {
  id: string;
  name: string;
  image: string | null;
  /** "is••••@gmail.com", so two accounts with the same name can be told apart. */
  hint: string;
  /** Tapping it switches at once; otherwise it opens sign-in for that account. */
  instant: boolean;
  email: string;
}

export interface SwitchMenu {
  accounts: SwitchAccountRow[];
  kids: { id: string; name: string; image: string | null }[];
  /** Set when the person is inside a kid's profile: whose it is and the parent to go back to. */
  kidProfile: { childName: string; parent: { name: string; email: string } | null } | null;
  /** A kid's profile was opened in this browser: other accounts need their password until the parent signs in again. */
  locked: boolean;
}

const hint = (email: string) => {
  const [local, domain] = email.split("@");
  return domain ? `${local.slice(0, 2)}${"•".repeat(Math.max(2, Math.min(5, local.length - 2)))}@${domain}` : "";
};

/** What the profile menu lists for the signed-in person: other accounts on this device, their kids' profiles, or the way back. */
export async function switchMenuFor(userId: string): Promise<SwitchMenu> {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
  if (!me) return { accounts: [], kids: [], kidProfile: null, locked: false };
  if (isManagedChildEmail(me.email)) {
    const link = await prisma.parentLink.findFirst({ where: { childId: userId, status: "ACCEPTED" }, select: { parent: { select: { name: true, email: true } } } });
    return { accounts: [], kids: [], kidProfile: { childName: me.name ?? "Kid", parent: link ? { name: link.parent.name ?? link.parent.email, email: link.parent.email } : null }, locked: true };
  }
  const c = await jar();
  const locked = readKidLock(c.get(KID_LOCK_COOKIE)?.value ?? null, secret(), await deviceId(false), nowSec()).locked;
  const isChild = Boolean(await prisma.parentLink.findFirst({ where: { childId: userId, status: "ACCEPTED" }, select: { id: true } }));
  const entries = (await readCookie()).filter((e) => e.userId !== userId);
  const [users, links] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: entries.map((e) => e.userId) } }, select: { ...targetSelect, image: true } }),
    prisma.parentLink.findMany({ where: { parentId: isChild ? "" : userId, status: "ACCEPTED", child: { bannedAt: null } }, select: { child: { select: { id: true, name: true, email: true, image: true } } }, orderBy: { createdAt: "asc" } }),
  ]);
  const accounts: SwitchAccountRow[] = [];
  for (const e of entries) {
    const u = users.find((x) => x.id === e.userId);
    // An account that changed its password, signed out its other devices or this one, or was closed, simply drops off the list.
    if (!u || u.bannedAt || u.paymentLockedAt || u.sessionVersion !== e.sessionVersion || u.revokedSessionIds.includes(e.sid) || isManagedChildEmail(u.email)) continue;
    accounts.push({ id: u.id, name: u.name ?? u.email, image: u.image, hint: hint(u.email), instant: u.role !== "ADMIN" && !locked && !isChild, email: u.email });
  }
  const kids = links.filter((l) => isManagedChildEmail(l.child.email)).map((l) => ({ id: l.child.id, name: l.child.name ?? "Kid", image: l.child.image }));
  return { accounts, kids, kidProfile: null, locked };
}

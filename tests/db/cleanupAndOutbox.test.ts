import { afterAll, describe, expect, it, vi } from "vitest";
const sent: string[] = [];
vi.mock("@/lib/email", async (orig) => ({
  ...(await orig<typeof import("@/lib/email")>()),
  sendPersonalEmail: vi.fn(async (to: string) => {
    sent.push(to);
  }),
}));
import { purgeStaleRows } from "@/lib/cleanup";
import { OUTBOX_PREFIX, queueEmails, sendQueuedEmails } from "@/lib/emailOutbox";
import { day, makeUser, newTag, prisma } from "./helpers";

const tag = newTag("co");

afterAll(async () => {
  await prisma.appSetting.deleteMany({ where: { key: { contains: tag } } });
  await prisma.assistantRateLimit.deleteMany({ where: { identifier: { contains: tag } } });
  await prisma.failedLoginAttempt.deleteMany({ where: { email: { contains: tag } } });
  await prisma.user.deleteMany({ where: { email: { contains: tag } } });
});

describe("daily cleanup of rows that only counted recent tries (R14)", () => {
  it("removes old Atom limit rows, old failed sign-ins and stale markers, and keeps recent ones and real settings", async () => {
    const now = new Date();
    const old = new Date(now.getTime() - 40 * day);
    await prisma.assistantRateLimit.createMany({ data: [{ identifier: `${tag}-old`, createdAt: old }, { identifier: `${tag}-new` }] });
    await prisma.failedLoginAttempt.createMany({ data: [{ email: `${tag}-old@x.com`, createdAt: old }, { email: `${tag}-new@x.com` }] });
    await prisma.appSetting.create({ data: { key: `catch-up:${tag}:old`, value: "1" } });
    await prisma.appSetting.create({ data: { key: `catch-up:${tag}:new`, value: "1" } });
    await prisma.appSetting.create({ data: { key: `job-run-now:${tag}`, value: "1" } });
    await prisma.appSetting.create({ data: { key: `trial-used:${tag}`, value: "1" } });
    // updatedAt is set by Prisma, so age the old rows with a raw write.
    await prisma.$executeRaw`UPDATE "AppSetting" SET "updatedAt" = ${old} WHERE key IN (${`catch-up:${tag}:old`}, ${`job-run-now:${tag}`}, ${`trial-used:${tag}`})`;

    const purged = await purgeStaleRows(now);
    expect(purged.atomLimits).toBeGreaterThanOrEqual(1);
    expect(purged.failedLogins).toBeGreaterThanOrEqual(1);
    expect(purged.markers).toBeGreaterThanOrEqual(2);

    expect(await prisma.assistantRateLimit.count({ where: { identifier: { startsWith: tag } } })).toBe(1);
    expect(await prisma.failedLoginAttempt.count({ where: { email: { startsWith: tag } } })).toBe(1);
    const left = (await prisma.appSetting.findMany({ where: { key: { contains: tag } }, select: { key: true } })).map((r) => r.key).sort();
    expect(left).toEqual([`catch-up:${tag}:new`, `trial-used:${tag}`]);
  });
});

describe("email outbox (R3)", () => {
  it("queues one row per send, emails each person once, and a second run sends nothing", async () => {
    const a = await makeUser(tag, "Amy");
    const b = await makeUser(tag, "Ben");
    const off = await makeUser(tag, "Off", { notifyEmailSocial: false });
    const entry = {
      kind: "message" as const,
      title: "Hello",
      body: "Body",
      supportCta: false,
      todo: [a, b, off].map((u) => ({ userId: u.id, mailId: `m-${u.id}` })),
      sent: 0,
      failed: 0,
    };
    await queueEmails(`m-${tag}`, entry);
    await queueEmails(`m-${tag}`, { ...entry, todo: [] }); // a retry never makes a second row or changes the first
    expect(await prisma.appSetting.count({ where: { key: `${OUTBOX_PREFIX}m-${tag}` } })).toBe(1);

    await sendQueuedEmails({ budgetMs: 30_000 });
    const mine = sent.filter((to) => to.includes(tag));
    expect(mine.sort()).toEqual([a.email, b.email].sort());
    expect(await prisma.appSetting.count({ where: { key: `${OUTBOX_PREFIX}m-${tag}` } })).toBe(0);

    await sendQueuedEmails({ budgetMs: 30_000 });
    expect(sent.filter((to) => to.includes(tag))).toHaveLength(2);
  });

  it("waits while another runner holds the lease", async () => {
    const c = await makeUser(tag, "Cal");
    await queueEmails(`l-${tag}`, { kind: "message", title: "T", body: "B", supportCta: false, todo: [{ userId: c.id, mailId: "x" }], sent: 0, failed: 0 });
    const until = String(Date.now() + 60_000).padStart(15, "0");
    await prisma.appSetting.upsert({ where: { key: "email-outbox-lease" }, update: { value: until }, create: { key: "email-outbox-lease", value: until } });
    const result = await sendQueuedEmails({ budgetMs: 5_000 });
    expect(result.left).toBe(true);
    expect(sent).not.toContain(c.email);
    await prisma.appSetting.update({ where: { key: "email-outbox-lease" }, data: { value: "0".padStart(15, "0") } });
    await sendQueuedEmails({ budgetMs: 10_000 });
    expect(sent).toContain(c.email);
  });
});

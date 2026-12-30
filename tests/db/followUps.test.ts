import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, authOptions: {} }));
import { getFollowUpPeople, getFollowUps } from "@/lib/adminFollowUps";
import { sendFollowUpReminder, sendFollowUpRemindersToAll } from "@/lib/followUpReminders";
import { getOrCreateOpenInstallmentPayment } from "@/lib/paymentPlans";
import { day, makeUser, newTag, prisma } from "./helpers";

const tag = newTag("fu");
const groupIds: string[] = [];
const scheduleIds: string[] = [];

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { startsWith: tag } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.appSetting.deleteMany({ where: { key: { startsWith: "followup-reminder:" } } });
  await prisma.zellePayment.updateMany({ where: { userId: { in: ids } }, data: { bundleId: null } });
  await prisma.zellePayment.deleteMany({ where: { userId: { in: ids } } });
  await prisma.paymentPlan.deleteMany({ where: { userId: { in: ids } } });
  await prisma.familyPlanGroup.deleteMany({ where: { id: { in: groupIds } } });
  await prisma.classSchedule.deleteMany({ where: { id: { in: scheduleIds } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

const planData = (userId: string, extra: Record<string, unknown> = {}) => ({
  userId,
  cadence: "MIN_60_WEEKLY" as const,
  term: "MONTHLY" as const,
  installmentAmountCents: 24000,
  creditsPerInstallment: 8,
  termMonths: 1,
  installmentsPaid: 1,
  nextDueDate: new Date(Date.now() - 2 * day),
  status: "ACTIVE" as const,
  createdAt: new Date(Date.now() - 20 * day),
  ...extra,
});

async function overdueStudent(name: string, extra: Record<string, unknown> = {}) {
  const u = await makeUser(tag, name, extra);
  await prisma.paymentPlan.create({ data: planData(u.id) });
  return u;
}

/** A group (family or parent) whose members' bills are overdue: the payer has a plan too unless `payerLearns` is false. */
let groupCount = 0;
async function overdueGroup(kind: "FAMILY" | "PARENT", members: number, payerLearns = true) {
  const n = ++groupCount;
  const payer = await makeUser(tag, `Payer${kind}${n}`);
  const group = await prisma.familyPlanGroup.create({ data: { payerId: payer.id, kind } });
  groupIds.push(group.id);
  const kids: Awaited<ReturnType<typeof makeUser>>[] = [];
  const plans: { id: string }[] = [];
  if (payerLearns) plans.push(await prisma.paymentPlan.create({ data: planData(payer.id, { familyGroupId: group.id, installmentAmountCents: 15000 }) }));
  for (let i = 0; i < members; i++) {
    const kid = await makeUser(tag, `Kid${kind}${n}x${i}`);
    kids.push(kid);
    plans.push(await prisma.paymentPlan.create({ data: planData(kid.id, { familyGroupId: group.id, installmentAmountCents: 15000 }) }));
  }
  return { payer, kids, plans, groupId: group.id };
}

const mailFor = (userId: string) => prisma.mailMessage.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });

describe("people to follow up with", () => {
  it("lists an overdue payer, and a paying student who has not practiced in a week", async () => {
    const u = await overdueStudent("Late");
    const lists = await getFollowUps();
    const overdue = lists.find((l) => l.key === "overdue")!;
    expect([...overdue.people, ...overdue.more].some((p) => p.id === u.id)).toBe(true);
    expect(lists.find((l) => l.key === "atRisk")?.total).toBeGreaterThan(0);
  });

  it("names the first five, carries the rest for the screen to open, and links each heading to its own filtered list", async () => {
    for (let i = 0; i < 6; i++) await overdueStudent(`Many${i}`);
    const overdue = (await getFollowUps()).find((l) => l.key === "overdue")!;
    expect(overdue.people).toHaveLength(5);
    expect(overdue.people.length + overdue.more.length).toBe(overdue.total);
    expect(overdue.href).toBe("/admin/payment-plans?status=OVERDUE");
  });

  it("names the payer next to a member whose bill someone else pays", async () => {
    const g = await overdueGroup("PARENT", 1, false);
    const people = await getFollowUpPeople("overdue");
    expect(people.find((p) => p.id === g.kids[0].id)?.payer).toEqual({ id: g.payer.id, name: g.payer.name });
  });

  it("flags a family-plan member linked as another member's child who has no weekly time set", async () => {
    const payer = await makeUser(tag, "SchedPayer");
    const child = await makeUser(tag, "SchedChild");
    const group = await prisma.familyPlanGroup.create({ data: { kind: "FAMILY", payerId: payer.id } });
    groupIds.push(group.id);
    await prisma.paymentPlan.create({ data: planData(child.id, { familyGroupId: group.id, nextDueDate: new Date(Date.now() + 20 * day), reservedScheduleId: null }) });
    await prisma.parentLink.create({ data: { parentId: payer.id, childId: child.id, status: "ACCEPTED", respondedAt: new Date() } });

    const people = await getFollowUpPeople("noSchedule");
    expect(people.some((p) => p.id === child.id)).toBe(true);
  });

  it("does not flag a family-plan member with no parent link, or one whose weekly time is already set", async () => {
    const payer = await makeUser(tag, "SchedPayer2");
    const unlinked = await makeUser(tag, "SchedUnlinked");
    const scheduled = await makeUser(tag, "SchedScheduled");
    const group = await prisma.familyPlanGroup.create({ data: { kind: "FAMILY", payerId: payer.id } });
    groupIds.push(group.id);
    await prisma.paymentPlan.create({ data: planData(unlinked.id, { familyGroupId: group.id, nextDueDate: new Date(Date.now() + 20 * day), reservedScheduleId: null }) });
    const schedule = await prisma.classSchedule.create({ data: { dayOfWeek: 3, startTime: "10:00", durationMin: 45, creditCost: 2, label: `${tag} slot` } });
    scheduleIds.push(schedule.id);
    await prisma.paymentPlan.create({ data: planData(scheduled.id, { familyGroupId: group.id, nextDueDate: new Date(Date.now() + 20 * day), reservedScheduleId: schedule.id, reservedChunkIndex: 0 }) });
    await prisma.parentLink.create({ data: { parentId: payer.id, childId: scheduled.id, status: "ACCEPTED", respondedAt: new Date() } });

    const people = await getFollowUpPeople("noSchedule");
    expect(people.some((p) => p.id === unlinked.id)).toBe(false);
    expect(people.some((p) => p.id === scheduled.id)).toBe(false);
  });
});

describe("the one-click reminder", () => {
  it("sends the notice once, and refuses a second one the same day", async () => {
    const u = await overdueStudent("Once");
    expect(await sendFollowUpReminder("overdue", u.id)).toEqual({ ok: true, sentTo: u.id });
    const notices = await prisma.notification.findMany({ where: { userId: u.id } });
    const mail = await mailFor(u.id);
    expect(notices.length + mail.length).toBe(1);
    const again = await sendFollowUpReminder("overdue", u.id);
    expect(again).toMatchObject({ ok: false });
  });

  it("refuses when the reason no longer holds, for an admin, and for a banned account", async () => {
    const paid = await makeUser(tag, "Paid");
    await prisma.paymentPlan.create({ data: planData(paid.id, { nextDueDate: new Date(Date.now() + 10 * day) }) });
    expect(await sendFollowUpReminder("overdue", paid.id)).toMatchObject({ ok: false });

    const admin = await makeUser(tag, "Boss", { role: "ADMIN" });
    expect(await sendFollowUpReminder("overdue", admin.id)).toMatchObject({ ok: false });

    const banned = await overdueStudent("Banned", { bannedAt: new Date() });
    expect(await sendFollowUpReminder("overdue", banned.id)).toMatchObject({ ok: false });
    expect(await prisma.notification.count({ where: { userId: banned.id } })).toBe(0);
  });

  it("sends a child's overdue bill to the parent who pays it, never to the child, and only once a day for the whole group", async () => {
    const g = await overdueGroup("PARENT", 2, false);
    const res = await sendFollowUpReminder("overdue", g.kids[0].id);
    expect(res).toEqual({ ok: true, sentTo: g.payer.id });
    expect(await mailFor(g.kids[0].id)).toHaveLength(0);
    const [notice] = await mailFor(g.payer.id);
    expect(notice.title).toContain("bill is overdue");
    expect(notice.actionHref).toBe("/parent");
    // The second child's bill is the same payer's: already reminded today.
    expect(await sendFollowUpReminder("overdue", g.kids[1].id)).toMatchObject({ ok: false, error: expect.stringContaining(g.payer.name!) });
  });

  it("asks the payer for the group's combined bill, with the combined amount", async () => {
    const g = await overdueGroup("FAMILY", 2);
    const { payment } = await getOrCreateOpenInstallmentPayment(g.plans[0].id, "pay@example.test");
    expect(payment?.purpose).toBe("FAMILY_PLAN_INSTALLMENT");
    expect(await sendFollowUpReminder("overdue", g.kids[1].id)).toEqual({ ok: true, sentTo: g.payer.id });
    const [notice] = await mailFor(g.payer.id);
    expect(notice.title).toBe("Your combined bill is overdue");
    expect(notice.body).toContain("$450.00");
    expect(notice.body).toContain("3 people");
    expect(notice.actionHref).toBe("/billing/plans");
  });
});

describe("Remind all", () => {
  it("reminds everyone the reason applies to, once, and counts the rest as skipped", async () => {
    const a = await overdueStudent("BulkA");
    const g = await overdueGroup("PARENT", 2, false);
    const first = await sendFollowUpRemindersToAll("overdue");
    const sentTo = first.sent.map((s) => s.sentTo);
    expect(sentTo).toContain(a.id);
    expect(sentTo.filter((id) => id === g.payer.id)).toHaveLength(1);
    expect(sentTo).not.toContain(g.kids[0].id);
    expect(sentTo).not.toContain(g.kids[1].id);
    expect(first.skipped).toBeGreaterThanOrEqual(1);
    const again = await sendFollowUpRemindersToAll("overdue");
    expect(again.sent).toHaveLength(0);
  });

  it("lists who has credits and no class booked, and who is out of credits, and reminds them once", async () => {
    const schedule = await prisma.classSchedule.create({ data: { dayOfWeek: 1, startTime: "10:00", durationMin: 45, creditCost: 2, label: `${tag} watch` } });
    scheduleIds.push(schedule.id);
    const klass = (studentId: string, daysFromNow: number, status: "SCHEDULED" | "COMPLETED") => {
      const at = new Date(Date.now() + daysFromNow * day);
      return prisma.classBooking.create({ data: { studentId, scheduleId: schedule.id, occurrenceDate: new Date(at.toISOString().slice(0, 10)), scheduledAt: at, creditsSpent: 2, status } });
    };
    // Three free credits and nothing booked: on the list, with the number.
    const idle = await makeUser(tag, "Idle Credits", { classCredits: 6 });
    // Two credits, both held by a class next week: not idle.
    const booked = await makeUser(tag, "Booked Already", { classCredits: 2 });
    await klass(booked.id, 5, "SCHEDULED");
    // No plan, a class two weeks ago, no credit left: out of credits.
    const empty = await makeUser(tag, "Ran Out", { classCredits: 0 });
    await klass(empty.id, -14, "COMPLETED");
    // Last class was months ago: gone, not a follow-up.
    const gone = await makeUser(tag, "Long Gone", { classCredits: 0 });
    await klass(gone.id, -120, "COMPLETED");

    const unbooked = await getFollowUpPeople("unbooked");
    expect(unbooked.find((p) => p.id === idle.id)?.note).toBe("3 credits free");
    expect(unbooked.some((p) => p.id === booked.id)).toBe(false);
    const out = (await getFollowUpPeople("outOfCredits")).map((p) => p.id);
    expect(out).toContain(empty.id);
    expect(out).not.toContain(gone.id);
    expect(out).not.toContain(idle.id);
    expect((await getFollowUps()).map((f) => f.key)).toEqual(expect.arrayContaining(["unbooked", "outOfCredits"]));

    expect(await sendFollowUpReminder("unbooked", idle.id)).toMatchObject({ ok: true });
    expect(await sendFollowUpReminder("unbooked", idle.id)).toMatchObject({ ok: false });
    expect(await sendFollowUpReminder("unbooked", booked.id)).toMatchObject({ ok: false });
    expect(await sendFollowUpReminder("outOfCredits", empty.id)).toMatchObject({ ok: true });
    await prisma.classBooking.deleteMany({ where: { scheduleId: schedule.id } });
    await prisma.notification.deleteMany({ where: { userId: { in: [idle.id, empty.id] } } });
  });

  it("a call-out keeps the credit as a makeup, lists the person until they book it, counts it, and reminds them by itself", async () => {
    const { adminCancelClassBooking } = await import("@/lib/classScheduleAdmin");
    const { listMakeupPeople, sendMakeupNudges, isCalledOut } = await import("@/lib/callOuts");
    const schedule = await prisma.classSchedule.create({ data: { dayOfWeek: 2, startTime: "11:00", durationMin: 45, creditCost: 2, label: `${tag} callout` } });
    scheduleIds.push(schedule.id);
    const student = await makeUser(tag, "Calls Out", { classCredits: 4 });
    // Two credits in a plan grant that would run out with the cycle.
    await prisma.creditGrant.create({ data: { userId: student.id, source: "PAYMENT_PLAN_INSTALLMENT", creditsGranted: 4, creditsRemaining: 4, expiresAt: new Date(Date.now() + 10 * day) } });
    const at = new Date(Date.now() + 2 * day);
    const booking = await prisma.classBooking.create({ data: { studentId: student.id, scheduleId: schedule.id, occurrenceDate: new Date(at.toISOString().slice(0, 10)), scheduledAt: at, creditsSpent: 2, status: "SCHEDULED" } });

    await adminCancelClassBooking(booking.id, "sick", { calledOut: true });
    const canceled = await prisma.classBooking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(canceled.status).toBe("CANCELED");
    expect(canceled.canceledReason).toBe("Called out: sick");
    expect(isCalledOut(canceled.canceledReason)).toBe(true);
    // The credit it held no longer expires.
    expect(await prisma.creditGrant.count({ where: { userId: student.id, source: "STUDIO_MAKEUP", creditsRemaining: 2, expiresAt: null } })).toBe(1);

    const listed = (await listMakeupPeople()).find((p) => p.id === student.id);
    expect(listed).toMatchObject({ makeups: 1, callOuts: 1 });
    expect((await getFollowUpPeople("makeup")).find((p) => p.id === student.id)?.note).toBe("1 makeup class");
    // Listed once: not also under "Credits but no class booked".
    expect((await getFollowUpPeople("unbooked")).some((p) => p.id === student.id)).toBe(false);

    // No reminder before 3 days after the missed class; one on day 3, one on day 10, never twice.
    expect(await sendMakeupNudges(new Date(at.getTime() + 1 * day))).toBe(0);
    const count = () => prisma.notification.count({ where: { userId: student.id, title: "You have a makeup class to book" } }).then(async (n) => n + (await prisma.mailMessage.count({ where: { userId: student.id, title: "You have a makeup class to book" } })));
    await sendMakeupNudges(new Date(at.getTime() + 4 * day));
    await sendMakeupNudges(new Date(at.getTime() + 5 * day));
    expect(await count()).toBe(1);
    await sendMakeupNudges(new Date(at.getTime() + 11 * day));
    expect(await count()).toBe(2);

    // Booking a class takes them off the list, and the reminders stop.
    const later = new Date(Date.now() + 6 * day);
    await prisma.classBooking.create({ data: { studentId: student.id, scheduleId: schedule.id, occurrenceDate: new Date(later.toISOString().slice(0, 10)), scheduledAt: later, creditsSpent: 2, status: "SCHEDULED" } });
    expect((await listMakeupPeople()).some((p) => p.id === student.id)).toBe(false);

    await prisma.appSetting.deleteMany({ where: { key: { startsWith: `makeup-nudge:${booking.id}` } } });
    await prisma.classBooking.deleteMany({ where: { scheduleId: schedule.id } });
    await prisma.creditGrant.deleteMany({ where: { userId: student.id } });
    await prisma.notification.deleteMany({ where: { userId: student.id } });
    await prisma.mailMessage.deleteMany({ where: { userId: student.id } }).catch(() => undefined);
  });
});

describe("stuck on a scale", () => {
  it("lists a paying student whose open scale is 21 days old, not a finished, fresh or paused one", async () => {
    const scale = await prisma.scaleGroup.create({ data: { code: "Scale FU", slug: `${tag}-scale`, title: "Follow up test", order: 2000000 + Math.floor(Math.random() * 1000000), formula: "1-3-5" } });
    const open = (userId: string, days: number, status: "IN_PROGRESS" | "COMPLETED" = "IN_PROGRESS") =>
      prisma.scaleProgress.create({ data: { userId, scaleGroupId: scale.id, status, unlockedAt: new Date(Date.now() - days * day) } });
    const paid = { nextDueDate: new Date(Date.now() + 10 * day) };

    const stuck = await makeUser(tag, "Stuck Student");
    await prisma.paymentPlan.create({ data: planData(stuck.id, paid) });
    await open(stuck.id, 30);
    const fresh = await makeUser(tag, "Fresh Student");
    await prisma.paymentPlan.create({ data: planData(fresh.id, paid) });
    await open(fresh.id, 5);
    const done = await makeUser(tag, "Done Student");
    await prisma.paymentPlan.create({ data: planData(done.id, paid) });
    await open(done.id, 40, "COMPLETED");
    const paused = await makeUser(tag, "Paused Student");
    await prisma.paymentPlan.create({ data: planData(paused.id, { ...paid, pausedAt: new Date(), pauseUntil: new Date(Date.now() + 14 * day) }) });
    await open(paused.id, 30);
    const noPlan = await makeUser(tag, "No Plan Student");
    await open(noPlan.id, 30);

    const list = await getFollowUpPeople("stuck");
    expect(list.find((p) => p.id === stuck.id)?.note).toBe(`${scale.code} open 30 days`);
    for (const other of [fresh, done, paused, noPlan]) expect(list.some((p) => p.id === other.id)).toBe(false);
    expect((await getFollowUps()).map((f) => f.key)).toContain("stuck");
    await prisma.scaleGroup.delete({ where: { id: scale.id } });
  });
});

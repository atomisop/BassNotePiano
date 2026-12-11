import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerSession: async () => null, getServerAuthSession: async () => null, authOptions: {} }));
import { canonicalEmail } from "@/lib/canonicalEmail";
import { changeReservedSlot, PaymentPlanError } from "@/lib/paymentPlans";
import { getEffectiveClassCredits } from "@/lib/classSchedule";
import { weekRangeForOccurrence } from "@/lib/bookingRules";
import { resetSetting, saveSetting } from "@/lib/siteSettings";
import { newTag, prisma } from "./helpers";

const tag = newTag("fw");
const DAY = 86_400_000;
const etYmd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const weekdayOf = (d: Date) => new Date(`${etYmd(d)}T12:00:00Z`).getUTCDay();

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { startsWith: tag } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.classBooking.deleteMany({ where: { studentId: { in: ids } } });
  await prisma.paymentPlan.deleteMany({ where: { userId: { in: ids } } });
  await prisma.classSchedule.deleteMany({ where: { label: tag } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await resetSetting("cancel.cutoffHours");
  await resetSetting("cancel.studentCanReschedule");
});

describe("a plan with no weekly time yet (a child on a parent's plan)", () => {
  it("can be given one, which books every class in the paid 28 days", async () => {
    const email = `${tag}-kid@example.test`;
    // The approved first payment gave the plan's credits.
    const user = await prisma.user.create({ data: { email, name: "Child", passwordHash: "x", emailCanonical: canonicalEmail(email), classCredits: 8 } });
    const slot = await prisma.classSchedule.create({ data: { dayOfWeek: 3, startTime: "16:00", durationMin: 45, creditCost: 2, label: tag } });
    const plan = await prisma.paymentPlan.create({
      data: { userId: user.id, cadence: "MIN_60_WEEKLY", term: "TERM_3", installmentAmountCents: 16499, creditsPerInstallment: 8, termMonths: 3, installmentsPaid: 1, nextDueDate: new Date(Date.now() + 27 * DAY) },
    });
    expect(plan.reservedScheduleId).toBeNull();

    await changeReservedSlot(user.id, slot.id, 0);

    const after = await prisma.paymentPlan.findUniqueOrThrow({ where: { id: plan.id } });
    expect(after.reservedScheduleId).toBe(slot.id);
    const booked = await prisma.classBooking.count({ where: { studentId: user.id, reservedByPlanId: plan.id, status: "SCHEDULED" } });
    expect(booked).toBeGreaterThanOrEqual(3);
    expect(booked).toBeLessThanOrEqual(4);
  });
});

describe("moving a weekly time mid-cycle", () => {
  async function planWithTwoTaken(label: string) {
    const email = `${tag}-${label}@example.test`;
    const user = await prisma.user.create({ data: { email, name: "Mover Student", passwordHash: "x", emailCanonical: canonicalEmail(email), classCredits: 4 } });
    const yesterday = new Date(Date.now() - DAY);
    const oldSlot = await prisma.classSchedule.create({ data: { dayOfWeek: weekdayOf(yesterday), startTime: "16:00", durationMin: 45, creditCost: 2, label: tag } });
    const newSlot = await prisma.classSchedule.create({ data: { dayOfWeek: weekdayOf(new Date(Date.now() + DAY)), startTime: "17:00", durationMin: 45, creditCost: 2, label: tag } });
    const plan = await prisma.paymentPlan.create({
      data: { userId: user.id, cadence: "MIN_60_WEEKLY", term: "TERM_3", installmentAmountCents: 16499, creditsPerInstallment: 8, termMonths: 3, installmentsPaid: 1, nextDueDate: new Date(Date.now() + 20 * DAY), reservedScheduleId: oldSlot.id, reservedChunkIndex: 0 },
    });
    // Two of the paid four classes are already taken (charged, so 4 stored credits are left for the other two).
    for (const at of [new Date(Date.now() - 7.9 * DAY), yesterday]) {
      await prisma.classBooking.create({ data: { studentId: user.id, scheduleId: oldSlot.id, occurrenceDate: new Date(`${etYmd(at)}T00:00:00Z`), scheduledAt: at, status: "COMPLETED", creditsSpent: 2, reservedByPlanId: plan.id } });
    }
    return { user, plan, newSlot };
  }

  it("books only what the paid cycle has left, never two classes in one week, and never below zero credits", async () => {
    const { user, plan, newSlot } = await planWithTwoTaken("mid");
    await changeReservedSlot(user.id, newSlot.id, 0);
    const live = await prisma.classBooking.findMany({ where: { reservedByPlanId: plan.id, status: { in: ["SCHEDULED", "COMPLETED"] } }, orderBy: { scheduledAt: "asc" } });
    expect(live.length).toBeLessThanOrEqual(4);
    const weeks = live.map((b) => weekRangeForOccurrence(b.occurrenceDate).start.getTime());
    expect(new Set(weeks).size).toBe(weeks.length);
    expect(await getEffectiveClassCredits(user.id)).toBeGreaterThanOrEqual(0);
  });

  it("follows the owner's cutoff and reschedule switch for a student, not a fixed 6 hours", async () => {
    const { user, plan, newSlot } = await planWithTwoTaken("cut");
    await prisma.classBooking.create({
      data: { studentId: user.id, scheduleId: plan.reservedScheduleId!, occurrenceDate: new Date(Date.UTC(2031, 1, 1)), scheduledAt: new Date(Date.now() + 10 * 3_600_000), status: "SCHEDULED", creditsSpent: 2, reservedByPlanId: plan.id },
    });
    await saveSetting("cancel.cutoffHours", 12);
    await expect(changeReservedSlot(user.id, newSlot.id, 0)).rejects.toThrow(/within 12 hours/);
    await saveSetting("cancel.cutoffHours", 2);
    await saveSetting("cancel.studentCanReschedule", false);
    await expect(changeReservedSlot(user.id, newSlot.id, 0)).rejects.toBeInstanceOf(PaymentPlanError);
    // The studio is not bound by the students' switches.
    await changeReservedSlot(user.id, newSlot.id, 0, { byAdmin: true });
    expect((await prisma.paymentPlan.findUniqueOrThrow({ where: { id: plan.id } })).reservedScheduleId).toBe(newSlot.id);
    await resetSetting("cancel.studentCanReschedule");
    await resetSetting("cancel.cutoffHours");
  });
});

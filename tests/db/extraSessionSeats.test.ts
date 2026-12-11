import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, getServerSession: async () => null, authOptions: {} }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
import { bookExtraSessionOccurrence, chunksForSchedule, computeScheduledAt, nextOccurrenceDates } from "@/lib/classSchedule";
import { createExtraClassPayment } from "@/lib/payments";
import { OFFERED_PLAN_CADENCE } from "@/lib/classCreditPricing";
import { makeUser, newTag, prisma } from "./helpers";

// B6: buying and approving an extra class follow the one seat rule (classes plus weekly plans keeping the time), not a lone findFirst.
const tag = newTag("xs");
const userIds: string[] = [];
const slotIds: string[] = [];
const person = async (name: string) => {
  const u = await makeUser(tag, name, { classCredits: 8, emailVerified: new Date() });
  userIds.push(u.id);
  return u;
};
const window = async (seats: number, startTime: string) => {
  const s = await prisma.classSchedule.create({ data: { dayOfWeek: 6, startTime, durationMin: 45, creditCost: 2, seats, label: `${tag} ${seats}` } });
  slotIds.push(s.id);
  return s;
};
const occurrence = (s: { dayOfWeek: number; startTime: string; durationMin: number }) => {
  const occurrenceDate = nextOccurrenceDates(s.dayOfWeek, 6)[2];
  return { occurrenceDate, scheduledAt: computeScheduledAt(s, occurrenceDate, chunksForSchedule(s)[0]) };
};

afterAll(async () => {
  await prisma.zellePayment.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.classBooking.deleteMany({ where: { studentId: { in: userIds } } });
  await prisma.paymentPlan.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.classSchedule.deleteMany({ where: { id: { in: slotIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("extra classes and seats", () => {
  it("sells a shared time that still has a free seat", async () => {
    const s = await window(2, "03:05");
    const { occurrenceDate, scheduledAt } = occurrence(s);
    const first = await person("Seat One");
    await prisma.classBooking.create({ data: { studentId: first.id, scheduleId: s.id, occurrenceDate, scheduledAt, creditsSpent: 2 } });
    const buyer = await person("Seat Buyer");
    await expect(createExtraClassPayment(buyer.id, s.id, occurrenceDate.getTime(), 0, "pay@example.test")).resolves.toMatchObject({ status: "AWAITING_TRANSFER" });
  });

  it("does not sell, or book on approval, a seat a weekly plan keeps", async () => {
    const s = await window(1, "04:10");
    const { occurrenceDate, scheduledAt } = occurrence(s);
    const holder = await person("Plan Holder");
    await prisma.paymentPlan.create({
      data: { userId: holder.id, cadence: OFFERED_PLAN_CADENCE, term: "TERM_3", installmentAmountCents: 5500, creditsPerInstallment: 8, termMonths: 3, installmentsPaid: 1, nextDueDate: new Date(Date.now() + 60 * 86_400_000), reservedScheduleId: s.id, reservedChunkIndex: 0 },
    });
    const buyer = await person("Late Buyer");
    await expect(createExtraClassPayment(buyer.id, s.id, occurrenceDate.getTime(), 0, "pay@example.test")).rejects.toThrow(/just taken/);
    expect(await bookExtraSessionOccurrence({ studentId: buyer.id, scheduleId: s.id, occurrenceDate, scheduledAt, creditsSpent: 2 })).toBe(false);
  });
});

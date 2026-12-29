import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
vi.mock("@/lib/auth", () => ({ getServerSession: async () => null, getServerAuthSession: async () => null, authOptions: {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/rateLimit", async (orig) => ({ ...await orig<typeof import("@/lib/rateLimit")>(), consumeRateLimit: async () => undefined }));
import { changeSignupEmailAction } from "@/app/(auth)/verify-email/actions";
import { addBillingCycles } from "@/lib/billingCycle";
import { getCurriculumEntitlement } from "@/lib/entitlement";
import { enrollStudent, getEnrollmentContext, getEnrollmentSlot, type EnrollmentInput } from "@/lib/ownerEnrollment";
import { getOrCreateOpenInstallmentPayment } from "@/lib/paymentPlans";
import { applyPlanSetup } from "@/lib/planSetup";
import { day, makeUser, newTag, prisma } from "./helpers";

const tag = newTag("enroll");
const emailFor = (label: string) => `${tag}-${label}@example.com`;
const student = (label: string) => makeUser(tag, "Sami Martin", { email: emailFor(label), emailVerified: new Date() });
let ownerId: string;

beforeAll(async () => {
  ownerId = (await makeUser(tag, "Studio Owner", { role: "ADMIN" })).id;
});

afterAll(async () => {
  if (!ownerId) return;
  // All test accounts, including ones provisioned by enrollment, share a unique email prefix.
  await prisma.auditLog.deleteMany({ where: { actorId: ownerId } });
  await prisma.scholarshipCode.deleteMany({ where: { createdById: ownerId } });
  await prisma.user.deleteMany({ where: { email: { startsWith: `${tag}-` } } });
  await prisma.classSchedule.deleteMany({ where: { label: tag } });
});

async function preview(email: string, startTime: string, term: EnrollmentInput["term"] = "TERM_3"): Promise<EnrollmentInput> {
  const date = new Date(Date.now() + 2 * day).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const dayOfWeek = new Date(`${date}T12:00:00Z`).getUTCDay();
  const schedule = await prisma.classSchedule.create({ data: { dayOfWeek, startTime, durationMin: 45, creditCost: 2, label: tag } });
  const ctx = await getEnrollmentContext(email);
  const slot = ctx.slots.find((s) => s.scheduleId === schedule.id)!;
  const price = ctx.terms.find((t) => t.term === term)!.priceCents;
  return {
    email: ctx.email, name: ctx.account?.name ?? "Alex Martin", accountId: ctx.account?.id ?? null, waitingPlanId: ctx.waitingPlanId,
    term, expectedPriceCents: price, firstBill: "waived", paymentMethod: ctx.paymentMethod, scheduleId: slot.scheduleId, chunkIndex: slot.chunkIndex,
    newTime: null, firstClassDate: slot.dates[0],
  };
}

describe("owner enrollment", () => {
  it("creates an unverified student, waives only the first cycle, and books four classes without accepting terms", async () => {
    const input = await preview(emailFor("new"), "08:00");
    expect(input.accountId).toBeNull();
    expect(input.expectedPriceCents).toBeGreaterThan(0);
    expect(await prisma.user.findUnique({ where: { email: input.email } })).toBeNull();
    const offer = await prisma.planOffer.create({
      data: {
        email: input.email, createdById: ownerId, kind: "SOLO", tokenHash: tag, term: input.term,
        quotedFirstPaymentCents: input.expectedPriceCents, expiresAt: new Date(Date.now() + day),
        details: { kind: "SOLO", self: { scheduleId: input.scheduleId, chunkIndex: 0, firstClassDate: input.firstClassDate } },
      },
    });

    const { createdAccount, userId, planId } = await enrollStudent(ownerId, input);
    expect(createdAccount).toBe(true);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user).toMatchObject({ name: input.name, email: input.email, role: "STUDENT", passwordHash: null, emailVerified: null, classCredits: 8 });
    expect((await getCurriculumEntitlement(userId)).kind).toBe("PAID");
    const plan = await prisma.paymentPlan.findUniqueOrThrow({ where: { id: planId }, include: { creditGrants: true, installmentPayments: true } });
    expect(plan).toMatchObject({ status: "ACTIVE", installmentsPaid: 1, installmentAmountCents: input.expectedPriceCents });
    expect(plan.nextDueDate).toEqual(addBillingCycles(plan.startsAt!, 1));
    expect(plan.creditGrants).toMatchObject([{ userId, creditsGranted: 8, expiresAt: plan.nextDueDate }]);
    expect(plan.installmentPayments).toMatchObject([{ status: "VERIFIED", amountCents: 0, installmentNumber: 1, reviewedById: ownerId }]);
    const classes = await prisma.classBooking.findMany({ where: { reservedByPlanId: planId, status: "SCHEDULED" }, orderBy: { occurrenceDate: "asc" } });
    expect(classes.map((c) => c.occurrenceDate.getTime())).toEqual([0, 1, 2, 3].map((week) => Date.parse(input.firstClassDate) + week * 7 * day));
    expect(await prisma.planOffer.findUnique({ where: { id: offer.id } })).toMatchObject({ status: "CANCELED", acceptedById: null, acceptedAt: null, termsAcceptedAt: null });
    expect(await prisma.auditLog.findFirst({ where: { action: "plan.enroll", targetId: planId } })).toMatchObject({ actorId: ownerId });

    const renewal = await getOrCreateOpenInstallmentPayment(planId, "test", plan.nextDueDate);
    expect(renewal.payment).toMatchObject({ installmentNumber: 2, amountCents: input.expectedPriceCents, status: "AWAITING_TRANSFER" });
  });

  it("can start an unfinished signup but a pre-verification password cannot move its plan to another inbox", async () => {
    const password = "Example-password-3";
    const person = await makeUser(tag, "Sam Example", { email: emailFor("signup"), passwordHash: await bcrypt.hash(password, 4) });
    const input = await preview(person.email, "12:00");
    const saved = await enrollStudent(ownerId, input);
    expect(saved.userId).toBe(person.id);
    expect(await changeSignupEmailAction(person.email, password, emailFor("other"))).toMatchObject({ ok: false });
    expect(await prisma.user.findUnique({ where: { id: person.id } })).toMatchObject({ email: person.email, emailVerified: null, classCredits: 8 });
  });

  it("records money received once and rejects an overlapping monthly plan even after the first plan completes", async () => {
    const person = await student("monthly");
    const input = await preview(person.email, "09:00", "MONTHLY");
    input.firstBill = "received";
    input.paymentMethod = "VENMO";
    const { createdAccount, userId, planId, nextBill } = await enrollStudent(ownerId, input);
    expect({ createdAccount, userId, nextBill }).toEqual({ createdAccount: false, userId: person.id, nextBill: null });
    expect(await prisma.paymentPlan.findUnique({ where: { id: planId } })).toMatchObject({ status: "COMPLETED", installmentsPaid: 1 });
    expect((await getCurriculumEntitlement(userId)).kind).toBe("PAID");
    await expect(enrollStudent(ownerId, input)).rejects.toThrow();
    expect(await prisma.paymentPlan.count({ where: { userId } })).toBe(1);
    expect(await prisma.creditGrant.count({ where: { userId } })).toBe(1);
    expect(await prisma.zellePayment.findMany({ where: { userId } })).toMatchObject([
      { paymentPlanId: planId, amountCents: input.expectedPriceCents, status: "VERIFIED", method: "VENMO", reviewedById: ownerId },
    ]);
  });

  it("reuses the waiting plan and bill, refusing stale or already submitted payments", async () => {
    const person = await student("waiting");
    const input = await preview(person.email, "10:00");
    const { planId } = await applyPlanSetup(ownerId, { ...input, userId: person.id, scholarship: { kind: "keep" } });
    const bill = await prisma.zellePayment.findFirstOrThrow({ where: { paymentPlanId: planId } });
    await expect(enrollStudent(ownerId, input)).rejects.toThrow();
    input.waitingPlanId = (await getEnrollmentContext(person.email)).waitingPlanId;
    expect(input.waitingPlanId).toBe(planId);
    input.firstBill = "received";
    await prisma.zellePayment.update({ where: { id: bill.id }, data: { status: "PENDING_REVIEW", submittedAt: new Date() } });
    await expect(enrollStudent(ownerId, input)).rejects.toThrow();
    expect(await prisma.creditGrant.count({ where: { userId: person.id } })).toBe(0);
    await prisma.zellePayment.update({ where: { id: bill.id }, data: { status: "AWAITING_TRANSFER", submittedAt: null } });
    expect((await enrollStudent(ownerId, input)).planId).toBe(planId);
    expect(await prisma.zellePayment.findMany({ where: { userId: person.id } })).toMatchObject([{ id: bill.id, status: "VERIFIED" }]);
  });

  it("accepts scholarship coverage only when the account qualifies", async () => {
    const person = await student("scholar");
    const input = await preview(person.email, "11:00", "TERM_6");
    input.firstBill = "scholarship";
    await expect(enrollStudent(ownerId, input)).rejects.toThrow();
    await prisma.scholarshipCode.create({
      data: { code: tag, percent: 100, assignedEmail: person.email, claimedById: person.id, claimedAt: new Date(), createdById: ownerId },
    });
    const ctx = await getEnrollmentContext(person.email);
    expect(ctx.terms.find((t) => t.term === "TERM_6")?.priceCents).toBe(0);
    const { planId } = await enrollStudent(ownerId, { ...input, expectedPriceCents: 0 });
    expect(await prisma.paymentPlan.findUnique({ where: { id: planId } })).toMatchObject({ installmentAmountCents: 0, installmentsPaid: 1 });
  });

  it("rejects a stale identity or price and rolls back a new account when another student took the slot", async () => {
    const input = await preview(emailFor("stale"), "03:05");
    await expect(enrollStudent(ownerId, { ...input, expectedPriceCents: input.expectedPriceCents + 1 })).rejects.toThrow();
    expect(await prisma.user.findUnique({ where: { email: input.email } })).toBeNull();
    const person = await student("stale");
    await expect(enrollStudent(ownerId, input)).rejects.toThrow();
    expect(await prisma.paymentPlan.count({ where: { userId: person.id } })).toBe(0);

    const email = emailFor("winner");
    const schedule = await prisma.classSchedule.findUniqueOrThrow({ where: { id: input.scheduleId } });
    const typed = await getEnrollmentSlot(email, { dayOfWeek: schedule.dayOfWeek, startTime: schedule.startTime });
    expect(typed.scheduleId).toBe(input.scheduleId);
    const winner = await enrollStudent(ownerId, { ...input, email, firstBill: "received" });
    expect(winner.createdAccount).toBe(true);
    const loser = emailFor("conflict");
    await expect(enrollStudent(ownerId, { ...input, email: loser })).rejects.toThrow();
    expect(await prisma.user.findUnique({ where: { email: loser } })).toBeNull();
    expect(await prisma.paymentPlan.count({ where: { reservedScheduleId: input.scheduleId } })).toBe(1);
  });

  it("grants the first cycle only once when two requests race", async () => {
    const input = await preview(emailFor("race"), "14:00");
    const results = await Promise.allSettled([enrollStudent(ownerId, input), enrollStudent(ownerId, input)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: input.email } });
    expect(user.classCredits).toBe(8);
    expect(await prisma.paymentPlan.count({ where: { userId: user.id } })).toBe(1);
    expect(await prisma.zellePayment.count({ where: { userId: user.id } })).toBe(1);
  });

  it("can create a weekly time for a student with no prior account", async () => {
    const input = await preview(emailFor("typed"), "15:00");
    const time = { dayOfWeek: new Date(input.firstClassDate).getUTCDay(), startTime: "18:10" };
    const slot = await getEnrollmentSlot(input.email, time);
    expect(slot.newTime).toEqual(time);
    const { planId } = await enrollStudent(ownerId, {
      ...input, scheduleId: slot.scheduleId, chunkIndex: slot.chunkIndex, firstClassDate: slot.dates[0], newTime: slot.newTime,
    });
    const plan = await prisma.paymentPlan.findUniqueOrThrow({ where: { id: planId } });
    const where = { id: plan.reservedScheduleId! };
    await prisma.classSchedule.update({ where, data: { label: tag } });
    expect(await prisma.classSchedule.findUnique({ where })).toMatchObject(time);
    expect(await prisma.classBooking.count({ where: { reservedByPlanId: planId, scheduleId: where.id } })).toBe(4);
  });

  it("rolls back the bill, grant and earlier bookings if the fourth class conflicts", async () => {
    const person = await student("last");
    const input = await preview(person.email, "16:00");
    const last = new Date(Date.parse(input.firstClassDate) + 21 * day);
    const other = await prisma.classSchedule.create({ data: { dayOfWeek: last.getUTCDay(), startTime: "20:00", durationMin: 45, creditCost: 2, label: tag } });
    await prisma.classBooking.create({
      data: { studentId: person.id, scheduleId: other.id, occurrenceDate: last, scheduledAt: new Date(last.getTime() + day), creditsSpent: 2 },
    });
    await expect(enrollStudent(ownerId, input)).rejects.toThrow(/Could not book/);
    const where = { userId: person.id };
    expect(await prisma.paymentPlan.count({ where })).toBe(0);
    expect(await prisma.zellePayment.count({ where })).toBe(0);
    expect(await prisma.creditGrant.count({ where })).toBe(0);
    expect(await prisma.user.findUnique({ where: { id: person.id } })).toMatchObject({ classCredits: 0 });
    expect(await prisma.classBooking.count({ where: { studentId: person.id } })).toBe(1);
  });

  it("rechecks bans, payment locks, parent control and group membership after preview", async () => {
    const person = await student("blocked");
    const parent = await student("parent");
    const input = await preview(person.email, "13:00");
    const where = { id: person.id };
    await prisma.user.update({ where, data: { bannedAt: new Date() } });
    await expect(enrollStudent(ownerId, input)).rejects.toThrow();
    await prisma.user.update({ where, data: { bannedAt: null, paymentLockedAt: new Date() } });
    await expect(enrollStudent(ownerId, input)).rejects.toThrow();
    await prisma.user.update({ where, data: { paymentLockedAt: null } });
    const link = await prisma.parentLink.create({ data: { parentId: parent.id, childId: person.id, status: "ACCEPTED" } });
    await expect(enrollStudent(ownerId, input)).rejects.toThrow();
    await prisma.parentLink.delete({ where: { id: link.id } });
    const { planId } = await applyPlanSetup(ownerId, { ...input, userId: person.id, scholarship: { kind: "keep" } });
    await prisma.paymentPlan.update({ where: { id: planId }, data: { familyGroup: { create: { payerId: parent.id } } } });
    await expect(enrollStudent(ownerId, { ...input, waitingPlanId: planId })).rejects.toThrow();
    expect(await prisma.creditGrant.count({ where: { userId: person.id } })).toBe(0);
  });
});

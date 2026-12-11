import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerSession: async () => null, getServerAuthSession: async () => null, authOptions: {} }));
vi.mock("@/lib/paymentReceipt", () => ({ sendPaymentReceipt: async () => undefined }));
import { canonicalEmail } from "@/lib/canonicalEmail";
import { cancelPaymentPlan, changePlanBillDate, getOrCreateOpenInstallmentPayment } from "@/lib/paymentPlans";
import { refundZellePayment, undoRefundZellePayment } from "@/lib/payments";
import { getMeStatus } from "@/lib/meStatus";
import { editRecordedPayment } from "@/lib/adminPaymentTools";
import { newTag, prisma } from "./helpers";

// Money fixes of 2026-12-11: M1, M2, M3, M4, M7, M8, M10.
const tag = newTag("mfx");
const DAY = 86_400_000;
const emails: string[] = [];
const groupIds: string[] = [];

async function account(label: string, role: "STUDENT" | "ADMIN" = "STUDENT", classCredits = 0) {
  const email = `${tag}-${label}-${emails.length}@example.test`;
  emails.push(email);
  return prisma.user.create({ data: { email, name: `${label} Tester${emails.length}`, passwordHash: "x", emailCanonical: canonicalEmail(email), role, classCredits } });
}
async function plan(userId: string, opts: { groupId?: string | null; paid?: number; nextDue?: Date; amount?: number } = {}) {
  return prisma.paymentPlan.create({
    data: {
      userId,
      cadence: "MIN_60_WEEKLY",
      term: "TERM_6",
      installmentAmountCents: opts.amount ?? 15000,
      creditsPerInstallment: 8,
      termMonths: 6,
      installmentsPaid: opts.paid ?? 1,
      nextDueDate: opts.nextDue ?? new Date(Date.now() + DAY),
      familyGroupId: opts.groupId ?? null,
    },
  });
}
async function group(amounts: number[]) {
  const people: Awaited<ReturnType<typeof account>>[] = [];
  for (let i = 0; i < amounts.length; i++) people.push(await account(i === 0 ? "payer" : `member${i}`));
  const g = await prisma.familyPlanGroup.create({ data: { payerId: people[0].id, kind: "FAMILY" } });
  groupIds.push(g.id);
  const plans: Awaited<ReturnType<typeof plan>>[] = [];
  for (const [i, p] of people.entries()) plans.push(await plan(p.id, { groupId: g.id, amount: amounts[i] }));
  return { people, plans, groupId: g.id };
}
const actor = (u: { id: string; email: string }) => ({ id: u.id, email: u.email });

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.creditAdjustment.deleteMany({ where: { userId: { in: ids } } }).catch(() => undefined);
  await prisma.creditGrant.deleteMany({ where: { userId: { in: ids } } });
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.mailMessage.deleteMany({ where: { userId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await prisma.zellePayment.updateMany({ where: { userId: { in: ids } }, data: { bundleId: null } });
  await prisma.zellePayment.deleteMany({ where: { userId: { in: ids } } });
  await prisma.paymentPlan.deleteMany({ where: { userId: { in: ids } } });
  await prisma.familyPlanGroup.deleteMany({ where: { id: { in: groupIds } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

describe("Undo refund (M1, M2)", () => {
  it("returns no credits when the refund took none", async () => {
    const admin = await account("admin", "ADMIN");
    const student = await account("student", "STUDENT", 16);
    const p = await prisma.zellePayment.create({ data: { userId: student.id, purpose: "CLASS_CREDITS", lessonQuantity: 8, amountCents: 22000, zelleHandle: "t", status: "VERIFIED", reviewedAt: new Date() } });
    await refundZellePayment(p.id, actor(admin), { note: "duplicate", removeCredits: false, cancelPlan: false });
    await undoRefundZellePayment(p.id, actor(admin), { restoreCredits: true, reactivatePlan: false });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: student.id } })).classCredits).toBe(16);
  });

  it("returns only what the refund really took, with the same end date", async () => {
    const admin = await account("admin", "ADMIN");
    // 3 credits in all: the refund of an 8-credit payment can take only those 3.
    const student = await account("student", "STUDENT", 3);
    const pl = await plan(student.id);
    const ends = new Date(Date.now() + 20 * DAY);
    await prisma.creditGrant.create({ data: { userId: student.id, source: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: pl.id, creditsGranted: 8, creditsRemaining: 3, expiresAt: ends } });
    const p = await prisma.zellePayment.create({
      data: { userId: student.id, purpose: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: pl.id, installmentNumber: 1, lessonQuantity: 8, amountCents: 15000, zelleHandle: "t", status: "VERIFIED", reviewedAt: new Date() },
    });
    await refundZellePayment(p.id, actor(admin), { note: "mistake", removeCredits: true, cancelPlan: false });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: student.id } })).classCredits).toBe(0);
    await undoRefundZellePayment(p.id, actor(admin), { restoreCredits: true, reactivatePlan: false });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: student.id } })).classCredits).toBe(3);
    const restored = await prisma.creditGrant.findFirstOrThrow({ where: { userId: student.id, creditsGranted: 3 }, orderBy: { createdAt: "desc" } });
    expect(restored.expiresAt?.getTime()).toBe(ends.getTime());
  });

  it("brings a plan back with a next bill that is not already past", async () => {
    const admin = await account("admin", "ADMIN");
    const student = await account("student", "STUDENT", 0);
    const pl = await plan(student.id, { nextDue: new Date(Date.now() - 30 * DAY) });
    const p = await prisma.zellePayment.create({
      data: { userId: student.id, purpose: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: pl.id, installmentNumber: 1, lessonQuantity: 8, amountCents: 15000, zelleHandle: "t", status: "VERIFIED", reviewedAt: new Date() },
    });
    await refundZellePayment(p.id, actor(admin), { note: "mistake", removeCredits: false, cancelPlan: true });
    expect((await prisma.paymentPlan.findUniqueOrThrow({ where: { id: pl.id } })).status).toBe("CANCELED");
    const before = Date.now();
    await undoRefundZellePayment(p.id, actor(admin), { restoreCredits: false, reactivatePlan: true });
    const after = await prisma.paymentPlan.findUniqueOrThrow({ where: { id: pl.id } });
    expect(after.status).toBe("ACTIVE");
    expect(after.nextDueDate.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });
});

describe("a group's combined bill under review (M3, M4, M10)", () => {
  it("the payer's bill bar names the whole bill, and goes away once the combined bill is sent", async () => {
    const g = await group([15000, 12000]);
    const { payment: bundle } = await getOrCreateOpenInstallmentPayment(g.plans[0].id, "pay@example.test");
    expect(bundle?.purpose).toBe("FAMILY_PLAN_INSTALLMENT");
    expect((await getMeStatus(g.people[0].id)).billDue?.amountCents).toBe(27000);
    await prisma.zellePayment.update({ where: { id: bundle!.id }, data: { status: "PENDING_REVIEW", submittedAt: new Date() } });
    expect((await getMeStatus(g.people[0].id)).billDue).toBeNull();
  });

  it("moving a member's bill date is refused while the combined bill is in review, and canceling keeps their part", async () => {
    const admin = await account("admin", "ADMIN");
    const g = await group([15000, 15000]);
    const { payment: bundle } = await getOrCreateOpenInstallmentPayment(g.plans[0].id, "pay@example.test");
    await prisma.zellePayment.update({ where: { id: bundle!.id }, data: { status: "PENDING_REVIEW", submittedAt: new Date() } });
    const day = new Date(Date.now() + 10 * DAY).toISOString().slice(0, 10);
    await expect(changePlanBillDate(g.plans[1].id, admin.id, day)).rejects.toThrow(/being reviewed/);
    await cancelPaymentPlan(g.plans[1].id, admin.id, "Leaving");
    const memberBill = await prisma.zellePayment.findFirstOrThrow({ where: { paymentPlanId: g.plans[1].id, purpose: "PAYMENT_PLAN_INSTALLMENT" } });
    expect([memberBill.status, memberBill.bundleId]).toEqual(["AWAITING_TRANSFER", bundle!.id]);
  });

  it("canceling a member while the combined bill is unpaid rebuilds it at once", async () => {
    const admin = await account("admin", "ADMIN");
    const g = await group([15000, 15000, 15000]);
    const { payment: bundle } = await getOrCreateOpenInstallmentPayment(g.plans[0].id, "pay@example.test");
    expect(bundle?.amountCents).toBe(45000);
    await cancelPaymentPlan(g.plans[2].id, admin.id, "Leaving");
    expect((await prisma.zellePayment.findUniqueOrThrow({ where: { id: bundle!.id } })).amountCents).toBe(30000);
  });
});

describe("refunding and fixing a combined bill (M7, M8)", () => {
  async function paidBundle(amounts: number[]) {
    const admin = await account("admin", "ADMIN");
    const g = await group(amounts);
    const bundle = await prisma.zellePayment.create({ data: { userId: g.people[0].id, purpose: "FAMILY_PLAN_INSTALLMENT", familyGroupId: g.groupId, amountCents: amounts.reduce((a, b) => a + b, 0), zelleHandle: "t", status: "VERIFIED", reviewedAt: new Date() } });
    for (const [i, p] of g.plans.entries()) {
      await prisma.zellePayment.create({ data: { userId: g.people[i].id, purpose: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: p.id, installmentNumber: 2, amountCents: amounts[i], zelleHandle: "t", status: "VERIFIED", reviewedAt: new Date(), bundleId: bundle.id } });
    }
    return { admin, g, bundle };
  }

  it("tells the payer once, never each member", async () => {
    const { admin, g, bundle } = await paidBundle([15000, 15000]);
    await refundZellePayment(bundle.id, actor(admin), { note: "sent twice", removeCredits: false, cancelPlan: false });
    const told = await prisma.mailMessage.findMany({ where: { userId: { in: g.people.map((p) => p.id) }, title: "Payment refunded" }, select: { userId: true } });
    expect(told.map((t) => t.userId)).toEqual([g.people[0].id]);
  });

  it("a fixed amount on the combined bill is shared out over its members, so revenue moves too", async () => {
    const { admin, bundle } = await paidBundle([15000, 15000]);
    await editRecordedPayment(admin.id, bundle.id, { amountCents: 20000, paidOn: new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date()) });
    const members = await prisma.zellePayment.findMany({ where: { bundleId: bundle.id }, select: { amountCents: true } });
    expect(members.map((m) => m.amountCents).sort()).toEqual([10000, 10000]);
  });
});

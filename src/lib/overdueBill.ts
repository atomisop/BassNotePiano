import { prisma } from "@/lib/prisma";
import { planBillTarget } from "@/lib/planBillPayer";
import type { OverdueBill } from "@/lib/overdueBillRules";

/**
 * The person's overdue plan bill, or null (T7). The same rule as the Follow up list and its Remind (`followUpReminders.ts`): a running
 * plan, a real price, past its bill date. The amount is the bill actually open (a group's combined bill when the member's is held in
 * one), else the plan's price.
 */
export async function getOverdueBill(userId: string, now = new Date()): Promise<OverdueBill | null> {
  const plan = await prisma.paymentPlan.findFirst({
    where: { userId, status: "ACTIVE", nextDueDate: { lt: now }, installmentAmountCents: { gt: 0 } },
    orderBy: { nextDueDate: "asc" },
    select: { id: true, nextDueDate: true, installmentAmountCents: true },
  });
  if (!plan) return null;
  const target = await planBillTarget(plan.id);
  const bill = target.bill ? await prisma.zellePayment.findUnique({ where: { id: target.bill.id }, select: { status: true, bundleId: true } }) : null;
  return {
    since: plan.nextDueDate.toISOString(),
    amountCents: target.bill?.amountCents ?? plan.installmentAmountCents,
    markableBillId: target.bill && bill?.status === "AWAITING_TRANSFER" && !bill.bundleId ? target.bill.id : null,
    sentIn: bill?.status === "PENDING_REVIEW",
    payerName: target.paysForSomeoneElse ? (target.payer.name ?? target.payer.email) : null,
  };
}

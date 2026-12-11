// Manual admin corrections to a student's classCredits balance, separate
// from the normal purchase flow (payments.ts's approveZellePayment) and the
// normal spend/refund flow (classSchedule.ts's booking/cancellation). This
// is for one-off grants and corrections: "customer paid outside Zelle",
// "refund for a scheduling mistake", "goodwill credit", etc. Every change
// is written to CreditAdjustment so the balance is always explainable.

import { creditsLabelFromStored } from "@/lib/classCreditPricing";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";
import { runAfterResponse } from "@/lib/afterResponse";
import { recordCreditGrant, drawDownCredits, type GrantCreditsOptions } from "@/lib/creditLedger";

export class CreditAdjustmentError extends Error {}

export interface CreditUserSearchRow {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  classCredits: number;
}

/** Same name-or-email search as messages.ts's searchUsersForMessaging, plus the current balance the admin needs to see before adjusting it. */
export async function searchUsersForCredits(query: string): Promise<CreditUserSearchRow[]> {
  const trimmed = query.trim();
  const users = await prisma.user.findMany({
    where: trimmed
      ? { OR: [{ email: { contains: trimmed, mode: "insensitive" } }, { name: { contains: trimmed, mode: "insensitive" } }] }
      : undefined,
    select: { id: true, name: true, email: true, image: true, classCredits: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return users;
}

export interface CreditAdjustmentRow {
  id: string;
  amount: number;
  reasonNote: string;
  createdAt: Date;
  user: { id: string; name: string | null; email: string };
  adjustedBy: { id: string; name: string | null; email: string };
}

const historySelect = {
  id: true,
  amount: true,
  reasonNote: true,
  createdAt: true,
  user: { select: { id: true, name: true, email: true } },
  adjustedBy: { select: { id: true, name: true, email: true } },
} as const;

/** Most-recent-first history for one student. */
export async function getUserCreditHistory(userId: string, limit = 25): Promise<CreditAdjustmentRow[]> {
  return prisma.creditAdjustment.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: historySelect,
  });
}

/** Most-recent-first across every student, the global "recent grants" view. */
export async function getRecentCreditAdjustments(limit = 25): Promise<CreditAdjustmentRow[]> {
  return prisma.creditAdjustment.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: historySelect,
  });
}

/**
 * Grants (amount > 0) or deducts (amount < 0) class credits, atomically:
 * balance update + audit row happen in one transaction, and a deduction
 * that would take the balance below 0 is rejected outright rather than
 * silently clamped, clamping would hide a reason-mismatched amount (e.g.
 * meaning to deduct 2 but typing 20) instead of surfacing it to the admin.
 */
export async function adjustUserCredits(
  adminId: string,
  userId: string,
  amount: number,
  reasonNote: string,
  /** respectHeld: a hand-made deduction may not eat credits that booked classes are holding (the admin credit screen sets it). */
  options: { respectHeld?: boolean; /** How the credits added are recorded in the ledger (default: an admin adjustment that never expires). */ grant?: GrantCreditsOptions } = {},
): Promise<{ balance: number }> {
  if (!Number.isInteger(amount) || amount === 0) {
    throw new CreditAdjustmentError("Amount must be a non-zero whole number.");
  }
  const note = reasonNote.trim();
  if (!note) {
    throw new CreditAdjustmentError("A reason is required.");
  }

  const { balance } = await prisma.$transaction(async (tx) => {
    // Lock the row first: a concurrent attendance charge, payment grant or expiry changes the same balance, and an absolute write
    // computed from an earlier read would overwrite it.
    await tx.$executeRaw`SELECT 1 FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { classCredits: true } });
    const newBalance = user.classCredits + amount;
    // Credits held by classes still booked are spoken for (marking the class later takes them), so a deduction may not eat into them.
    const held = amount < 0 && options.respectHeld ? ((await tx.classBooking.aggregate({ where: { studentId: userId, status: "SCHEDULED" }, _sum: { creditsSpent: true } }))._sum.creditsSpent ?? 0) : 0;
    if (held > 0 && newBalance >= 0 && newBalance < held) {
      throw new CreditAdjustmentError(
        `That would take credits that booked classes are holding (balance ${creditsLabelFromStored(user.classCredits)}, ${creditsLabelFromStored(held)} held by booked classes). Cancel or move a class first.`,
      );
    }
    if (newBalance < 0) {
      throw new CreditAdjustmentError(
        `That would take the balance below 0 (currently ${creditsLabelFromStored(user.classCredits)}, change is ${amount > 0 ? "+" : "-"}${creditsLabelFromStored(Math.abs(amount))}).`,
      );
    }

    const updated = await tx.user.update({ where: { id: userId }, data: { classCredits: newBalance }, select: { classCredits: true } });
    await tx.creditAdjustment.create({ data: { userId, adjustedById: adminId, amount, reasonNote: note } });

    return { balance: updated.classCredits };
  });

  // Best-effort ledger bookkeeping, outside the transaction on purpose (see
  // creditLedger.ts's file header), the real, correctness-critical balance
  // change already committed above unchanged. A grant records a
  // non-expiring CreditGrant (an admin adjustment is never the expiring
  // kind); a deduction draws down existing grants the same way a real spend
  // would.
  if (amount > 0) {
    await recordCreditGrant(userId, amount, options.grant ?? { source: "ADMIN_ADJUSTMENT", expiresAt: null });
  } else {
    await drawDownCredits(userId, Math.abs(amount));
  }

  const magnitude = Math.abs(amount);
  // The balance is recorded above; telling the person follows the response (T2), so the owner's screen answers at once.
  await runAfterResponse(`credit notice ${userId}`, () => createNotification({
    userId,
    type: "CREDIT_ADJUSTED",
    title: amount > 0 ? `${creditsLabelFromStored(magnitude)} added` : `${creditsLabelFromStored(magnitude)} removed`,
    body: `${note}. New balance: ${creditsLabelFromStored(balance)}.`,
    emailCategory: "payments",
  }));

  return { balance };
}

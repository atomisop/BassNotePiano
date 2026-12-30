"use server";

import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { describePaymentPlan } from "@/lib/classCreditPricing";
import { creditSplitLabel } from "@/lib/creditSplit";
import { heldCreditsByUser } from "@/lib/creditHeld";
import { getOverdueBill } from "@/lib/overdueBill";
import { overdueLabel, type OverdueBill } from "@/lib/overdueBillRules";
import { isOwnerEmail } from "@/lib/adminNotifications";

export interface PersonPeek {
  id: string;
  name: string | null;
  email: string;
  banned: boolean;
  facts: { label: string; value: string; warn?: boolean }[];
  /** The overdue plan bill, named one way everywhere (T7), with Remind and Mark paid. */
  overdue: OverdueBill | null;
  /** Mark paid is the owner's. */
  canMarkPaid: boolean;
  /** Their next class, so it can be moved or called out from the sheet. */
  nextClass: { bookingId: string; scheduledAt: string } | null;
}

const when = (d: Date) => d.toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET";

/** The short summary in the side panel of Accounts. Admin only; the check here is the real boundary. */
export async function personPeekAction(userId: string): Promise<PersonPeek | null> {
  const session = await getServerAuthSession();
  if (!session?.user || session.user.role !== "ADMIN") return null;
  if (typeof userId !== "string" || userId.length > 64) return null;
  const [user, plan, next, held, overdue] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, bannedAt: true, classCredits: true, currentStreak: true, discordId: true, lastActivityDate: true } }),
    prisma.paymentPlan.findFirst({ where: { userId, status: "ACTIVE" }, orderBy: { createdAt: "desc" }, select: { cadence: true, term: true, nextDueDate: true } }),
    prisma.classBooking.findFirst({ where: { studentId: userId, status: "SCHEDULED", scheduledAt: { gt: new Date() } }, orderBy: { scheduledAt: "asc" }, select: { id: true, scheduledAt: true } }),
    heldCreditsByUser([userId]),
    getOverdueBill(userId),
  ]);
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    banned: Boolean(user.bannedAt),
    facts: [
      { label: "Plan", value: plan ? describePaymentPlan(plan.cadence, plan.term) : "None" },
      overdue
        ? { label: "Bill", value: overdueLabel(overdue), warn: true }
        : { label: "Next bill", value: plan ? when(plan.nextDueDate).replace(/, \d+:\d+ [AP]M$/, "") : "None" },
      // Free and booked, the same split as the student page and Today (T3).
      { label: "Credits", value: creditSplitLabel(user.classCredits, held.get(userId) ?? 0) },
      { label: "Next class", value: next ? when(next.scheduledAt) : "None booked" },
      { label: "Discord", value: user.discordId ? "Linked" : "Not linked", warn: !user.discordId },
      { label: "Streak", value: `${user.currentStreak} days` },
      { label: "Last active", value: user.lastActivityDate ? when(user.lastActivityDate) : "Not seen yet" },
    ],
    overdue,
    canMarkPaid: isOwnerEmail(session.user.email),
    nextClass: next ? { bookingId: next.id, scheduledAt: next.scheduledAt.toISOString() } : null,
  };
}

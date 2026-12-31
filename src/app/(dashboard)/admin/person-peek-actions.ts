"use server";

import { isIndefinitePause, isPausedNow } from "@/lib/planPause";
import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { describePaymentPlan } from "@/lib/classCreditPricing";
import { creditSplitLabel } from "@/lib/creditSplit";
import { heldCreditsByUser } from "@/lib/creditHeld";
import { getOverdueBill } from "@/lib/overdueBill";
import { overdueLabel, type OverdueBill } from "@/lib/overdueBillRules";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { CALLED_OUT_REASON } from "@/lib/callOuts";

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
  /** Their running plan, so its weekly time can be moved and it can be paused or resumed from the sheet. */
  plan: { id: string; paused: boolean; until: string | null } | null;
  /** No plan yet (or one still waiting for its first payment): the owner can enroll them from the sheet. */
  canEnroll: boolean;
  /** Their classes so far: taken, missed without notice, and call-outs in the last 60 days. */
  /** The people they are linked to as parent or kid, so the sheet can jump between a family. */
  family: { id: string; name: string; relation: "Parent" | "Kid" }[];
  history: { taken: number; noShows: number; calledOut60: number; since: string | null; inARow: number };
}

const when = (d: Date) => d.toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET";

/** The short summary in the side panel of Accounts. Admin only; the check here is the real boundary. */
export async function personPeekAction(userId: string): Promise<PersonPeek | null> {
  const session = await getServerAuthSession();
  if (!session?.user || session.user.role !== "ADMIN") return null;
  if (typeof userId !== "string" || userId.length > 64) return null;
  const [user, plan, next, held, overdue, taken, noShows, calledOut60, firstClass, lastMarked, links] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, bannedAt: true, classCredits: true, currentStreak: true, discordId: true, lastActivityDate: true } }),
    prisma.paymentPlan.findFirst({ where: { userId, status: "ACTIVE" }, orderBy: { createdAt: "desc" }, select: { id: true, cadence: true, term: true, nextDueDate: true, pausedAt: true, pauseUntil: true, familyGroupId: true, installmentsPaid: true } }),
    prisma.classBooking.findFirst({ where: { studentId: userId, status: "SCHEDULED", scheduledAt: { gt: new Date() } }, orderBy: { scheduledAt: "asc" }, select: { id: true, scheduledAt: true } }),
    heldCreditsByUser([userId]),
    getOverdueBill(userId),
    prisma.classBooking.count({ where: { studentId: userId, attendance: "PRESENT" } }),
    prisma.classBooking.count({ where: { studentId: userId, attendance: "NO_SHOW" } }),
    prisma.classBooking.count({ where: { studentId: userId, status: "CANCELED", canceledReason: { startsWith: CALLED_OUT_REASON }, scheduledAt: { gte: new Date(Date.now() - 60 * 86_400_000) } } }),
    prisma.classBooking.findFirst({ where: { studentId: userId, attendance: "PRESENT" }, orderBy: { scheduledAt: "asc" }, select: { scheduledAt: true } }),
    // The newest marked classes, to count how many they have come to in a row.
    prisma.classBooking.findMany({ where: { studentId: userId, attendance: { not: null } }, orderBy: { scheduledAt: "desc" }, take: 60, select: { attendance: true } }),
    prisma.parentLink.findMany({
      where: { status: "ACCEPTED", OR: [{ parentId: userId }, { childId: userId }] },
      select: { parentId: true, parent: { select: { id: true, name: true, email: true } }, child: { select: { id: true, name: true, email: true } } },
    }),
  ]);
  const firstMiss = lastMarked.findIndex((b) => b.attendance !== "PRESENT");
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
    plan: plan ? { id: plan.id, paused: isPausedNow(plan, new Date()), until: plan.pauseUntil && !isIndefinitePause(plan) ? plan.pauseUntil.toISOString() : null } : null,
    canEnroll: isOwnerEmail(session.user.email) && (!plan || (!plan.familyGroupId && plan.installmentsPaid === 0)),
    nextClass: next ? { bookingId: next.id, scheduledAt: next.scheduledAt.toISOString() } : null,
    family: links
      .map((l) => (l.parentId === userId ? { id: l.child.id, name: (l.child.name ?? "Kid").split(" ")[0], relation: "Kid" as const } : { id: l.parent.id, name: (l.parent.name ?? l.parent.email).split(" ")[0], relation: "Parent" as const }))
      .sort((a, b) => a.relation.localeCompare(b.relation) || a.name.localeCompare(b.name)),
    history: {
      taken,
      noShows,
      calledOut60,
      inARow: firstMiss === -1 ? lastMarked.length : firstMiss,
      since: firstClass ? firstClass.scheduledAt.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", year: "numeric" }) : null,
    },
  };
}

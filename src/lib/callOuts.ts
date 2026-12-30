import { prisma } from "@/lib/prisma";
import { CREDITS_PER_CLASS } from "@/lib/classCreditPricing";
import { createNotification } from "@/lib/notifications";
import { claimNoticeMarker } from "@/lib/studentNotices";

/**
 * Call-outs: a student tells the teacher they cannot make a class. The teacher cancels it as "They called out" (Cancel on any class
 * row); the credit is kept as a makeup that does not expire, exactly like a class the studio cancels (studioMakeup.ts). From there
 * nothing has to be remembered by hand: the person is listed under Follow up ("Makeup to book") until a class is booked, and is
 * reminded by the daily job. How often someone calls out is counted and shown beside their name.
 */

/** What a called-out class's canceledReason starts with ("Called out" or "Called out: <the reason typed>"). */
export const CALLED_OUT_REASON = "Called out";
/** Call-outs are counted over this many days. */
export const CALL_OUT_WINDOW_DAYS = 60;
/** The daily job reminds someone with a makeup to book this many days after the class they missed, once each. */
export const MAKEUP_NUDGE_DAYS = [3, 10] as const;

const DAY = 86_400_000;

export function calledOutReason(note?: string | null): string {
  const trimmed = note?.trim();
  return trimmed ? `${CALLED_OUT_REASON}: ${trimmed}` : CALLED_OUT_REASON;
}

export function isCalledOut(canceledReason: string | null | undefined): boolean {
  return typeof canceledReason === "string" && canceledReason.startsWith(CALLED_OUT_REASON);
}

export interface MakeupPerson {
  id: string;
  name: string | null;
  email: string;
  /** Makeup classes their kept credits pay for. */
  makeups: number;
  /** Times they called out in the last CALL_OUT_WINDOW_DAYS. */
  callOuts: number;
}

/** Everyone who has a makeup class to book (kept makeup credits, no class coming up), most makeups first. */
export async function listMakeupPeople(now = new Date()): Promise<MakeupPerson[]> {
  const grants = await prisma.creditGrant.groupBy({
    by: ["userId"],
    where: { source: "STUDIO_MAKEUP", expiredAt: null, creditsRemaining: { gt: 0 } },
    _sum: { creditsRemaining: true },
  });
  const owed = new Map(grants.map((g) => [g.userId, Math.floor((g._sum.creditsRemaining ?? 0) / CREDITS_PER_CLASS)] as const).filter(([, n]) => n > 0));
  if (owed.size === 0) return [];
  const users = await prisma.user.findMany({
    where: { id: { in: [...owed.keys()] }, role: "STUDENT", bannedAt: null, classBookings: { none: { status: "SCHEDULED", scheduledAt: { gt: now } } } },
    select: { id: true, name: true, email: true },
  });
  const calls = await prisma.classBooking.groupBy({
    by: ["studentId"],
    where: { studentId: { in: users.map((u) => u.id) }, status: "CANCELED", canceledReason: { startsWith: CALLED_OUT_REASON }, scheduledAt: { gt: new Date(now.getTime() - CALL_OUT_WINDOW_DAYS * DAY) } },
    _count: { _all: true },
  });
  const callOuts = new Map(calls.map((c) => [c.studentId, c._count._all]));
  return users
    .map((u) => ({ ...u, makeups: owed.get(u.id) ?? 0, callOuts: callOuts.get(u.id) ?? 0 }))
    .sort((a, b) => b.makeups - a.makeups);
}

/** "1 makeup class" or "2 makeup classes · called out 3 times in 60 days". */
export function makeupNote(p: Pick<MakeupPerson, "makeups" | "callOuts">): string {
  const owed = `${p.makeups} makeup ${p.makeups === 1 ? "class" : "classes"}`;
  return p.callOuts > 1 ? `${owed} · called out ${p.callOuts} times in ${CALL_OUT_WINDOW_DAYS} days` : owed;
}

export async function sendMakeupReminder(userId: string): Promise<void> {
  await createNotification({
    userId,
    type: "CLASS_REMINDER",
    title: "You have a makeup class to book",
    body: "The class you missed is still yours: its credit does not expire. Pick a time that works and it is set.",
    emailCategory: "classes",
    cta: { label: "Book a makeup", path: "/lessons" },
  });
}

/**
 * The daily job's part: everyone with a makeup still to book is reminded MAKEUP_NUDGE_DAYS after the class they missed, once per
 * step and per missed class. Booking a class (or using the credit) takes them off the list, so the reminders stop by themselves.
 */
export async function sendMakeupNudges(now = new Date()): Promise<number> {
  const people = await listMakeupPeople(now);
  let sent = 0;
  for (const p of people) {
    // The class this makeup is for: the latest one canceled for them by the studio or as a call-out (never a week they skipped themselves).
    const missed = await prisma.classBooking.findFirst({
      where: { studentId: p.id, status: "CANCELED", canceledReason: { not: null, notIn: ["SKIPPED_BY_STUDENT", "Plan paused", "Account banned"] }, scheduledAt: { gt: new Date(now.getTime() - 45 * DAY), lt: now } },
      orderBy: { scheduledAt: "desc" },
      select: { id: true, scheduledAt: true },
    });
    if (!missed) continue;
    const days = (now.getTime() - missed.scheduledAt.getTime()) / DAY;
    // The latest step that is due, only: someone first seen on day 12 gets one reminder, not two at once.
    const step = [...MAKEUP_NUDGE_DAYS].reverse().find((d) => days >= d);
    if (step === undefined) continue;
    if (!(await claimNoticeMarker(`makeup-nudge:${missed.id}:${step}`))) continue;
    await sendMakeupReminder(p.id).catch((err) => console.error("Makeup reminder failed (non-blocking):", err));
    sent++;
  }
  return sent;
}

/** How many classes on this Eastern day were canceled as call-outs (for the day's one-line summary on Today). */
export async function countCallOutsOn(from: Date, to: Date): Promise<number> {
  return prisma.classBooking.count({ where: { status: "CANCELED", canceledReason: { startsWith: CALLED_OUT_REASON }, scheduledAt: { gte: from, lt: to } } });
}

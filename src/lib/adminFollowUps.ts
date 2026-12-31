import { prisma } from "@/lib/prisma";
import { CREDITS_PER_CLASS, creditsLabelFromStored } from "@/lib/classCreditPricing";
import { heldCreditsByUser } from "@/lib/creditHeld";
import { listMakeupPeople, makeupNote } from "@/lib/callOuts";

/**
 * People to follow up with, for People > Accounts, the Overview's "Needs you" and the morning email. Plain queries on purpose (the
 * daily job runs outside Next). Each list names the first few people, carries the rest for the screen to open in place, and says how
 * many in all.
 */
export interface FollowUpPerson {
  id: string;
  name: string;
  /** Someone else pays this person's bill (a group or parent plan): a reminder about the bill goes to them. */
  payer?: { id: string; name: string };
  /** One short fact shown under the name ("3 credits free"). */
  note?: string;
}

export interface FollowUp {
  key: string;
  title: string;
  hint: string;
  total: number;
  /** The first few, each linking to their page. */
  people: FollowUpPerson[];
  /** The rest (up to a cap), so "and N more" opens in place instead of sending the owner to another page. */
  more: FollowUpPerson[];
  href: string;
}

/** The reasons to follow up on, each naming its people. */
export type FollowUpPeopleKind = "overdue" | "atRisk" | "trial" | "makeup" | "credits" | "unbooked" | "outOfCredits" | "quiet" | "missing" | "stuck" | "discord" | "noSchedule";

/** The Accounts list filters that show exactly one follow-up reason's people (`/admin/users?filter=...`). */
export const ACCOUNT_FOLLOW_UP_FILTERS = ["trial", "credits", "discord"] as const;
export type AccountFollowUpFilter = (typeof ACCOUNT_FOLLOW_UP_FILTERS)[number];

const DAY = 86_400_000;
/** "Out of credits" is for people who took a class this recently: someone who left months ago is not a follow-up. */
const RECENT_CLASS_DAYS = 45;
/** "Went quiet" stops here: someone whose last class is older than this has left, and is not a follow-up. */
const QUIET_MAX_DAYS = 180;
const SHOWN = 5;
const MORE_CAP = 200;

const label = (u: { name: string | null; email: string }) => u.name ?? u.email;
const person = (u: { id: string; name: string | null; email: string }): FollowUpPerson => ({ id: u.id, name: label(u) });
const unique = <T extends { id: string }>(rows: T[]) => [...new Map(rows.map((r) => [r.id, r])).values()];

/** Everyone a reason applies to right now, most urgent first. The same rules `stillApplies` in followUpReminders.ts checks one person at a time. */
export async function getFollowUpPeople(kind: FollowUpPeopleKind, now = new Date()): Promise<FollowUpPerson[]> {
  const t = now.getTime();
  switch (kind) {
    case "overdue": {
      const plans = await prisma.paymentPlan.findMany({
        // A plan that costs nothing (a full scholarship) is never late: there is no bill to chase.
        // A plan still waiting for its FIRST payment is not late (its first-bill rule handles it), only a renewal bill is.
        where: { status: "ACTIVE", nextDueDate: { lt: now }, installmentAmountCents: { gt: 0 }, installmentsPaid: { gt: 0 } },
        orderBy: { nextDueDate: "asc" },
        select: { user: { select: { id: true, name: true, email: true } }, familyGroup: { select: { payer: { select: { id: true, name: true, email: true } } } } },
      });
      return unique(
        plans.map((p) => {
          const payer = p.familyGroup?.payer;
          return { ...person(p.user), ...(payer && payer.id !== p.user.id ? { payer: person(payer) } : {}) };
        }),
      );
    }
    case "atRisk": {
      // Paying students (plan older than a week) with no full practice day in the last 7 days.
      const plans = await prisma.paymentPlan.findMany({
        where: { status: "ACTIVE", createdAt: { lt: new Date(t - 7 * DAY) } },
        select: { user: { select: { id: true, name: true, email: true } } },
      });
      const planUsers = new Map(plans.map((p) => [p.user.id, p.user]));
      if (planUsers.size === 0) return [];
      const practicing = await prisma.fingerPracticeDay.findMany({
        where: { userId: { in: [...planUsers.keys()] }, completedAt: { gte: new Date(t - 7 * DAY) } },
        distinct: ["userId"],
        select: { userId: true },
      });
      const active = new Set(practicing.map((r) => r.userId));
      return [...planUsers.values()].filter((u) => !active.has(u.id)).map(person);
    }
    case "trial": {
      const users = await prisma.user.findMany({
        where: { trialEndsAt: { gt: now, lt: new Date(t + DAY) }, classBookings: { none: {} } },
        orderBy: { trialEndsAt: "asc" },
        select: { id: true, name: true, email: true },
      });
      return users.map(person);
    }
    case "credits": {
      const grants = await prisma.creditGrant.findMany({
        where: { expiredAt: null, creditsRemaining: { gt: 0 }, expiresAt: { gt: now, lt: new Date(t + 7 * DAY) } },
        orderBy: { expiresAt: "asc" },
        select: { user: { select: { id: true, name: true, email: true } } },
      });
      return unique(grants.map((g) => person(g.user)));
    }
    case "makeup":
      // A class the studio canceled or the student called out of, whose kept credit has no class booked for it yet (callOuts.ts).
      return (await listMakeupPeople(now)).map((p) => ({ ...person(p), note: makeupNote(p) }));
    case "unbooked": {
      // Credits they could use today (what they have, less what their booked classes hold) and no class coming up. A paused plan is
      // left out: nothing is meant to be booked for it.
      const users = await prisma.user.findMany({
        where: {
          role: "STUDENT",
          bannedAt: null,
          classCredits: { gte: CREDITS_PER_CLASS },
          classBookings: { none: { status: "SCHEDULED", scheduledAt: { gt: now } } },
          paymentPlans: { none: { status: "ACTIVE", pausedAt: { not: null }, pauseUntil: { gt: now } } },
        },
        orderBy: { classCredits: "desc" },
        select: { id: true, name: true, email: true, classCredits: true },
      });
      const held = await heldCreditsByUser(users.map((u) => u.id));
      // Someone whose free credit is a makeup is under "Makeup to book", once.
      const makeup = new Set((await listMakeupPeople(now)).map((p) => p.id));
      return users
        .filter((u) => !makeup.has(u.id))
        .map((u) => ({ u, free: u.classCredits - (held.get(u.id) ?? 0) }))
        .filter((r) => r.free >= CREDITS_PER_CLASS)
        .map((r) => ({ ...person(r.u), note: `${creditsLabelFromStored(r.free)} free` }));
    }
    case "stuck":
      return listStuckPeople(now);
    case "missing": {
      // Two or more classes missed without a word in the last 30 days, by someone still paying: worth a conversation.
      const rows = await prisma.classBooking.groupBy({
        by: ["studentId"],
        where: { attendance: "NO_SHOW", scheduledAt: { gt: new Date(t - 30 * DAY), lt: now }, student: { role: "STUDENT", bannedAt: null, paymentPlans: { some: { status: "ACTIVE" } } } },
        _count: { _all: true },
      });
      const repeat = rows.filter((r) => r._count._all >= 2).sort((a, b) => b._count._all - a._count._all);
      if (repeat.length === 0) return [];
      const users = await prisma.user.findMany({ where: { id: { in: repeat.map((r) => r.studentId) } }, select: { id: true, name: true, email: true } });
      const byId = new Map(users.map((u) => [u.id, u]));
      return repeat.filter((r) => byId.has(r.studentId)).map((r) => ({ ...person(byId.get(r.studentId)!), note: `${r._count._all} no-shows in 30 days` }));
    }
    case "quiet": {
      // Came to class, then stopped: no running plan, nothing booked, and their last class was 45 to 180 days ago. Sooner than
      // that they are under "Out of credits"; later than that they have left.
      const users = await prisma.user.findMany({
        where: {
          role: "STUDENT",
          bannedAt: null,
          paymentPlans: { none: { status: "ACTIVE" } },
          AND: [
            { classBookings: { some: { attendance: "PRESENT", scheduledAt: { gt: new Date(t - QUIET_MAX_DAYS * DAY) } } } },
            { classBookings: { none: { status: { not: "CANCELED" }, scheduledAt: { gt: new Date(t - RECENT_CLASS_DAYS * DAY) } } } },
          ],
        },
        select: { id: true, name: true, email: true, classBookings: { where: { attendance: "PRESENT" }, orderBy: { scheduledAt: "desc" }, take: 1, select: { scheduledAt: true } } },
      });
      return users
        .filter((u) => u.classBookings[0])
        .sort((a, b) => b.classBookings[0].scheduledAt.getTime() - a.classBookings[0].scheduledAt.getTime())
        .map((u) => ({ ...person(u), note: `Last class ${u.classBookings[0].scheduledAt.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" })}` }));
    }
    case "outOfCredits": {
      // Paying per class (no running plan), took a class lately, and now has no credit left and nothing booked: time to buy more.
      const users = await prisma.user.findMany({
        where: {
          role: "STUDENT",
          bannedAt: null,
          paymentPlans: { none: { status: "ACTIVE" } },
          AND: [
            { classBookings: { some: { status: { not: "CANCELED" }, scheduledAt: { lt: now, gt: new Date(t - RECENT_CLASS_DAYS * DAY) } } } },
            { classBookings: { none: { status: "SCHEDULED", scheduledAt: { gt: now } } } },
          ],
        },
        select: { id: true, name: true, email: true, classCredits: true },
      });
      const held = await heldCreditsByUser(users.map((u) => u.id));
      return users.filter((u) => u.classCredits - (held.get(u.id) ?? 0) < CREDITS_PER_CLASS).map(person);
    }
    case "discord": {
      const users = await prisma.user.findMany({
        where: { role: "STUDENT", bannedAt: null, discordId: null, paymentPlans: { some: { status: "ACTIVE" } } },
        select: { id: true, name: true, email: true },
      });
      return users.map(person);
    }
    case "noSchedule": {
      // A family (group) plan member whose own parent, by an accepted Parent Link, already manages their account: a Group plan
      // only auto-books the payer's own weekly time, so a linked child here has a paid plan but no class ever gets booked for
      // them unless an admin sets their weekly time by hand (the "Weekly time" button on their page).
      const candidates = await prisma.paymentPlan.findMany({
        where: { status: "ACTIVE", reservedScheduleId: null, familyGroup: { kind: "FAMILY" } },
        select: {
          familyGroup: { select: { payerId: true } },
          user: { select: { id: true, name: true, email: true, parentLinksAsChild: { where: { status: "ACCEPTED" }, select: { parentId: true } } } },
        },
      });
      return candidates
        .filter((p) => p.user.parentLinksAsChild.some((l) => l.parentId === p.familyGroup?.payerId))
        .map((p) => person(p.user));
    }
  }
}

/** A scale open this long and not finished counts as stuck (the same 21 days the Data page uses). */
export const STUCK_DAYS = 21;

/**
 * Paying students whose newest open scale has been open STUCK_DAYS or more without being finished, longest first. Someone on a
 * paused plan is left out: they are not expected to move.
 */
export async function listStuckPeople(now = new Date()): Promise<FollowUpPerson[]> {
  const rows = await prisma.scaleProgress.findMany({
    where: {
      status: { not: "COMPLETED" },
      unlockedAt: { not: null, lt: new Date(now.getTime() - STUCK_DAYS * DAY) },
      user: { role: { not: "ADMIN" }, bannedAt: null, paymentPlans: { some: { status: "ACTIVE", installmentsPaid: { gt: 0 }, OR: [{ pauseUntil: null }, { pauseUntil: { lt: now } }] } } },
    },
    orderBy: { unlockedAt: "desc" },
    select: { unlockedAt: true, scaleGroup: { select: { code: true } }, user: { select: { id: true, name: true, email: true } } },
  });
  // One row per person: their most recently opened unfinished scale is the one they are on.
  const newest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!newest.has(r.user.id)) newest.set(r.user.id, r);
  return [...newest.values()]
    .sort((a, b) => a.unlockedAt!.getTime() - b.unlockedAt!.getTime())
    .map((r) => ({ ...person(r.user), note: `${r.scaleGroup.code} open ${Math.floor((now.getTime() - r.unlockedAt!.getTime()) / DAY)} days` }));
}

const REASONS: { key: FollowUpPeopleKind; title: string; hint: string; href: string }[] = [
  { key: "overdue", title: "Payment overdue", hint: "Their next bill date has passed. A group's bill reminder goes to the person who pays it.", href: "/admin/payment-plans?status=OVERDUE" },
  { key: "atRisk", title: "Not practicing", hint: "Paying, but no full practice day in 7 days. A short check-in helps.", href: "/admin/users?filter=idle" },
  { key: "trial", title: "Trial ends within a day", hint: "No class booked yet.", href: "/admin/users?filter=trial" },
  { key: "credits", title: "Credits expire this week", hint: "They still have unused credits that lapse within 7 days.", href: "/admin/users?filter=credits" },
  { key: "makeup", title: "Makeup to book", hint: "A class was canceled or they called out, and the makeup is not booked yet. They are reminded after 3 and 10 days.", href: "/admin/users" },
  { key: "unbooked", title: "Credits but no class booked", hint: "They have credits they could use and no class coming up.", href: "/admin/users" },
  { key: "outOfCredits", title: "Out of credits", hint: "No plan, took a class in the last 45 days, and has no credit left and nothing booked.", href: "/admin/users" },
  { key: "missing", title: "Missing classes", hint: "On a running plan, with two or more no-shows in the last 30 days.", href: "/admin/schedule?view=ATTENDANCE" },
  { key: "quiet", title: "Went quiet", hint: "Took classes, then stopped: no plan, nothing booked, and the last class was 45 to 180 days ago. A short message is how most come back.", href: "/admin/users" },
  { key: "stuck", title: "Stuck on a scale", hint: "Paying, with the same scale open 21 days or more and not finished. A note on what to practice, or releasing the next scale, gets them moving.", href: "/admin/security?section=data&tab=scales" },
  { key: "discord", title: "Discord not connected", hint: "Paying, but not linked to Discord, where classes are held.", href: "/admin/users?filter=discord" },
  { key: "noSchedule", title: "Child has no weekly class", hint: "On a group or parent plan their parent manages, but no weekly time is set, so no class is ever booked for them. Set it with Weekly time.", href: "/admin/users" },
];

export async function getFollowUps(now = new Date()): Promise<FollowUp[]> {
  const lists = await Promise.all(REASONS.map(async (r) => ({ ...r, all: await getFollowUpPeople(r.key, now) })));
  const named: FollowUp[] = lists.map(({ all, ...r }) => ({
    ...r,
    total: all.length,
    people: all.slice(0, SHOWN),
    more: all.slice(SHOWN, SHOWN + MORE_CAP),
  }));
  return named.filter((l) => l.total > 0);
}

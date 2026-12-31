// "What could get better": fixed checks over the studio's own numbers, each written as a plain finding with the figures behind it
// and one thing to try. Pure, so it is tested without a database (tests/adminInsightsRules.test.ts); the counts come from
// getInsightInputs in adminData.ts. Nothing here is sent anywhere: the same numbers always give the same findings.

/** Fewer people than this and a rate says nothing, so the check stays quiet. */
export const MIN_SAMPLE = 3;
/** A scale someone has had open this long without finishing counts as stalled. */
export const STALL_DAYS = 21;

export interface ScaleInsightInput {
  code: string;
  title: string;
  href: string;
  /** People who have this scale open, finished or not. */
  unlocked: number;
  completed: number;
  /** Open for STALL_DAYS or more and not finished. */
  stalled: number;
  /** People who have taken this scale's quiz at least once, and how many passed on their first try. */
  quizTakers: number;
  quizFirstTryPassed: number;
}

export interface LessonInsightInput {
  scaleCode: string;
  title: string;
  /** People with the scale open, and how many finished this lesson. */
  reach: number;
  done: number;
  /** The same figures for the scale's lesson finished most often, to compare against. */
  bestDone: number;
}

export interface InsightInputs {
  scales: ScaleInsightInput[];
  lessons: LessonInsightInput[];
  practice: { learners: number; practicedThisWeek: number; practicedLastWeek: number };
  classes: { held: number; present: number; noShow: number; unmarked: number; canceledByStudent: number };
  atom: { up: number; down: number; handoffs: number };
  trials: { started: number; startedPlan: number };
  plans: { active: number; overdue: number };
  /** Classes held in the last 8 weeks, counted by weekday and hour (Eastern), e.g. "Tuesdays at 5 PM". Optional: older callers have none. */
  hours?: { label: string; classes: number }[];
  /** How long students stay: plans that ended, and the middle length in days from first payment to the end. */
  retention?: { ended: number; medianDays: number };
  /** Why students ended their own plan in the last 180 days, by the reason they picked. */
  leaving?: { label: string; count: number }[];
  /** Invitations in the last 365 days: people who signed up from an invite, how many went on to a paid plan, and who invited the most. */
  referrals?: { invited: number; rewarded: number; top: { name: string; count: number } | null };
  /** New people in the last 90 days: class forms sent, accounts made, and accounts that have paid for a plan. */
  leads?: { forms: number; accounts: number; paying: number };
}

export type InsightTone = "fix" | "watch" | "good";

export interface Insight {
  id: string;
  tone: InsightTone;
  /** The finding in one line. */
  title: string;
  /** The numbers behind it. */
  evidence: string;
  /** Only show a suggestion when there is a specific action to take. */
  tryThis?: string;
  link?: { href: string; label: string };
  /** A follow-up reminder the page can send right there (T38), with the title it is known by. */
  remind?: { kind: "overdue" | "atRisk"; title: string };
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function buildInsights(input: InsightInputs): Insight[] {
  const out: Insight[] = [];

  // Where people stall: the scale with the most people stuck on it, if it holds a real share of the people who opened it.
  const stalls = input.scales
    .filter((s) => s.unlocked >= MIN_SAMPLE && s.stalled > 0)
    .map((s) => ({ s, rate: s.stalled / s.unlocked }))
    .sort((a, b) => b.rate - a.rate || b.s.stalled - a.s.stalled);
  const worstStall = stalls[0];
  if (worstStall && worstStall.rate >= 0.4) {
    const { s } = worstStall;
    out.push({
      id: `stall:${s.code}`,
      tone: worstStall.rate >= 0.6 ? "fix" : "watch",
      title: `${s.code} still in progress after ${STALL_DAYS} days`,
      evidence: `${s.stalled} of ${s.unlocked} students (${pct(s.stalled, s.unlocked)}%) still have “${s.title}” open after ${STALL_DAYS} days.`,
      tryThis: "Check which step students have left. Review that step in the next class.",
      link: { href: s.href, label: "View scale progress" },
    });
  }

  // A hard quiz: few people pass it on the first try.
  const hardQuiz = input.scales
    .filter((s) => s.quizTakers >= MIN_SAMPLE)
    .map((s) => ({ s, rate: s.quizFirstTryPassed / s.quizTakers }))
    .sort((a, b) => a.rate - b.rate)[0];
  if (hardQuiz && hardQuiz.rate < 0.5) {
    const { s } = hardQuiz;
    out.push({
      id: `quiz:${s.code}`,
      tone: hardQuiz.rate < 0.3 ? "fix" : "watch",
      title: `${s.code} quiz results`,
      evidence: `${s.quizFirstTryPassed} of ${s.quizTakers} (${pct(s.quizFirstTryPassed, s.quizTakers)}%) passed on their first try.`,
      tryThis: "Work through two quiz questions together before the next attempt.",
      link: { href: s.href, label: "View scale progress" },
    });
  }

  // A lesson people skip: finished far less often than the best lesson in the same scale.
  const skipped = input.lessons
    .filter((l) => l.reach >= MIN_SAMPLE && l.bestDone >= MIN_SAMPLE)
    .map((l) => ({ l, gap: (l.bestDone - l.done) / l.reach }))
    .sort((a, b) => b.gap - a.gap)[0];
  if (skipped && skipped.gap >= 0.4) {
    const { l } = skipped;
    out.push({
      id: `lesson:${l.scaleCode}:${l.title}`,
      tone: "watch",
      title: `Fewer students finished “${l.title}”`,
      evidence: `${l.done} of ${l.reach} students finished this ${l.scaleCode} lesson. Another lesson in the same scale had ${l.bestDone} completions.`,
      tryThis: "Open the lesson on a phone and check that the file loads.",
    });
  }

  // Daily practice this week against last week.
  const { learners, practicedThisWeek, practicedLastWeek } = input.practice;
  if (learners >= MIN_SAMPLE) {
    const now = pct(practicedThisWeek, learners);
    const before = pct(practicedLastWeek, learners);
    if (now <= before - 15) {
      out.push({
        id: "practice:drop",
        tone: "fix",
        title: "Fewer students met the practice goal",
        evidence: `${practicedThisWeek} of ${learners} students (${now}%) reached their daily goal at least once in the last 7 days. In the previous 7 days, ${practicedLastWeek} did (${before}%).`,
        tryThis: "Check who missed practice before sending a reminder.",
        link: { href: "/admin/users?filter=idle", label: "View inactive students" },
        remind: { kind: "atRisk", title: "Not practicing" },
      });
    } else if (now < 50) {
      out.push({
        id: "practice:low",
        tone: "watch",
        title: "Fewer than half met the practice goal",
        evidence: `${practicedThisWeek} of ${learners} students (${now}%) reached their daily goal at least once in the last 7 days.`,
        tryThis: "Start the next class with two minutes of this week’s exercise.",
        link: { href: "/admin/users?filter=idle", label: "View inactive students" },
      });
    } else if (now >= 75) {
      out.push({
        id: "practice:good",
        tone: "good",
        title: "Most students met the practice goal",
        evidence: `${practicedThisWeek} of ${learners} students (${now}%) reached their daily goal at least once in the last 7 days.`,
      });
    }
  }

  // Classes: missed classes and classes nobody marked.
  const { held, noShow, unmarked, canceledByStudent } = input.classes;
  const marked = held - unmarked;
  if (marked >= MIN_SAMPLE && noShow / marked >= 0.15) {
    out.push({
      id: "classes:no-show",
      tone: noShow / marked >= 0.3 ? "fix" : "watch",
      title: "Class no-shows",
      evidence: `${noShow} of ${marked} marked classes in the last 30 days were no-shows (${pct(noShow, marked)}%).`,
      tryThis: "Check whether missed classes fall on the same day or time.",
      link: { href: "/admin/schedule", label: "View schedule" },
    });
  }
  if (unmarked >= MIN_SAMPLE) {
    out.push({
      id: "classes:unmarked",
      tone: "watch",
      title: "Attendance needs review",
      evidence: `Attendance is missing for ${unmarked} of ${held} classes in the last 30 days.`,
      tryThis: "Mark attendance after class to keep credits and no-shows up to date.",
      link: { href: "/admin/schedule?view=TODAY", label: "View today’s classes" },
    });
  }
  if (held + canceledByStudent >= MIN_SAMPLE * 2 && canceledByStudent / (held + canceledByStudent) >= 0.25) {
    out.push({
      id: "classes:cancels",
      tone: "watch",
      title: "Class cancellations",
      evidence: `${canceledByStudent} of ${held + canceledByStudent} classes in the last 30 days were canceled (${pct(canceledByStudent, held + canceledByStudent)}%).`,
      tryThis: "Ask students who cancel whether another weekly time would work better.",
      link: { href: "/admin/schedule", label: "View schedule" },
    });
  }

  // Atom: how often answers get a thumbs down.
  const { up, down, handoffs } = input.atom;
  if (up + down >= MIN_SAMPLE * 2) {
    const downRate = down / (up + down);
    if (downRate >= 0.3) {
      out.push({
        id: "atom:down",
        tone: downRate >= 0.5 ? "fix" : "watch",
        title: "Negative ratings for Atom",
        evidence: `${down} of ${up + down} ratings in the last 30 days were negative. Support received ${handoffs} chat${handoffs === 1 ? "" : "s"}.`,
        tryThis: "Read the questions in your inbox and update Atom’s instructions where needed.",
        link: { href: "/admin/support", label: "Open inbox" },
      });
    } else if (downRate <= 0.1) {
      out.push({
        id: "atom:good",
        tone: "good",
        title: "Most ratings for Atom were positive",
        evidence: `${up} of ${up + down} rated answers in the last 30 days got a thumbs up.`,
      });
    }
  }

  // Trials that turn into plans.
  const { started, startedPlan } = input.trials;
  if (started >= MIN_SAMPLE) {
    const rate = startedPlan / started;
    if (rate < 0.3) {
      out.push({
        id: "trials:low",
        tone: rate < 0.15 ? "fix" : "watch",
        title: "Fewer than 3 in 10 trial students started a plan",
        evidence: `${startedPlan} of ${started} students on a recent trial started a plan (${pct(startedPlan, started)}%).`,
        tryThis: "Offer to help book a first class before a trial ends.",
        link: { href: "/admin/users", label: "View students" },
      });
    } else if (rate >= 0.5) {
      out.push({
        id: "trials:good",
        tone: "good",
        title: "At least half of trial students started a plan",
        evidence: `${startedPlan} of ${started} students on a recent trial started a plan (${pct(startedPlan, started)}%).`,
      });
    }
  }

  // Bills that are late.
  const { active, overdue } = input.plans;
  if (active >= MIN_SAMPLE && overdue / active >= 0.2) {
    out.push({
      id: "plans:overdue",
      tone: overdue / active >= 0.4 ? "fix" : "watch",
      title: "Overdue bills",
      evidence: `${overdue} of ${active} active plans have an overdue bill (${pct(overdue, active)}%).`,
      tryThis: "Check recent payments before sending a reminder.",
      link: { href: "/admin/payment-plans", label: "View payment plans" },
      remind: { kind: "overdue", title: "Payment overdue" },
    });
  }

  // When the studio is busiest and quietest, from the classes actually held.
  const hours = (input.hours ?? []).filter((h) => h.classes > 0).sort((a, b) => b.classes - a.classes);
  const heldInHours = hours.reduce((n, h) => n + h.classes, 0);
  if (hours.length >= MIN_SAMPLE && heldInHours >= 12) {
    const busiest = hours[0];
    const quietest = hours[hours.length - 1];
    out.push({
      id: "hours:busiest",
      tone: "good",
      title: `Your busiest time is ${busiest.label}`,
      evidence: `${busiest.classes} ${busiest.classes === 1 ? "class" : "classes"} there in the last 8 weeks, against ${quietest.classes} on ${quietest.label}, your quietest time with any class.`,
      tryThis: busiest.classes >= quietest.classes * 3 ? `Offer new students ${quietest.label} first, so the busy time keeps room for makeups.` : undefined,
      link: { href: "/admin/schedule?view=TIMES", label: "View weekly times" },
    });
  }

  // How long students stay.
  const stay = input.retention;
  if (stay && stay.ended >= MIN_SAMPLE) {
    const months = Math.max(1, Math.round(stay.medianDays / 28));
    out.push({
      id: "retention:median",
      tone: stay.medianDays < 56 ? "watch" : "good",
      title: stay.medianDays < 56 ? "Students who leave tend to leave early" : `Students who leave stay about ${months} ${months === 1 ? "cycle" : "cycles"}`,
      evidence: `Of ${stay.ended} plans that ended, half lasted ${stay.medianDays} days or less from the first payment.`,
      tryThis: stay.medianDays < 56 ? "Check in before the second bill: a short message after the third class is when most decide to stay." : undefined,
      link: { href: "/admin/payment-plans", label: "View plans" },
    });
  }

  // Why students leave, from the reason each picked when ending their own plan.
  const reasons = (input.leaving ?? []).filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
  const left = reasons.reduce((n, r) => n + r.count, 0);
  if (left >= MIN_SAMPLE) {
    const main = reasons[0];
    out.push({
      id: "leaving:reason",
      tone: "watch",
      title: `The reason students give most for leaving: ${main.label.toLowerCase()}`,
      evidence: `${main.count} of ${left} students who ended their plan in the last 180 days picked it (${pct(main.count, left)}%).${reasons[1] ? ` Next: ${reasons[1].label.toLowerCase()} (${reasons[1].count}).` : ""}`,
      link: { href: "/admin/payment-plans?status=CANCELED", label: "View ended plans" },
    });
  }

  // From a new account to a paying student.
  const leads = input.leads;
  if (leads && leads.accounts >= MIN_SAMPLE) {
    const rate = leads.paying / leads.accounts;
    out.push({
      id: "leads:funnel",
      tone: rate < 0.2 ? "watch" : "good",
      title: rate < 0.2 ? "Few new accounts become paying students" : `${pct(leads.paying, leads.accounts)}% of new accounts become paying students`,
      evidence: `In the last 90 days: ${leads.forms} class ${leads.forms === 1 ? "form" : "forms"}, ${leads.accounts} new accounts, ${leads.paying} on a paid plan (${pct(leads.paying, leads.accounts)}%).`,
      tryThis: rate < 0.2 ? "Reach out in the first three days, while the free trial is open: a plan link with a time already picked is one tap to accept." : undefined,
      link: { href: "/admin/users", label: "View people" },
    });
  }

  // Who brings new students.
  const invites = input.referrals;
  if (invites && invites.invited >= MIN_SAMPLE) {
    out.push({
      id: "referrals:top",
      tone: "good",
      title: invites.top && invites.top.count > 1 ? `${invites.top.name} has invited the most students` : "Students are inviting friends",
      evidence: `${invites.invited} people signed up from an invitation in the last year, and ${invites.rewarded} went on to a paid plan.${invites.top && invites.top.count > 1 ? ` ${invites.top.name} invited ${invites.top.count} of them.` : ""}`,
      tryThis: invites.top && invites.top.count > 1 ? `A thank-you to ${invites.top.name} costs nothing and keeps the invitations coming.` : undefined,
    });
  }

  const order: Record<InsightTone, number> = { fix: 0, watch: 1, good: 2 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}

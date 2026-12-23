import type { NextApproval } from "@/lib/entitlementRules";

// What to tell a student who opens a scale that is not open to them yet. Pure,
// so it is tested; the page only supplies the facts.

export interface LockedScaleFacts {
  lockedBecause: "no-plan" | "not-yet-approved";
  /** No plan because the free trial ran out: the message says so instead of only pointing at plans. */
  trialEnded?: boolean;
  /** The state of the student's next release (computeNextApproval). */
  next: NextApproval;
  /** The scale being opened. */
  slug: string;
  /** Title of the scale before the one being opened, when the checklist is what is missing. */
  previousTitle: string | null;
}

export interface LockedScaleMessage {
  heading: string;
  lines: string[];
  /** The one thing the student can do about it. */
  primary: { label: string; href: string } | null;
  /** A quieter second way forward, when there is one. */
  secondary?: { label: string; href: string };
  /** Show the "ask my teacher" button. */
  canAsk: boolean;
}

export function describeLockedScale(f: LockedScaleFacts, locale = "en-US"): LockedScaleMessage {
  if (f.lockedBecause === "no-plan" && f.trialEnded) {
    return {
      heading: "Your free trial ended",
      lines: [
        "This scale opens with a class plan. Your progress is kept, and a plan opens every lesson and scale, with a live class every week.",
      ],
      primary: { label: "Choose a plan", href: "/billing/plans" },
      secondary: { label: "Talk to an instructor", href: "/classes" },
      canAsk: false,
    };
  }
  if (f.lockedBecause === "no-plan") {
    return {
      heading: "Start a plan to open your scales",
      lines: [
        "Every plan includes live classes with your teacher and all of the lessons. Pick a plan and your first scale opens right away.",
      ],
      primary: { label: "Choose a plan", href: "/billing/plans" },
      secondary: { label: "Talk to an instructor", href: "/classes" },
      canAsk: false,
    };
  }

  const base = "Your teacher releases each scale once you have finished the one before it, and never more than one a week.";
  if (f.next.state === "ALL_UNLOCKED" || f.next.nextSlug !== f.slug) {
    return {
      heading: "This scale comes later",
      lines: [base, "Finish the scales before this one and it will open in its turn."],
      primary: { label: "Back to my scales", href: "/roadmap" },
      canAsk: false,
    };
  }
  if (f.next.state === "NEEDS_CHECKLIST") {
    return {
      heading: "This is your next scale",
      lines: [
        base,
        `${f.previousTitle ?? "The previous scale"} still has lessons, practice or the quiz to finish. Once it is all ticked off, this one is ready for your teacher to release.`,
      ],
      primary: { label: `Go to ${f.previousTitle ?? "the previous scale"}`, href: `/scales/${f.next.previousSlug}` },
      canAsk: false,
    };
  }
  if (f.next.state === "WAITING_PACE") {
    const date = new Date(f.next.availableAt).toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" });
    return {
      heading: `Earliest release: ${date}`,
      lines: [base, "You have finished what comes before it. The one-a-week pacing is the only thing left to wait for."],
      primary: { label: "Back to my scales", href: "/roadmap" },
      canAsk: false,
    };
  }
  return {
    heading: "Ready for your teacher to release",
    lines: [base, "You have finished what comes before this scale. It opens as soon as your teacher releases it. You can ask them to do it now."],
    primary: { label: "Back to my scales", href: "/roadmap" },
    canAsk: true,
  };
}

export interface GettingStartedInput {
  kind: "ADMIN" | "PAID" | "COMPED" | "TRIAL" | "NONE";
  /** How many children this person manages in parent mode. A parent who only pays for children is not a new student. */
  children?: number;
  /** The free trial ran out (rather than never started): say so, and what is kept. */
  trialEnded?: boolean;
  /** An existing plan can outlast the most recent period of paid access. */
  hasActivePlan?: boolean;
  /**
   * A plan made but waiting for its first payment (U-pay1). `payerName` is set when someone else pays it (a group payer or a
   * parent); `sent` when the first payment was sent in and is being checked; `heldUntil` is when the weekly time is let go.
   */
  firstPayment?: { planName: string; amountCents: number; heldUntil: Date; sent?: boolean; payerName?: string | null } | null;
  /** A kid's profile (no email of their own): the parent who manages it. Such a kid never picks or pays for a plan themselves. */
  managedBy?: string | null;
}

export interface GettingStartedStep {
  action: string;
  detail: string;
  href: string;
  cta: string;
  secondary?: { href: string; cta: string };
}

/**
 * What a student with no access should do next. Null for anyone who already has access. Every new account starts on the free
 * trial, so NONE means it ended (or trials are off): the way on is a plan, or a word with an instructor through the class form.
 */
export function gettingStartedStep(input: GettingStartedInput): GettingStartedStep | null {
  // A plan waiting for its first payment comes first, even during the trial: its weekly time is let go if nothing arrives.
  const first = input.firstPayment;
  if (first && (input.kind === "NONE" || input.kind === "TRIAL")) return firstPaymentStep(first);
  if (input.kind !== "NONE") return null;
  if (input.hasActivePlan) {
    return {
      action: "Review your class plan",
      detail: "Check your next payment and weekly class time. Your progress is saved.",
      href: "/billing/plans",
      cta: "View my plan",
      ...(input.children ? { secondary: { href: "/parent", cta: "Parent mode" } } : {}),
    };
  }
  if ((input.children ?? 0) > 0) {
    return {
      action: input.children === 1 ? "Your child's classes" : "Your children's classes",
      detail: "Check practice progress, manage class times or pay for a plan.",
      href: "/parent",
      cta: "Open Parent mode",
      secondary: { href: "/billing/plans", cta: "Lessons for me" },
    };
  }
  // A kid's profile: the plan is the parent's job, so the kid is not pitched one.
  if (input.managedBy) {
    return {
      action: "Your classes are on the way",
      detail: `${input.managedBy} sets up and pays for your classes. Until they start, look around your roadmap.`,
      href: "/roadmap",
      cta: "Open your roadmap",
    };
  }
  if (input.trialEnded) {
    return {
      action: "Your free trial ended",
      detail:
        "Your progress is saved. Pick a weekly class to continue with your teacher.",
      href: "/billing/plans",
      cta: "See class plans",
      secondary: { href: "/classes", cta: "Talk to an instructor" },
    };
  }
  return {
    action: "Choose a class plan",
    detail: "Pick a weekly time. Your lessons open when your first payment is approved.",
    href: "/billing/plans",
    cta: "See class plans",
    secondary: { href: "/classes", cta: "Talk to an instructor" },
  };
}

function firstPaymentStep(first: NonNullable<GettingStartedInput["firstPayment"]>): GettingStartedStep {
  const amount = (first.amountCents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const day = first.heldUntil.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long", month: "short", day: "numeric" });
  if (first.sent) {
    return {
      action: `${first.planName}: payment sent`,
      detail: `We are checking your ${amount} payment. Your lessons open as soon as it is approved.`,
      href: "/billing/plans",
      cta: "See your plan",
    };
  }
  if (first.payerName) {
    return {
      action: `${first.planName}: waiting for the first payment`,
      detail: `${first.payerName} pays for this plan. Your weekly time is held until ${day}, and your lessons open once the payment is approved.`,
      href: "/billing/plans",
      cta: "See your plan",
    };
  }
  return {
    action: `Pay for your ${first.planName} plan`,
    detail: `Your first payment is ${amount}. Your weekly time is held for you until ${day}; after that it opens to others.`,
    href: "/billing/plans",
    cta: `Pay ${amount}`,
  };
}

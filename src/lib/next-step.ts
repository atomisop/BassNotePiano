// ============================================================================
// "What should I do right now?", resolved from the student's real checklist
// state, nothing else.
//
// Deliberately deterministic rather than predictive. Every scale carries the
// same three-item checklist (read the module, log the practice, pass the
// quiz), and the curriculum is strictly ordered, so the next action is always
// derivable, there is nothing here a model would know that the checklist
// doesn't already say.
//
// Kept free of Prisma imports for the same reason as src/lib/ctaLabel.ts: it
// takes only the ScaleAccessState *type*, so a client component can use it
// without dragging the server-only module graph into the browser bundle.
// ============================================================================

import type { PrimaryInstrument } from "@prisma/client";
import type { ScaleAccessState } from "@/lib/access";
import { keyPracticeLink, keyProgress, practiceInstrument, type PlayedKey } from "@/lib/keyPracticeRules";
import { noteLabel } from "@/lib/piano/notes";
import { practiceHref, safePracticeNext } from "@/lib/fingerPracticeConstants";

export type NextStepKind =
  | "buy-curriculum"
  | "read-module"
  | "log-practice"
  | "take-quiz"
  | "curriculum-complete";

export interface NextStep {
  kind: NextStepKind;
  /** The scale the action belongs to. Absent only when nothing is unlocked. */
  scale: ScaleAccessState | null;
  /** Short label for the action itself, e.g. "Take the quiz". */
  action: string;
  /** One line of why this is next. Never invents a number. */
  detail: string;
  href: string;
  cta: string;
  /** A second way forward, shown as a quieter link next to the main button. */
  secondary?: { href: string; cta: string };
}

/**
 * Picks the single next action.
 *
 * Order matters and mirrors the gating in src/lib/access.ts: the first scale
 * in curriculum order that the student can reach and hasn't finished, then the
 * first unticked item of its checklist. Anything else would recommend work the
 * app would then refuse to let them do.
 */
export function resolveNextStep(roadmap: ScaleAccessState[]): NextStep {
  const reachable = roadmap.filter((scale) => scale.canAccess);

  // Nothing unlocked at all: the curriculum comes with live classes now, so
  // the only move is starting a class plan.
  if (reachable.length === 0) {
    return {
      kind: "buy-curriculum",
      scale: roadmap[0] ?? null,
      action: "Start with live classes",
      detail: "Your first class opens the course. Your teacher unlocks each new scale.",
      href: "/billing/plans",
      cta: "See class plans",
    };
  }

  const current = reachable.find((scale) => scale.status !== "COMPLETED");

  if (!current) {
    // Every reachable scale is finished. Point at the last one for review
    // rather than inventing a "next" that doesn't exist.
    const last = reachable[reachable.length - 1];
    return {
      kind: "curriculum-complete",
      scale: last,
      action: "Revisit a scale",
      detail: "You’ve finished all your open scales. Try one from memory before your next class.",
      href: `/scales/${last.scaleGroup.slug}`,
      cta: "Review",
    };
  }

  const name = current.scaleGroup.kinitName ?? current.scaleGroup.title;
  const href = `/scales/${current.scaleGroup.slug}`;

  if (current.reason === "trial") {
    return {
      kind: "read-module",
      scale: current,
      action: name,
      detail: "Open the lessons included in your trial.",
      href,
      cta: "View lessons",
    };
  }

  if (!current.moduleRead) {
    return {
      kind: "read-module",
      scale: current,
      action: name,
      detail:
        current.status === "AVAILABLE"
          ? "Start with the first lesson, then try the practice exercises."
          : "Continue from where you left off.",
      href,
      cta: current.status === "AVAILABLE" ? "Start this scale" : "Continue",
    };
  }

  if (!current.practiceCompleted) {
    return {
      kind: "log-practice",
      scale: current,
      action: "Play in every key",
      detail: name,
      href: keyPracticeLink(current.scaleGroup.slug),
      cta: "Go to practice",
    };
  }

  return {
    kind: "take-quiz",
    scale: current,
    action: "Take the quiz",
    detail:
      current.quizScore !== null
        ? `Try the questions again on ${name}.`
        : `Check what you remember about ${name}.`,
    href,
    cta: current.quizScore === null ? "Start the quiz" : "Retake the quiz",
  };
}

/** Home and the warm-up should land on the same instrument and key as the student's next practice step. */
export function resumeScalePractice(step: NextStep, primary: PrimaryInstrument | null, rows: PlayedKey[]): NextStep {
  const current = step.scale;
  if (step.kind !== "log-practice" || !current?.canAccess || current.reason === "trial") return step;
  const instrument = rows.at(-1)?.instrument ?? practiceInstrument(primary);
  const { played, next, resume: key } = keyProgress(rows, instrument);
  const voice = { PIANO_KEYBOARD: "Piano", BASS: "Bass", GUITAR: "Guitar" }[instrument];
  const name = current.scaleGroup.kinitName ?? current.scaleGroup.title;
  const note = noteLabel(key);
  const detail = played.size ? `${name} · ${voice} · ${played.size} of 12 keys played` : `${name} · ${voice}`;
  return {
    ...step,
    action: next ? `${played.size ? "Continue" : "Play"} in ${note}` : "All 12 keys played",
    detail: next ? detail : `${name} · ${voice}. Mark practice done when you’re ready.`,
    href: keyPracticeLink(current.scaleGroup.slug, { instrument, key }),
    cta: next ? "Go to practice" : "Review practice",
  };
}

/**
 * Progress across the whole curriculum, counting only checklist items that are
 * actually ticked. Returns raw counts, never a synthetic "mastery percentage",
 * the schema tracks three booleans per scale and nothing finer, so a number
 * with more precision than that would be invented.
 */
export function summariseProgress(roadmap: ScaleAccessState[]) {
  const completedScales = roadmap.filter((s) => s.status === "COMPLETED").length;
  const totalScales = roadmap.length;

  // 3 checklist items per scale is the honest denominator for "how far in".
  const itemsDone = roadmap.reduce(
    (sum, s) => sum + (s.moduleRead ? 1 : 0) + (s.practiceCompleted ? 1 : 0) + (s.quizPassed ? 1 : 0),
    0,
  );
  const itemsTotal = totalScales * 3;

  return {
    completedScales,
    totalScales,
    itemsDone,
    itemsTotal,
    percent: itemsTotal === 0 ? 0 : Math.round((itemsDone / itemsTotal) * 100),
  };
}

/**
 * Lessons only open once today's 10 minutes of finger exercises are done (the
 * gate on the scale page). So when the next step is a lesson and the practice is
 * not done, say that plainly and send the student to the exercises, with a way
 * straight back, instead of dropping them in front of a locked page.
 */
export function putFingerPracticeFirst(step: NextStep, practice: { required: boolean; completedToday: boolean; minutesLeft: number }): NextStep {
  if (!practice.required || practice.completedToday || !safePracticeNext(step.href)) return step;
  const name = step.scale ? (step.scale.scaleGroup.kinitName ?? step.scale.scaleGroup.title) : "your lesson";
  return {
    kind: "log-practice",
    scale: step.scale,
    action: "Warm up your fingers",
    detail: `${practice.minutesLeft} minute${practice.minutesLeft === 1 ? "" : "s"} left before you can continue to ${name}.`,
    href: practiceHref(step.href),
    cta: "Start finger exercises",
  };
}

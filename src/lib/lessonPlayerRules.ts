/**
 * Pure rules for the lesson player (the scale page): which step opens first, which lessons are open, and how a quiz result reads.
 * No database, so the browser can use them and they are tested in tests/lessonPlayerRules.test.ts.
 */

export type PlayerStep = { kind: "lesson"; index: number } | { kind: "practice" } | { kind: "assessment" } | { kind: "none" };

export interface PlayerFacts {
  /** Done flags of the lessons the student can see, in order. */
  lessonsDone: boolean[];
  practiceCompleted: boolean;
  quizPassed: boolean;
  /** The scale is finished (or the teacher marked it so): every lesson is open, in any order. */
  scaleCompleted: boolean;
  /** A free trial has no practice step and no assessment. */
  trial: boolean;
}

/** A lesson opens once the one before it is done, the first one always, and every one of a finished scale. */
export function lessonOpen(facts: Pick<PlayerFacts, "lessonsDone" | "scaleCompleted">, index: number): boolean {
  return facts.scaleCompleted || index === 0 || facts.lessonsDone[index - 1] === true;
}

/**
 * Where the page opens, in the same order as Home's next step (read the lessons, then the practice, then the quiz): the first
 * unfinished lesson, else the practice if it is not logged, else the assessment if it is not passed, else the first lesson.
 */
export function firstStep(facts: PlayerFacts): PlayerStep {
  const next = facts.lessonsDone.findIndex((done) => !done);
  if (next !== -1) return { kind: "lesson", index: next };
  if (!facts.trial && !facts.practiceCompleted) return { kind: "practice" };
  if (!facts.trial && !facts.quizPassed) return { kind: "assessment" };
  return facts.lessonsDone.length > 0 ? { kind: "lesson", index: 0 } : facts.trial ? { kind: "none" } : { kind: "assessment" };
}

/**
 * A quiz result as a percent. `score` is the number of right answers out of `total`; a few older rows stored the percent itself
 * (a score above the question count), which is read as a percent rather than printed as "80/20".
 */
export function quizPercent(score: number, total: number): number {
  if (score > total || total <= 0) return Math.max(0, Math.min(100, Math.round(score)));
  return Math.round((score / total) * 100);
}

/** "Passed, 80%". */
export function passedLabel(score: number, total: number): string {
  return `Passed, ${quizPercent(score, total)}%`;
}

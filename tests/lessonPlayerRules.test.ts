import { describe, expect, it } from "vitest";
import { firstStep, lessonOpen, passedLabel, quizPercent } from "@/lib/lessonPlayerRules";

const base = { practiceCompleted: false, quizPassed: false, scaleCompleted: false, trial: false };

describe("firstStep", () => {
  it("opens the first unfinished lesson", () => {
    expect(firstStep({ ...base, lessonsDone: [true, false, false] })).toEqual({ kind: "lesson", index: 1 });
  });
  it("opens the practice step once the lessons are done and practice is not logged (not the assessment)", () => {
    expect(firstStep({ ...base, lessonsDone: [true, true] })).toEqual({ kind: "practice" });
    expect(firstStep({ ...base, lessonsDone: [] })).toEqual({ kind: "practice" });
  });
  it("opens the assessment after the practice", () => {
    expect(firstStep({ ...base, practiceCompleted: true, lessonsDone: [true] })).toEqual({ kind: "assessment" });
  });
  it("opens the first lesson of a finished scale", () => {
    expect(firstStep({ ...base, practiceCompleted: true, quizPassed: true, lessonsDone: [true, true] })).toEqual({ kind: "lesson", index: 0 });
  });
  it("never opens practice or the assessment on a trial", () => {
    expect(firstStep({ ...base, trial: true, lessonsDone: [true, true] })).toEqual({ kind: "lesson", index: 0 });
    expect(firstStep({ ...base, trial: true, lessonsDone: [] })).toEqual({ kind: "none" });
  });
});

describe("lessonOpen", () => {
  it("opens lessons in order", () => {
    const facts = { lessonsDone: [true, false, false], scaleCompleted: false };
    expect([0, 1, 2].map((i) => lessonOpen(facts, i))).toEqual([true, true, false]);
  });
  it("opens every lesson of a completed scale", () => {
    const facts = { lessonsDone: [false, false, false], scaleCompleted: true };
    expect([0, 1, 2].map((i) => lessonOpen(facts, i))).toEqual([true, true, true]);
  });
});

describe("quizPercent", () => {
  it("turns right answers into a percent", () => {
    expect(quizPercent(16, 20)).toBe(80);
    expect(passedLabel(17, 20)).toBe("Passed, 85%");
  });
  it("reads an old stored percent as a percent", () => {
    expect(passedLabel(80, 20)).toBe("Passed, 80%");
    expect(quizPercent(140, 20)).toBe(100);
  });
});

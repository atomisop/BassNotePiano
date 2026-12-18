import { expect, it } from "vitest";
import type { ScaleAccessState } from "@/lib/access";
import { ROOT_KEYS } from "@/lib/music-theory";
import { putFingerPracticeFirst, resolveNextStep, resumeScalePractice } from "@/lib/next-step";

const here = {
  scaleGroup: { slug: "major-scale", kinitName: null, title: "Major scale" },
  moduleRead: true, practiceCompleted: false, quizPassed: false, quizScore: null, status: "IN_PROGRESS",
  canAccess: true, reason: "unlocked", lockedBecause: null,
} as ScaleAccessState;

it("opens the actual practice step even when more files were added", () => {
  const base = resolveNextStep([here]);
  expect(base.href).toBe("/scales/major-scale?step=practice");
  const step = resumeScalePractice(base, "BASS", []);
  expect(step.action).toBe("Play in C");
  expect(step.detail).toBe("Major scale · Bass");
  expect(step.href).toBe("/scales/major-scale?step=practice&instrument=BASS&key=C");
});

it("remembers the most recently played instrument, separates the count and preserves flats through warm-up", () => {
  const step = resumeScalePractice(resolveNextStep([here]), "PIANO_KEYBOARD", [
    { instrument: "PIANO_KEYBOARD", key: "Db" },
    { instrument: "GUITAR", key: "C" },
    { instrument: "GUITAR", key: "F#" },
  ]);
  expect(step.action).toBe("Continue in D♭");
  expect(step.detail).toContain("Guitar · 2 of 12 keys played");
  expect(step.href).toBe("/scales/major-scale?step=practice&instrument=GUITAR&key=Db");
  const warmed = putFingerPracticeFirst(step, { required: true, completedToday: false, minutesLeft: 7 });
  expect(new URL(warmed.href, "https://example.test").searchParams.get("next")).toBe(step.href);
});

it("leaves the student in control after 12 keys and never opens trial or locked practice", () => {
  const done = resumeScalePractice(resolveNextStep([here]), "BASS", ROOT_KEYS.map(key => ({ instrument: "BASS", key })));
  expect(done.action).toBe("All 12 keys played");
  expect(done.kind).toBe("log-practice");
  const trial = resolveNextStep([{ ...here, reason: "trial" }]);
  expect(resumeScalePractice(trial, null, []).href).toBe("/scales/major-scale");
  expect(resolveNextStep([{ ...here, canAccess: false, reason: "locked" }]).href).toBe("/billing/plans");
  expect(resolveNextStep([{ ...here, practiceCompleted: true, quizScore: 0 }]).cta).toBe("Retake the quiz");
});

import { expect, it } from "vitest";
import { homePreview } from "@/lib/homePreview";
import type { ScaleAccessState } from "@/lib/access";
import { ROOT_KEYS } from "@/lib/music-theory";
import { putFingerPracticeFirst, resolveNextStep, resumeScalePractice } from "@/lib/next-step";

const here = {
  scaleGroup: { slug: "major-scale", kinitName: null, title: "Major scale", formula: "1-2-3-4-5-6-7" },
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

it("previews the same notes and instrument as the selected lesson, including flats", () => {
  const tizita = { ...here, scaleGroup: { ...here.scaleGroup, slug: "tizita-major", kinitName: "Tizita Major", formula: "1-2-3-5-6" } };
  const resume = resumeScalePractice(resolveNextStep([tizita]), "PIANO_KEYBOARD", [{ instrument: "GUITAR", key: "F#" }]);
  expect(homePreview(resume, "PIANO_KEYBOARD")).toMatchObject({
    voice: "GUITAR", notes: ["Db", "Eb", "F", "Ab", "Bb"], pitches: [49, 51, 53, 56, 58],
  });
});

it("uses the first finger exercise on the warm-up screen, including repeated bass notes", () => {
  const warmup = putFingerPracticeFirst(resolveNextStep([here]), { required: true, completedToday: false, minutesLeft: 10 });
  expect(homePreview(warmup, "PIANO_KEYBOARD")).toMatchObject({ notes: ["C", "D", "E", "F", "G"], pitches: [60, 62, 64, 65, 67] });
  expect(homePreview(warmup, "GUITAR")).toMatchObject({ notes: ["A", "A#", "B", "C"], pitches: [45, 46, 47, 48] });
  expect(homePreview(warmup, "BASS")).toMatchObject({ notes: ["E", "E", "A", "A", "D", "D", "G", "G"], pitches: [28, 28, 33, 33, 38, 38, 43, 43] });
});

it("still offers the lesson when a custom formula cannot be previewed", () => {
  const custom = { ...here, moduleRead: false, scaleGroup: { ...here.scaleGroup, formula: "1-?-5" } };
  const step = resolveNextStep([custom]);
  expect(homePreview(step, "PIANO_KEYBOARD")).toBeUndefined();
  expect(step.href).toBe("/scales/major-scale");
});

it("keeps audio off the trial, locked and quiz screens", () => {
  expect(homePreview(resolveNextStep([{ ...here, reason: "trial" }]), null)).toBeUndefined();
  expect(homePreview(resolveNextStep([{ ...here, canAccess: false, reason: "locked" }]), null)).toBeUndefined();
  expect(homePreview(resolveNextStep([{ ...here, practiceCompleted: true }]), null)).toBeUndefined();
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

import { describe, expect, it } from "vitest";
import { BASS_EXERCISES, GUITAR_EXERCISES, PIANO_EXERCISES } from "@/lib/fingerExercises";
import { practiceInterval } from "@/lib/fingerPractice";

describe("finger exercises", () => {
  it("keeps the same notes under both sets of piano fingerings", () => {
    for (const exercise of PIANO_EXERCISES) {
      const [right, left] = exercise.sections;
      expect(right.hand).toBe("R");
      expect(left.hand).toBe("L");
      expect(left.steps.map((s) => s.note)).toEqual(right.steps.map((s) => s.note));
      expect(right.steps.every((s) => /^[A-G]$/.test(s.note))).toBe(true);
    }
  });

  it("keeps guitar and bass patterns on the strings of their own instrument", () => {
    const ids = new Set<string>();
    for (const [list, count] of [[GUITAR_EXERCISES, 6], [BASS_EXERCISES, 4]] as const) {
      expect(list.length).toBeGreaterThan(0);
      for (const exercise of list) {
        expect(ids.has(exercise.id)).toBe(false);
        ids.add(exercise.id);
        expect(exercise.strings).toBe(count);
        expect(exercise.steps.length).toBeGreaterThan(0);
        exercise.steps.forEach((step, i) => {
          expect(step.string >= 1 && step.string <= count).toBe(true);
          expect(step.fret === 0).toBe(step.finger === 0);
          if (count === 4) expect(step.pickFinger).toBe(i % 2 === 0 ? "I" : "M");
        });
      }
    }
  });
});

describe("practice time", () => {
  it("credits only the playing interval across a pause and a quick resume", () => {
    const first = practiceInterval(null, new Date(0), "start");
    expect(first.seconds).toBe(0);
    const pause = practiceInterval(first.lastBeatAt, new Date(5600), "pause");
    expect(pause).toEqual({ seconds: 5, lastBeatAt: null });
    const next = practiceInterval(pause.lastBeatAt, new Date(8000), "start");
    expect(next.seconds).toBe(0);
    expect(practiceInterval(next.lastBeatAt, new Date(12000), "tick").seconds).toBe(4);
    expect(practiceInterval(new Date(5000), new Date(8000), "start").seconds).toBe(0);
  });

  it("carries partial seconds while bounding late and stale heartbeats", () => {
    const first = practiceInterval(new Date(0), new Date(14980), "tick");
    const second = practiceInterval(first.lastBeatAt, new Date(30000), "tick");
    expect(first.seconds + second.seconds).toBe(30);
    expect(practiceInterval(new Date(0), new Date(43000), "tick").seconds).toBe(20);
    expect(practiceInterval(new Date(0), new Date(48000), "tick").seconds).toBe(0);
  });
});

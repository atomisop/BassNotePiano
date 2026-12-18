import { describe, expect, it } from "vitest";
import { ROOT_KEYS, pitchClassOf } from "@/lib/music-theory";
import { EXERCISES, STUDIES, WARM_UP, computerKeys, displayNote, exerciseId, pianoExercise } from "@/lib/piano/exercises";
import { applyNote, createSession, accuracyPercent, targetNote } from "@/lib/piano/practiceScoring";
import { isBlackKey } from "@/lib/piano/notes";

describe("piano studies", () => {
  it("keeps the original warm-up and rejects invalid or inherited IDs", () => {
    expect(WARM_UP.id).toBe("pentatonic-warm-up");
    expect(WARM_UP.notes).toEqual([60, 62, 64, 67, 69, 72]);
    for (const bad of [null, "", "missing", "__proto__", "constructor", "toString", ["first-call"]]) expect(pianoExercise(bad)).toBeNull();
  });

  it("recombines the three phrases exactly as played in the studio preview", () => {
    const parts = ["first-call", "first-answer", "first-return"].flatMap((id) => EXERCISES[id].notes);
    expect(parts).toEqual([60, 64, 67, 69, 67, 64, 62, 64, 67, 72, 69, 67, 64, 62, 60]);
    expect(EXERCISES["first-phrase"].notes).toEqual(parts);
  });

  it("makes every note playable across all twelve keys and scores the whole study", () => {
    expect(Object.keys(EXERCISES)).toHaveLength(ROOT_KEYS.length * STUDIES.length);
    for (const study of STUDIES) {
      for (const root of ROOT_KEYS) {
        const exercise = EXERCISES[exerciseId(study, root)];
        expect(exercise.root).toBe(root);
        expect(isBlackKey(exercise.start) || isBlackKey(exercise.end)).toBe(false);
        const keys = Array.from(computerKeys(exercise.start, exercise.end).values());
        expect(keys).toHaveLength(exercise.end - exercise.start + 1);
        const transpose = (pitchClassOf(root) + 5) % 12 - 5;
        expect(exercise.notes).toEqual(EXERCISES[study.id].notes.map((n) => n + transpose));
        let s = createSession(exercise, "memory");
        exercise.notes.forEach((midi, i) => {
          expect(keys).toContain(midi);
          expect(pitchClassOf(exercise.names[midi].slice(0, -1))).toBe(midi % 12);
          expect(targetNote(s)).toBe(midi);
          s = applyNote(s, midi, i * 400);
        });
        expect(s.finished).toBe(true);
        expect(accuracyPercent(s)).toBe(100);
      }
    }
  });

  it("spells enharmonic notes for the selected key even across an octave boundary", () => {
    expect(EXERCISES["one-octave-Fsharp"].names[77]).toBe("E#5");
    expect(EXERCISES["first-call-Db"].names[73]).toBe("Db5");
    expect(EXERCISES["first-call-Eb"].names[73]).toBe("Db5");
    expect(displayNote(EXERCISES["first-call-Eb"], 61)).toBe("Db4");
    expect(displayNote(EXERCISES["one-octave-Fsharp"], 89)).toBe("E#6");
    expect(EXERCISES["minor-triad-Db"].names[64]).toBe("Fb4");
    expect(EXERCISES["one-octave-B"].names[70]).toBe("A#4");
    expect([...computerKeys(60, 72).keys()].join("")).toBe("awsedftgyhujk");
  });
});

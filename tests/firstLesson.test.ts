import { describe, expect, it } from "vitest";
import { ROOT_KEYS, pitchClassOf } from "@/lib/music-theory";
import { STUDIES, EXERCISES, exerciseId } from "@/lib/piano/exercises";
import { arrangePhrase, FIRST_LESSON } from "@/lib/firstLesson";

describe("public Tizita lesson", () => {
  for (const instrument of ["BASS", "GUITAR", "PIANO"] as const) {
    it(`keeps the original intervals and fits every note on ${instrument}`, () => {
      for (const root of ROOT_KEYS) {
        for (const part of FIRST_LESSON) {
          const shape = STUDIES.find((s) => s.id === part)!;
          const exercise = EXERCISES[exerciseId(shape, root)];
          const { notes, rows, names } = arrangePhrase(exercise, instrument);
          expect(rows).toHaveLength(instrument === "GUITAR" ? 6 : instrument === "BASS" ? 4 : 0);
          expect(new Set(notes.map((note, i) => note - exercise.notes[i])).size).toBe(1);
          notes.forEach((note) => {
            expect(pitchClassOf(names[note])).toBe(note % 12);
            if (instrument === "PIANO") expect(note).toBeGreaterThanOrEqual(exercise.start);
            else expect(rows.some((row) => row.keys.some((key) => key.midi === note))).toBe(true);
          });
        }
      }
    });
  }
});

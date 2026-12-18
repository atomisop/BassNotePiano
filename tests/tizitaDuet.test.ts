import { describe, expect, it } from "vitest";
import { duetId, practiceChoice, practiceLink } from "@/lib/assignmentCatalog";
import { ROOT_KEYS } from "@/lib/music-theory";
import { arrangeDuet, DUET_BEATS, melodyAt } from "@/lib/tizitaDuet";

describe("Tizita duet", () => {
  it("uses the existing 15 notes, with a two-beat ending on each line", () => {
    const { lead } = arrangeDuet("C", "PIANO");
    expect(lead.map((n) => n.midi)).toEqual([60, 64, 67, 69, 67, 64, 62, 64, 67, 72, 69, 67, 64, 62, 60]);
    expect(Array.from({ length: DUET_BEATS }, (_, i) => melodyAt(i))).toEqual([
      0, 1, 2, 3, 4, 4, 5, 6, 7, 8, 9, 9, 10, 11, 12, 13, 14, 14,
    ]);
    expect(melodyAt(-1)).toBeNull();
    expect(melodyAt(18)).toBeNull();
    lead.forEach((note, index) => expect(melodyAt(note.beat)).toBe(index));
  });

  for (const instrument of ["PIANO", "GUITAR", "BASS"] as const) {
    it("fits every lead note on the " + instrument + " and keeps the accompaniment in key", () => {
      const reference = arrangeDuet("C", instrument);
      for (const key of ROOT_KEYS) {
        const { lead, backing, board, partner, exercise } = arrangeDuet(key, instrument);
        const playable = new Set(board.rows.flatMap((row) => row.keys.map((k) => k.midi)));
        for (const note of lead) {
          if (instrument === "PIANO") {
            expect(note.midi).toBeGreaterThanOrEqual(exercise.start);
            expect(note.midi).toBeLessThanOrEqual(exercise.end);
          } else {
            expect(playable.has(note.midi)).toBe(true);
          }
          expect(board.names[note.midi]).toBeTruthy();
        }
        expect(partner).not.toBe(instrument);
        const shift = exercise.tonicMidi - reference.exercise.tonicMidi;
        expect(backing.map((t) => t.midi)).toEqual(reference.backing.map((t) => t.midi + shift));
        expect(new Set(backing.map((n) => n.voice))).toEqual(new Set([partner]));
        for (const note of [...lead, ...backing]) {
          expect([0, 2, 4, 7, 9]).toContain((note.midi - exercise.tonicMidi + 48) % 12);
          expect(note.beat).toBeGreaterThanOrEqual(0);
          expect(note.beat).toBeLessThan(DUET_BEATS);
          expect(note.length).toBeGreaterThan(0);
        }
      }
    });
  }

  it("preserves a teacher’s instrument and key, with no score to submit", () => {
    const choices = new Set<string>();
    for (const instrument of ["PIANO", "GUITAR", "BASS"] as const) {
      for (const root of ROOT_KEYS) {
        const id = duetId(instrument, root);
        choices.add(id);
        expect(practiceChoice(id)).toMatchObject({ instrument, duetRoot: root, scored: false });
        expect(practiceLink({ id: "mine", exerciseId: id })).toBe("/practice?assignment=mine");
      }
    }
    expect(choices.size).toBe(36);
    expect(practiceChoice("duet:GUITAR:X")).toBeNull();
  });
});

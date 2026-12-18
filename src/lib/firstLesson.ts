import { type InstrumentVoice } from "./audio-engine";
import { pitchClassOf } from "./music-theory";
import { midiToName } from "./piano/notes";
import type { PianoExercise } from "./piano/exercises";

// Concert pitch. The first row of a fret diagram is the highest string.
export const OPEN_STRINGS = { GUITAR: [64, 59, 55, 50, 45, 40], BASS: [43, 38, 33, 28] };
export const FIRST_LESSON = ["first-call", "first-answer", "first-return", "first-phrase"] as const;

export function arrangePhrase(exercise: PianoExercise, instrument: InstrumentVoice) {
  const tuning = instrument === "PIANO" ? [] : OPEN_STRINGS[instrument];
  const lowE = tuning.at(-1);
  // Start within the first octave of the lowest string. Shift the five-fret
  // window up when the last note needs more room on the highest string.
  const root = lowE ? lowE + (pitchClassOf(exercise.root) - lowE % 12 + 12) % 12 : exercise.start;
  const shift = lowE ? root - exercise.tonicMidi : 0;
  const notes = exercise.notes.map((note) => note + shift);
  const firstFret = lowE ? Math.max(0, root + 12 - tuning[0] - 4) : 0;
  const frets = Array.from({ length: 5 }, (_, i) => firstFret + i);
  const rows = tuning.map((open, i) => ({
    number: i + 1,
    label: midiToName(open).slice(0, -1),
    keys: frets.map((fret) => ({ fret, midi: open + fret })),
  }));
  const names: Record<number, string> = {};
  exercise.notes.forEach((note) => { names[note + shift] = exercise.names[note].slice(0, -1); });
  return { notes, rows, names, frets };
}

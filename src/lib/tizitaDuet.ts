import type { InstrumentVoice } from "./audio-engine";
import { EXERCISES, exerciseId } from "./piano/exercises";
import type { RootKey } from "./music-theory";
import { arrangePhrase } from "./firstLesson";

export const DUET_TEMPOS = [60, 72, 84, 96, 108, 120] as const;
export const SECTIONS = ["Opening", "Answer", "Return"] as const;
export const COUNT_IN = 3;
export const BEATS_PER_PHRASE = 6;
export const DUET_BEATS = SECTIONS.length * BEATS_PER_PHRASE;
export const MELODY = [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16] as const;

// Each line takes two bars of three. Keep the fifth note for beats two and three.
export function melodyAt(beat: number) {
  if (beat < 0 || beat >= DUET_BEATS || !Number.isInteger(beat)) return null;
  return Math.floor(beat / BEATS_PER_PHRASE) * 5 + Math.min(beat % BEATS_PER_PHRASE, 4);
}

export type DuetTone = {
  midi: number;
  beat: number;
  length: number;
  level: number;
  voice: InstrumentVoice;
};

// Original accompaniment in scale degrees 1, 2, 3, 5 and 6, written as offsets
// from the tonic. Both parts move together when a student changes keys.
const VOICINGS = [
  [0, 7, 12, 16],
  [-3, 4, 7, 12],
  [4, 7, 14, 19],
  [0, 7, 12, 16],
  [-3, 4, 12, 16],
  [0, 7, 12, 16],
] as const;

export function arrangeDuet(root: RootKey, instrument: InstrumentVoice) {
  const exercise = EXERCISES[exerciseId(EXERCISES["first-phrase"].study, root)];
  const board = arrangePhrase(exercise, instrument);
  const partner = instrument === "PIANO" ? "GUITAR" : "PIANO";
  // Leave the register that the student is playing in clear.
  const tonic = exercise.tonicMidi + (instrument === "PIANO" ? -12 : 0);
  const lead: DuetTone[] = board.notes.map((midi, i) => ({
    midi, beat: MELODY[i], length: i % 5 === 4 ? 2.05 : 1.13,
    level: instrument === "BASS" ? .44 : .39, voice: instrument,
  }));
  const backing: DuetTone[] = [];
  VOICINGS.forEach(([low, middle, upper, top], bar) => {
    const voice = (pitch: number, offset: number, length: number, level: number) =>
      backing.push({ midi: tonic + pitch, beat: bar * 3 + offset, length, level, voice: partner });
    voice(low, 0, 2.55, .21);
    voice(middle, .5, 1.65, .115);
    voice(upper, 1, 1.85, .14);
    voice(top, 1.025, 1.75, .095);
    if (bar < VOICINGS.length - 1) {
      voice(middle, 2, .93, .135);
      if (bar % 2 === 1) voice(upper, 2.5, .6, .085);
    } else {
      voice(middle, 1.05, 1.85, .09);
    }
  });
  return { exercise, board, lead, backing, partner };
}

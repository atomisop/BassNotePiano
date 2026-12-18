import { pitchClassOf, ROOT_KEYS, spellDegree, type RootKey } from "@/lib/music-theory";
import { isBlackKey, midiToName } from "./notes";
import type { Exercise } from "./practiceScoring";

// Each line is a short original exercise. The three phrase lines use the notes
// already played on the public Tizita Major preview. No paid lesson is copied.
export const STUDIES = [
  { id: "pentatonic-warm-up", title: "Five-note warm-up", degrees: "1 2 3 5 6 8", tip: "Play up to the next octave. Leave the same space between notes." },
  { id: "first-call", title: "Tizita · Opening", degrees: "1 3 5 6 5", tip: "Sing the first five notes, then play them back." },
  { id: "first-answer", title: "Tizita · Answer", degrees: "3 2 3 5 8", tip: "Listen for the step down at the start and the leap at the end." },
  { id: "first-return", title: "Tizita · Return", degrees: "6 5 3 2 1", tip: "Let the last note ring. Listen for the sense of coming home." },
  { id: "first-phrase", title: "Tizita · Full phrase", degrees: "1 3 5 6 5 3 2 3 5 8 6 5 3 2 1", tip: "Join the three parts without a pause. Then try the same phrase in another key." },
  { id: "one-octave", title: "Major scale", degrees: "1 2 3 4 5 6 7 8", tip: "Aim for an even sound as you move up the scale." },
  { id: "thirds", title: "Thirds up the scale", degrees: "1 3 2 4 3 5 4 6 5 7 6 8", tip: "Skip up a third, then step back one note." },
  { id: "major-triad", title: "Major arpeggio", degrees: "1 3 5 8 5 3 1", tip: "Play one chord tone at a time. Keep the return as steady as the climb." },
  { id: "minor-triad", title: "Minor arpeggio", degrees: "1 b3 5 8 5 b3 1", tip: "Compare this with the major arpeggio in the same key. Listen to the third." },
  { id: "major-minor", title: "Major to minor", degrees: "1 3 5 3 1 b3 5 b3 1", tip: "Keep the first and fifth notes in place as the third drops a half step." },
] as const;

export type Study = (typeof STUDIES)[number];

export interface PianoExercise extends Exercise {
  study: Study;
  root: RootKey;
  tonicMidi: number;
  start: number;
  end: number;
  names: Record<number, string>;
}

export function exerciseId(study: Study, root: RootKey) {
  // Existing C results and saved links retain their original IDs.
  return root === "C" ? study.id : `${study.id}-${root.replace("#", "sharp")}`;
}

function makeExercise(study: Study, root: RootKey): PianoExercise {
  const tonic = pitchClassOf(root);
  const first = 60 + (tonic > 6 ? tonic - 12 : tonic);
  const names: Record<number, string> = {};
  const notes = study.degrees.split(" ").map((degree) => {
    const name = spellDegree(root, degree);
    const offset = degree === "8" ? 12 : (pitchClassOf(name) - tonic + 12) % 12;
    const midi = first + offset;
    // B# belongs in the octave below the sounding C. Cb belongs above the sounding B.
    const spelled = pitchClassOf(name[0]) + [...name.slice(1)].reduce((n, c) => n + (c === "#" ? 1 : -1), 0);
    names[midi] = name + ((midi - spelled) / 12 - 1);
    return midi;
  });
  // Spell every visible black key using the same convention as the phrase.
  // Degrees already assigned above (including E# and Fb) take precedence.
  const flats = root.includes("b") || root === "F" || (study.degrees.includes("b3") && !["B", "E", "F#"].includes(root));
  const labels = flats ? ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] : null;
  for (let midi = first - 1; midi <= first + 13; midi++) {
    if (names[midi]) continue;
    const pitch = notes.find((note) => note % 12 === midi % 12);
    names[midi] = pitch !== undefined ? inOctave(names[pitch], (midi - pitch) / 12)
      : labels ? labels[midi % 12] + (Math.floor(midi / 12) - 1) : midiToName(midi);
  }
  return {
    id: exerciseId(study, root), title: study.title, notes, names, study, root,
    tonicMidi: first,
    start: isBlackKey(first) ? first - 1 : first,
    end: isBlackKey(first) ? first + 13 : first + 12,
  };
}

export const EXERCISES: Record<string, PianoExercise> = Object.fromEntries(
  STUDIES.flatMap((study) => ROOT_KEYS.map((root) => {
    const exercise = makeExercise(study, root);
    return [exercise.id, exercise];
  })),
);

export const WARM_UP = EXERCISES[STUDIES[0].id];
export function pianoExercise(id: unknown): PianoExercise | null {
  return typeof id === "string" && Object.prototype.hasOwnProperty.call(EXERCISES, id) ? EXERCISES[id] : null;
}

function inOctave(spelling: string, shift: number) {
  return spelling.slice(0, -1) + (Number(spelling.at(-1)) + shift);
}

export function displayNote(exercise: PianoExercise, midi: number) {
  if (exercise.names[midi]) return exercise.names[midi];
  // Hardware keyboards can play outside the one-octave on-screen range.
  const visible = exercise.start + ((midi - exercise.start) % 12 + 12) % 12;
  const spelling = exercise.names[visible];
  return inOctave(spelling, (midi - visible) / 12);
}

/** White keys follow the home row. A black key sits between its actual neighbours in any key. */
export function computerKeys(start: number, end: number) {
  const white = "asdfghjkl";
  const black = "wertyuio";
  const map = new Map<string, number>();
  let index = 0;
  for (let midi = start; midi <= end; midi++) {
    const key = isBlackKey(midi) ? black[index - 1] : white[index++];
    if (key) map.set(key, midi);
  }
  return map;
}

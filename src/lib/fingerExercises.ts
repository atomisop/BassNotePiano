/**
 * The daily finger exercises. All of these are standard, widely taught
 * patterns (five-finger positions, the C major scale fingering, the first
 * Hanon exercise, the guitar "spider" and its variations).
 * Fingering conventions: piano 1 = thumb through 5 = little finger; guitar
 * fretting hand 1 = index through 4 = little finger; guitar picking hand
 * T = thumb, I = index, M = middle, R = ring.
 */

export type Hand = "L" | "R";
export type Finger = 1 | 2 | 3 | 4 | 5;

export interface PianoStep {
  note: string;
  finger: Finger;
}

export interface PianoSection {
  hand: Hand;
  label: string;
  steps: PianoStep[];
}

export interface PianoExercise {
  id: string;
  title: string;
  summary: string;
  how: string[];
  bpm: number;
  sections: PianoSection[];
}

const s = (note: string, finger: Finger): PianoStep => ({ note, finger });

export const PIANO_EXERCISES: PianoExercise[] = [
  {
    id: "five-finger",
    title: "Five-finger position",
    summary: "Play from C to G and back, one note per beat.",
    how: [
      "Put your right thumb on middle C and your left little finger on the C an octave below.",
      "Play up and down slowly, one finger per key, with a relaxed, curved hand.",
      "Keep the wrist level. Each finger drops from the knuckle, the others stay still.",
    ],
    bpm: 60,
    sections: [
      { hand: "R", label: "Right hand, up and back", steps: [s("C", 1), s("D", 2), s("E", 3), s("F", 4), s("G", 5), s("F", 4), s("E", 3), s("D", 2), s("C", 1)] },
      { hand: "L", label: "Left hand, up and back", steps: [s("C", 5), s("D", 4), s("E", 3), s("F", 2), s("G", 1), s("F", 2), s("E", 3), s("D", 4), s("C", 5)] },
    ],
  },
  {
    id: "skips",
    title: "Skipping fingers",
    summary: "Skip a key on the way up. Keep each pair even.",
    how: [
      "Play the two notes of each pair one after the other, never together.",
      "Land each finger cleanly before the next one moves. No rushing the second note.",
      "Do the right hand, then the left, then both hands together once it is smooth.",
    ],
    bpm: 66,
    sections: [
      { hand: "R", label: "Right hand", steps: [s("C", 1), s("E", 3), s("D", 2), s("F", 4), s("E", 3), s("G", 5), s("E", 3), s("F", 4), s("D", 2), s("E", 3), s("C", 1)] },
      { hand: "L", label: "Left hand", steps: [s("C", 5), s("E", 3), s("D", 4), s("F", 2), s("E", 3), s("G", 1), s("E", 3), s("F", 2), s("D", 4), s("E", 3), s("C", 5)] },
    ],
  },
  {
    id: "c-scale",
    title: "C major scale, one octave",
    summary: "Play from C to the next C. Keep the beat as you cross your thumb.",
    how: [
      "Tuck your right thumb under your middle finger to play F.",
      "Cross your left middle finger over your thumb to play A.",
      "Come back down the same way. Keep the hand quiet while the thumb tucks.",
    ],
    bpm: 72,
    sections: [
      { hand: "R", label: "Right hand, up", steps: [s("C", 1), s("D", 2), s("E", 3), s("F", 1), s("G", 2), s("A", 3), s("B", 4), s("C", 5)] },
      { hand: "L", label: "Left hand, up", steps: [s("C", 5), s("D", 4), s("E", 3), s("F", 2), s("G", 1), s("A", 3), s("B", 2), s("C", 1)] },
    ],
  },
  {
    id: "hanon-1",
    title: "Hanon No. 1 (C major)",
    summary: "Start two octaves apart. Play eight notes from C, then eight from D.",
    how: [
      "Right hand starts on middle C with finger 1, left hand two octaves lower with finger 5.",
      "Each group climbs with the stretch between the first two notes, then comes back down.",
      "Use the same touch for each note, even when your hand shifts.",
    ],
    bpm: 60,
    sections: [
      {
        hand: "R",
        label: "Right hand, first two groups",
        steps: [s("C", 1), s("E", 2), s("F", 3), s("G", 4), s("A", 5), s("G", 4), s("F", 3), s("E", 2), s("D", 1), s("F", 2), s("G", 3), s("A", 4), s("B", 5), s("A", 4), s("G", 3), s("F", 2)],
      },
      {
        hand: "L",
        label: "Left hand, first two groups",
        steps: [s("C", 5), s("E", 4), s("F", 3), s("G", 2), s("A", 1), s("G", 2), s("F", 3), s("E", 4), s("D", 5), s("F", 4), s("G", 3), s("A", 2), s("B", 1), s("A", 2), s("G", 3), s("F", 4)],
      },
    ],
  },
  {
    id: "arpeggio",
    title: "C major arpeggio",
    summary: "Play C, E, G and the higher C, then come back down.",
    how: [
      "Use fingers 1, 2, 3 and 5 with your right hand. Use 5, 3, 2 and 1 with your left.",
      "Let the arm follow the hand across the keys. Do not twist the fingers to reach.",
      "Keep the notes even in length and volume.",
    ],
    bpm: 66,
    sections: [
      { hand: "R", label: "Right hand", steps: [s("C", 1), s("E", 2), s("G", 3), s("C", 5), s("G", 3), s("E", 2), s("C", 1)] },
      { hand: "L", label: "Left hand", steps: [s("C", 5), s("E", 3), s("G", 2), s("C", 1), s("G", 2), s("E", 3), s("C", 5)] },
    ],
  },
];


export interface GuitarStep {
  /** 1 is the highest string. Low E is 4 on bass and 6 on guitar. */
  string: number;
  fret: number;
  /** Fretting finger 1-4, 0 for an open string. */
  finger: 0 | 1 | 2 | 3 | 4;
  /** Pick direction: D = down, U = up. */
  pick?: "D" | "U";
  /** Picking-hand finger for fingerstyle: T thumb, I index, M middle, R ring. */
  pickFinger?: "T" | "I" | "M" | "R";
}

export interface GuitarExercise {
  id: string;
  title: string;
  summary: string;
  how: string[];
  bpm: number;
  steps: GuitarStep[];
  strings: 4 | 6;
}

const g = (string: number, fret: number, finger: GuitarStep["finger"], extra: Partial<GuitarStep> = {}): GuitarStep => ({ string, fret, finger, ...extra });
const alt = (i: number): "D" | "U" => (i % 2 === 0 ? "D" : "U");

export const GUITAR_EXERCISES: GuitarExercise[] = [
  {
    id: "spider",
    title: "Spider 1-2-3-4",
    summary: "One finger per fret across four frets. Repeat on every string.",
    how: [
      "Index on fret 5, middle on 6, ring on 7, pinky on 8, played one after another.",
      "Pick down, up, down, up. Move to the next string and repeat.",
      "Keep each finger close to the fret wire and the wrist straight. Use a steady tempo.",
    ],
    bpm: 60,
    strings: 6,
    steps: [5, 6, 7, 8].map((fret, i) => g(6, fret, (i + 1) as 1 | 2 | 3 | 4, { pick: alt(i) })),
  },
  {
    id: "permutation",
    title: "Finger order 1-3-2-4",
    summary: "Use frets 5, 7, 6 and 8 in that order.",
    how: [
      "Play fret 5 with 1, fret 7 with 3, fret 6 with 2, fret 8 with 4.",
      "Then try 1-2-4-3 and 4-2-3-1. The picking stays strictly down, up, down, up.",
      "If a finger lags, slow the metronome until all four notes ring evenly.",
    ],
    bpm: 56,
    strings: 6,
    steps: [
      g(6, 5, 1, { pick: "D" }),
      g(6, 7, 3, { pick: "U" }),
      g(6, 6, 2, { pick: "D" }),
      g(6, 8, 4, { pick: "U" }),
    ],
  },
  {
    id: "staircase",
    title: "String staircase",
    summary: "One finger per string, climbing across the neck.",
    how: [
      "Play fret 5 on the 6th string with 1, fret 6 on the 5th with 2, fret 7 on the 4th with 3, fret 8 on the 3rd with 4.",
      "Then come back down the same way. This trains the hand to move across strings.",
      "Alternate pick the whole time and keep the notes ringing evenly.",
    ],
    bpm: 56,
    strings: 6,
    steps: [g(6, 5, 1, { pick: "D" }), g(5, 6, 2, { pick: "U" }), g(4, 7, 3, { pick: "D" }), g(3, 8, 4, { pick: "U" }), g(3, 8, 4, { pick: "D" }), g(4, 7, 3, { pick: "U" }), g(5, 6, 2, { pick: "D" }), g(6, 5, 1, { pick: "U" })],
  },
  {
    id: "open-strings",
    title: "Open strings",
    summary: "Pick down and up once on each open string.",
    how: [
      "Pick each string twice from low E to high E. Keep your fingers off the frets.",
      "Move your wrist a little and keep the pick close to the strings.",
      "Count out loud with the metronome so the up-strokes are as even as the down-strokes.",
    ],
    bpm: 72,
    strings: 6,
    steps: [6, 5, 4, 3, 2, 1].flatMap((str) => [g(str, 0, 0, { pick: "D" }), g(str, 0, 0, { pick: "U" })]),
  },
  {
    id: "pima",
    title: "Fingerstyle T-I-M-R",
    summary: "Thumb, index, middle, ring on separate strings.",
    how: [
      "Thumb (T) plays the 5th string, index (I) the 3rd, middle (M) the 2nd, ring (R) the 1st.",
      "Rest the fingers on their strings first, then pluck and let each finger come back to rest.",
      "After the ring finger, play middle and index before starting again.",
    ],
    bpm: 60,
    strings: 6,
    steps: [
      g(5, 0, 0, { pickFinger: "T" }),
      g(3, 0, 0, { pickFinger: "I" }),
      g(2, 0, 0, { pickFinger: "M" }),
      g(1, 0, 0, { pickFinger: "R" }),
      g(2, 0, 0, { pickFinger: "M" }),
      g(3, 0, 0, { pickFinger: "I" }),
    ],
  },
];

// Bass tab reads high to low. Plucking letters and fretting numbers
// are independent, even when both alternate on the same string.
const pluck = (i: number): "I" | "M" => i % 2 === 0 ? "I" : "M";

export const BASS_EXERCISES: GuitarExercise[] = [
  {
    id: "bass-open",
    title: "Open strings",
    summary: "Alternate index and middle fingers. Play each open string twice.",
    how: [
      "Start on low E, the thickest string. Leave your fingers off the frets.",
      "Pluck once with your index finger and once with your middle finger.",
      "Move to A, then D and G. Mute each string when you leave it.",
    ],
    bpm: 60,
    strings: 4,
    steps: [4, 3, 2, 1].flatMap((str) => [g(str, 0, 0, { pickFinger: "I" }), g(str, 0, 0, { pickFinger: "M" })]),
  },
  {
    id: "bass-spider",
    title: "Four fingers on E",
    summary: "Play frets 5 through 8 on low E, one finger per fret.",
    how: [
      "Place your index finger just behind fret 5 on the E string.",
      "Use your middle, ring and little fingers for frets 6, 7 and 8.",
      "Alternate your plucking fingers. Let your hand shift if the reach feels wide.",
    ],
    bpm: 56,
    strings: 4,
    steps: ([1, 2, 3, 4] as const).map((finger, i) => g(4, 4 + finger, finger, { pickFinger: pluck(i) })),
  },
  {
    id: "bass-crossing",
    title: "String crossings",
    summary: "Stay on fret 5 as you cross from E to G and back.",
    how: [
      "Play fret 5 on the E string with your index finger.",
      "Lift just enough to stop the note as you move across A, D and G.",
      "Play G twice before returning. Keep alternating your plucking fingers.",
    ],
    bpm: 64,
    strings: 4,
    steps: [4, 3, 2, 1, 1, 2, 3, 4].map((str, i) => g(str, 5, 1, { pickFinger: pluck(i) })),
  },
  {
    id: "bass-permutation",
    title: "Finger order 1-3-2-4",
    summary: "Play frets 5, 7, 6 and 8 on the A string.",
    how: [
      "Start with your index finger on fret 5, then play fret 7 with your ring finger.",
      "Step back to fret 6 with your middle finger and finish on fret 8 with your little finger.",
      "Keep the E string quiet and play each note for a full beat.",
    ],
    bpm: 52,
    strings: 4,
    steps: ([1, 3, 2, 4] as const).map((finger, i) => g(3, 4 + finger, finger, { pickFinger: pluck(i) })),
  },
];

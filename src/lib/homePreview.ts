import type { PrimaryInstrument } from "@prisma/client";
import { notesToAscendingMidi, voiceForInstrument, type InstrumentVoice } from "./audio-engine";
import { BASS_EXERCISES, GUITAR_EXERCISES, PIANO_EXERCISES } from "./fingerExercises";
import { OPEN_STRINGS } from "./firstLesson";
import { parsePracticeSelection } from "./keyPracticeRules";
import { pitchClassOf, spellScale } from "./music-theory";
import type { NextStep } from "./next-step";
import { midiToName } from "./piano/notes";

export type HomePreview = {
  notes: string[];
  pitches: number[];
  tempo: number;
  voice: InstrumentVoice;
  exercise?: string;
};

// Share the starting exercise and tuning with Practice. Hearing a preview never
// starts the daily timer, records a score or changes any access decision.
function opening(voice: InstrumentVoice): HomePreview {
  if (voice === "PIANO") {
    const exercise = PIANO_EXERCISES[0];
    const notes = exercise.sections[0].steps.slice(0, 5).map((step) => step.note);
    return { voice, notes, pitches: notes.map((note) => 60 + pitchClassOf(note)), tempo: exercise.bpm, exercise: exercise.title };
  }
  const exercise = voice === "GUITAR" ? GUITAR_EXERCISES[0] : BASS_EXERCISES[0];
  const pitches = exercise.steps.map(({ string, fret }) => OPEN_STRINGS[voice][string - 1] + fret);
  return { voice, pitches, notes: pitches.map((midi) => midiToName(midi).slice(0, -1)), tempo: exercise.bpm, exercise: exercise.title };
}

export function homePreview(step: NextStep, primary: PrimaryInstrument | null): HomePreview | undefined {
  if (!step.scale?.canAccess || step.scale.reason === "trial") return;
  if (step.kind === "log-practice" && step.href.startsWith("/practice?next=")) {
    return opening(voiceForInstrument(primary));
  }
  if (step.kind !== "read-module" && step.kind !== "log-practice") return;
  const params = new URLSearchParams(step.href.split("?")[1]);
  const selection = parsePracticeSelection(params.get("instrument"), params.get("key"));
  const voice = voiceForInstrument(selection?.instrument ?? primary);
  const formula = step.scale.scaleGroup.formula;
  if (!formula) return;
  try {
    const notes = spellScale(selection?.key ?? "C", formula).notes.slice(0, 5);
    const pitches = notesToAscendingMidi(notes, voice === "BASS" ? 2 : voice === "GUITAR" ? 3 : 4);
    return { voice, notes, pitches, tempo: 84 };
  } catch {
    // A custom scale can still be opened if its notation can't be played here.
    return;
  }
}

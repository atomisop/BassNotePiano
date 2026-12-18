"use client";

import { Fragment } from "react";
import { PianoKeyboard } from "@/components/piano/PianoKeyboard";
import type { InstrumentVoice } from "@/lib/audio-engine";
import type { arrangePhrase } from "@/lib/firstLesson";
import type { PianoExercise } from "@/lib/piano/exercises";
import { midiToName } from "@/lib/piano/notes";
import "./duet.css";

export const instruments = { PIANO: "Piano", GUITAR: "Guitar", BASS: "Bass" } as const;

export function PhraseInstrument({ exercise, instrument, board, target, pressed, play, release }: {
  exercise: PianoExercise;
  instrument: InstrumentVoice;
  board: ReturnType<typeof arrangePhrase>;
  target: number | null;
  pressed: ReadonlySet<number>;
  play: (midi: number) => void;
  release: (midi: number) => void;
}) {
  const { names, rows, frets } = board;
  const targetString = rows.find((row) => row.keys.some((key) => key.midi === target));
  return !rows.length ? (
    <div className="piano-frame">
      <PianoKeyboard startMidi={exercise.start} endMidi={exercise.end} names={exercise.names} target={target}
        showLabels pressed={pressed} onNoteOn={play} onNoteOff={release} />
    </div>
  ) : (
    <div className="trial-frets" role="group" aria-label={instruments[instrument] + " fretboard"}>
      <span aria-hidden />
      {frets.map((number) => <span key={number}>{number === 0 ? "Open" : number}</span>)}
      {rows.map((row) => (
        <Fragment key={row.number}>
          <b>{row.label}</b>
          {row.keys.map((key) => (
            <button type="button" key={key.fret} onClick={() => play(key.midi)}
              data-target={target === key.midi && targetString?.number === row.number} data-midi={key.midi}
              aria-label={`String ${row.number}, ${row.label}, fret ${key.fret}, ${names[key.midi] ?? midiToName(key.midi)}`}>
              <span>{names[key.midi]}</span>
            </button>
          ))}
        </Fragment>
      ))}
    </div>
  );
}

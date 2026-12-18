"use client";

import { useEffect, useRef, useState } from "react";
import { ensureAudioReady, playSequence, stopPlayback, type InstrumentVoice } from "@/lib/audio-engine";
import { earFeedback, earPhrase, emptyEarRun, matchByEar, type EarPitch } from "@/lib/earTraining";
import { Play, RotateCcw } from "@/components/ui/appIcons";
import "./earTraining.css";

export function useEarTraining(enabled: boolean, voice: InstrumentVoice, pitches: EarPitch[]) {
  const [round, setRound] = useState(0);
  const [run, setRun] = useState(emptyEarRun);
  const [step, setStep] = useState(-1);
  const [heard, setHeard] = useState(false);
  const [error, setError] = useState(false);
  const ticket = useRef(0);
  const active = useRef(false);
  const pitchKey = pitches.map(p => p.midi).join("/");
  const phrase = earPhrase(pitches, round);
  const finished = run.index === phrase.length;
  const playing = step >= 0;

  useEffect(() => {
    if (!enabled) return;
    setRound(0);
    setRun(emptyEarRun);
    setHeard(false);
    setStep(-1);
    setError(false);
    function cancel() {
      ticket.current++;
      if (active.current) stopPlayback();
      active.current = false;
    }
    function hide() {
      if (!document.hidden) return;
      cancel();
      setStep(-1);
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      cancel();
    };
  }, [enabled, voice, pitchKey]);

  async function play(notes: EarPitch[]) {
    if (!enabled || !notes.length) return;
    const id = ++ticket.current;
    setError(false);
    if (active.current) {
      stopPlayback();
      active.current = false;
      setStep(-1);
      return;
    }
    active.current = true;
    setStep(0);
    const ready = await ensureAudioReady().catch(() => false);
    if (id !== ticket.current) return;
    if (!ready) {
      active.current = false;
      setStep(-1);
      setError(true);
      return;
    }
    playSequence(notes.map(item => item.midi), {
      voice, tempo: 88,
      onStep: i => { if (id === ticket.current) setStep(i); },
      onEnd: () => {
        if (id !== ticket.current) return;
        active.current = false;
        setStep(-1);
        setHeard(true);
      },
    });
  }

  function input(midi: number) {
    if (active.current) return false;
    if (heard) setRun(current => matchByEar(phrase, current, midi));
    return true;
  }

  function next() {
    if (active.current) return;
    setRun(emptyEarRun);
    setHeard(false);
    setRound(round + 1);
    void play(earPhrase(pitches, round + 1));
  }

  return {
    phrase, playing, step, finished, run, error, heard, input, next,
    listen: () => play(phrase),
    hint: () => setRun(current => ({ ...current, hint: true })),
  };
}

export function EarControls({ game }: { game: ReturnType<typeof useEarTraining> }) {
  const { phrase, playing, step, finished, run, error, heard } = game;
  return (
    <div className="ear-practice">
      <div>
        <button type="button" className="ear-play" onClick={() => void game.listen()}>
          {playing ? <span className="ear-stop" aria-hidden /> : heard ? <RotateCcw size={16} aria-hidden /> : <Play size={16} weight="fill" aria-hidden />}
          {playing ? "Stop" : heard ? "Replay" : "Listen"}
        </button>
        <ol aria-label="Phrase">
          {phrase.map((note, i) => {
            const known = !playing && heard && (i === 0 || i < run.index || (i === run.index && run.hint));
            return <li key={i} aria-current={i === (playing ? step : heard ? run.index : -1) ? "step" : undefined}
              data-done={heard && i < run.index} aria-label={known ? note.name : "Note " + (i + 1)}>{known ? note.name : "•"}</li>;
          })}
        </ol>
      </div>
      <div>
        <p role="status">{error ? "Sound is unavailable. Check your browser and try again."
          : playing ? "Listen. Play it back when the sound stops."
          : heard ? earFeedback(phrase, run)
          : "Listen, then play the notes back."}</p>
        {!playing && heard && (finished
          ? <button type="button" onClick={game.next}>Next phrase</button>
          : run.index > 0 && !run.hint && <button type="button" onClick={game.hint}>Hint</button>)}
      </div>
    </div>
  );
}

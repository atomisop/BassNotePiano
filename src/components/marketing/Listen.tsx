"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronDown, Play } from "@/components/ui/appIcons";
import { EarControls, useEarTraining } from "@/components/practice/EarTraining";
import { DUET_INSTRUCTIONS, DuetPlayer } from "@/components/practice/DuetPlayer";
import { PhraseInstrument, instruments } from "@/components/practice/PhraseInstrument";
import { playRecording } from "@/lib/duetTrack";
import { melodyAt } from "@/lib/tizitaDuet";
import { ensureAudioReady, isAudioSupported, playNote, playSequence, stopPlayback, type InstrumentVoice } from "@/lib/audio-engine";
import { arrangePhrase, FIRST_LESSON } from "@/lib/firstLesson";
import { ROOT_KEYS, type RootKey } from "@/lib/music-theory";
import { EXERCISES, exerciseId, type PianoExercise } from "@/lib/piano/exercises";
import { applyNote, createSession, targetNote } from "@/lib/piano/practiceScoring";

const parts = ["Opening", "Answer", "Return", "Full phrase", "Play by ear", "Duet"];
const bars = [4,7,11,6,14,22,10,8,15,20,26,16,9,7,14,21,10,16,20,12,7,8,16,23,12,6,13,10,7,4];

export function Listen({ startWithDuet = false }: { startWithDuet?: boolean }) {
  const [instrument, setInstrument] = useState<InstrumentVoice>("PIANO");
  const [part, setPart] = useState(startWithDuet ? 5 : 0);
  const [root, setRoot] = useState<RootKey>("C");
  const [recorded, setRecorded] = useState(false);
  useEffect(() => { setRecorded(!isAudioSupported()); }, []);
  const byEar = part === 4;
  const duet = part === 5;
  const nextPart = part === 3 && recorded ? 5 : part + 1;
  const study = EXERCISES[FIRST_LESSON[part] ?? "first-phrase"].study;
  const exercise = EXERCISES[exerciseId(study, root)];
  return (
    <section id="try-it" className="site-frame public-section first-lesson" aria-labelledby="try-heading" tabIndex={-1}>
      <div className="trial-intro">
        <p className="session-caption">Free lesson</p>
        <h2 className="site-heading" id="try-heading">{duet ? "Tizita Major duet" : "Play Tizita Major"}</h2>
        <p>{duet ? DUET_INSTRUCTIONS :
          byEar ? "How much can you play back? Start with three notes and work up to five." :
          recorded ? "Listen to the recording. Follow the highlighted notes on your instrument or tap to practice silently." :
          "Listen, then play the highlighted notes. Change the key to fit a singer’s range."}</p>
        <div className="trial-switch" role="group" aria-label="Choose an instrument">
          {(Object.entries(instruments) as [InstrumentVoice, string][]).map(([id, name]) => (
            <button key={id} type="button" aria-pressed={instrument === id} onClick={() => setInstrument(id)}>{name}</button>
          ))}
        </div>
      </div>
      <div className="trial-player">
        <div className="trial-controls">
          <label>
            <span className="sr-only">Phrase</span>
            <select value={part} onChange={(e) => setPart(Number(e.target.value))}>
              {parts.map((name, index) => <option key={name} value={index} disabled={index === 4 && recorded}>{index + 1}. {name}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden />
          </label>
          <label>
            <span className="sr-only">Key</span>
            <select value={root} onChange={(e) => setRoot(e.target.value as RootKey)}>
              {ROOT_KEYS.map((key) => <option key={key} value={key}>Key of {key}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden />
          </label>
        </div>
        {duet ? (
          <DuetPlayer root={root} instrument={instrument} />
        ) : (
          <PhraseBoard key={instrument + exercise.id + part} byEar={byEar} exercise={exercise} instrument={instrument}
            part={part} next={() => setPart(nextPart)} nextLabel={part === 3 ? parts[nextPart] : "Next part"} />
        )}
      </div>
    </section>
  );
}

function PhraseBoard({ exercise, instrument, next, nextLabel, byEar, part }: {
  part: number;
  byEar: boolean;
  exercise: PianoExercise;
  instrument: InstrumentVoice;
  next: () => void;
  nextLabel: string;
}) {
  const board = useMemo(() => arrangePhrase(exercise, instrument), [exercise, instrument]);
  const { names, notes, rows } = board;
  const pitches = useMemo(() => [...new Set(notes)].sort((a, b) => a - b).map(midi => ({ midi, name: names[midi] })), [notes, names]);
  const ear = useEarTraining(byEar, instrument, pitches);
  const [session, setSession] = useState(() => createSession({ ...exercise, notes }, "guided"));
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set());
  const [step, setStep] = useState(-1);
  const [error, setError] = useState(false);
  const generation = useRef(0);
  const recording = useRef<(() => void) | null>(null);
  const playing = step >= 0;
  const target = byEar ? null : playing ? notes[step] : targetNote(session);
  const targetString = rows.find((row) => row.keys.some((key) => key.midi === target));
  const fret = targetString?.keys.find((key) => key.midi === target)?.fret;
  const cue = target === null ? "" : names[target] + (targetString ? ` · String ${targetString.number}, ${fret ? "fret " + fret : "open"}` : "");

  useEffect(() => {
    const stop = () => {
      ++generation.current;
      recording.current?.();
      recording.current = null;
      stopPlayback();
    };
    const hide = () => {
      if (document.hidden) { stop(); setStep(-1); setPressed(new Set()); }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, []);

  function stop() {
    ++generation.current;
    recording.current?.();
    recording.current = null;
    stopPlayback();
    setStep(-1);
  }

  async function toggle() {
    if (playing) return stop();
    const ticket = ++generation.current;
    setError(false);
    setStep(0);
    if (!isAudioSupported()) {
      recording.current = playRecording({
        root: exercise.root, instrument, excerpt: part,
        onBeat: (beat) => {
          const note = melodyAt(beat);
          if (note !== null) setStep(part === 3 ? note : note % 5);
        },
        onEnd: () => setStep(-1),
        onError: () => { setError(true); setStep(-1); },
      });
      return;
    }
    const ready = await ensureAudioReady().catch(() => false);
    if (ticket !== generation.current) return;
    if (!ready) {
      setError(true);
      setStep(-1);
      return;
    }
    playSequence(notes, { voice: instrument, tempo: 92, onStep: setStep, onEnd: () => setStep(-1) });
  }

  function play(midi: number) {
    if (byEar && !ear.input(midi)) return;
    if (playing) stop();
    const ticket = generation.current;
    if (isAudioSupported()) void ensureAudioReady().then((ready) => {
      if (ticket !== generation.current) return;
      if (ready) playNote(midi, .5, instrument);
      setError(!ready);
    }).catch(() => { if (ticket === generation.current) setError(true); });
    if (!rows.length) setPressed(new Set([midi]));
    if (byEar) return;
    const now = performance.now();
    setSession((current) => applyNote(current, midi, now));
  }

  function reset() {
    stop();
    setSession(createSession({ ...exercise, notes }, "guided"));
  }

  return (
    <>
      {byEar ? <EarControls game={ear} /> : (
        <div className="trial-line" aria-label="Phrase notes">
          {notes.map((note, i) => (
            <span key={i} aria-current={i === (playing ? step : session.position) ? "step" : undefined}
              data-done={!playing && session.position > i}>{names[note]}</span>
          ))}
        </div>
      )}
      <PhraseInstrument exercise={exercise} instrument={instrument} board={board} target={target}
        pressed={pressed} play={play} release={() => setPressed(new Set())} />
      {byEar ? (
        <div className="ear-next">
          <Link className="site-link" href={`/register?instrument=${instruments[instrument].toLowerCase()}`}>Start lessons <ArrowRight aria-hidden size={16} /></Link>
        </div>
      ) : (
        <>
          <div className="trial-response">
            <p role="status">
              {playing ? `Listen for ${cue}` : session.finished ? `You played all ${notes.length} notes.` :
                session.last?.result === "wrong" ? `Try ${cue} again.` : `Play ${cue}`}
            </p>
            {session.attempts > 0 && <button type="button" onClick={reset}>Start over</button>}
          </div>
          <div className="trial-foot">
            <button type="button" onClick={toggle} className="trial-listen"
              aria-label={playing ? "Stop Tizita Major" : `Listen to Tizita Major on ${instruments[instrument].toLowerCase()}`}>
              {playing ? <span className="listen-stop" aria-hidden /> : <Play size={16} weight="fill" aria-hidden />}
              {playing ? "Stop" : "Listen"}
              <span className="listen-wave" aria-hidden>
                {bars.map((height, i) => <span key={i} style={{ height }} data-lit={i < Math.ceil(bars.length * (step + 1) / notes.length)} />)}
              </span>
            </button>
            {session.finished ? (
              <button type="button" className="site-link" onClick={next}>{nextLabel} <ArrowRight aria-hidden size={16} /></button>
            ) : <span>{session.position} of {notes.length} notes</span>}
          </div>
        </>
      )}
      {error && <p role="alert">Sound is unavailable. Check your browser and try again.</p>}
    </>
  );
}

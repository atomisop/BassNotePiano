"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Minus, Pause, Play, Plus, Volume2, VolumeX } from "@/components/ui/appIcons";
import { buttonVariants } from "@/components/ui/button";
import { Celebrate } from "@/components/ui/Celebrate";
import { useMetronome, METRONOME_MAX_BPM, METRONOME_MIN_BPM } from "@/components/scales/useMetronome";
import { BASS_EXERCISES, GUITAR_EXERCISES, PIANO_EXERCISES } from "@/lib/fingerExercises";
import { DAILY_GOAL_SECONDS, type FingerPracticeStatus } from "@/lib/fingerPracticeConstants";
import { useWakeLock } from "@/hooks/useWakeLock";
import { PracticeHeader, TeacherCue, type PlayerTask } from "./PracticeHeader";
import { PianoScore, StringScore } from "./ExerciseScore";
import { usePracticeTimer, type SavePractice } from "./usePracticeTimer";

const exercises = { PIANO: PIANO_EXERCISES, GUITAR: GUITAR_EXERCISES, BASS: BASS_EXERCISES };
type Instrument = keyof typeof exercises;
const instruments = [
  { id: "PIANO", label: "Piano" },
  { id: "GUITAR", label: "Guitar" },
  { id: "BASS", label: "Bass" },
] satisfies { id: Instrument; label: string }[];

function mmss(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function PracticeClient({
  initialStatus, defaultInstrument, onBeat, nextHref, task,
}: {
  task?: PlayerTask | null;
  nextHref?: string | null;
  initialStatus: FingerPracticeStatus;
  defaultInstrument: Instrument;
  onBeat: SavePractice;
}) {
  const tools = useRef<HTMLDivElement>(null);
  const [instrument, setInstrument] = useState(defaultInstrument);
  const [exerciseId, setExerciseId] = useState(task?.exerciseId ?? exercises[defaultInstrument][0].id);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [away, setAway] = useState(false);
  const choices = exercises[instrument];
  const exercise = choices.find((e) => e.id === exerciseId) ?? choices[0];
  const stepCount = "sections" in exercise ? exercise.sections[0].steps.length : exercise.steps.length;
  const timer = usePracticeTimer(initialStatus, onBeat);
  const { running, pause, seconds, status } = timer;
  const { held } = useWakeLock(running);
  const advance = useCallback(() => {
    if (running) setActiveStep((s) => ((s ?? -1) + 1) % stepCount);
  }, [running, stepCount]);
  const metronome = useMetronome(advance, exercise.bpm);
  const { bpm, setBpm, muted, setMuted, supported, stop, running: clicking } = metronome;

  // Use the audio clock even when muted. A visual-only timer serves
  // browsers without Web Audio support.
  useEffect(() => {
    if (!running || supported) return;
    const id = setInterval(advance, 60_000 / bpm);
    return () => clearInterval(id);
  }, [running, supported, bpm, advance]);

  useEffect(() => {
    if (!running && !clicking) return;
    function hide() {
      if (document.visibilityState !== "hidden") return;
      if (running) {
        pause();
        setAway(true);
      }
      stop();
    }
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [running, clicking, pause, stop]);

  function choose(next: Instrument, id: string) {
    if (next === instrument && exerciseId === id) return;
    const item = exercises[next].find((e) => e.id === id) ?? exercises[next][0];
    setInstrument(next);
    setExerciseId(item.id);
    setBpm(item.bpm);
    setActiveStep(null);
  }

  function toggleTimer() {
    if (running) {
      pause();
      stop();
      return;
    }
    setAway(false);
    timer.start();
    // Beneath the mobile navigation, keep the pulse, pause and notes in view together.
    window.requestAnimationFrame(() => {
      const bar = tools.current;
      const score = bar?.parentElement?.querySelector(".exercise-score");
      const scroller = bar?.closest("#app-scroll");
      if (!bar || !score || !scroller) return;
      const bottom = scroller.getBoundingClientRect().bottom - (window.innerWidth < 1024 ? 82 : 24);
      const offset = Math.min(score.getBoundingClientRect().bottom - bottom, bar.getBoundingClientRect().top - 76);
      if (offset > 5) scroller.scrollBy({ top: offset, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
    if (clicking) stop();
    if (supported) metronome.start();
    else if (activeStep === null) setActiveStep(0);
  }

  function toggleBeat() {
    if (running) setMuted(!muted);
    else if (clicking) stop();
    else {
      metronome.start();
      setMuted(false);
    }
  }

  const done = status.completedToday;
  const beatLabel = !supported ? "No audio" : running ? (muted ? "Unmute" : "Mute") : clicking ? "Stop beat" : "Play beat";
  const timerLabel = running ? "Pause" : done ? "Practice more" : seconds || away ? "Resume practice" : "Start practice";

  return (
    <div className="practice-space">
      <PracticeHeader />
      {task?.exerciseId === exercise.id && <TeacherCue task={task} />}
      <div className="practice-lesson">
        <div className="exercise-choose">
          <label className="exercise-menu">
            <span className="sr-only">Instrument</span>
            <select data-bare value={instrument} onChange={(event) => {
              const value = event.target.value as Instrument;
              choose(value, exercises[value][0].id);
            }}>
              {instruments.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
            </select>
            <ChevronDown aria-hidden size={17} />
          </label>
          <label className="exercise-menu">
            <span className="sr-only">Exercise</span>
            <select data-bare value={exerciseId} onChange={(e) => choose(instrument, e.target.value)}>
              {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.title}</option>)}
            </select>
            <ChevronDown aria-hidden size={17} />
          </label>
        </div>
        <p className="exercise-summary">{exercise.summary}</p>

        <div ref={tools} className="practice-tools">
          <section className="daily-timer" aria-label="Daily practice">
            <div className="timer-readout">
              <h2>{done ? "Goal reached" : "Today"}</h2>
              <div className="timer-value" role="progressbar" aria-label="Practice today"
                aria-valuemin={0} aria-valuemax={DAILY_GOAL_SECONDS} aria-valuenow={seconds}
                aria-valuetext={`${mmss(seconds)} of ${mmss(DAILY_GOAL_SECONDS)}`}>
                <b>{mmss(seconds)}</b><span> / {mmss(DAILY_GOAL_SECONDS)}</span>
                <i><span style={{ width: `${seconds * 100 / DAILY_GOAL_SECONDS}%` }} /></i>
              </div>
            </div>
            <button type="button" onClick={toggleTimer} className={buttonVariants({ variant: done && !running ? "secondary" : "primary", size: "lg", className: "timer-toggle" })}>
              {running ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
              {timerLabel}
            </button>
          </section>
          <section className="tempo-panel" aria-label="Metronome">
            <div className="tempo-line">
              <button type="button" className="tempo-adjust" aria-label="Slower" disabled={bpm <= METRONOME_MIN_BPM} onClick={() => setBpm(bpm - 4)}>
                <Minus size={16} aria-hidden />
              </button>
              <div className="tempo-value">
                <span aria-live="polite"><b>{bpm}</b> BPM</span>
                <div className="metronome-beats" aria-hidden>
                  {Array.from({ length: metronome.beatsPerBar }, (_, i) => (
                    <i key={i} data-active={clicking && metronome.beat === i} />
                  ))}
                </div>
              </div>
              <button type="button" className="tempo-adjust" aria-label="Faster" disabled={bpm >= METRONOME_MAX_BPM} onClick={() => setBpm(bpm + 4)}>
                <Plus size={16} aria-hidden />
              </button>
              <button type="button" onClick={toggleBeat} disabled={!supported} className="beat-toggle"
                aria-label={beatLabel + (supported ? running ? " metronome" : " without timer" : "")}>
                {muted || !supported ? <VolumeX size={17} aria-hidden /> : <Volume2 size={17} aria-hidden />}
                {beatLabel}
              </button>
            </div>
            <input type="range" aria-label="Tempo in beats per minute" className="tempo-slider"
              aria-valuetext={bpm + " beats per minute"}
              min={METRONOME_MIN_BPM} max={METRONOME_MAX_BPM} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} />
          </section>
        </div>

        {timer.syncError ? (
          <p role="alert" className="practice-message">Practice time hasn’t synced. <button type="button" onClick={timer.retry}>Try again</button></p>
        ) : away ? (
          <p role="status" className="practice-message">Paused while you were away.</p>
        ) : null}
        {timer.justCompleted && <Celebrate />}
        {done && (
          <div className="practice-complete">
            <span role="status">{status.streak ? `${status.streak}-day streak` : "Warm-up complete"}</span>
            <a href={nextHref ?? "/roadmap"} className={buttonVariants({ variant: running ? "secondary" : "primary" })}>
              {nextHref ? "Continue to your lesson" : "Open roadmap"}
            </a>
          </div>
        )}

        {"sections" in exercise
          ? <PianoScore exercise={exercise} activeStep={activeStep} />
          : <StringScore exercise={exercise} activeStep={activeStep} />}
        <details className="exercise-how">
          <summary>How to play <ChevronDown size={18} aria-hidden /></summary>
          <ol>{exercise.how.map((line) => <li key={line}>{line}</li>)}</ol>
          <p>Start at {exercise.bpm} BPM. Increase the tempo when every note sounds even.</p>
        </details>
        <p className="practice-foot">
          {!running && !task && <a href={"/practice?duet=" + instrument}>Play a Tizita duet</a>}
          {!running && <a href="/streak">Practice history{status.streak && !done ? ` · ${status.streak}-day streak` : ""}</a>}
          {running && <span>{held ? "Screen stays on during practice." : "Leaving this screen pauses the timer."}</span>}
        </p>
      </div>
    </div>
  );
}

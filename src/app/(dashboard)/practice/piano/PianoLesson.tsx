"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PianoKeyboard } from "@/components/piano/PianoKeyboard";
import { keyboardKeyToMidi, midiToName } from "@/lib/piano/notes";
import { usePianoAudio } from "@/lib/piano/usePianoAudio";
import { useMidiInput } from "@/lib/piano/useMidiInput";
import {
  accuracyPercent,
  applyNote,
  createSession,
  hardestNote,
  progressPercent,
  targetNote,
  type PracticeMode,
} from "@/lib/piano/practiceScoring";
import { buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { GlassSlider } from "@/components/ui/GlassSlider";
import { WARM_UP } from "@/lib/piano/exercises";
import type { PianoBest } from "@/lib/piano/attempts";
import { savePianoAttemptAction } from "./actions";

const START = 60;
const END = 72;

type Tab = "listen" | PracticeMode;
const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: "listen", label: "Listen", hint: "Hear the phrase, then play along freely." },
  { id: "guided", label: "Guided", hint: "The next key is outlined. Play the phrase in order." },
  { id: "memory", label: "From memory", hint: "No outline. Play the phrase from what you heard." },
];

export function PianoLesson({ initialBest }: { initialBest: PianoBest }) {
  const audio = usePianoAudio();
  const [tab, setTab] = useState<Tab>("guided");
  const [labels, setLabels] = useState(true);
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set());
  const [session, setSession] = useState(() => createSession(WARM_UP, "guided"));
  const [demoNote, setDemoNote] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const timers = useRef<number[]>([]);
  const [best, setBest] = useState<PianoBest>(initialBest);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  // One key per run, so a retry or a double tap saves the run once. A new run (restart, new mode) gets a new key.
  const runKey = useRef<string>("");
  const savedFor = useRef<string>("");

  const scoring = tab === "listen" ? null : session;

  const noteOn = useCallback(
    (midi: number) => {
      audio.noteOn(midi);
      setPressed((prev) => new Set(prev).add(midi));
      if (tab !== "listen") setSession((s) => applyNote(s, midi, performance.now()));
    },
    [audio, tab],
  );
  const noteOff = useCallback(
    (midi: number) => {
      audio.noteOff(midi);
      setPressed((prev) => {
        if (!prev.has(midi)) return prev;
        const next = new Set(prev);
        next.delete(midi);
        return next;
      });
    },
    [audio],
  );

  const midi = useMidiInput({ onNoteOn: noteOn, onNoteOff: noteOff });

  // The computer keyboard plays too: A S D F G H J K are the white keys from middle C, W E T Y U the black ones.
  useEffect(() => {
    const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      const m = keyboardKeyToMidi(e.key, START);
      if (m !== null && m <= END) noteOn(m);
    };
    const up = (e: KeyboardEvent) => {
      const m = keyboardKeyToMidi(e.key, START);
      if (m !== null && m <= END) noteOff(m);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [noteOn, noteOff]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  // Save a finished run once. The screen keeps the result either way; a failed save says so and can be retried.
  const finished = scoring?.finished === true;
  const finishedAttempts = scoring?.attempts ?? 0;
  const finishedCorrect = scoring?.correct ?? 0;
  const finishedMode = tab === "memory" ? "memory" : "guided";
  useEffect(() => {
    if (!finished) {
      runKey.current = "";
      setSaveState("idle");
      setSaveError(null);
      return;
    }
    if (!runKey.current) runKey.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    if (savedFor.current === runKey.current) return;
    savedFor.current = runKey.current;
    void saveRun(runKey.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  async function saveRun(key: string) {
    setSaveState("saving");
    setSaveError(null);
    try {
      const result = await savePianoAttemptAction({ exerciseId: WARM_UP.id, mode: finishedMode, attempts: finishedAttempts, correct: finishedCorrect, clientKey: key });
      if (result.ok) {
        setBest(result.best);
        setSaveState("saved");
      } else {
        setSaveError(result.error);
        setSaveState("failed");
      }
    } catch {
      setSaveError("Could not save this run. Your result is still on screen.");
      setSaveState("failed");
    }
  }


  function chooseTab(next: Tab) {
    stopDemo();
    setTab(next);
    setLabels(next !== "memory");
    if (next !== "listen") setSession(createSession(WARM_UP, next));
  }

  function restart() {
    setSession(createSession(WARM_UP, tab === "memory" ? "memory" : "guided"));
  }

  function stopDemo() {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setDemoNote(null);
    setPlaying(false);
  }

  function playDemo() {
    stopDemo();
    audio.unlock();
    setPlaying(true);
    WARM_UP.notes.forEach((m, i) => {
      timers.current.push(
        window.setTimeout(() => {
          audio.noteOn(m);
          setDemoNote(m);
        }, i * 650),
        window.setTimeout(() => audio.noteOff(m), i * 650 + 500),
      );
    });
    timers.current.push(
      window.setTimeout(() => {
        setDemoNote(null);
        setPlaying(false);
      }, WARM_UP.notes.length * 650),
    );
  }

  const target = tab === "guided" ? targetNote(session) : tab === "listen" ? demoNote : null;
  const feedback = useMemo(() => {
    if (!scoring) return playing ? "Listen to the phrase." : "Tap Hear it, then try the notes yourself.";
    if (scoring.finished) return "Finished. Well done.";
    if (!scoring.last) return tab === "guided" ? `Play ${midiToName(WARM_UP.notes[0])} to begin.` : "Play the phrase from memory.";
    if (scoring.last.result === "correct") return `Correct: ${midiToName(scoring.last.midi)}.`;
    return tab === "guided"
      ? `Not quite: you played ${midiToName(scoring.last.midi)}. The next note is ${midiToName(scoring.last.expected)}.`
      : `Not quite: you played ${midiToName(scoring.last.midi)}. Try again.`;
  }, [scoring, tab, playing]);

  const activeTab = TABS.find((t) => t.id === tab)!;
  const hardest = scoring ? hardestNote(scoring) : null;

  return (
    // The same full-width frame as the rest of the app (G11), not a narrower column under the notices.
    <div className="w-full pb-24">
      <h1 className="font-hero text-hero font-bold text-balance text-slate-50">Piano practice</h1>
      <p className="mt-1.5 text-small text-slate-400">
        {WARM_UP.title}: a plain five-note scale to warm your hands up. It is a teaching exercise, not a recording of any Ethiopian mode.
      </p>

      <div role="group" aria-label="Practice mode" className="mt-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => chooseTab(t.id)}
            // A choice of mode, not the next step: the chosen one is a raised button, the others quiet, so "Hear it" and "Try again"
            // stay the only orange buttons here.
            className={buttonVariants({ variant: tab === t.id ? "secondary" : "ghost", size: "sm", className: tab === t.id ? "" : "text-slate-400" })}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-small text-slate-400">{activeTab.hint}</p>

      {scoring && (
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-small text-slate-500">
            <span id="piano-progress-label">Progress</span>
            <span className="font-medium tabular-nums text-slate-300">
              {scoring.position} of {WARM_UP.notes.length} notes
            </span>
          </div>
          <div
            role="progressbar"
            aria-labelledby="piano-progress-label"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent(scoring)}
            className="h-2 overflow-hidden rounded-full bg-slate-50/10"
          >
            <div className="h-full rounded-full bg-signal transition-[width] duration-200" style={{ width: `${progressPercent(scoring)}%` }} />
          </div>
        </div>
      )}

      <p role="status" aria-live="polite" className="mt-5 min-h-[1.5rem] text-body text-slate-50">
        {feedback}
      </p>

      {/* Above the keyboard, so on a small phone the result is on screen the moment the exercise ends. */}
      {scoring?.finished && (
        <section aria-label="Your result" className="mt-4 rounded-2xl glass-surface-subtle p-5">
          <h2 className="text-caption font-medium uppercase tracking-caps text-slate-500">Your result</h2>
          {/* Accuracy is the one figure; the other two are quieter facts beside it. */}
          <dl className="mt-2 grid grid-cols-3 items-end gap-3">
            <div className="flex flex-col-reverse">
              <dt className="mt-0.5 text-caption text-slate-500">Accuracy</dt>
              <dd className="text-headline font-bold tabular-nums text-slate-50">{accuracyPercent(scoring)}%</dd>
            </div>
            <div className="flex flex-col-reverse">
              <dt className="mt-0.5 text-caption text-slate-500">Notes played</dt>
              <dd className="text-body font-semibold tabular-nums text-slate-50">{scoring.attempts}</dd>
            </div>
            <div className="flex flex-col-reverse">
              <dt className="mt-0.5 text-caption text-slate-500">Needed a retry</dt>
              <dd className="text-body font-semibold text-slate-50">{hardest === null ? "None" : midiToName(hardest)}</dd>
            </div>
          </dl>
          <p role="status" className="mt-3 text-small text-slate-400">
            {saveState === "saving" && "Saving your result…"}
            {saveState === "saved" && `Saved.${best.bestAccuracy !== null ? ` Your best is ${best.bestAccuracy}% over ${best.runs} ${best.runs === 1 ? "run" : "runs"}.` : ""}`}
            {saveState === "failed" && (
              <>
                {saveError}{" "}
                <button type="button" onClick={() => void saveRun(runKey.current)} className="underline underline-offset-4">
                  Try saving again
                </button>
              </>
            )}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={restart} className={buttonVariants({ variant: "primary", size: "sm" })}>
              Try again
            </button>
            {tab === "guided" && (
              <button type="button" onClick={() => chooseTab("memory")} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Try it from memory
              </button>
            )}
          </div>
        </section>
      )}

      <div className="mt-4">
        <PianoKeyboard startMidi={START} endMidi={END} pressed={pressed} target={target} showLabels={labels} onNoteOn={noteOn} onNoteOff={noteOff} />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {tab === "listen" && (
          <button type="button" onClick={playing ? stopDemo : playDemo} className={buttonVariants({ variant: "primary", size: "sm" })}>
            {playing ? "Stop" : "Hear it"}
          </button>
        )}
        {tab === "memory" && (
          <button type="button" onClick={playDemo} disabled={playing} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Hear it again
          </button>
        )}
        {scoring && !scoring.finished && (
          <button type="button" onClick={restart} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Start over
          </button>
        )}
        {/* The app's own switches and slider, not the browser's checkboxes and blue range (U-pr2). */}
        <label className="inline-flex items-center gap-2 text-small text-slate-400">
          <Switch checked={labels} onCheckedChange={setLabels} aria-label="Show note names" />
          Show note names
        </label>
        <label className="inline-flex items-center gap-2 text-small text-slate-400">
          <Switch checked={audio.muted} onCheckedChange={audio.setMuted} aria-label="Mute sound" />
          Mute sound
        </label>
        <div className="inline-flex items-center gap-2 text-small text-slate-400">
          <span aria-hidden>Volume</span>
          <GlassSlider min={0} max={1} step={0.05} value={audio.volume} onChange={(e) => audio.setVolume(Number(e.target.value))} aria-label="Volume" className="w-28" />
        </div>
      </div>

      <div className="mt-6 text-small text-slate-400">
        <p>
          Play with your finger or mouse, or with the A S D F G H J K keys (W E T Y U for the black keys). Tab to a key and press Space to play it.
        </p>
        {audio.state === "unsupported" && <p className="mt-2 text-yellow-300">This browser cannot play sound. You can still follow the outlined keys and the written feedback.</p>}
        <div className="mt-3">
          {midi.supported ? (
            <>
              <button type="button" onClick={() => void midi.enable()} disabled={midi.status === "requesting" || midi.status === "connected"} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                {midi.status === "connected" ? "Keyboard connected" : "Connect a MIDI keyboard"}
              </button>
              <span role="status" className="ml-3">
                {midi.status === "connected" && midi.devices.join(", ")}
                {midi.status === "no-device" && "No keyboard found. Plug one in and it will connect."}
                {midi.status === "denied" && "Access to MIDI was not allowed. The on-screen keys still work."}
              </span>
            </>
          ) : (
            <p>A physical MIDI keyboard needs a browser that supports Web MIDI, such as Chrome or Edge on a computer. The on-screen keys work everywhere.</p>
          )}
        </div>
        <p className="mt-3">{best.bestAccuracy === null ? "Finish a run and your result is saved." : `Your best so far: ${best.bestAccuracy}% over ${best.runs} ${best.runs === 1 ? "run" : "runs"}.`}</p>
      </div>
    </div>
  );
}

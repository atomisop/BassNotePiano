"use client";

import Link from "next/link";
import { PracticeHeader, TeacherCue, assignmentDetail, type PlayerTask } from "../PracticeHeader";
import { TAB_TRACK, tabItem } from "@/components/ui/tabStyles";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { noteLabel } from "@/lib/piano/notes";
import { PianoKeyboard } from "@/components/piano/PianoKeyboard";
import { useRouter } from "next/navigation";
import { ROOT_KEYS, type RootKey } from "@/lib/music-theory";
import { usePhraseDemo } from "@/components/piano/usePhraseDemo";
import { Play, ChevronDown } from "@/components/ui/appIcons";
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
import { WARM_UP, STUDIES, computerKeys, displayNote, exerciseId, pianoExercise, type Study } from "@/lib/piano/exercises";
import type { PianoBests } from "@/lib/piano/attempts";
import { savePianoAttemptAction } from "./actions";


type Tab = "listen" | PracticeMode;
const TABS: { id: Tab; label: string }[] = [
  { id: "listen", label: "Listen" },
  { id: "guided", label: "Guided" },
  { id: "memory", label: "From memory" },
];

export function PianoLesson({ studyId, initialBest, task, initialMode = "guided" }: {
  task?: PlayerTask | null; studyId: string; initialBest: PianoBests; initialMode?: PracticeMode;
}) {
  const exercise = pianoExercise(studyId) ?? WARM_UP;
  const keyMap = useMemo(() => computerKeys(exercise.start, exercise.end), [exercise]);
  const nameOf = (midi: number) => noteLabel(displayNote(exercise, midi));
  const router = useRouter();
  const [changing, transition] = useTransition();
  const audio = usePianoAudio();
  const demo = usePhraseDemo(exercise.notes, audio);
  const { playing, stop: stopDemo } = demo;
  const [tab, setTab] = useState<Tab>(initialMode);
  const [labels, setLabels] = useState(initialMode !== "memory");
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set());
  const [session, setSession] = useState(() => createSession(exercise, initialMode));
  const [bests, setBests] = useState<PianoBests>(initialBest);
  const best = bests[tab === "memory" ? "memory" : "guided"];
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  // One key per run, so a retry or a double tap saves the run once. A new run (restart, new mode) gets a new key.
  const runKey = useRef<string>("");
  const savedFor = useRef<string>("");

  const scoring = tab === "listen" ? null : session;

  const noteOn = useCallback(
    (midi: number) => {
      if (playing) stopDemo();
      audio.noteOn(midi);
      setPressed((prev) => new Set(prev).add(midi));
      if (tab !== "listen") setSession((s) => applyNote(s, midi, performance.now()));
    },
    [audio, tab, playing, stopDemo],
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

  // Follow the visible key layout, including the new positions of black keys after transposition.
  const { allOff } = audio;
  useEffect(() => {
    const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const note = keyMap.get(e.key.toLowerCase());
      if (note !== undefined) noteOn(note);
    };
    const up = (e: KeyboardEvent) => {
      const note = keyMap.get(e.key.toLowerCase());
      if (note !== undefined) noteOff(note);
    };
    const release = () => { stopDemo(); allOff(); setPressed(new Set()); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [noteOn, noteOff, keyMap, stopDemo, allOff]);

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
      const result = await savePianoAttemptAction({ exerciseId: exercise.id, mode: finishedMode, attempts: finishedAttempts, correct: finishedCorrect, clientKey: key });
      if (key !== runKey.current) return;
      if (result.ok) {
        setBests(result.best);
        setSaveState("saved");
      } else {
        setSaveError(result.error);
        setSaveState("failed");
      }
    } catch {
      if (key !== runKey.current) return;
      setSaveError("Could not save this run. Your result is still on screen.");
      setSaveState("failed");
    }
  }


  function chooseTab(next: Tab) {
    if (tab === next) return;
    stopDemo();
    setTab(next);
    setLabels(next !== "memory");
    if (next !== "listen") setSession(createSession(exercise, next));
  }

  function restart() {
    stopDemo();
    setSession(createSession(exercise, tab === "memory" ? "memory" : "guided"));
  }

  function changeStudy(study: Study, root: RootKey) {
    const id = exerciseId(study, root);
    if (id === exercise.id) return;
    stopDemo();
    allOff();
    transition(() => router.replace(`/practice/piano?study=${encodeURIComponent(id)}`, { scroll: false }));
  }

  const target = demo.index !== null ? exercise.notes[demo.index] : tab === "guided" ? targetNote(session) : null;
  const hardest = scoring ? hardestNote(scoring) : null;
  const feedback = playing ? (demo.repeat ? "Playing on repeat" : "Listen to the phrase")
    : !scoring ? "Listen first, then try it on the keys."
    : scoring.finished ? "Phrase complete"
    : !scoring.last ? tab === "guided" ? `Play ${nameOf(exercise.notes[0])} to begin.` : "Play the phrase from memory."
    : scoring.last.result === "correct" ? tab === "guided" && target !== null ? `Next, play ${nameOf(target)}.` : "Correct"
    : tab === "guided" ? `You played ${nameOf(scoring.last.midi)}. Try ${nameOf(scoring.last.expected)}.` : `You played ${nameOf(scoring.last.midi)}. Try again.`;
  const following = STUDIES[STUDIES.findIndex((s) => s.id === exercise.study.id) + 1];

  return (
    <div className="practice-space">
      <PracticeHeader piano />
      {task && !scoring?.finished && <TeacherCue task={task} />}
      <section className="piano-bench" aria-label="Play the virtual piano" aria-busy={changing}>
        <div className="study-choices">
          <label>
            <span>Exercise</span>
            <select data-bare value={exercise.study.id} disabled={changing} onChange={(e) => changeStudy(STUDIES.find((s) => s.id === e.target.value) ?? exercise.study, exercise.root)}>
              {STUDIES.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
            <ChevronDown aria-hidden size={16} />
          </label>
          <label>
            <span>Key</span>
            <select data-bare value={exercise.root} disabled={changing} onChange={(e) => changeStudy(exercise.study, e.target.value as RootKey)}>
              {ROOT_KEYS.map((root) => <option key={root} value={root}>{noteLabel(root)}</option>)}
            </select>
            <ChevronDown aria-hidden size={16} />
          </label>
        </div>
        <div role="group" aria-label="Practice mode" className={`piano-modes ${TAB_TRACK}`}>
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => chooseTab(t.id)} className={tabItem(tab === t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="phrase-meter">
          <p role="status" aria-live="polite">{feedback}</p>
          {scoring && <span>{scoring.position} / {exercise.notes.length}</span>}
        </div>
        <ol className="phrase-notes" aria-label={tab === "memory" ? "Progress" : "Notes to play"}>
          {exercise.notes.map((note, index) => (
            <li key={index} aria-current={index === (demo.index ?? scoring?.position) ? "step" : undefined}
              data-done={scoring && index < scoring.position ? "true" : undefined}>
              {tab === "memory" && !finished ? <span aria-label={index < session.position ? "Played" : "Waiting"}>•</span> :
                <button type="button" onClick={() => demo.play(index)} aria-label={`Listen from note ${index + 1}, ${nameOf(note)}`}>
                  {nameOf(note).replace(/\d+$/, "")}
                </button>}
            </li>
          ))}
        </ol>
        {scoring && <span className="sr-only" role="progressbar" aria-label="Notes played" aria-valuenow={progressPercent(scoring)} />}
      {scoring?.finished && (
        <section aria-label="Your result" className="study-result">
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
              <dt className="mt-0.5 text-caption text-slate-500">Trickiest note</dt>
              <dd className="text-body font-semibold text-slate-50">{hardest === null ? "None" : nameOf(hardest)}</dd>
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
            {task && saveState === "saved" && !task.submitted && (
              <Link prefetch={false} href={assignmentDetail(task.id)} className={buttonVariants({ variant: "primary", size: "sm" })}>
                Send work
              </Link>
            )}
            <button type="button" onClick={restart} className={buttonVariants({ variant: task && saveState === "saved" && !task.submitted ? "secondary" : "primary", size: "sm" })}>
              Try again
            </button>
            {tab === "guided" && (
              <button type="button" onClick={() => chooseTab("memory")} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Try it from memory
              </button>
            )}
            {following && (
              <button type="button" disabled={changing} onClick={() => changeStudy(following, exercise.root)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Next exercise
              </button>
            )}
          </div>
        </section>
      )}


        <div className="piano-frame">
          <PianoKeyboard startMidi={exercise.start} endMidi={exercise.end} names={exercise.names}
            pressed={pressed} target={target} showLabels={labels} onNoteOn={noteOn} onNoteOff={noteOff} />
        </div>
        <div className="practice-transport">
          <button type="button" onClick={playing ? stopDemo : () => demo.play()} className={buttonVariants({ variant: tab === "listen" ? "primary" : "secondary", size: "sm" })}>
            {playing ? <><i aria-hidden /> Stop</> : <><Play aria-hidden size={15} /> Hear it</>}
          </button>
          <label>
            <span className="sr-only">Playback speed</span>
            <select data-bare value={demo.tempo} onChange={(event) => demo.setTempo(Number(event.target.value))}>
              {[48, 60, 72, 84, 92, 100, 112, 120, 128].map((speed) => <option key={speed} value={speed}>{speed} BPM</option>)}
            </select>
            <ChevronDown aria-hidden size={14} />
          </label>
          <button type="button" className="study-repeat" aria-pressed={demo.repeat} onClick={() => demo.setRepeat(!demo.repeat)}>
            {demo.repeat ? "Repeat on" : "Repeat"}
          </button>
          {scoring && !finished && scoring.attempts > 0 && (
            <button type="button" onClick={restart} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Start over
            </button>
          )}
          {tab === "listen" && (
            <button type="button" onClick={() => chooseTab("guided")} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Play along
            </button>
          )}
        </div>
        <p className="exercise-tip">{exercise.study.tip}</p>
      </section>
      <details className="piano-help">
        <summary>Keyboard, MIDI and sound <ChevronDown size={17} aria-hidden /></summary>
        <div className="piano-options">
          <label><Switch checked={labels} onCheckedChange={setLabels} aria-label="Show note names" /> Note names</label>
          <label><Switch checked={audio.muted} onCheckedChange={audio.setMuted} aria-label="Mute sound" /> Mute sound</label>
          <label>Volume
            <GlassSlider min={0} max={1} step={0.05} value={audio.volume} onChange={(e) => audio.setVolume(Number(e.target.value))} aria-label="Volume" className="w-28" />
          </label>
        </div>
        <p className="mt-4 hidden md:block">
          Use <kbd>{[...keyMap.keys()].map((key) => key.toUpperCase()).join(" ")}</kbd> from left to right, including the black keys.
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
      </details>
      <p className="practice-foot">
        {scoring && !finished && (
          <span className="practice-best">{best.bestAccuracy === null
            ? "Finish the phrase to save your score."
            : `Best ${best.bestAccuracy}% · ${best.runs} ${best.runs === 1 ? "run" : "runs"} ${tab === "memory" ? "from memory" : "with guidance"}`}</span>
        )}
        <Link prefetch={false} href="/streak">Practice history</Link>
      </p>
    </div>
  );
}

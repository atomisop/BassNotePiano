"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Play } from "@/components/ui/appIcons";
import { playRecording } from "@/lib/duetTrack";
import { ensureAudioReady, isAudioSupported, playDuet, playNote, stopPlayback, type InstrumentVoice } from "@/lib/audio-engine";
import { BEATS_PER_PHRASE, COUNT_IN, DUET_BEATS, DUET_TEMPOS, SECTIONS, arrangeDuet, melodyAt } from "@/lib/tizitaDuet";
import type { RootKey } from "@/lib/music-theory";
import { instruments, PhraseInstrument } from "./PhraseInstrument";
import "./duet.css";

export const DUET_INSTRUCTIONS = "Choose My turn to play after three clicks. Play one note per beat. Hold the last note of each line for two beats.";

type Mode = "together" | "solo";

export function DuetPlayer({ root, instrument, children }: {
  root: RootKey;
  instrument: InstrumentVoice;
  children?: (tempo: number) => ReactNode;
}) {
  const [tempo, setTempo] = useState(84);
  // Remount only the instrument so its active sounds stop. A change of key
  // keeps the student's tempo, open files and any download in progress.
  return (
    <>
      <DuetInstrument key={instrument + root} root={root} instrument={instrument} tempo={tempo} setTempo={setTempo} />
      {children?.(tempo)}
    </>
  );
}

function DuetInstrument({ root, instrument, tempo, setTempo }: {
  root: RootKey;
  instrument: InstrumentVoice;
  tempo: number;
  setTempo: (value: number) => void;
}) {
  const player = useRef<HTMLElement>(null);
  const { exercise, board, lead, backing, partner } = useMemo(() => arrangeDuet(root, instrument), [root, instrument]);
  const [playing, setPlaying] = useState<Mode | null>(null);
  const [beat, setBeat] = useState(-COUNT_IN);
  const [error, setError] = useState(false);
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set());
  const generation = useRef(0);
  const recording = useRef<(() => void) | null>(null);
  const [recorded, setRecorded] = useState(false);

  const cancelSound = useCallback(() => {
    generation.current++;
    recording.current?.();
    recording.current = null;
    stopPlayback();
  }, []);

  const stop = useCallback(() => {
    cancelSound();
    setPlaying(null);
    setBeat(-COUNT_IN);
    setPressed(new Set());
    setError(false);
  }, [cancelSound]);

  useEffect(() => {
    setRecorded(!isAudioSupported());
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      cancelSound();
    };
  }, [cancelSound, stop]);

  async function start(mode: Mode) {
    stop();
    const ticket = generation.current;
    const bounds = player.current?.getBoundingClientRect();
    if (bounds && (bounds.top < 68 || bounds.bottom > window.innerHeight - 82)) {
      player.current?.scrollIntoView({ block: "center", behavior: "instant" });
    }
    setPlaying(mode);
    if (!isAudioSupported()) {
      recording.current = playRecording({
        root, instrument, tempo, backing: mode === "solo",
        onBeat: setBeat,
        onEnd: () => setPlaying(null),
        onError: () => { setPlaying(null); setError(true); },
      });
      return;
    }
    const ready = await ensureAudioReady().catch(() => false);
    if (ticket !== generation.current) return;
    const tones = mode === "together" ? [...backing, ...lead] : backing;
    if (!ready || !playDuet(tones, tempo, COUNT_IN, DUET_BEATS, setBeat, () => setPlaying(null))) {
      setPlaying(null);
      setError(true);
    }
  }

  // Leave the partner playing even if a student plays early or misses a note.
  function play(midi: number) {
    const ticket = generation.current;
    if (!board.rows.length) setPressed((previous) => new Set(previous).add(midi));
    if (recorded) return;
    void ensureAudioReady().catch(() => false).then((ready) => {
      if (ticket !== generation.current) return;
      if (ready) playNote(midi, .44, instrument);
      setError(!ready);
    });
  }
  function release(midi: number) {
    setPressed((previous) => {
      const next = new Set(previous);
      next.delete(midi);
      return next;
    });
  }

  const position = playing ? melodyAt(beat) : null;
  const active = position === null ? 0 : Math.floor(position / 5);
  const target = position === null ? null : board.notes[position];
  const caption = playing ? beat < 0 ? "Count in" : playing === "solo" ? "Your turn" : "Both parts"
    : instruments[partner] + " accompaniment";

  return (
    <section ref={player} className="duet" aria-label="Tizita duet">
      <div className="duet-actions">
        <button type="button" className="duet-play" onClick={() => playing ? stop() : start("together")}>
          {playing ? <><i aria-hidden /> Stop</> : <><Play aria-hidden weight="fill" size={15} /> Hear both</>}
        </button>
        <button type="button" className="duet-take" onClick={() => start("solo")}>
          {playing === "solo" ? "Restart" : "My turn"}
        </button>
        <label>
          <span className="sr-only">Duet tempo</span>
          <select data-bare value={tempo} onChange={(e) => { stop(); setTempo(Number(e.currentTarget.value)); }}>
            {DUET_TEMPOS.map((n) => <option key={n} value={n}>{n} BPM</option>)}
          </select>
          <ChevronDown size={14} aria-hidden />
        </label>
      </div>
      <div className="duet-count">
        <span role="status">{caption}</span>
        <span className="duet-pulse" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <span key={n} data-on={!!playing && (beat + COUNT_IN) % 3 === n - 1}>{n}</span>
          ))}
        </span>
      </div>
      <ol className="duet-lines" aria-label="Melody in three parts">
        {SECTIONS.map((name, i) => (
          <li key={name} data-active={playing !== null && active === i}>
            <strong>{name}</strong>
            {board.notes.slice(i * 5, i * 5 + 5).map((midi, j) => (
              <span key={j} aria-current={position === i * 5 + j ? "step" : undefined}>
                {board.names[midi].replace("#", "♯").replace("b", "♭")}
              </span>
            ))}
            <span aria-label="Hold" role="img" data-hold={!!playing && active === i && beat % BEATS_PER_PHRASE === 5}>—</span>
          </li>
        ))}
      </ol>
      <PhraseInstrument exercise={exercise} instrument={instrument} board={board} target={target}
        pressed={pressed} play={play} release={release} />
      {recorded && !error && <p className="duet-recorded">Play along on your own instrument. The on-screen keys and frets are silent.</p>}
      {error && <p role="alert">{recorded ? "Couldn’t play the recording. Check your connection." : "Sound is unavailable. Check your browser and try again."}</p>}
    </section>
  );
}

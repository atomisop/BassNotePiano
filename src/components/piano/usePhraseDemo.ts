"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { usePianoAudio } from "@/lib/piano/usePianoAudio";

/** Keep one scheduled beat. Tempo and repeat changes take effect on the next note. */
export function usePhraseDemo(notes: readonly number[], { noteOn, noteOff, unlock }: ReturnType<typeof usePianoAudio>) {
  const [index, setIndex] = useState<number | null>(null);
  const [tempo, setTempo] = useState(92);
  const [repeat, setRepeat] = useState(false);
  const speed = useRef(tempo);
  const looping = useRef(repeat);
  const next = useRef<number | undefined>(undefined);
  const release = useRef<number | undefined>(undefined);
  const sounding = useRef<number | null>(null);
  useEffect(() => { speed.current = tempo; }, [tempo]);
  useEffect(() => { looping.current = repeat; }, [repeat]);

  const silence = useCallback(() => {
    window.clearTimeout(next.current);
    window.clearTimeout(release.current);
    if (sounding.current !== null) noteOff(sounding.current);
    sounding.current = null;
  }, [noteOff]);

  const stop = useCallback(() => {
    silence();
    setIndex(null);
  }, [silence]);

  const play = useCallback((from = 0) => {
    silence();
    unlock();
    function beat(i: number) {
      if (i >= notes.length) {
        if (!looping.current) return stop();
        i = 0;
      }
      if (document.hidden) return stop();
      const ms = 60_000 / speed.current;
      const note = notes[i];
      sounding.current = note;
      noteOn(note);
      setIndex(i);
      release.current = window.setTimeout(() => {
        noteOff(note);
        sounding.current = null;
      }, ms * .78);
      next.current = window.setTimeout(() => beat(i + 1), ms);
    }
    beat(Math.max(0, Math.min(from, notes.length - 1)));
  }, [notes, silence, stop, unlock, noteOff, noteOn]);

  useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      silence();
    };
  }, [silence, stop]);

  return { index, play, stop, playing: index !== null, tempo, setTempo, repeat, setRepeat };
}

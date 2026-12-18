"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { noteLabel } from "@/lib/piano/notes";
import { Play, Square } from "@/components/ui/appIcons";
import { ensureAudioReady, isAudioSupported, playSequence, stopPlayback } from "@/lib/audio-engine";
import type { HomePreview } from "@/lib/homePreview";

export function PreviewButton({ preview }: { preview: HomePreview }) {
  const [index, setIndex] = useState<number | null>(null);
  const [supported, setSupported] = useState(true);
  const [failed, setFailed] = useState(false);
  const token = useRef(0);
  const active = useRef(false);
  const stop = useCallback(() => {
    token.current++;
    if (active.current) stopPlayback();
    active.current = false;
    setIndex(null);
  }, []);

  useEffect(() => {
    setSupported(isAudioSupported());
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [stop]);

  async function listen() {
    if (index !== null) return stop();
    const request = ++token.current;
    setIndex(0);
    setFailed(false);
    try {
      const ready = await ensureAudioReady();
      if (request !== token.current) return;
      if (!ready) throw new Error("Audio unavailable");
      active.current = true;
      playSequence(preview.pitches, {
        voice: preview.voice,
        tempo: preview.tempo,
        onStep: setIndex,
        onEnd: () => {
          active.current = false;
          setIndex(null);
        },
      });
    } catch {
      if (request !== token.current) return;
      stop();
      setFailed(true);
    }
  }

  return (
    <>
      {supported && (
        <button type="button" onClick={listen} className="session-listen"
          aria-label={index === null ? "Hear the opening notes" : "Stop preview"}>
          {index === null ? <Play weight="fill" aria-hidden size={22} /> : <Square weight="fill" aria-hidden size={17} />}
        </button>
      )}
      <ol className="session-notes" aria-label="Opening notes">
        {preview.notes.map((note, i) => (
          <li key={i} aria-current={index === i ? "step" : undefined} data-heard={index !== null && i < index}>
            {noteLabel(note)}
          </li>
        ))}
      </ol>
      {failed && <span role="alert" className="session-error">Audio unavailable. You can still open the exercise.</span>}
    </>
  );
}

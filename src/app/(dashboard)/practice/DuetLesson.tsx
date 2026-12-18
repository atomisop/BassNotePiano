"use client";

import Link from "next/link";
import { useState } from "react";
import { noteLabel } from "@/lib/piano/notes";
import { DUET_INSTRUCTIONS, DuetPlayer } from "@/components/practice/DuetPlayer";
import { instruments } from "@/components/practice/PhraseInstrument";
import { ChevronDown } from "@/components/ui/appIcons";
import type { InstrumentVoice } from "@/lib/audio-engine";
import { ROOT_KEYS, type RootKey } from "@/lib/music-theory";
import { DuetDownloads } from "./DuetDownloads";
import { PracticeHeader, TeacherCue, type PlayerTask } from "./PracticeHeader";

export function DuetLesson({ task, initialInstrument, initialRoot }: {
  task: PlayerTask | null;
  initialInstrument: InstrumentVoice;
  initialRoot: RootKey;
}) {
  const [instrument, setInstrument] = useState(initialInstrument);
  const [root, setRoot] = useState(initialRoot);
  return (
    <div className="practice-space">
      <PracticeHeader />
      {task && <TeacherCue task={task} />}
      <section className="piano-bench duet-lesson" aria-labelledby="duet-title">
        <div className="duet-title">
          <span className="lesson-art" data-instrument={instrument} aria-hidden />
          <div>
            <h2 id="duet-title">Tizita Major duet</h2>
            <p className="exercise-tip">{DUET_INSTRUCTIONS}</p>
          </div>
        </div>
        {task ? (
          <p className="duet-assigned">{instruments[instrument]} · Key of {noteLabel(root)}</p>
        ) : (
          <div className="study-choices">
            <label>
              <span>Instrument</span>
              <select data-bare value={instrument} onChange={(e) => setInstrument(e.target.value as InstrumentVoice)}>
                {Object.entries(instruments).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
              <ChevronDown aria-hidden size={16} />
            </label>
            <label>
              <span>Key</span>
              <select data-bare value={root} onChange={(e) => setRoot(e.target.value as RootKey)}>
                {ROOT_KEYS.map((key) => <option key={key} value={key}>{noteLabel(key)}</option>)}
              </select>
              <ChevronDown aria-hidden size={16} />
            </label>
          </div>
        )}
        <DuetPlayer root={root} instrument={instrument}>
          {(tempo) => <DuetDownloads root={root} instrument={instrument} tempo={tempo} />}
        </DuetPlayer>
      </section>
      <p className="practice-foot"><Link href="/practice">Back to finger exercises</Link></p>
    </div>
  );
}

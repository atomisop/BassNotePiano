"use client";

import type { PrimaryInstrument } from "@prisma/client";
import { useState } from "react";
import { Check, RotateCcw } from "@/components/ui/appIcons";
import { Button } from "@/components/ui/button";
import { EarControls, useEarTraining } from "@/components/practice/EarTraining";
import { notesToAscendingMidi, voiceForInstrument } from "@/lib/audio-engine";
import { InstrumentStage } from "@/components/scales/InstrumentStage";
import type { ScalePlayer } from "@/components/scales/useScalePlayer";
import { ROOT_KEYS, pitchClassOf, spellScale, type RootKey } from "@/lib/music-theory";
import { formulaForRoot, type ScaleVariant } from "@/lib/scale-content";
import { keyProgress, nextUnplayed, practiceInstrument, type PlayedKey } from "@/lib/keyPracticeRules";
import { useMidiInput } from "@/lib/piano/useMidiInput";
import type { ScaleWorkspaceProps } from "./ScaleWorkspace";
import "./reader.css";

interface Props {
  variant: ScaleVariant | null;
  player: ScalePlayer;
  instrument: PrimaryInstrument | null;
  changeInstrument: (value: PrimaryInstrument) => void;
  root: RootKey;
  changeRoot: (key: RootKey) => void;
  keys: PlayedKey[];
  changeKeys: (keys: PlayedKey[]) => void;
  save: ScaleWorkspaceProps["onSaveKey"];
  completed: boolean;
  marking: boolean;
  finish: () => void;
}

type Run = { id: string; index: number; misses: number; wrong: boolean };
function start(id: string): Run {
  return { id, index: 0, misses: 0, wrong: false };
}

export function ScalePractice({ variant, player, instrument, changeInstrument, root, changeRoot, keys, changeKeys, save, completed, marking, finish }: Props) {
  const voice = practiceInstrument(instrument);
  const played = new Set(keys.filter((item) => item.instrument === voice).map((item) => item.key));
  const ready = played.has(root);
  const next = nextUnplayed(played, root);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const id = voice + root;
  const [run, setRun] = useState<Run>(() => start(id));
  const current = run.id === id ? run : start(id);
  const notes = variant ? spellScale(root, formulaForRoot(variant, root)).notes : [];
  const [byEar, setByEar] = useState(false);
  const pitches = notesToAscendingMidi(notes, voice === "BASS" ? 3 : 4).map((midi, i) => ({ midi, name: notes[i] }));
  const ear = useEarTraining(byEar, voiceForInstrument(voice), pitches);
  const targets = notes.length ? [...notes, notes[0]] : [];
  const finished = current.index === targets.length && targets.length > 0;
  const target = targets[current.index];

  // Fretted instruments have many equivalent positions. The exercise tests
  // pitch names in sequence, so a student may choose any comfortable octave.
  function match(pitch: number) {
    if (byEar) return ear.input(pitch);
    setRun((prior) => {
      const active = prior.id === id ? prior : start(id);
      const wanted = targets[active.index];
      if (!wanted) return active;
      return pitch % 12 === pitchClassOf(wanted)
        ? { ...active, index: active.index + 1, wrong: false }
        : { ...active, misses: active.misses + 1, wrong: true };
    });
  }

  const midi = useMidiInput({
    onNoteOn: (pitch) => {
      if (voice !== "PIANO_KEYBOARD" || document.hidden || document.querySelector('[aria-modal="true"]')) return;
      if (match(pitch) === false) return;
      const index = notes.findIndex((name) => pitchClassOf(name) === pitch % 12);
      void player.playKey(pitch, index < 0 ? null : index);
    },
    onNoteOff: () => {},
  });

  function choose(key: RootKey) {
    setError("");
    setNotice("");
    setRun(start(voice + key));
    changeRoot(key);
  }

  function selectInstrument(value: PrimaryInstrument) {
    if (value === voice || pending) return;
    const { played, resume } = keyProgress(keys, practiceInstrument(value));
    setNotice("");
    setError("");
    changeInstrument(value);
    if (played.size > 0) changeRoot(resume);
    setRun(start(""));
  }

  async function toggleKey() {
    if (pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const result = await save({ instrument: voice, key: root }, !ready);
      if (!result.ok) return setError(result.error);
      changeKeys(result.rows);
      const saved = new Set(result.rows.filter((r) => r.instrument === voice).map((r) => r.key));
      const following = nextUnplayed(saved, root);
      if (!ready && following) choose(following);
      setNotice(ready ? `${root} removed.` : following ? `${root} saved.` : "All 12 keys saved.");
    } catch {
      setError("Couldn’t save this key. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  const prompt = finished
    ? current.misses ? `Scale complete. ${current.misses} ${current.misses === 1 ? "retry" : "retries"}.` : "Every note correct."
    : current.wrong ? `Try ${target} again.`
    : current.index === 0 ? `Start on ${root}. Any octave works.` : `Next, play ${target}.`;
  return (
    <section className="scale-play" aria-label="Practice in all keys">
      <div className="scale-key-strip">
        <div className="scale-play-line">
          <h2>Key of {root}</h2>
          <p role="status">{notice} <span>{played.size} of 12 played</span></p>
        </div>
        <div className="scale-key-grid" role="group" aria-label="Choose a key">
          {ROOT_KEYS.map((key) => (
            <button type="button" key={key} onClick={() => choose(key)} disabled={pending} aria-pressed={key === root}
              aria-label={key + (played.has(key) ? ", played" : "")} data-played={played.has(key)}>
              {key}{played.has(key) && <Check aria-hidden size={12} />}
            </button>
          ))}
        </div>
      </div>

      {variant && (
        <div className="scale-notes">
          <InstrumentStage variant={variant} player={player} root={root} instrument={voice}
            onInstrumentChange={selectInstrument} onPlayed={match} listening={byEar}
            guide={byEar ? (
              <>
                <div className="scale-listening">
                  <span>Play by ear</span>
                  <button type="button" onClick={() => { player.stop(); setByEar(false); }}>Follow notes</button>
                </div>
                <EarControls game={ear} />
              </>
            ) : (
              <div className="scale-guide">
                <div className="scale-play-line">
                  <p role="status">{player.isPlaying ? "Listen to the scale." : prompt}</p>
                  <div className="scale-guide-actions">
                    {ear.phrase.length > 0 && (
                      <button type="button" className="by-ear-start" onClick={() => { player.stop(); setByEar(true); }}>
                        Play by ear
                      </button>
                    )}
                    <button type="button" onClick={() => { player.stop(); setRun(start(id)); }}>
                      <RotateCcw aria-hidden size={15} /> Restart
                    </button>
                  </div>
                </div>
                <ol aria-label="Notes in order">
                  {targets.map((name, i) => (
                    <li key={i} aria-current={i === (player.isPlaying ? player.activeIndex : current.index) ? "step" : undefined}
                      data-done={!player.isPlaying && i < current.index}>
                      {name}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          />
          {voice === "PIANO_KEYBOARD" && midi.supported && (
            <div className="scale-midi">
              <button type="button" onClick={() => void midi.enable()} disabled={midi.status === "requesting" || midi.status === "connected"}>
                {midi.status === "connected" ? "MIDI connected" : "Connect a MIDI keyboard"}
              </button>
              <span role="status">
                {midi.status === "connected" && midi.devices.join(", ")}
                {midi.status === "no-device" && "No keyboard found. Plug one in to connect."}
                {midi.status === "denied" && "MIDI access is off. You can still use the keys above."}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="scale-play-actions">
        <p>Played on your instrument? Save each key as you go.</p>
        <div>
          <Button variant={ready ? "secondary" : "default"} loading={pending} onClick={toggleKey}>
            {ready ? `Unmark ${root}` : `Mark ${root} played`}
          </Button>
          {ready && next && <Button variant="ghost" disabled={pending} onClick={() => choose(next)}>Next key · {next}</Button>}
          {completed ? <span className="scale-play-done"><Check size={16} aria-hidden /> Practice logged</span>
            : <Button variant={played.size === 12 ? "default" : "ghost"} loading={marking} disabled={pending} onClick={finish}>Mark practice done</Button>}
        </div>
        {error && <p className="scale-error" role="alert">{error}</p>}
      </div>
    </section>
  );
}

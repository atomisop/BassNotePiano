"use client";

import { useEffect, useState } from "react";
import { noteLabel } from "@/lib/piano/notes";
import { ChevronDown, Download, WifiOff } from "@/components/ui/appIcons";
import { instruments } from "@/components/practice/PhraseInstrument";
import { savedDuet, saveDuet, type DuetChoice } from "@/lib/duetOffline";
import { duetTrack, RECORDING_TEMPO } from "@/lib/duetTrack";
import { arrangeDuet } from "@/lib/tizitaDuet";

const files = [
  { id: "sheet", label: "Sheet music and tabs", format: "PDF" },
  { id: "both", label: "Both parts", format: "WAV" },
  { id: "backing", label: "Accompaniment", format: "WAV" },
] as const;
type Choice = (typeof files)[number];

function description({ root, instrument, tempo }: DuetChoice) {
  return "Key of " + noteLabel(root) + " · " + instruments[instrument] + " · " + tempo + " BPM";
}

export function DuetDownloads(choice: DuetChoice) {
  const { root, instrument, tempo } = choice;
  const [busy, setBusy] = useState<{ id: Choice["id"] | "offline"; choice: DuetChoice } | null>(null);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState<DuetChoice | null>(null);
  const [supported, setSupported] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const current = offline?.root === root && offline.instrument === instrument && offline.tempo === tempo;
  useEffect(() => {
    if (typeof OfflineAudioContext === "undefined") {
      setRecorded(true);
      return;
    }
    if (!("serviceWorker" in navigator) || !("caches" in window)) return;
    let active = true;
    const refresh = () => {
      if (!navigator.serviceWorker.controller) return;
      void savedDuet().then((result) => {
        if (!active) return;
        setSupported(true);
        setOffline(result);
      }).catch(() => { if (active) setSupported(false); });
    };
    refresh();
    navigator.serviceWorker.addEventListener("controllerchange", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener("controllerchange", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  async function keep() {
    if (busy) return;
    setBusy({ id: "offline", choice });
    setError("");
    try {
      await saveDuet(choice);
      setOffline(choice);
    } catch {
      setError("Couldn’t save this duet. Check your connection and the space on your device.");
    } finally {
      setBusy(null);
    }
  }

  async function save(file: Choice) {
    if (busy) return;
    setBusy({ id: file.id, choice });
    setError("");
    try {
      const key = root.replace("#", "-sharp").replace("b", "-flat");
      const { lead, backing, partner } = arrangeDuet(root, instrument);
      const blob = file.id === "sheet"
        ? await (await import("@/lib/duetSheet")).duetSheet(root)
        : await (await import("@/lib/duetRecording")).downloadMix(file.id === "both" ? [...backing, ...lead] : backing, tempo);
      const suffix = file.id === "both" ? instruments[instrument] + "-with-" + instruments[partner] : instruments[partner] + "-backing";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "Tizita-Major-" + key + (file.id === "sheet" ? ".pdf" : "-" + suffix + "-" + tempo + "bpm.wav");
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch {
      setError("Couldn’t prepare the file. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <details className="exercise-how duet-files">
      <summary>Sheet music and audio <ChevronDown size={18} aria-hidden /></summary>
      <p>{description(recorded ? { root, instrument, tempo: RECORDING_TEMPO } : busy?.choice ?? choice)}</p>
      {files.map((file) => recorded && file.id !== "sheet" ? (
        <a key={file.id} className="duet-mp3" download={`Tizita-Major-${root}-${file.id}-${RECORDING_TEMPO}bpm.mp3`}
          href={duetTrack(root, instrument, file.id === "backing")}>
          <Download size={16} aria-hidden />
          {file.label}
          <span>MP3</span>
        </a>
      ) : (
        <button type="button" key={file.id} disabled={!!busy} onClick={() => save(file)}>
          <Download size={16} aria-hidden />
          {file.label}
          <span>{busy?.id === file.id ? "Preparing…" : file.format}</span>
        </button>
      ))}
      {supported && (
        <div className="duet-offline">
          {!current && (
            <button type="button" disabled={!!busy} onClick={keep}>
              <WifiOff size={16} aria-hidden />
              {busy?.id === "offline" ? "Saving…" : offline ? "Replace offline duet" : "Save for offline practice"}
            </button>
          )}
          <div role="status">
            {offline && <a href="/offline.html?duet">Open saved duet<span>{description(offline)}</span></a>}
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}

"use client";

import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { X } from "@/components/ui/appIcons";
import { addSongAction, listSongsAction, removeSongAction } from "@/app/(dashboard)/admin/users/repertoire-actions";
import type { SongRow } from "@/lib/repertoire";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });

/**
 * The songs a student has learned (2026-12-31): the teacher types a title and it joins the list, which the student and their
 * parent read on the progress report. Removing one asks nothing: a wrong title is retyped in a second.
 */
export function SongsEditor({ studentId }: { studentId: string }) {
  const [songs, setSongs] = useState<SongRow[] | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setSongs(null);
    listSongsAction(studentId)
      .then((r) => live && (r.ok ? setSongs(r.songs) : setError(r.error)))
      .catch(() => live && setError("Could not load the list."));
    return () => {
      live = false;
    };
  }, [studentId]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError(null);
    const r = await addSongAction(studentId, title).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment." }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSongs((list) => [r.song, ...(list ?? [])]);
    setTitle("");
  }

  async function remove(id: string) {
    const before = songs;
    setSongs((list) => (list ?? []).filter((s) => s.id !== id));
    const r = await removeSongAction(id).catch(() => ({ ok: false as const, error: "" }));
    if (!r.ok) {
      setSongs(before);
      setError("Could not remove it. Try again.");
    }
  }

  return (
    <div className="grid gap-3">
      <form onSubmit={add} className="flex items-center gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="Song they learned"
          aria-label="Song they learned"
          className="h-11 min-w-0 flex-1 rounded-control border border-(--neu-edge) bg-neu-base px-3 text-body text-slate-50 shadow-pressed-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button type="submit" disabled={busy || !title.trim()} className={buttonVariants({ variant: "primary", size: "sm", className: "h-11 shrink-0" })}>
          {busy && <MorphingSquare size={12} className="mr-1.5 shrink-0" />}
          Add
        </button>
      </form>
      {error && (
        <p role="alert" className="text-small text-red-400">
          {error}
        </p>
      )}
      {songs === null ? (
        !error && (
          <div className="flex justify-center py-4">
            <MorphingSquare size={18} />
          </div>
        )
      ) : songs.length === 0 ? (
        <p className="text-small text-slate-400">No songs yet. Each one you add shows on their progress report.</p>
      ) : (
        <ul className="grid gap-1.5">
          {songs.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 rounded-control bg-neu-base px-3 py-2">
              <span className="min-w-0">
                <span className="block truncate text-body text-slate-50">{s.title}</span>
                <span className="block text-small text-slate-500">{day(s.learnedOn)}</span>
              </span>
              <button type="button" onClick={() => void remove(s.id)} aria-label={`Remove ${s.title}`} className="tap hit-slop inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:text-slate-200">
                <X aria-hidden className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

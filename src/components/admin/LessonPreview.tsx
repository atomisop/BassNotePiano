"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { X, Plus } from "@/components/ui/appIcons";
import { buttonVariants } from "@/components/ui/button";
import type { CourseLesson } from "@/lib/courseContent";
import { CHAPTER_TITLE_LIMIT, MAX_CHAPTERS, positionLabel, type LessonChapter } from "@/lib/lessonChapters";
import type { LessonMedia } from "@/app/(dashboard)/scales/[scaleSlug]/components/usePosition";
import "@/app/(dashboard)/scales/[scaleSlug]/components/reader.css";

const Pdf = dynamic(() => import("@/app/(dashboard)/scales/[scaleSlug]/components/LessonPdfPlayer").then((m) => m.LessonPdfPlayer), { ssr: false });
const Video = dynamic(() => import("@/app/(dashboard)/scales/[scaleSlug]/components/LessonVideoPlayer").then((m) => m.LessonVideoPlayer), { ssr: false });

export type ChapterSave = (lessonId: string, slug: string, chapters: LessonChapter[], previous: LessonChapter[]) =>
  Promise<{ ok: true; chapters: LessonChapter[] } | { ok: false; error: string }>;

// The teacher uses the same player and protected file as a student.
// A preview never sends watch progress, practice time or completion.
export function LessonPreview({ lesson, slug, close, save }: {
  lesson: CourseLesson;
  slug: string;
  close: (saved: boolean) => void;
  save: ChapterSave;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [chapters, setChapters] = useState(lesson.chapters ?? []);
  const [original, setOriginal] = useState(chapters);
  const [current, setCurrent] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [saved, setSaved] = useState(false);
  const headings = useRef(new Map<number, HTMLInputElement>());
  const confirm = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const changed = JSON.stringify(chapters) !== JSON.stringify(original);
  const label = (at: number) => positionLabel(lesson.type, at);

  useEffect(() => {
    const dialog = modal.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function requestClose() {
    if (busy) return;
    if (!changed) return close(saved);
    setDiscard(true);
    requestAnimationFrame(() => confirm.current?.focus());
  }

  function focus(at: number) {
    requestAnimationFrame(() => {
      const field = headings.current.get(at);
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: "nearest" });
    });
  }

  function add() {
    if (current == null) return;
    if (!chapters.some(chapter => chapter.at === current)) {
      setChapters([...chapters, { at: current, title: "" }].sort((a,b) => a.at - b.at));
    }
    setError("");
    focus(current);
  }

  async function saveOutline() {
    const unfinished = chapters.find(chapter => !chapter.title.trim());
    if (unfinished) {
      setError("Give the chapter at " + label(unfinished.at) + " a name.");
      focus(unfinished.at);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await save(lesson.id, slug, chapters, original);
      if (!result.ok) return setError(result.error);
      setChapters(result.chapters);
      setOriginal(result.chapters);
      setSaved(true);
    } catch {
      setError("Couldn’t save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const duplicate = chapters.some(item => item.at === current);
  const media: LessonMedia = {
    src: "/api/lessons/" + encodeURIComponent(lesson.id) + "/file",
    title: lesson.title,
    chapters: chapters.filter(item => item.title.trim()),
    onLocation: setCurrent,
  };
  return (
    <dialog ref={modal} className="library-preview" aria-labelledby="preview-lesson"
      onCancel={(event) => { event.preventDefault(); requestClose(); }}>
      <header>
        <h2 id="preview-lesson">{lesson.title}</h2>
        <button type="button" ref={closeButton} aria-label="Close preview" disabled={busy} onClick={requestClose}>
          <X size={20} aria-hidden />
        </button>
      </header>
      {discard && (
        <div className="library-confirm" role="alert">
          <p>Discard unsaved chapters?</p>
          <button ref={confirm} className={buttonVariants({ variant: "secondary", size: "sm" })} type="button"
            onClick={() => { setDiscard(false); closeButton.current?.focus(); }}>Keep editing</button>
          <button className={buttonVariants({ variant: "danger", size: "sm" })} type="button" onClick={() => close(saved)}>Discard</button>
        </div>
      )}
      <div className="library-split" inert={discard || undefined}>
        <div className="library-media">
          {lesson.type === "VIDEO" ? <Video {...media} /> : <Pdf {...media} />}
          {lesson.description && <p>{lesson.description}</p>}
        </div>
        <section aria-label="Edit chapters" className="library-outline">
          <h3>Chapters</h3>
          <p>{lesson.type === "VIDEO" ? "Pause where a section starts and give it a name." : "Go to the first page of each section and give it a name."}</p>
          <button type="button" disabled={busy || current == null || (!duplicate && chapters.length >= MAX_CHAPTERS)}
            className={buttonVariants({ variant: "secondary" })} onClick={add}>
            {!duplicate && <Plus size={17} aria-hidden />}
            {current == null ? "Add chapter" : (duplicate ? "Edit at " : "Add at ") + label(current)}
          </button>
          <ol>
            {chapters.map((chapter) => (
              <li key={chapter.at}>
                <label>
                  <span>{label(chapter.at)}</span>
                  <input data-bare ref={node => { if (node) headings.current.set(chapter.at, node); else headings.current.delete(chapter.at); }}
                    aria-label={"Chapter name at " + label(chapter.at)} type="text" value={chapter.title}
                    maxLength={CHAPTER_TITLE_LIMIT} disabled={busy} placeholder="Chapter name"
                    onChange={event => {
                      setError("");
                      setChapters(chapters.map(item => item.at === chapter.at ? { ...item, title: event.target.value } : item));
                    }} />
                </label>
                <button type="button" aria-label={"Remove chapter at " + label(chapter.at)} disabled={busy}
                  onClick={() => { setError(""); setChapters(chapters.filter(item => item.at !== chapter.at)); }}>
                  <X aria-hidden size={17} />
                </button>
              </li>
            ))}
          </ol>
          {error && <p role="alert">{error}</p>}
          {chapters.length >= MAX_CHAPTERS && <p>All {MAX_CHAPTERS} chapter slots are in use.</p>}
          {changed && (
            <button type="button" className={buttonVariants({ variant: "primary" })} disabled={busy} onClick={saveOutline}>
              {busy ? "Saving…" : "Save chapters"}
            </button>
          )}
          <span role="status">{saved && !changed ? "Chapters saved" : ""}</span>
        </section>
      </div>
    </dialog>
  );
}

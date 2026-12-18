"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { ActionMenu } from "@/components/ui/ActionMenu";
import type { ChapterSave } from "./LessonPreview";
import { useRouter } from "next/navigation";
import { Reorder, useDragControls } from "framer-motion";
import { ChevronDown, ChevronUp, Pencil, Trash2 } from "@/components/ui/appIcons";
import { Dialog } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toaster";
import type { LessonMediaType } from "@prisma/client";
import type { CourseLesson } from "@/lib/courseContent";
import { Collapse } from "@/components/ui/Collapse";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { buttonVariants } from "@/components/ui/button";
import { AdminEmptyState as EmptyState } from "@/components/admin/AdminEmptyState";
import { FileText } from "@/components/ui/appIcons";

const LessonPreview = dynamic(() => import("./LessonPreview").then(mod => mod.LessonPreview), { ssr: false });

const editField = "h-11 w-full rounded-control border border-(--field-edge) bg-neu-base px-4 text-body text-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-ring";

interface PresignedUpload {
  uploadUrl: string;
  key: string;
  publicUrl: string;
}

interface CreateLessonPayload {
  scaleGroupSlug: string;
  title: string;
  description?: string;
  type: LessonMediaType;
  fileUrl: string;
  fileName: string;
  fileSizeBytes?: number;
  durationSeconds?: number;
}

export interface AdminLessonManagerProps {
  scaleGroupSlug: string;
  scaleGroupLabel: string;
  lessons: CourseLesson[];
  choices: { slug: string; label: string }[];
  onSaveChapters: ChapterSave;
  local: boolean;
  storageConfigured: boolean;
  onRequestUploadUrl: (
    scaleGroupSlug: string,
    fileName: string,
    contentType: string,
    fileSize: number,
  ) => Promise<PresignedUpload>;
  onCreateLesson: (input: CreateLessonPayload) => Promise<CourseLesson>;
  onDeleteLesson: (lessonId: string, scaleGroupSlug: string) => Promise<void>;
  onReorder: (scaleGroupSlug: string, orderedLessonIds: string[]) => Promise<void>;
  onEditLesson: (lessonId: string, scaleGroupSlug: string, title: string, description: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}

function formatBytes(bytes: number | null): string {
  if (bytes == null) return "n/a";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds: number | null): string {
  if (seconds == null) return "n/a";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Reads a video file's duration client-side by loading it into a detached <video> element, best-effort, resolves null on any failure rather than blocking the upload. */
function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(video.duration) ? Math.ceil(video.duration) : null);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    video.src = url;
  });
}

// Stream uploads with progress. Only the guarded local endpoint receives metadata.
function uploadWithProgress(url: string, file: File, contentType: string, onProgress: (pct: number) => void,
  details?: Omit<CreateLessonPayload, "fileUrl">): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    xhr.setRequestHeader("Content-Type", contentType);
    if (details) xhr.setRequestHeader("X-Lesson-Details", encodeURIComponent(JSON.stringify(details)));
    // Lesson videos can be large and slow, so a total timeout would kill a
    // healthy upload. Instead, give up only when nothing has moved for a
    // while (a stalled connection), and say so.
    const STALL_MS = 45_000;
    let stallTimer: ReturnType<typeof setTimeout>;
    const armStall = () => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        xhr.abort();
        reject(new Error("The upload stalled. Check your connection and try again."));
      }, STALL_MS);
    };
    xhr.upload.onprogress = (e) => {
      armStall();
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      clearTimeout(stallTimer);
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else if (details && xhr.status === 400 && xhr.responseText?.length < 160) reject(new Error(xhr.responseText));
      else reject(new Error(`Upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => {
      clearTimeout(stallTimer);
      reject(new Error("Upload failed. Check your connection and try again."));
    };
    armStall();
    xhr.send(file);
  });
}

/**
 * One lesson row you can drag by its number. It lifts and grows 5% under the finger with a deeper shadow while the
 * other rows slide out of its way (framer-motion's Reorder does the sliding). Only the number is the handle, so the
 * buttons on the row and page scrolling on a phone are never grabbed by accident.
 */
function DragRow({ lesson, index, onDrop, children }: { lesson: CourseLesson; index: number; onDrop: () => void; children: ReactNode }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={lesson}
      as="div"
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      whileDrag={{ scale: 1.01, zIndex: 20, boxShadow: "0 18px 40px rgba(0,0,0,0.35)" }}
      transition={{ type: "spring", bounce: 0.1, duration: 0.3 }}
      className="library-row relative flex items-center"
    >
      <span
        onPointerDown={(e) => controls.start(e)}
        role="img"
        aria-label={`Drag to move lesson ${index + 1}`}
        title="Drag to reorder"
        style={{ touchAction: "none" }}
        className="library-drag flex w-5 shrink-0 cursor-grab select-none items-center justify-center self-stretch text-small font-semibold text-slate-500 active:cursor-grabbing"
      >
        {index + 1}
      </span>
      {children}
    </Reorder.Item>
  );
}

export function AdminLessonManager({
  scaleGroupSlug,
  scaleGroupLabel,
  choices,
  onSaveChapters,
  lessons,
  storageConfigured,
  local,
  onRequestUploadUrl,
  onCreateLesson,
  onDeleteLesson,
  onReorder,
  onEditLesson,
}: AdminLessonManagerProps) {
  const router = useRouter();

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<CourseLesson | null>(null);
  const [editing, setEditing] = useState<CourseLesson | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  // The order on screen while a row is being dragged; the server's order wins again whenever the page data changes.
  const removing = deletingId && lessons.find(lesson => lesson.id === deletingId);
  const [items, setItems] = useState(lessons);
  useEffect(() => setItems(lessons), [lessons]);

  const menuAction = buttonVariants({ variant: "ghost", size: "sm" });
  async function handleDrop() {
    const same = items.length === lessons.length && items.every((l, i) => l.id === lessons[i]?.id);
    if (same) return;
    setBusy(true);
    try {
      await onReorder(scaleGroupSlug, items.map((l) => l.id));
      router.refresh();
    } catch {
      setItems(lessons);
      toast.warning("That did not save. The order is back as it was.");
    } finally {
      setBusy(false);
    }
  }

  function resetForm() {
    setTitle("");
    setDescription("");
    setProgress(0);
    setFile(null);
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    setError(null);

    // Held in state by <FileDropzone> rather than read off a ref, so drag-and-
    // drop and click-to-choose land in the same place.
    if (!file) {
      setError("Choose a video or PDF file.");
      return;
    }
    if (!title.trim()) {
      setError("Give the lesson a title.");
      return;
    }
    const type: LessonMediaType | null = file.type.startsWith("video/") ? "VIDEO" : file.type === "application/pdf" ? "PDF" : null;
    if (!type) {
      setError("Only video files or PDFs are supported.");
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const durationSeconds = type === "VIDEO" ? await readVideoDuration(file) : null;
      const details = {
        scaleGroupSlug,
        title: title.trim(),
        description: description.trim() || undefined,
        type,
        fileName: file.name,
        fileSizeBytes: file.size,
        durationSeconds: durationSeconds ?? undefined,
      };
      if (local) {
        await uploadWithProgress("/api/lessons/local-upload", file, file.type, setProgress, details);
      } else {
        const { uploadUrl, publicUrl } = await onRequestUploadUrl(scaleGroupSlug, file.name, file.type, file.size);
        await uploadWithProgress(uploadUrl, file, file.type, setProgress);
        await onCreateLesson({ ...details, fileUrl: publicUrl });
      }
      toast.success("Lesson added");
      resetForm();
      setShowForm(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That file didn't upload. Try again.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(lessonId: string) {
    setBusy(true);
    setDeletingId(null);
    try {
      const hold = await toast.held("Deleting the lesson", () => onDeleteLesson(lessonId, scaleGroupSlug));
      if (!hold.undone) router.refresh();
    } catch {
      toast.warning("Couldn’t delete this lesson. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(lesson: CourseLesson) {
    setEditing(lesson);
    setEditTitle(lesson.title);
    setEditDescription(lesson.description ?? "");
  }

  async function handleEdit() {
    if (!editing) return;
    setBusy(true);
    const result = await onEditLesson(editing.id, scaleGroupSlug, editTitle, editDescription).catch(() => ({ ok: false as const, error: "Could not save the lesson. Try again." }));
    setBusy(false);
    if (!result.ok) return void toast.warning(result.error);
    toast.success("Lesson saved");
    setEditing(null);
    router.refresh();
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= lessons.length) return;
    const reordered = [...lessons];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
    setBusy(true);
    try {
      await onReorder(
        scaleGroupSlug,
        reordered.map((l) => l.id),
      );
      router.refresh();
    } catch {
      toast.warning("Couldn’t change the order. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="library-manager">
      <div className="library-toolbar">
        <label className="library-choice">
          <span>{scaleGroupLabel}</span>
          <ChevronDown size={17} aria-hidden />
          <select data-bare aria-label="Scale" value={scaleGroupSlug} disabled={busy || uploading}
            onChange={(event) => router.push("/admin/lessons?scale=" + encodeURIComponent(event.target.value))}>
            {choices.map(option => <option key={option.slug} value={option.slug}>{option.label}</option>)}
          </select>
        </label>
        {storageConfigured && (
          <button type="button" onClick={() => setShowForm(v => !v)} disabled={uploading}
            aria-expanded={showForm} className={buttonVariants({ variant: showForm ? "secondary" : "primary" })}>
            {showForm ? "Cancel" : "Upload lesson"}
          </button>
        )}
      </div>
      {!storageConfigured && <p className="library-storage">Uploads are off until private file storage is connected.</p>}
      <Collapse open={showForm}>
        <form method="post" onSubmit={handleUpload} className="glass-surface space-y-3.5 p-5">
          {local && <p className="text-small text-slate-300">This preview saves lessons on this computer only.</p>}
          <div>
            <label className="mb-1 block text-small font-medium text-slate-400" htmlFor="upload-title">Title</label>
            <input id="upload-title" maxLength={120} required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Reading the Bati formula"
              disabled={uploading}
              className="w-full glass-surface-subtle px-3 py-2 text-body text-slate-100 outline-none transition focus:border-slate-50/60 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-small font-medium text-slate-400" htmlFor="upload-description">Description (optional)</label>
            <textarea id="upload-description" maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              disabled={uploading}
              className="w-full resize-none glass-surface-subtle px-3 py-2 text-body text-slate-100 outline-none transition focus:border-slate-50/60 disabled:opacity-60"
            />
          </div>
          <div>
            <p className="mb-1 block text-small font-medium text-slate-400">Video or PDF file</p>
            {/* The dropzone owns both the picker and the progress bar, so the
                separate `{uploading && …}` block below it is gone, one place
                shows what file is queued and how far along it is. */}
            <FileDropzone
              accept="video/mp4,video/webm,video/quicktime,video/x-m4v,application/pdf"
              file={file}
              onFileSelected={setFile}
              progress={uploading ? progress : null}
              disabled={uploading}
              hint="Choose a video or PDF"
            />
          </div>

          {error && <p role="alert" className="text-small text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={uploading}
            className={buttonVariants({ variant: "primary", className: "flex w-full" })}
          >
            {uploading && <MorphingSquare size={14} className="mr-2 shrink-0" />}
            {uploading ? "Uploading…" : "Upload"}
          </button>
        </form>
      </Collapse>

      {lessons.length === 0 ? (
        <EmptyState icon={<FileText />} title="No lessons yet" description={storageConfigured ? "Add a worksheet or video to this scale." : "Select another scale to see its files."} />
      ) : (
        <>
          <p className="library-count">{items.length} {items.length === 1 ? "lesson" : "lessons"}</p>
          <Reorder.Group as="div" axis="y" values={items} onReorder={setItems} className="library-list">
            {items.map((lesson, index) => (
              <DragRow key={lesson.id} lesson={lesson} index={index} onDrop={handleDrop}>
                <button type="button" className="library-open" disabled={busy}
                  onClick={() => setPreview(lesson)}>
                  <strong><span className="sr-only">Preview </span>{lesson.title}</strong>
                  <span>
                    {lesson.type === "VIDEO" ? "Video" : "PDF"}
                    {lesson.fileSizeBytes != null && " · " + formatBytes(lesson.fileSizeBytes)}
                    {lesson.type === "VIDEO" && lesson.durationSeconds != null && " · " + formatDuration(lesson.durationSeconds)}
                    {!!lesson.chapters?.length && " · " + lesson.chapters.length + (lesson.chapters.length === 1 ? " chapter" : " chapters")}
                  </span>
                </button>
                <ActionMenu label="More" ariaLabel={"More for " + lesson.title} align="right" sheetOnPhone>
                  <button type="button" className={menuAction} onClick={() => startEdit(lesson)} disabled={busy}>
                    <Pencil size={16} aria-hidden />Edit details
                  </button>
                  <button type="button" className={menuAction} onClick={() => setPreview(lesson)} disabled={busy}>
                    <FileText size={16} aria-hidden />Preview & chapters
                  </button>
                  <button type="button" className={menuAction} onClick={() => handleMove(index, -1)} disabled={busy || index === 0}>
                    <ChevronUp size={16} aria-hidden />Move up
                  </button>
                  <button type="button" className={menuAction} onClick={() => handleMove(index, 1)} disabled={busy || index === items.length - 1}>
                    <ChevronDown size={16} aria-hidden />Move down
                  </button>
                  <button type="button" onClick={() => setDeletingId(lesson.id)} disabled={busy}
                    className={buttonVariants({ variant: "destructive", size: "sm" })}>
                    <Trash2 size={16} aria-hidden />Delete lesson
                  </button>
                </ActionMenu>
              </DragRow>
            ))}
          </Reorder.Group>
        </>
      )}
      {preview && <LessonPreview key={preview.id} lesson={preview} slug={scaleGroupSlug} save={onSaveChapters}
        close={(saved) => { setPreview(null); if (saved) router.refresh(); }} />}
      {removing && <Dialog open title="Delete lesson?" description={"This removes “" + removing.title + "” and its progress for all students."}
        onOpenChange={(next) => { if (!next && !busy) setDeletingId(null); }}>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setDeletingId(null)} disabled={busy} className={buttonVariants({ variant: "secondary" })}>Keep lesson</button>
          <button type="button" onClick={() => handleDelete(removing.id)} disabled={busy} className={buttonVariants({ variant: "danger" })}>
            {busy ? "Deleting…" : "Delete lesson"}
          </button>
        </div>
      </Dialog>}
      <Dialog open={editing !== null} onOpenChange={(next) => !busy && !next && setEditing(null)} title="Edit lesson details">
        <div className="grid gap-4">
          <label className="grid gap-1.5">
            <span className="text-small font-medium text-slate-200">Title</span>
            <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={120} className={editField} />
          </label>
          <label className="grid gap-1.5">
            <span className="text-small font-medium text-slate-200">Description (optional)</span>
            <textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} maxLength={1000} rows={3} className={`${editField} h-auto resize-none py-2.5`} />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => setEditing(null)} className={buttonVariants({ variant: "secondary" })}>
              Cancel
            </button>
            <button type="button" disabled={busy || !editTitle.trim()} onClick={() => void handleEdit()} aria-busy={busy} className={buttonVariants({ variant: "primary" })}>
              {busy && <MorphingSquare size={14} className="mr-2 shrink-0" />}
              Save
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

import type { LessonMediaType } from "@prisma/client";

export type LessonChapter = { at: number; title: string };
export const MAX_CHAPTERS = 50;
export const CHAPTER_TITLE_LIMIT = 80;

export function positionLabel(type: LessonMediaType, at: number) {
  if (type === "PDF") return "Page " + at;
  return Math.floor(at / 60) + ":" + String(Math.floor(at % 60)).padStart(2, "0");
}

export class ChapterError extends Error {}

export function validateChapters(input: unknown, type: LessonMediaType, seconds?: number | null): LessonChapter[] {
  if (!Array.isArray(input) || input.length > MAX_CHAPTERS) throw new ChapterError("Use up to 50 chapters per lesson.");
  const first = type === "PDF" ? 1 : 0;
  const end = type === "PDF" ? 10000 : seconds || 86400;
  const seen = new Set<number>();
  return input.map((chapter): LessonChapter => {
    const at = chapter?.at;
    if (!Number.isInteger(at) || at < first || at >= end) {
      throw new ChapterError(type === "PDF" ? "Choose a valid page." : "Choose a point before the end of the video.");
    }
    if (seen.has(at)) throw new ChapterError("There’s already a chapter at " + positionLabel(type, at) + ".");
    seen.add(at);
    const title = typeof chapter.title === "string" ? chapter.title.trim().replace(/\s+/g, " ") : "";
    if (!title || title.length > CHAPTER_TITLE_LIMIT) throw new ChapterError("Give each chapter a title of up to 80 characters.");
    return { at, title };
  }).sort((a,b) => a.at - b.at);
}

export function readChapters(input: unknown, type: LessonMediaType, seconds?: number | null) {
  try {
    return validateChapters(input, type, seconds);
  } catch {
    // A missing outline must not prevent students from opening the underlying lesson.
    return [];
  }
}

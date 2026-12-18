"use client";

import { useRef } from "react";
import type { LessonMediaType } from "@prisma/client";
import { ChevronDown } from "@/components/ui/appIcons";
import { positionLabel, type LessonChapter } from "@/lib/lessonChapters";

export function ChapterList({ chapters, type, current, limit, jump }: {
  chapters?: LessonChapter[];
  type: LessonMediaType;
  current: number;
  limit: number;
  jump: (position: number) => void;
}) {
  const list = useRef<HTMLDetailsElement>(null);
  const items = chapters?.filter((chapter) => chapter.at <= limit);
  if (!items?.length) return null;
  const active = items.filter((chapter) => current >= chapter.at).at(-1);
  return (
    <details className="lesson-chapters" ref={list} onKeyDown={(event) => {
      if (event.key === "Escape" && list.current?.open) {
        event.preventDefault();
        event.stopPropagation();
        list.current.open = false;
        list.current.querySelector("summary")?.focus({ preventScroll: true });
      }
    }}>
      <summary>
        <span>Chapters</span>
        <strong>{active?.title ?? "Jump to a section"}</strong>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <ol>
        {items.map((chapter) => (
          <li key={chapter.at}>
            <button type="button" aria-current={active === chapter ? "location" : undefined} onClick={() => {
              if (list.current) {
                list.current.open = false;
                list.current.querySelector("summary")?.focus({ preventScroll: true });
              }
              jump(chapter.at);
            }}>
              <span>{positionLabel(type, chapter.at)}</span>
              {chapter.title}
            </button>
          </li>
        ))}
      </ol>
    </details>
  );
}

"use client";

import type { LessonChapter } from "@/lib/lessonChapters";
import { useRef, useState } from "react";

export type LessonMedia = {
  src: string;
  title: string;
  position?: number | null;
  chapters?: LessonChapter[];
  onLocation?: (position: number | null) => void;
  save?: (position: number) => Promise<{ ok: true } | { ok: false; error: string }>;
};

export function usePosition(save: LessonMedia["save"]) {
  const latest = useRef(0);
  const last = useRef<number | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function record(value: number) {
    if (!save) return;
    const version = ++latest.current;
    last.current = value;
    setError("");
    setSaving(true);
    try {
      const result = await save(value);
      if (latest.current === version && !result.ok) setError(result.error);
    } catch {
      if (latest.current === version) setError("Couldn’t save your place.");
    } finally {
      if (latest.current === version) setSaving(false);
    }
  }

  function retry() {
    if (last.current !== null) void record(last.current);
  }

  return { record, retry, saving, error };
}

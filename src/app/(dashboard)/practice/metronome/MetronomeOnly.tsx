"use client";

import { useEffect } from "react";
import { useMetronome } from "@/components/scales/useMetronome";
import { MetronomePanel } from "@/app/(dashboard)/scales/[scaleSlug]/components/LessonTools";

/** The scale page's metronome on its own, for practicing anything. It stops when the page is left. */
export function MetronomeOnly() {
  const metronome = useMetronome();
  const { stop } = metronome;
  useEffect(() => () => stop(), [stop]);
  return <MetronomePanel metronome={metronome} />;
}

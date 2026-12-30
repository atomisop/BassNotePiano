"use client";

import { useEffect, useState } from "react";

/**
 * The class in progress, counted down beside its time on Today (2026-12-30): "32 min left", turning to the accent for the last five
 * minutes so the wrap-up is not missed. It draws nothing before the class starts or after it ends, and ticks twice a minute only
 * while the tab is visible.
 */
export function ClassTimer({ startsAt, minutes = 45 }: { startsAt: string; minutes?: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  if (now === null) return null;
  const start = new Date(startsAt).getTime();
  const left = Math.ceil((start + minutes * 60_000 - now) / 60_000);
  if (now < start || left <= 0) return null;
  return (
    <span role="timer" aria-label={`${left} minutes left in this class`} className={`rounded-full px-2 py-0.5 text-small font-semibold tabular-nums ${left <= 5 ? "bg-signal/16 text-signal-fg" : "bg-slate-50/8 text-slate-200"}`}>
      {left} min left
    </span>
  );
}

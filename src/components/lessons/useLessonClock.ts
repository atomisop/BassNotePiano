"use client";

import { useEffect, useState } from "react";
import { JOIN_CLOSES_AFTER_MINUTES, JOIN_OPENS_MINUTES } from "@/lib/homeRules";

// Render the server time on the first paint, then follow the clock even if the
// lesson tab is left open. Wake at the exact join boundaries between ticks.
export function useLessonClock(initialMs: number, starts: { scheduledAt: string }[]) {
  const [now, setNow] = useState(initialMs);
  useEffect(() => {
    let timer: number;
    function update() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const current = Date.now();
      setNow(current);
      let delay = 15_000;
      for (const { scheduledAt } of starts) {
        const fromNow = Date.parse(scheduledAt) - current;
        for (const ms of [fromNow - JOIN_OPENS_MINUTES * 60_000, fromNow, fromNow + JOIN_CLOSES_AFTER_MINUTES * 60_000]) {
          if (ms > 0) delay = Math.min(delay, ms);
        }
      }
      timer = window.setTimeout(update, delay);
    }
    update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, [starts]);
  return now;
}

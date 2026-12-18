"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { JOIN_CLOSES_AFTER_MINUTES, JOIN_OPENS_MINUTES } from "@/lib/homeRules";

/** Refresh Home at the next class boundary, including when returning to a background tab. */
export function ClassRefresh({ start, ready, inPerson }: { start: number; ready: boolean; inPerson: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const at = start + (ready || inPerson ? JOIN_CLOSES_AFTER_MINUTES : -JOIN_OPENS_MINUTES) * 60_000;
    let timer: number;
    let fired = false;
    function check() {
      window.clearTimeout(timer);
      if (document.hidden || fired) return;
      const remaining = at - Date.now();
      if (remaining > 0) {
        timer = window.setTimeout(check, Math.min(remaining, 86_400_000));
      } else {
        fired = true;
        router.refresh();
      }
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [start, ready, inPerson, router]);
  return null;
}

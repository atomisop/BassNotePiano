"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The announcement and the open bill, floating at the top right (under the top bar on a phone) with the page scrolling behind them
 * (`.floating-notices` in globals.css; 2026-11-29, owner). It reports its height as `--notices-h` on <html>, so on a phone the page
 * starts below the notices (nothing is hidden under them when a page opens) and only scrolls behind them after that.
 */
export function FloatingNotices({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const report = () => root.style.setProperty("--notices-h", `${el.offsetHeight}px`);
    report();
    const sizes = new ResizeObserver(report);
    sizes.observe(el);
    return () => {
      sizes.disconnect();
      root.style.removeProperty("--notices-h");
    };
  }, []);
  return (
    <div ref={ref} className="floating-notices">
      {children}
    </div>
  );
}

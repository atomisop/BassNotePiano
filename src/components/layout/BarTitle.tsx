"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Phone section tabs can change the height of the fixed toolbar. */
export function BarTitle() {
  const marker = useRef<HTMLSpanElement>(null);
  useBeforePaint(() => {
    const bar = marker.current?.closest("header");
    if (!bar) return;
    const root = document.documentElement;
    const report = () => root.style.setProperty("--bar-h", bar.offsetHeight + "px");
    report();
    const scroller = document.getElementById("app-scroll");
    const updateTitle = () => bar.toggleAttribute("data-scrolled", (scroller?.scrollTop ?? 0) > 64);
    updateTitle();
    scroller?.addEventListener("scroll", updateTitle, { passive: true });
    const sizes = new ResizeObserver(report);
    sizes.observe(bar);
    return () => {
      scroller?.removeEventListener("scroll", updateTitle);
      sizes.disconnect();
      root.style.removeProperty("--bar-h");
    };
  }, []);
  return <span ref={marker} hidden />;
}

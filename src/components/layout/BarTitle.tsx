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
    let frame = 0;
    const report = () => {
      frame = 0;
      const height = bar.offsetHeight + "px";
      if (root.style.getPropertyValue("--bar-h") !== height) root.style.setProperty("--bar-h", height);
    };
    report();
    const scroller = document.getElementById("app-scroll");
    const updateTitle = () => bar.toggleAttribute("data-scrolled", (scroller?.scrollTop ?? 0) > 64);
    updateTitle();
    scroller?.addEventListener("scroll", updateTitle, { passive: true });
    // The height sets the padding on a second observed element, the scroll area.
    // Measure once before first paint and batch subsequent updates outside the observer.
    const sizes = new ResizeObserver(() => {
      if (!frame) frame = requestAnimationFrame(report);
    });
    sizes.observe(bar);
    return () => {
      scroller?.removeEventListener("scroll", updateTitle);
      sizes.disconnect();
      if (frame) cancelAnimationFrame(frame);
      root.style.removeProperty("--bar-h");
    };
  }, []);
  return <span ref={marker} hidden />;
}

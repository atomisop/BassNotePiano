"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { liquidGlass, type LiquidGlassHandle } from "@/lib/liquidGlass";

/** Which surfaces are cards: anything drawn with the card fill or a glass panel class, big enough to be a card rather than a button. */
const CARD_SELECTOR = ":is(.bg-neu-base, .bg-neu-lift, .glass-surface, .glass-surface-elevated)";
const MIN_W = 120;
const MIN_H = 56;
/** At most this many lenses at once (each one is a filter the browser redraws as the page scrolls). */
const MAX_LENSES = 30;
/** The dock's glass (2026-11-29): the rim bends what is behind the card, with no colour fringe (chroma 0); the face stays frosted. */
const CARD_GLASS = { scale: -28, chroma: 0, border: 0.08, blur: 16, saturate: 1.35, fallbackBlur: 16 } as const;

/**
 * Every card on a signed-in screen bends the light behind its rim, like the dock and the top bar (the owner, 2026-11-29: "steal the
 * frosted glass that bends light without refraction color ... apply it on all cards"). A card gets its lens while it is on screen and
 * gives it back when it leaves, so a long page never holds more than MAX_LENSES. The frost itself is CSS (globals.css, "The glass app"),
 * so a browser that cannot bend a backdrop (Safari, Firefox) still shows frosted cards. Off with the Solid surfaces setting or reduced
 * transparency.
 */
export function GlassCards() {
  const pathname = usePathname();

  useEffect(() => {
    const main = document.getElementById("app-scroll");
    if (!main) return;
    const root = document.documentElement;
    if (root.dataset.solidSurfaces === "on" || window.matchMedia("(prefers-reduced-transparency: reduce)").matches) return;

    const lenses = new Map<HTMLElement, LiquidGlassHandle>();
    const seen = new WeakSet<HTMLElement>();
    const view = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            if (lenses.has(el) || lenses.size >= MAX_LENSES) continue;
            const r = el.getBoundingClientRect();
            if (r.width < MIN_W || r.height < MIN_H) continue;
            lenses.set(el, liquidGlass(el, CARD_GLASS));
          } else {
            lenses.get(el)?.destroy();
            lenses.delete(el);
          }
        }
      },
      { root: main, rootMargin: "120px 0px" },
    );

    let frame = 0;
    const scan = () => {
      frame = 0;
      main.querySelectorAll<HTMLElement>(CARD_SELECTOR).forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        view.observe(el);
      });
      // Cards that left the page give their lens back.
      for (const [el, handle] of lenses) {
        if (!el.isConnected) {
          handle.destroy();
          lenses.delete(el);
        }
      }
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(scan);
    };
    scan();
    const added = new MutationObserver(queue);
    added.observe(main, { childList: true, subtree: true });

    return () => {
      added.disconnect();
      view.disconnect();
      if (frame) cancelAnimationFrame(frame);
      for (const handle of lenses.values()) handle.destroy();
      lenses.clear();
    };
  }, [pathname]);

  return null;
}

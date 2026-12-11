"use client";

import { useEffect } from "react";
import Lenis from "lenis";

/**
 * Page physics.
 *
 * Lenis intercepts wheel/touch input and drives the *real* window scroll
 * position toward a target with a damped easing curve, rather than
 * transforming a wrapper element. That distinction is the whole reason this
 * is safe to drop into an existing app:
 *
 *  - `position: sticky` still works (a transformed ancestor would break it,
 *    which is exactly the trap the scene-lock below would fall into),
 *  - Framer Motion's `useScroll` still works, because genuine `scroll`
 *    events still fire,
 *  - anchor links, the browser's own scroll restoration, and
 *    `scrollIntoView` all still resolve to correct positions.
 *
 * The easing is an exponential decay rather than a fixed-duration tween:
 * fixed durations feel rubbery on a trackpad because a flick and a nudge take
 * the same time to settle. Decay makes distance set the duration, which is
 * what "fluid" actually means physically.
 */
/**
 * The running instance, module-scoped.
 *
 * Anything that scrolls the page programmatically has to go through Lenis
 * rather than `window.scrollTo`. Lenis holds its own target position and eases
 * toward it every frame, so an external jump gets treated as a conflicting
 * input, measured in the browser, a plain `window.scrollTo` mid-run
 * overshot its target by more than a full scene. Native smooth behaviour is
 * dead here too, since Lenis sets `scroll-behavior: auto !important`.
 */
let activeLenis: Lenis | null = null;
/** Starts the frame loop if it is asleep (set while Lenis runs). */
let wakeLenis: () => void = () => undefined;

/**
 * Scroll the page, correctly, whether or not smooth scrolling is running.
 * Falls back to the native call when Lenis is absent: reduced-motion
 * visitors, touch screens, and every route outside the marketing surface.
 */
export function smoothScrollTo(target: number | string | HTMLElement, immediate = false) {
  if (activeLenis) {
    activeLenis.scrollTo(target, { immediate });
    wakeLenis();
    return;
  }
  const top = typeof target === "number" ? target : 0;
  window.scrollTo({ top, behavior: immediate ? "auto" : "smooth" });
}

export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Honour the OS setting rather than smoothing anyway at a lower amount.
    // Someone who turns this on is often doing it for vestibular reasons, and
    // "less inertia" is still inertia, native scroll is the correct answer.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    // Touch screens keep the browser's own scrolling (owner decision log, 2026-12-11): a phone's native momentum is already smooth,
    // and Lenis only ever touched wheel input there anyway. Only a device whose main pointer is a mouse or trackpad gets the glide.
    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;

    const lenis = new Lenis({
      // Decay constant. Lower = longer glide. 0.14 settles to 90% of a wheel
      // notch in roughly 0.27s (0.085 took 0.43s and read as input delay).
      lerp: 0.14,
      // Slightly under 1 so a single wheel notch travels a touch less than
      // native, this is what reads as "weight" rather than as lag.
      wheelMultiplier: 0.92,
      // Touch is left at native speed. Damping a finger drag makes the page
      // feel like it's sticking to the glass, which is the one place smooth
      // scrolling reliably feels broken.
      touchMultiplier: 1,
      syncTouch: false,
    });

    activeLenis = lenis;

    // The frame loop runs only while the page is gliding: it sleeps a few frames after the scroll settles and wakes on the next
    // wheel, touch, key or programmatic scroll. A loop every frame for as long as the tab is open cost battery on an idle page.
    let frame = 0;
    let idleFrames = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      idleFrames = lenis.isScrolling ? 0 : idleFrames + 1;
      frame = idleFrames > 3 ? 0 : requestAnimationFrame(raf);
    };
    const wake = () => {
      idleFrames = 0;
      if (!frame) frame = requestAnimationFrame(raf);
    };
    wakeLenis = wake;
    const inputs = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    inputs.forEach((name) => window.addEventListener(name, wake, { passive: true, capture: true }));
    wake();

    return () => {
      cancelAnimationFrame(frame);
      inputs.forEach((name) => window.removeEventListener(name, wake, { capture: true }));
      wakeLenis = () => undefined;
      lenis.destroy();
      if (activeLenis === lenis) activeLenis = null;
    };
  }, []);

  return <>{children}</>;
}

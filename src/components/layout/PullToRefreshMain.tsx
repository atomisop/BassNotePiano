"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { announceChange } from "@/lib/liveEvents";
import { PianoCat } from "./PianoCat";

// Pull distance (px, after the rubber-band curve below) that counts as "refresh", where the page rests while it refreshes, and the
// farthest it can ever travel.
// 72, not 56: a firm pull, so scrolling back up a list does not refresh by accident (friction #125).
const THRESHOLD_PX = 72;
const HOLD_PX = 56;
const MAX_PX = 120;
// The cover is a little taller than the longest pull and tucks 1px under the card, so no seam shows.
const COVER_PX = MAX_PX + 1;
// The spinner shows for at least this long, so a fast refresh does not look like a flash.
const MIN_SPIN_MS = 700;
// Never leave the spinner up forever if the server is slow.
const MAX_SPIN_MS = 8000;

type Phase = "idle" | "pulling" | "armed" | "refreshing";

/** How much of the finger's travel the list follows at the start: 35%, so the distance feels real. */
const FOLLOW = 0.35;

/** Rubber band: the list moves 35% of the finger at first, less the farther you go, and never passes MAX_PX. */
function rubberBand(dy: number): number {
  return (1 - Math.exp((-dy * FOLLOW) / MAX_PX)) * MAX_PX;
}

/**
 * The signed-in app's scroll area, with pull-to-refresh.
 *
 * The shell is locked on purpose (fixed screen, `overscroll-behavior: none` on the body, `overscroll-contain` here) so the top bar and
 * dock can never be dragged, which also switches off the browser's own pull-to-refresh. This gives it back inside the one scroll area:
 * pull down at the very top and release past the line.
 *
 * What makes it feel smooth: the finger drives the page and the spinner directly (no React state per touch move, so the page behind it
 * is never re-rendered while you pull), the pull follows a rubber band curve, the browser's own bounce is switched off while you pull
 * (so the two never fight), twelve spokes light up one by one as you go (the ring turns solid at the line, with a small tap on phones
 * that can buzz), and it settles back with a spring-like ease. On release it refreshes the page's data in place (no white flash) and
 * tells the credit badge, banners and inbox to look again. Reduced motion gets a gentle pulse instead of a turning ring.
 *
 * Skipped on /messages (its panes have their own scrolling lists), when the touch began inside something already scrolled down, and
 * for sideways drags. Touch screens only: nothing here runs with a mouse.
 */
export function PullToRefreshMain({ className, children }: { className: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mainRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const [phase, setPhaseState] = useState<Phase>("idle");
  const phaseRef = useRef<Phase>("idle");
  const [isPending, startTransition] = useTransition();
  const refreshStartedAt = useRef(0);

  const enabled = !pathname.startsWith("/messages");

  function setPhase(next: Phase) {
    if (phaseRef.current === next) return;
    phaseRef.current = next;
    setPhaseState(next);
  }

  function topBar(): HTMLElement | null {
    return document.querySelector<HTMLElement>("[data-topbar]");
  }
  function topGlass(): HTMLElement | null {
    return document.querySelector<HTMLElement>("[data-topglass]");
  }

  // Moves the page and the spinner to `pull` px without touching React state.
  function paint(pull: number, animate: boolean) {
    const content = contentRef.current;
    const indicator = indicatorRef.current;
    if (!content || !indicator) return;
    const ease = animate ? "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    content.style.transition = ease;
    content.style.transform = pull > 0 || animate ? `translate3d(0, ${pull}px, 0)` : "";
    // The top card (logo, title, buttons) is pulled down together with the page, as one piece.
    for (const el of [topBar(), topGlass()]) {
      if (!el) continue;
      el.style.transition = ease;
      el.style.transform = pull > 0 || animate ? `translate3d(0, ${pull}px, 0)` : "";
    }
    // The strip the card leaves behind is solid ground, so nothing from the page (a pinned card, a scrolled row) can show above the card
    // or behind the cat: whatever is scrolled stays under the one card.
    const cover = coverRef.current;
    if (cover) {
      cover.style.transition = ease;
      cover.style.transform = `translate3d(0, ${pull - COVER_PX}px, 0)`;
    }
    const progress = Math.min(1, pull / THRESHOLD_PX);
    indicator.style.transition = animate ? "opacity 200ms ease-out" : "none";
    indicator.style.opacity = String(Math.min(1, pull / 28));
    indicator.style.setProperty("--p", String(phaseRef.current === "refreshing" ? 1 : progress));
    indicator.style.setProperty("--s", String(0.6 + 0.4 * progress));
  }

  // Back to rest. The transform is cleared at the end so nothing is left inside a transformed box (which would break fixed children).
  function settle() {
    paint(0, true);
    const content = contentRef.current;
    if (!content) return;
    const clear = () => {
      content.style.transform = "";
      content.style.transition = "";
      for (const el of [topBar(), topGlass()]) {
        if (!el) continue;
        el.style.transform = "";
        el.style.transition = "";
      }
      content.removeEventListener("transitionend", clear);
    };
    content.addEventListener("transitionend", clear);
    window.setTimeout(clear, 400);
  }

  useEffect(() => {
    const main = mainRef.current;
    if (!main || !enabled) return;

    let start: { x: number; y: number } | null = null;
    // When the page last moved. A pull only starts from a page already resting at the top: a list scrolled back up to the top in
    // the same flick is still moving, and that finger is not asking for a refresh.
    let lastScrollAt = 0;
    const onScroll = () => {
      lastScrollAt = Date.now();
    };
    let active = false;
    let latestPull = 0;

    function startedInsideScrolledArea(target: EventTarget | null): boolean {
      let el = target instanceof HTMLElement ? target : null;
      while (el && el !== main) {
        if (el.scrollHeight > el.clientHeight && el.scrollTop > 0) return true;
        el = el.parentElement;
      }
      return false;
    }

    function onStart(e: TouchEvent) {
      if (phaseRef.current === "refreshing" || !main || main.scrollTop > 0 || Date.now() - lastScrollAt < 350 || startedInsideScrolledArea(e.target)) {
        start = null;
        return;
      }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      active = false;
      latestPull = 0;
    }

    function onMove(e: TouchEvent) {
      if (!start || !main) return;
      const dy = e.touches[0].clientY - start.y;
      const dx = e.touches[0].clientX - start.x;
      if (!active) {
        // Decide what this gesture is: a sideways swipe or an upward scroll is not a pull, and neither is a page that has moved.
        if (Math.abs(dx) > Math.abs(dy) + 4 || dy < -4 || main.scrollTop > 0) {
          start = null;
          return;
        }
        if (dy < 8) return;
        active = true;
        setPhase("pulling");
      }
      // From here on the finger belongs to the pull: stop the browser's own bounce from fighting it.
      if (e.cancelable) e.preventDefault();
      latestPull = rubberBand(Math.max(0, dy - 8));
      paint(latestPull, false);
      const armed = latestPull >= THRESHOLD_PX;
      if (armed && phaseRef.current !== "armed") {
        setPhase("armed");
        // A light tap where the browser allows it (Android); iOS Safari has no web vibration, the solid ring says the same thing.
        // Chrome refuses (and logs a console error) until the person has tapped the page once, so ask only after that.
        const nav = typeof navigator === "undefined" ? null : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } });
        if (nav && "vibrate" in nav && (nav.userActivation?.hasBeenActive ?? true)) nav.vibrate(8);
      } else if (!armed && phaseRef.current === "armed") {
        setPhase("pulling");
      }
    }

    function onEnd() {
      const wasActive = active;
      start = null;
      active = false;
      if (!wasActive) return;
      if (phaseRef.current === "armed") {
        setPhase("refreshing");
        refreshStartedAt.current = Date.now();
        paint(HOLD_PX, true);
        // The data behind the page, in place. The credit badge, banners and inbox are told to look again as well.
        startTransition(() => router.refresh());
        announceChange("status", "notifications", "messages");
      } else {
        setPhase("idle");
        settle();
      }
      latestPull = 0;
    }

    main.addEventListener("scroll", onScroll, { passive: true });
    main.addEventListener("touchstart", onStart, { passive: true });
    main.addEventListener("touchmove", onMove, { passive: false });
    main.addEventListener("touchend", onEnd);
    main.addEventListener("touchcancel", onEnd);
    return () => {
      main.removeEventListener("scroll", onScroll);
      main.removeEventListener("touchstart", onStart);
      main.removeEventListener("touchmove", onMove);
      main.removeEventListener("touchend", onEnd);
      main.removeEventListener("touchcancel", onEnd);
    };
    // paint/settle only touch refs; router and startTransition are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // Done refreshing (the new data arrived, and the spinner has shown long enough): settle back to rest.
  useEffect(() => {
    if (phase !== "refreshing" || isPending) return;
    const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - refreshStartedAt.current));
    const t = window.setTimeout(() => {
      setPhase("idle");
      settle();
    }, wait);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, isPending]);

  useEffect(() => {
    if (phase !== "refreshing") return;
    const t = window.setTimeout(() => {
      setPhase("idle");
      settle();
    }, MAX_SPIN_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Leaving the page mid-refresh: nothing to put back.
  useEffect(() => {
    const content = contentRef.current;
    return () => {
      if (content) {
        content.style.transform = "";
        content.style.transition = "";
      }
      for (const el of [topBar(), topGlass()]) {
        if (!el) continue;
        el.style.transform = "";
        el.style.transition = "";
      }
    };
  }, []);

  return (
    <main id="app-scroll" ref={mainRef} className={className}>
      <div ref={contentRef} className="relative">
        {children}
      </div>
      <div
        ref={coverRef}
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-[43] bg-ground"
        style={{ height: COVER_PX, transform: `translate3d(0, ${-COVER_PX}px, 0)` }}
      />
      <div
        ref={indicatorRef}
        aria-hidden
        data-phase={phase}
        className="ptr-well pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[44] flex h-[76px] items-center justify-center gap-3 opacity-0"
        style={{ ["--p" as string]: 0, ["--s" as string]: 0.6 }}
      >
        <div className={`ptr-cat-wrap ${phase === "refreshing" || phase === "armed" ? "is-dancing" : ""}`} style={{ transform: "scale(var(--s, 1))" }}>
          <PianoCat size={76} />
        </div>
      </div>
      <span role="status" aria-live="polite" className="sr-only">
        {phase === "refreshing" ? "Refreshing" : phase === "armed" ? "Release to refresh" : ""}
      </span>
    </main>
  );
}

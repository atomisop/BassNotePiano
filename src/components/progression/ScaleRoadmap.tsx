"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ScaleAccessState } from "@/lib/access";
import { ScaleViewToggle, SCALE_VIEW_STORAGE_KEY, type ScaleView } from "@/components/progression/ScaleViewToggle";
import { ScaleCardGrid } from "@/components/progression/ScaleCardGrid";
import { ScaleListRows } from "@/components/progression/ScaleListRows";
import { Tabs } from "@/components/ui/Tabs";
import { EmptyState } from "@/components/ui/EmptyState";
import { scaleViewCookie } from "@/lib/scaleView";

// useLayoutEffect warns during server rendering; the position fix only matters in the browser.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type HomeTab = "progress" | "completed";

export interface ScaleRoadmapProps {
  roadmap: ScaleAccessState[];
  /** The layout they last chose, read from the cookie on the server so the first paint is already right. */
  initialView?: ScaleView;
  /** Where the scale pictures live (the public R2 bucket's scale-art folder), or null for plain cards. */
  artBase?: string | null;
}

/**
 * The Roadmap's scales: two tabs (Active, Done) and the cards/list toggle in one row that stays put, the scales below it as the
 * card deck. Badges live on Home. The tabs only filter what the page already loaded; no new data.
 */
/** Scales shown at first on a phone. */
const PHONE_VISIBLE = 4;

export function ScaleRoadmap({ roadmap, initialView = "grid", artBase = null }: ScaleRoadmapProps) {
  const router = useRouter();
  const [tab, setTab] = useState<HomeTab>("progress");
  // Phones: the path is fifteen cards long. Show the scale you are on and the next few; the rest open on request.
  const [showAllOnPhone, setShowAllOnPhone] = useState(false);

  const [view, setView] = useState<ScaleView>(initialView);
  const sectionRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLDivElement>(null);
  // Where the switch sat on screen when it was tapped, so the page can be put back so it is still under the finger.
  const anchorTop = useRef<number | null>(null);

  // People who chose List before the cookie existed: carry that choice over once.
  useEffect(() => {
    try {
      const old = localStorage.getItem(SCALE_VIEW_STORAGE_KEY);
      if ((old === "grid" || old === "list") && old !== view && !document.cookie.includes("bnp-scales-view=")) {
        setView(old);
        document.cookie = scaleViewCookie(old);
      }
    } catch {
      // Private browsing / blocked storage: keep what the server sent.
    }
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleViewChange(next: ScaleView) {
    if (next === view) return;
    const section = sectionRef.current;
    const toggle = toggleRef.current;
    if (section && toggle) {
      anchorTop.current = toggle.getBoundingClientRect().top;
      // The list is far shorter than the grid. Without this the page would shrink under the finger and the switch would slide away.
      section.style.minHeight = `${section.offsetHeight}px`;
    }
    setView(next);
    document.cookie = scaleViewCookie(next);
  }

  // After the new layout is in, scroll so the switch is exactly where it was, then let the page shrink on the next scroll.
  useIsoLayoutEffect(() => {
    const top = anchorTop.current;
    const toggle = toggleRef.current;
    const main = document.getElementById("app-scroll");
    if (top === null || !toggle || !main) return;
    anchorTop.current = null;
    const delta = toggle.getBoundingClientRect().top - top;
    if (Math.abs(delta) > 0.5) main.scrollTop += delta;
    const release = () => {
      if (sectionRef.current) sectionRef.current.style.minHeight = "";
    };
    main.addEventListener("scroll", release, { once: true, passive: true });
    const timer = window.setTimeout(() => main.removeEventListener("scroll", release), 60_000);
    return () => window.clearTimeout(timer);
  }, [view]);

  // "Current" is the same scale the dashboard's next-step card points at: the
  // first reachable, unfinished one. Exactly one card may carry the emphasised
  // treatment, that is what stops fifteen cards reading as fifteen equal demands.
  const current = roadmap.find((s) => s.canAccess && s.status !== "COMPLETED");
  const currentSlug = current?.scaleGroup.slug ?? null;

  // Active is what the student can open now. A closed scale is not active: it sits in its own group below, under one heading that
  // says what it waits for, instead of the same words on every card (U30, G15).
  const inProgress = roadmap.filter((s) => s.status !== "COMPLETED" && s.canAccess);
  const waiting = roadmap.filter((s) => s.status !== "COMPLETED" && !s.canAccess);
  const completed = roadmap.filter((s) => s.status === "COMPLETED");
  const shown = tab === "completed" ? completed : inProgress;
  const closed = tab === "completed" ? [] : waiting;
  const total = shown.length + closed.length;
  const hiddenOnPhone = Math.max(0, total - PHONE_VISIBLE);
  const phoneHiddenFrom = showAllOnPhone || hiddenOnPhone === 0 ? undefined : PHONE_VISIBLE;
  const closedHiddenFrom = phoneHiddenFrom === undefined ? undefined : Math.max(0, phoneHiddenFrom - shown.length);
  // One word for the closed state: "Waiting for teacher" when the teacher opens them, "Locked" without a plan.
  const closedHeading = closed.some((s) => s.lockedBecause !== "not-yet-approved") ? "Locked" : "Waiting for teacher";

  function handleCardClick(scale: ScaleAccessState) {
    // A locked scale opens a page that says why it is locked and what to do about it.
    router.push(`/scales/${scale.scaleGroup.slug}`);
  }

  return (
    <section ref={sectionRef} aria-label="Your learning">
      {/* Stays put with the page heading above it on phones (a second deck header); the scales below are the deck. */}
      <div data-deck-header className="deck-header flex flex-nowrap items-center justify-between gap-2 py-2">
        <Tabs<HomeTab>
          className="min-w-0"
          label="Your learning"
          value={tab}
          onChange={setTab}
          items={[
            { id: "progress", label: "Active", count: inProgress.length },
            { id: "completed", label: "Done", count: completed.length },
          ]}
        />
        {total > 0 && (
          <div ref={toggleRef}>
            <ScaleViewToggle value={view} onChange={handleViewChange} />
          </div>
        )}
      </div>

      <div className="mt-2">
        {total === 0 ? (
          <EmptyState
            title={tab === "completed" ? "No finished scales yet" : "Every scale is finished"}
          />
        ) : shown.length === 0 ? null : view === "grid" ? (
          <ScaleCardGrid roadmap={shown} currentSlug={currentSlug} onCardClick={handleCardClick} phoneHiddenFrom={phoneHiddenFrom} artBase={artBase} />
        ) : (
          <ScaleListRows roadmap={shown} currentSlug={currentSlug} onRowClick={handleCardClick} phoneHiddenFrom={phoneHiddenFrom} />
        )}
        {closed.length > 0 && (
          <section aria-label={closedHeading} className={shown.length > 0 ? "mt-8" : undefined}>
            <h3 className={closedHiddenFrom === 0 ? "mb-3 px-1 text-caption font-medium uppercase tracking-caps text-slate-500 max-md:hidden" : "mb-3 px-1 text-caption font-medium uppercase tracking-caps text-slate-500"}>
              {closedHeading} · {closed.length}
            </h3>
            {view === "grid" ? (
              <ScaleCardGrid roadmap={closed} currentSlug={null} onCardClick={handleCardClick} phoneHiddenFrom={closedHiddenFrom} artBase={artBase} groupState />
            ) : (
              <ScaleListRows roadmap={closed} currentSlug={null} onRowClick={handleCardClick} phoneHiddenFrom={closedHiddenFrom} groupState />
            )}
          </section>
        )}
        {hiddenOnPhone > 0 && (
          <button
            type="button"
            aria-expanded={showAllOnPhone}
            onClick={() => setShowAllOnPhone((v) => !v)}
            className="tap mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-neu-base px-4 py-2.5 text-small font-semibold text-slate-100 shadow-raised-low active:shadow-pressed-low md:hidden"
          >
            {showAllOnPhone ? "Show fewer" : `Show all ${total} scales`}
          </button>
        )}
      </div>
    </section>
  );
}

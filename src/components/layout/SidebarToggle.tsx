"use client";

import { useEffect, useRef, useState } from "react";
import { PanelLeft } from "@/components/ui/appIcons";
import { TOGGLE_SIDEBAR_EVENT } from "@/lib/shortcuts";

import { SIDEBAR_STORAGE_KEY as KEY } from "@/lib/sidebarBoot";

// What slides when the sidebar opens or closes: the page column, and the top bar's controls (the top bar itself is fixed and
// full width, so only its contents move). Never the page area's own column (.app-shell-col): a transform there would turn the
// fixed top bar inside it into an ordinary box for the length of the slide. Sheets and menus are portaled to the body, so the
// 240ms transform on the page column never moves them.
const GLIDE_TARGETS = ".page-frame, .topbar-shell > *";
const GLIDE_MS = 240;

// No slide before the saved choice has painted, after a keyboard shortcut (lib/keyboardMotion.ts), or with reduced motion.
function glides(): boolean {
  const data = document.documentElement.dataset;
  if (data.sidebarAnim === undefined || data.kbMotion === "off") return false;
  if (!window.matchMedia("(min-width: 768px)").matches) return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function easeIos(): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--ease-ios").trim() || "cubic-bezier(0.32, 0.72, 0, 1)";
}

/**
 * Expands the sidebar or shrinks it to a rail of icons (tablets and computers, md and up). The choice is kept in
 * localStorage and applied as `data-sidebar` on <html>, which globals.css
 * reads, so the sidebar and the page padding follow without any shared state.
 */
export function SidebarToggle() {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    // The head script (SIDEBAR_BOOT_SCRIPT) already applied the saved choice before first paint; this only reads it back.
    let saved = document.documentElement.dataset.sidebar === "collapsed";
    if (document.documentElement.dataset.sidebar === undefined) {
      // No head script ran (should not happen): no saved choice means a rail under 1024px, open from there up.
      saved = window.innerWidth < 1024;
      try {
        const stored = localStorage.getItem(KEY);
        if (stored !== null) saved = stored === "1";
      } catch {
        // Storage blocked: use the width's default.
      }
      document.documentElement.dataset.sidebar = saved ? "collapsed" : "open";
    }
    setCollapsed(saved);
    // Turn the slide animation on only after the saved state has painted.
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => (document.documentElement.dataset.sidebarAnim = "")));
    return () => cancelAnimationFrame(frame);
  }, []);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    const root = document.documentElement;
    // V12: the page's left padding snaps to its new value (one layout, not one per frame), and what moved slides there from
    // where it was by transform. The sidebar's own width still eases in CSS.
    const moving = glides() ? Array.from(document.querySelectorAll<HTMLElement>(GLIDE_TARGETS)) : [];
    const before = moving.map((el) => el.getBoundingClientRect().left);
    root.dataset.sidebar = next ? "collapsed" : "open";
    moving.forEach((el, i) => {
      const dx = before[i]! - el.getBoundingClientRect().left;
      if (Math.abs(dx) < 0.5) return;
      el.animate([{ transform: `translateX(${dx}px)` }, { transform: "translateX(0)" }], { duration: GLIDE_MS, easing: easeIos() });
    });
    try {
      localStorage.setItem(KEY, next ? "1" : "0");
    } catch {
      // Not saved; still applies for this visit.
    }
  }

  // The "B" shortcut (see lib/shortcuts.ts) asks the toggle to flip; always call the latest toggle.
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  useEffect(() => {
    const onToggle = () => toggleRef.current();
    window.addEventListener(TOGGLE_SIDEBAR_EVENT, onToggle);
    return () => window.removeEventListener(TOGGLE_SIDEBAR_EVENT, onToggle);
  }, []);

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-pressed={collapsed}
      // The sidebar shows this as a small orange label beside the button (AppSidebar's tooltip), with the shortcut key.
      data-tip={collapsed ? "Expand" : "Collapse"}
      data-tip-key="B"
      data-tip-always=""
      className="sidebar-toggle tap press flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-50/12 bg-slate-50/5 text-slate-400 transition-colors hover:bg-slate-50/10 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {/* The panel icon turns over as the sidebar closes, so the button shows which way it will go next. */}
      <PanelLeft className={`h-[18px] w-[18px] transition-transform duration-300 ease-[var(--ease-ios)] ${collapsed ? "-scale-x-100" : ""}`} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { GlassBacking } from "@/components/ui/Glass";
import { createPortal } from "react-dom";
import { ChevronDown as CaretDown } from "@/components/ui/appIcons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * One button that opens a small panel of related actions, so a page shows one choice instead of a row of seven.
 *
 * The panel stays MOUNTED while closed (it is only hidden): each action in it is a button that owns its own dialog, and that
 * dialog lives in a portal, so closing the panel after a tap never closes the dialog the tap opened.
 * Closes on a tap inside, a tap outside and Escape.
 *
 * The panel is drawn in a portal on <body> with a fixed position worked out from the button, so no card can ever cover or clip it: a
 * card that comes later on the page, a card with its own stacking (a transform, a blur, a squircle) or one that hides its overflow.
 * It opens below the button, or above it when there is more room there, and follows the button while the page scrolls.
 */
export function ActionMenu({
  label,
  ariaLabel,
  icon,
  children,
  align = "left",
  className,
  openEvent,
  sheetOnPhone = false,
}: {
  label: string;
  ariaLabel?: string;
  icon?: ReactNode;
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
  /** A window event name that opens the panel (the command menu uses it to jump to a job). */
  openEvent?: string;
  /** On a phone, open as a bottom sheet over the dock instead of a panel under the button (a long menu never runs under the dock). */
  sheetOnPhone?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Where the panel sits on the screen (fixed), and whether it opened upward.
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean; maxHeight: number; sheet?: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      if (!panel.current || !root.current) return;
      if (sheetOnPhone && window.innerWidth < 640) {
        setPos({ top: 0, left: 0, up: true, maxHeight: Math.round(window.innerHeight * 0.85), sheet: true });
        return;
      }
      const margin = 16;
      const gap = 8;
      const width = panel.current.offsetWidth;
      const height = panel.current.scrollHeight;
      const anchor = root.current.getBoundingClientRect();
      let left = align === "right" ? anchor.right - width : anchor.left;
      left = Math.min(left, window.innerWidth - margin - width);
      left = Math.max(left, margin);
      const below = window.innerHeight - anchor.bottom - gap - margin;
      const above = anchor.top - gap - margin;
      const up = height > below && above > below;
      const room = Math.max(120, up ? above : below);
      const shown = Math.min(height, room);
      setPos({ top: up ? anchor.top - gap - shown : anchor.bottom + gap, left, up, maxHeight: room });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, align, sheetOnPhone]);

  useEffect(() => {
    if (!openEvent) return;
    const show = () => setOpen(true);
    window.addEventListener(openEvent, show);
    return () => window.removeEventListener(openEvent, show);
  }, [openEvent]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (root.current?.contains(target) || panel.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      // Escape from inside the panel gives focus back to the button that opened it.
      if (panel.current?.contains(document.activeElement)) button.current?.focus({ preventScroll: true });
    };
    // Keyboard (audit, 2026-11-29): the panel lives at the end of <body>, so Tab from the button used to skip it and reach the actions
    // only after the whole page. Opening now moves focus to the first action; Tab walks the actions; leaving the panel closes it.
    const raf = requestAnimationFrame(() => {
      const first = panel.current?.querySelector<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      first?.focus({ preventScroll: true });
    });
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (!next || panel.current?.contains(next) || root.current?.contains(next)) return;
      setOpen(false);
    };
    const el = panel.current;
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    el?.addEventListener("focusout", onFocusOut);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      el?.removeEventListener("focusout", onFocusOut);
    };
  }, [open]);

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={panelId}
        className={buttonVariants({ variant: "secondary", size: "sm" })}
      >
        {icon}
        {label}
        <CaretDown aria-hidden className={cn("ml-1 h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {/* Stays mounted while closed (a dialog opened from a button in here keeps its state); it fades and shrinks from the trigger's corner
          (rules 10, 11, 12, 15) and is taken out of the tab order and the pointer path once it has left. */}
      {/* A sheet sits over a dimmed page, as every bottom sheet does; a tap on the dim closes it. */}
      {mounted && open && pos?.sheet && createPortal(<div aria-hidden className="fixed inset-0 z-50 bg-scrim/50" onClick={() => setOpen(false)} />, document.body)}
      {mounted &&
        createPortal(
          <div
            id={panelId}
            ref={panel}
            style={pos?.sheet ? { bottom: 0, left: 0, right: 0, maxHeight: pos.maxHeight } : { top: pos?.top ?? 0, left: pos?.left ?? 0, maxHeight: pos?.maxHeight }}
            aria-hidden={!open}
            data-menu-panel=""
            data-open={open && pos ? "" : undefined}
            // A tap on any action closes the panel on the next turn, after that action's own click has run.
            onClick={(e) => {
              // A group's own toggle (ActionMenuGroup) opens its choices in place instead.
              const hit = (e.target as HTMLElement).closest("button, a");
              if (hit && !hit.closest("[data-menu-keep]")) window.setTimeout(() => setOpen(false), 0);
            }}
            className={cn(
              "menu-panel glass-menu stage-glass fixed z-50 flex min-w-[15rem] max-w-[calc(100vw-2rem)] flex-col rounded-2xl",
              pos?.sheet && "z-[51] max-w-none rounded-b-none pb-[env(safe-area-inset-bottom)]",
              pos?.sheet ? "origin-bottom" : pos?.up ? (align === "right" ? "origin-bottom-right" : "origin-bottom-left") : align === "right" ? "origin-top-right" : "origin-top-left",
            )}
          >
            {/* Glass only while open: a closed menu stays mounted, and every menu on a page holding a glass piece would spend the budget. */}
            {open && <GlassBacking />}
            {/* The rows scroll inside, so the glass behind them never scrolls away. */}
            <div className="flex min-h-0 flex-col items-stretch gap-1 overflow-y-auto p-2 [&>*]:justify-start [&_button]:w-full [&_button]:justify-start">
              {children}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** A quiet heading inside an ActionMenu that separates everyday actions from rare or risky ones. */
export function ActionMenuLabel({ children }: { children: ReactNode }) {
  return <p className="px-2 pt-2 text-caption font-medium uppercase tracking-caps text-slate-50/60">{children}</p>;
}

/**
 * Several related actions behind one row of an ActionMenu ("Record a payment", "Change dates"): a tap opens the choices in place, with
 * a short question over them, so a long menu shows one row per job. The actions stay mounted while folded (each owns its own dialog).
 */
export function ActionMenuGroup({ label, icon, question, children }: { label: string; icon?: ReactNode; question?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col items-stretch gap-1">
      <button
        type="button"
        data-menu-keep=""
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className={buttonVariants({ variant: "ghost", size: "sm", className: "h-8 px-2.5" })}
      >
        {icon}
        {label}
        <CaretDown aria-hidden className={cn("ml-auto h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
      </button>
      <div id={id} hidden={!open} className="ml-3 border-l border-slate-50/10 pl-2">
        {question && <p className="px-2 pb-1 pt-0.5 text-caption text-slate-400">{question}</p>}
        <div className="flex flex-col items-stretch gap-1 [&_button]:w-full [&_button]:justify-start">{children}</div>
      </div>
    </div>
  );
}

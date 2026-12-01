"use client";

import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isPhotoAuthPath } from "@/components/auth/AuthBackdrop";
import { cn } from "@/lib/utils";
import { GlassBacking } from "@/components/ui/Glass";

/**
 * The sign-in and sign-up card. On /login and /register it is glass over the studio photo (GlassBacking, `[data-auth-glass]` in
 * globals.css); on the other auth pages a solid panel on the plain page (`[data-auth-card]`). On /login and /register the card can be dragged with a MOUSE (never on
 * touch, so the page still scrolls on short phones); fields, links and buttons keep working normally.
 */
export function AuthGlassCard({ children, className }: { children: ReactNode; className?: string }) {
  const pathname = usePathname();
  const draggable = isPhotoAuthPath(pathname);
  const cardRef = useRef<HTMLDivElement>(null);
  const offset = useRef({ x: 0, y: 0 });
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const onDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggable || e.pointerType !== "mouse" || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("input, button, a, label, textarea, select, [role='button'], [contenteditable]")) return;
    e.preventDefault(); // no text selection while dragging
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, ...offset.current };
  };
  const onDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const card = cardRef.current;
    if (!d || !card) return;
    // Keep the card on screen.
    const box = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    const r = card.getBoundingClientRect();
    const left = r.left - offset.current.x;
    const top = r.top - offset.current.y;
    const x = Math.min(box.right - left - r.width, Math.max(box.left - left, d.x + e.clientX - d.px));
    const y = Math.min(box.bottom - top - r.height, Math.max(box.top - top, d.y + e.clientY - d.py));
    offset.current = { x, y };
    card.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };
  const onDragEnd = () => {
    drag.current = null;
  };

  return (
    <div
      ref={cardRef}
      onPointerDown={onDragStart}
      onPointerMove={onDragMove}
      onPointerUp={onDragEnd}
      onPointerCancel={onDragEnd}
      data-auth-card
      data-auth-glass={draggable ? "" : undefined}
      // data-glass keeps the app-wide glass engine off this card: its buttons and fields have the login glass (globals.css).
      data-glass
      className={cn("relative w-full rounded-[32px] text-slate-50", draggable && "md:cursor-grab md:active:cursor-grabbing [&_input]:cursor-text", className)}
    >
      {/* On the two photo pages the card is glass over the photo; elsewhere it stays a solid panel on the plain page. */}
      {draggable && <GlassBacking forceAppearance="dark" />}
      <div className="relative px-6 py-8 sm:px-9 sm:py-10">{children}</div>
    </div>
  );
}

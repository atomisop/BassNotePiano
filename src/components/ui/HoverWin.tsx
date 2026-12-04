import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Elevate pass 3 (2026-12-04): a screen's one primary button says what the person gains. Put `HoverWin` inside the button and give the
 * button the class `win-host`. On a pointer that can hover, the plain label slides away and `win` slides in, and the icon plays a short
 * loop (`motion`: "nudge" for an arrow, "fly" for a paper plane or a send, "pop" for anything else). Phones get a small press nudge
 * instead. Under reduced motion the words swap without moving and nothing loops.
 *
 * Both labels share one cell, so the button is as wide as the longer one and never jumps. The gain is hidden from screen readers: the
 * button's name stays the plain action ("Approve", "Go to practice"). Money in `win` is always the exact figure.
 */
export function HoverWin({
  children,
  win,
  icon,
  motion = "nudge",
  iconFirst = false,
  className,
}: {
  /** The plain action, what the button says at rest. */
  children: ReactNode;
  /** What the person gains, shown on hover. */
  win: ReactNode;
  icon?: ReactNode;
  motion?: "nudge" | "fly" | "pop";
  iconFirst?: boolean;
  className?: string;
}) {
  const ic = icon ? (
    <span aria-hidden className="win-icon inline-flex shrink-0" data-motion={motion}>
      {icon}
    </span>
  ) : null;
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      {iconFirst && ic}
      <span className="win-swap">
        <span className="win-rest">{children}</span>
        <span aria-hidden className="win-gain">
          {win}
        </span>
      </span>
      {!iconFirst && ic}
    </span>
  );
}

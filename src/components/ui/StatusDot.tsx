import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "success" | "warning" | "danger" | "accent" | "neutral";

const DOT: Record<Tone, string> = {
  success: "bg-emerald-400",
  warning: "bg-yellow-300",
  danger: "bg-red-400",
  accent: "bg-signal",
  neutral: "bg-slate-500",
};

/**
 * A status as a small grey pill holding a coloured dot and a word (Active, Overdue, Paused, Email), like the demos' pills: calm, never
 * filled with colour, glowing or all caps. The word carries the meaning, so color is never the only signal.
 */
export function StatusDot({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-50/8 px-2.5 text-caption font-medium text-slate-200", className)}>
      <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[tone])} />
      {children}
    </span>
  );
}

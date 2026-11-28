import { cn } from "@/lib/utils";

/**
 * A number of things waiting, as a quiet cream chip. Orange is the one next action (DESIGN.md "Colour roles"), so a count is never orange:
 * on a screen with six counts, six orange bubbles drowned the one button that mattered (admin audit A1, 2026-11-28).
 */
export function CountBadge({ count, label = "waiting", className, max = 9 }: { count: number; label?: string; className?: string; max?: number }) {
  if (count <= 0) return null;
  return (
    <span className={cn("inline-flex min-w-5 items-center justify-center rounded-full bg-slate-50/12 px-1.5 text-caption font-semibold leading-5 tabular-nums text-slate-100", className)}>
      {count > max ? `${max}+` : count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

/** "Something is waiting here", without a number: a small cream dot (the number lives once, on the Overview's Needs you). */
export function WaitingDot({ label, className }: { label: string; className?: string }) {
  return <span role="img" aria-label={label} className={cn("inline-block h-2 w-2 shrink-0 rounded-full bg-slate-300", className)} />;
}

import type { ReactNode } from "react";
import { Check, ChevronDown } from "@/components/ui/appIcons";
import { cn } from "@/lib/utils";

/**
 * Elevate pass 5 (2026-12-04): a screen ordered by the order of work. Each section carries its step number, a short verb-first title
 * ("Collect what's owed") and an optional quiet line, and folds (a native <details>, so it works with no script and is keyboard and
 * screen reader friendly). The steps people need every time start open; the ones for later start folded (`open={false}`).
 */
export function StepSection({
  step,
  title,
  aside,
  open = true,
  done,
  children,
  className,
}: {
  step: number;
  title: string;
  /** One quiet word or count beside the title ("2 waiting"). Text only: never a link or button (it sits inside the fold-out heading). */
  aside?: string;
  open?: boolean;
  /** The step has nothing left to do: it shows as one quiet line with a check and this text ("Everyone is marked"), not its content (T26). */
  done?: string;
  children?: ReactNode;
  className?: string;
}) {
  if (done) {
    return (
      <div className={cn("step-section flex min-w-0 items-center gap-3 py-1", className)}>
        <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-50/10 text-slate-300">
          <Check className="h-4 w-4" />
        </span>
        <p className="min-w-0 flex-1 text-body text-slate-400">
          <span className="sr-only">Step {step}, done: </span>
          <span className="font-semibold text-slate-200">{title}</span>
          <span className="text-slate-500"> · </span>
          {done}
        </p>
      </div>
    );
  }
  return (
    <details open={open} className={cn("step-section group/step min-w-0", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-control py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-50/10 text-small font-semibold tabular-nums text-slate-200">
          {step}
        </span>
        <span className="min-w-0 flex-1 text-title font-semibold text-slate-50">
          <span className="sr-only">Step {step}: </span>
          {title}
        </span>
        {aside && <span className="shrink-0 text-small tabular-nums text-slate-400">{aside}</span>}
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-slate-500 transition group-open/step:rotate-180" />
      </summary>
      <div className="mt-3 grid min-w-0 grid-cols-1 gap-4">{children}</div>
    </details>
  );
}

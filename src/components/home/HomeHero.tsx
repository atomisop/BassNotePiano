import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Home's one hero: the one thing to do today, its button, and a slim line for where you are on the roadmap. Drawn as the clean
 * highlight card (the "See it work" look, 2026-12-11): a flat soft red tint, no gradient and no decorative keyboard, text in the
 * theme's own colours. Everything else on Home is a quiet row under it.
 */
export function HomeHero({
  eyebrow,
  title,
  detail,
  actions,
  progress,
}: {
  /** Kept for callers; the clean card draws no artwork. */
  artwork?: string;
  eyebrow: string;
  title: string;
  detail?: string;
  actions: ReactNode;
  /** Where the student is on the roadmap; the whole line opens the Roadmap screen. */
  progress?: { name: string; current: string | null; percent: number } | null;
}) {
  return (
    <section className="clean-highlight relative overflow-hidden rounded-card">
      <div className="relative flex flex-col p-5 md:p-6">
        <p className="text-small font-medium text-signal-fg">{eyebrow}</p>
        {/* The one biggest line on Home at every width (the greeting above it is a step smaller). */}
        <h2 className="mt-1 max-w-xl text-headline font-bold leading-tight text-slate-50 text-balance">{title}</h2>
        {detail && <p className="mt-2 line-clamp-3 max-w-xl text-body text-slate-300">{detail}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3">{actions}</div>
        {progress && (
          <Link
            href="/roadmap"
            className="group mt-5 block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal"
          >
            {/* Named by what it shows, "Open your roadmap" said first (a separate label left out the scale name, axe). */}
            <span className="sr-only">Open your roadmap: </span>
            <span className="flex items-center justify-between gap-3 text-small text-slate-400">
              <span className="min-w-0 truncate">
                <span className="font-medium text-slate-200">{progress.name}</span>
                {progress.current && <> · {progress.current}</>}
              </span>
              <span className="shrink-0 tabular-nums">{progress.percent}%</span>
            </span>
            <span className="mt-2 block h-1 overflow-hidden rounded-full bg-slate-50/12">
              <span className="block h-full rounded-full bg-signal transition-[width] duration-700" style={{ width: `${progress.percent}%` }} />
            </span>
          </Link>
        )}
      </div>
    </section>
  );
}

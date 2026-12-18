import Link from "next/link";
import type { PrimaryInstrument } from "@prisma/client";
import type { ReactNode } from "react";

export function HomeHero({
  instrument,
  eyebrow,
  title,
  detail,
  actions,
  progress,
}: {
  instrument: PrimaryInstrument | null;
  eyebrow: string;
  title: string;
  detail?: string;
  actions: ReactNode;
  progress?: { name: string; current: string | null; percent: number } | null;
}) {
  const cover = instrument === "GUITAR" ? "guitar" : instrument === "BASS" ? "bass" : "keys";

  return (
    <section className="next-session" data-cover={cover}>
      <div className="session-copy">
        <p className="session-label">{eyebrow}</p>
        <h2>{title}</h2>
        {detail && <p className="session-detail">{detail}</p>}
      </div>
      <div className="session-actions">{actions}</div>
      {progress && (
        <Link href="/roadmap" className="session-progress">
          <span className="sr-only">Open your roadmap. </span>
          <span className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate">
              <strong>{progress.name}</strong>{progress.current && <> · {progress.current}</>}
            </span>
            <span className="shrink-0 tabular-nums">{progress.percent}%</span>
          </span>
          <span className="session-track">
            <span style={{ width: `${progress.percent}%` }} />
          </span>
        </Link>
      )}
    </section>
  );
}

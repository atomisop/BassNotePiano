import Link from "next/link";
import { CountBadge } from "@/components/ui/CountBadge";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ActionTile {
  href: string;
  label: string;
  /** One quiet line: what it is, or its current value. */
  detail: string;
  icon: ReactNode;
  /** A small count on the tile (things waiting). */
  badge?: number;
}

/**
 * The few things people do from a screen, each one tap (DESIGN.md, "Band, sheet and tiles"), drawn as the clean "See it work" rows
 * (2026-12-11): a small rounded icon square, the name bold, one quiet line beside it. One column on a phone, two on a computer. Use two to four; more than
 * that belongs in a list. Icons are cream by default (the owner, 2026-11-28: tiles are for actions on the page, not a second menu; orange stays on the one next
 * action). `tone="accent"` keeps the old orange-tinted icon.
 */
export function ActionTiles({ title, items, className, tone = "quiet" }: { title: string; items: ActionTile[]; className?: string; tone?: "accent" | "quiet" }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className={cn("@container", className)}>
      <h2 className="px-1 text-caption font-medium uppercase tracking-caps text-slate-500">{title}</h2>
      {/* Columns follow the space the tiles have, not the screen: beside the Overview's side column at 1024 four columns left each tile
          ~90px, with names running together (audit A5-4). */}
      <ul className={cn("mt-3 grid grid-cols-1 gap-2", items.length > 1 && "@xl:grid-cols-2")}>
        {items.map((item, index) => {
          // Two across on a computer: an odd last row takes the whole width instead of leaving a hole beside it.
          const lone = items.length > 1 && items.length % 2 === 1 && index === items.length - 1;
          return (
          <li key={item.label} className={cn(lone && "@xl:col-span-2")}>
            <Link
              href={item.href}
              className={cn(
                "tap press group relative flex h-full min-h-14 items-center gap-3 rounded-control bg-neu-base px-4 py-2.5 transition hover:bg-slate-50/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              )}
            >
              <span aria-hidden className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] [&>svg]:h-[18px] [&>svg]:w-[18px]", tone === "quiet" ? "bg-slate-50/8 text-slate-200" : "bg-signal/16 text-signal-fg")}>
                {item.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold text-slate-50">{item.label}</span>
                <span className="block truncate text-small text-slate-500">{item.detail}</span>
              </span>
              {!!item.badge && (
                <CountBadge count={Number(item.badge)} max={99} className="shrink-0" />
              )}
            </Link>
          </li>
          );
        })}
      </ul>
    </section>
  );
}

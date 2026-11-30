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
 * A row of tiles for the few things people do from a screen, each one tap (DESIGN.md, "Band, sheet and tiles"): a soft card with a
 * tinted icon, the name bold, one quiet line under it. Two across on a phone, up to four on a computer. Use two to four; more than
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
      <ul className={cn("mt-3 grid grid-cols-2 gap-3", items.length >= 4 ? "@2xl:grid-cols-4" : items.length === 3 ? "@xl:grid-cols-3" : "")}>
        {items.map((item, index) => {
          // On a phone (two across) an odd last tile would leave a hole beside it: it takes the whole row instead, laid out sideways.
          const lone = items.length % 2 === 1 && index === items.length - 1;
          // A single tile is the whole row at every width, laid out sideways (audit G19: alone it filled half a row beside a hole).
          const only = items.length === 1;
          return (
          <li key={item.label} className={cn(lone && "col-span-2", lone && !only && "@xl:col-span-1")}>
            <Link
              href={item.href}
              className={cn(
                "tap press group relative flex h-full flex-col gap-3 rounded-card bg-neu-base p-4 shadow-raised-low transition hover:shadow-raised-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                only ? "flex-row items-center" : lone && "@max-xl:flex-row @max-xl:items-center",
              )}
            >
              <span aria-hidden className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-control [&>svg]:h-6 [&>svg]:w-6", tone === "quiet" ? "bg-slate-50/8 text-slate-200" : "bg-signal/16 text-signal-fg")}>
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-body font-semibold text-slate-50">{item.label}</span>
                <span className="mt-0.5 block text-caption text-slate-500">{item.detail}</span>
              </span>
              {!!item.badge && (
                <CountBadge count={Number(item.badge)} max={99} className="absolute right-3 top-3" />
              )}
            </Link>
          </li>
          );
        })}
      </ul>
    </section>
  );
}

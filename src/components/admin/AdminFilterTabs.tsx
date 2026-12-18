"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TAB_TRACK, tabItem } from "@/components/ui/tabStyles";
import { cn } from "@/lib/utils";

export interface AdminFilterItem {
  label: string;
  href: string;
  active: boolean;
  /** Longer text for the phone dropdown, where there is room for it. Falls back to `label`. */
  selectLabel?: string;
  /** An icon for the pill, shown before its name when the control has `iconOnly`. */
  icon?: ReactNode;
  /** A small count on the pill (waiting items). Read out with the label for screen readers. */
  badge?: number;
}

/**
 * One filter control for the admin list pages. Desktop keeps the pill row.
 * On phones a row of 6 to 15 pills wraps into a cluster, so it becomes either
 * a native select ("select", for long lists like the 15 scales) or a single
 * swipeable row that never wraps ("scroll", for a handful of statuses).
 * Selects stay text-body (16px) so iOS doesn't zoom the fixed app shell.
 */
export function AdminFilterTabs({
  items,
  label,
  mobile = items.length > 3 ? "select" : "scroll",
  desktop = "pills",
  prefix = "Show",
  iconOnly = false,
  inline = false,
}: {
  items: AdminFilterItem[];
  label: string;
  mobile?: "select" | "scroll";
  /** "select" keeps one dropdown at every width, for long lists where a pill row is a wall of buttons. "compact" is a small "Show: ..."
   * menu at every width, for a list's status filter under a row of view pills, so a page never stacks three rows of pills (audit A3). */
  desktop?: "pills" | "select" | "compact";
  /** The quiet word in front of a compact menu ("Show" by default). */
  prefix?: string;
  /** Every pill shows its icon before its name (the name is always shown: an icon alone is unguessable). Needs an `icon` on each item. */
  iconOnly?: boolean;
  /** Only the track, at every width, for a caller that puts it in its own sideways-scrolling row next to another control. */
  inline?: boolean;
}) {
  const router = useRouter();
  const current = items.find((i) => i.active) ?? items[0];
  const rootRef = useRef<HTMLSpanElement>(null);

  // The chosen pill is brought into view when the page opens, so a long row (People has ten) never hides where you are.
  const activeHref = current?.href;
  useEffect(() => {
    const root = rootRef.current?.parentElement;
    if (!root) return;
    root.querySelectorAll<HTMLElement>(`a[data-filter-pill][aria-current="page"]`).forEach((el) => {
      if (el.offsetParent === null) return; // the copy for the other screen size
      // Only the pill row scrolls: scrollIntoView would also scroll the page sideways (#app-scroll is wider than the screen by the pinned heading's strip).
      const row = el.closest<HTMLElement>(".overflow-x-auto");
      if (!row) return;
      const left = el.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft - (row.clientWidth - el.offsetWidth) / 2;
      row.scrollLeft = Math.max(0, left);
    });
  }, [activeHref]);

  // Every pill shows its icon AND its name: an icon alone is a guess. The row scrolls sideways when it is longer than the screen.
  const pills = items.map((item) => {
    const showIcon = iconOnly && item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        data-filter-pill=""
        aria-current={item.active ? "page" : undefined}
        aria-label={item.badge ? `${item.label} ${item.badge} waiting` : undefined}
        className={showIcon ? `${tabItem(item.active)} sm:px-3.5` : tabItem(item.active)}
      >
        {/* Names only on a phone, so a row of four fits the screen instead of being cut off mid-word (audit A3). */}
        {showIcon && <span aria-hidden className="inline-flex h-4 w-4 items-center justify-center max-sm:hidden [&>svg]:h-4 [&>svg]:w-4">{item.icon}</span>}
        {item.label}
        {/* A space in the text (a flex row ignores it), so the pill reads "Emails 3", which its name starts with, not "Emails3". */}
        {!!item.badge && " "}
        {!!item.badge && (
          <span aria-hidden className="min-w-4 rounded-full bg-slate-50/12 px-1 text-center text-caption font-semibold leading-4 tabular-nums text-slate-100">
            {item.badge}
          </span>
        )}
      </Link>
    );
  });

  if (inline) {
    return (
      <>
        <span ref={rootRef} hidden />
        <nav aria-label={label} className={cn(TAB_TRACK, "w-max max-w-none shrink-0 overflow-visible")}>
          {pills}
        </nav>
      </>
    );
  }

  if (desktop === "compact") {
    return (
      <label className="relative inline-flex min-h-11 items-center rounded-full bg-neu-base pl-4 pr-3 shadow-raised-low focus-within:ring-2 focus-within:ring-ring">
        <span className="text-small text-slate-500">{prefix}</span>
        <select
          value={current.href}
          onChange={(e) => router.push(e.target.value)}
          aria-label={label}
          // Part of the raised "Show" pill, not a field of its own (audit A5-8: the field look drew a pressed box sticking out of the pill).
          data-bare=""
          className="h-11 cursor-pointer appearance-none bg-transparent pl-2 pr-6 text-body font-medium text-slate-100 outline-none"
        >
          {items.map((item) => (
            <option key={item.href} value={item.href}>
              {item.selectLabel ?? item.label}
              {item.badge ? ` (${item.badge})` : ""}
            </option>
          ))}
        </select>
        <svg aria-hidden viewBox="0 0 16 16" className="pointer-events-none absolute right-3.5 h-4 w-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </label>
    );
  }

  return (
    <>
      <span ref={rootRef} hidden />
      {mobile === "select" || desktop === "select" ? (
        <select
          value={current.href}
          onChange={(e) => router.push(e.target.value)}
          aria-label={label}
          className={`h-11 w-full rounded-control bg-neu-base px-4 text-body font-medium text-slate-100 shadow-pressed-low outline-none transition focus-visible:ring-2 focus-visible:ring-ring ${desktop === "select" ? "sm:max-w-sm" : "sm:hidden"}`}
        >
          {items.map((item) => (
            <option key={item.href} value={item.href}>
              {item.selectLabel ?? item.label}{item.badge ? ` (${item.badge})` : ""}
            </option>
          ))}
        </select>
      ) : (
        <nav
          aria-label={label}
          // Both edges fade, so a row longer than the screen shows that it scrolls on either side: the row opens scrolled to the current
          // pill, and the first one was cut to "lay" with no sign there was more to the left (audit A5-11).
          className="-mx-4 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,transparent,#000_1.5rem,#000_calc(100%-2rem),transparent)] [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden"
        >
          <div className={`${TAB_TRACK} w-max`}>{pills}</div>
        </nav>
      )}
      {desktop === "pills" && (
        // From sm up a long row wraps onto a second line instead of being cut mid-word with no sign it scrolls (audit G19).
        <nav aria-label={label} className={cn(TAB_TRACK, "flex-wrap rounded-[1.375rem] max-sm:hidden")}>
          {pills}
        </nav>
      )}
    </>
  );
}

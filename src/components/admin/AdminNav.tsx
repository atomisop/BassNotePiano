"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { CalendarDays, ChevronDown, CreditCard, Inbox, LayoutDashboard, Settings, Users, type AppIcon } from "@/components/ui/appIcons";
import { SharedLayout, SharedLayoutGroup } from "@/components/ui/SharedLayout";
import { WaitingDot } from "@/components/ui/CountBadge";
import { locateAdminPage, splitHubPages, type AdminHubId, type AdminNavBadges } from "@/lib/adminNav";

// The phone dock and desktop sidebar use the same sections and icons.
export type { AdminNavBadges };

export const HUB_ICON: Record<AdminHubId, AppIcon> = {
  overview: LayoutDashboard,
  billing: CreditCard,
  people: Users,
  classes: CalendarDays,
  inbox: Inbox,
  setup: Settings,
};

export function AdminSectionTabs({ badges = {} }: { badges?: AdminNavBadges }) {
  const pathname = usePathname();
  const located = locateAdminPage(pathname);
  const [moreOpen, setMoreOpen] = useState(false);
  if (!located || located.hub.pages.length < 2) return null;
  const { hub, page: currentPage } = located;
  const { tabs, more } = splitHubPages(hub);
  const moreActive = more.some((p) => p.href === currentPage.href);
  const moreWaiting = more.reduce((n, p) => n + Math.max(0, badges[p.href] ?? 0), 0);
  const tabClass = (active: boolean) =>
    `relative flex h-11 items-center justify-center gap-1 whitespace-nowrap px-1 text-small font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:px-5 ${
      active
        ? "font-semibold text-slate-50"
        : "text-slate-400 hover:text-slate-100"
    }`;

  // The underline is one element that travels to the chosen tab (revamp rule 20, same layoutId), not a bar that appears on each one.
  const underline = <SharedLayout id="admin-tab-underline" aria-hidden className="admin-tab-line absolute inset-x-1 bottom-[-1px] h-0.5 rounded-full bg-signal md:inset-x-3" />;

  return (
    <SharedLayoutGroup id="admin-section-tabs">
    <nav aria-label={`${hub.label} pages`} className="relative border-b border-(--neu-edge)">
      <ul className="flex">
        {tabs.map((page) => {
          const active = page.href === currentPage.href;
          const count = badges[page.href] ?? 0;
          return (
            <li key={page.href} className="min-w-0 flex-auto md:flex-none">
              <Link href={page.href} prefetch aria-current={active ? "page" : undefined} className={tabClass(active)}>
                <span className="min-w-0 truncate">{page.label}</span>
                {count > 0 && <WaitingDot label={`${count} waiting`} />}
                {active && underline}
              </Link>
            </li>
          );
        })}
        {more.length > 0 && (
          <li className="min-w-0 flex-auto md:flex-none">
            <button type="button" aria-current={moreActive ? "page" : undefined} aria-expanded={moreOpen} aria-haspopup="menu" onClick={() => setMoreOpen((v) => !v)} className={`${tabClass(moreActive)} w-full`}>
              <span className="min-w-0 truncate">{moreActive ? currentPage.label : "More"}</span>
              <ChevronDown aria-hidden className={`h-3.5 w-3.5 shrink-0 transition-transform ${moreOpen ? "rotate-180" : ""}`} />
              {moreWaiting > 0 && <WaitingDot label={`${moreWaiting} waiting`} />}
              {moreActive && underline}
            </button>
          </li>
        )}
      </ul>
      {moreOpen && (
        <>
          <button type="button" aria-label="Close menu" tabIndex={-1} onClick={() => setMoreOpen(false)} className="fixed inset-0 z-20 cursor-default" />
          <ul role="menu" data-state="open" style={{ ["--radix-popper-transform-origin" as string]: "top right" }} className="pop glass-menu absolute right-0 top-full z-30 mt-1 min-w-[12rem] rounded-2xl p-1.5">
            {more.map((page) => (
              <li key={page.href} role="none">
                <Link
                  role="menuitem"
                  href={page.href}
                  prefetch
                  onClick={() => setMoreOpen(false)}
                  aria-current={page.href === currentPage.href ? "page" : undefined}
                  className={`tap flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-small ${page.href === currentPage.href ? "bg-slate-50/10 font-semibold text-slate-50" : "text-slate-100 hover:bg-slate-50/10"}`}
                >
                  {page.label}
                  {(badges[page.href] ?? 0) > 0 && <WaitingDot label={`${badges[page.href]} waiting`} />}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </nav>
    </SharedLayoutGroup>
  );
}

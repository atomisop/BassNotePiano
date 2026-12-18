"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ArrowUpRight, ShieldCheck, User, FileText, Music2, Shield, type AppIcon } from "@/components/ui/appIcons";
import { learningLinks, communityLinks, accountLinks, websiteLink, parentLink, profileLink, currentSection, type StudentLink } from "./studentNavigation";
import GenerateAIButton from "@/components/ui/button-33";
import { SidebarSpotlight } from "@/components/layout/SidebarSpotlight";
import type { SidebarCard } from "@/lib/sidebarCards";
import { Kbd } from "@/components/ui/Kbd";
import { goKeysFor } from "@/lib/shortcuts";
import { ADMIN_HUBS, locateAdminPage, type AdminNavBadges, type AdminHub } from "@/lib/adminNav";
import { HUB_ICON } from "@/components/admin/AdminNav";
import { atomHiddenOn, openAtom } from "@/lib/atomTrigger";
import { WaitingDot } from "@/components/ui/CountBadge";
import { SidebarToggle } from "@/components/layout/SidebarToggle";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useLinkedChildren } from "@/components/parent/useLinkedChildren";

type Item = StudentLink & {
  isActive?: (pathname: string) => boolean;
  count?: number;
};
type Group = { title: string; items: Item[] };

export function AppSidebar({ cards, isAdmin, adminBadges = {} }: { cards: SidebarCard[]; isAdmin: boolean; adminBadges?: AdminNavBadges }) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  // A parent (anyone with an accepted child) gets Parent mode in the main menu, right under Lessons, so it is one tap from anywhere.
  const kids = useLinkedChildren(!isAdmin);
  const adminHub = isAdmin ? locateAdminPage(pathname) : null;
  const extraIcons: Record<string, AppIcon> = {
    "/admin/payment-plans": FileText,
    "/admin/lessons": Music2,
    "/admin/security": Shield,
  };
  function adminItems(hub: AdminHub): Item[] {
    return hub.pages.map((page) => ({
      ...page,
      icon: extraIcons[page.href] ?? HUB_ICON[hub.id],
      isActive: () => adminHub?.page.href === page.href,
      count: adminBadges[page.href],
    }));
  }
  const groups: Group[] = adminHub
    ? [
        { title: "Studio", items: ADMIN_HUBS.filter((hub) => hub.pages.length === 1).flatMap(adminItems) },
        ...ADMIN_HUBS.filter((hub) => hub.pages.length > 1).map((hub) => ({ title: hub.label, items: adminItems(hub) })),
        { title: "Personal", items: [
          { href: "/dashboard", label: "Student view", icon: Home },
          { href: "/account", label: "My account", icon: User },
          websiteLink,
        ] },
      ]
    : [
        { title: "Learning", items: kids.length ? [...learningLinks, parentLink] : learningLinks },
        { title: "Community", items: communityLinks },
        { title: "Account", items: [
          ...(isAdmin ? [{ href: "/admin", label: "Admin overview", icon: ShieldCheck }] : []),
          ...accountLinks, profileLink, websiteLink,
        ] },
      ];

  useEffect(() => setMounted(true), []);

  const navRef = useRef<HTMLElement>(null);
  // Atom's chat opens just above this button and points at it.
  const askRef = useRef<HTMLDivElement>(null);
  const askAtom = () => {
    const r = askRef.current?.getBoundingClientRect();
    openAtom(r ? { left: r.left, top: r.top, width: r.width } : undefined);
  };
  // Keep the assistant reachable when the sidebar is too short to fit it.
  const toolsRef = useRef<HTMLDivElement>(null);
  const [atomOnTop, setAtomOnTop] = useState(false);
  useEffect(() => {
    const nav = navRef.current;
    if (!isAdmin || !nav) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (nav.clientHeight === 0) return; // hidden on phones
      const foot = toolsRef.current?.offsetHeight ?? 0;
      const ASK_AI_HEIGHT = 44; // the h-10 button plus the foot's top padding
      setAtomOnTop(nav.scrollHeight - foot + ASK_AI_HEIGHT > nav.clientHeight + 1);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(nav);
    Array.from(nav.children).forEach((c) => ro.observe(c));
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [isAdmin, pathname, mounted, kids.length]);
  useEffect(() => {
    const root = document.documentElement;
    if (atomOnTop) root.dataset.atomTop = "";
    else delete root.dataset.atomTop;
    return () => {
      delete root.dataset.atomTop;
    };
  }, [atomOnTop]);

  // Hover labels (the rail shows icons only) and the pop-out list of an admin section's pages. Both are drawn in a portal on <body>, so
  // the sidebar's own clipping and view-transition layer can never cut them off.
  const [tip, setTip] = useState<{ label: string; hint?: string; top: number; left: number } | null>(null);
  const onPoint = (event: React.MouseEvent | React.FocusEvent) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>("[data-tip]");
    if (!el?.dataset.tip || (document.documentElement.dataset.sidebar !== "collapsed" && el.dataset.tipAlways === undefined)) {
      setTip(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setTip({ label: el.dataset.tip, hint: el.dataset.tipKey, top: r.top + r.height / 2, left: r.right + 10 });
  };
  const onLeave = () => setTip(null);
  useEffect(() => { setTip(null); }, [pathname]);

  return (
    <>
    <nav
      ref={navRef}
      aria-label="Main menu"
      data-teacher={Boolean(adminHub)}
      onMouseOver={onPoint}
      onMouseLeave={onLeave}
      onFocus={onPoint}
      onBlur={onLeave}
      className="app-sidebar fixed bottom-0 left-0 top-0 z-40 hidden w-52 flex-col gap-5 overflow-y-auto overflow-x-hidden px-3 pb-3 pt-3 md:flex"
    >
      {/* The sidebar's own header: the logo and the button that folds the sidebar into a rail (the rail stacks them). */}
      <div className="sb-header sticky top-0 z-20 -mx-3 -mt-3 flex items-center justify-between gap-2 bg-ground px-3 pb-2 pt-3">
        <Link href={adminHub ? "/admin" : "/dashboard"} aria-label={adminHub ? "Bass Note Piano, admin overview" : "Bass Note Piano, home"} className="sb-brand tap flex min-w-0 items-center gap-2 rounded-xl px-0.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <BrandLogo height={23} className="text-signal-fg" />
          <span className="sb-label truncate text-caption font-bold tracking-tight text-slate-50">Bass Note Piano</span>
        </Link>
        <SidebarToggle />
      </div>
      {groups.map((group) => (
        <div key={group.title} className="sb-group relative z-10">
          <p className="sb-group-title px-3 pb-2 text-caption font-medium text-slate-500">{group.title}</p>
          <ul className="grid gap-0.5">
            {group.items.map((item) => {
              const active = item.isActive
                ? item.isActive(pathname)
                : currentSection(pathname, item);
              const badge = item.count ?? 0;
              const Icon = item.icon;

              return (
                <li key={item.href}>
                  {item.external ? (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-tip={item.label}
                      aria-label={item.label + ", opens in a new tab"}
                      className="sb-item press-soft flex h-10 items-center gap-3 rounded-xl px-3 text-small font-medium text-slate-400 hover:bg-slate-800/50 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                      <span className="sb-label truncate">{item.label}</span>
                      <ArrowUpRight className="sb-label ml-auto h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  ) : (
                  <Link
                    href={item.href}
                    prefetch={false}
                    data-tour={item.dataTour}
                    data-prerender=""
                    data-tip={item.label}
                    aria-label={item.label}

                    aria-current={active ? "page" : undefined}
                    className={`sb-item group/sb press-soft relative flex h-10 items-center gap-3 rounded-xl px-3 text-small font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active ? "text-signal-fg" : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                    <span className="sb-label truncate">{item.label}</span>
                    {goKeysFor(item.href) && badge === 0 && (
                      // The label wrapper carries `sb-label` (the rail's own opacity rule); the hint inside shows only on hover or focus.
                      <span className="sb-label ml-auto">
                        <Kbd keys={goKeysFor(item.href) ?? []} className="opacity-0 transition-opacity group-hover/sb:opacity-100 group-focus-visible/sb:opacity-100" />
                      </span>
                    )}
                    {badge > 0 && isAdmin && (
                      // One number lives on the Overview (Needs you); the menu only says that something is waiting (audit A2).
                      <WaitingDot label={`${badge} waiting`} className="sb-badge sb-dot ml-auto" />
                    )}
                    {badge > 0 && !isAdmin && (
                      <span className={`sb-badge ml-auto flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-small font-bold bg-slate-50 text-slate-950`}>
                        {badge > 9 ? "9+" : badge}
                      </span>
                    )}
                  </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {/* Discord invitation (until linked), next class, streak, admin counts and the rest: one card at a time. */}
      {/* The admin's cards live in the alerts window by the profile picture: this space holds the admin sections instead. */}
      {!isAdmin && !pathname.startsWith("/lessons") && <SidebarSpotlight initial={cards} isAdmin={false} />}

      {/* Ask Atom at the foot of the sidebar (search and the light/dark switch are in the top bar): the same Ask Atom pill as in the top
          bar (orbiting orange ring, sparkle), just as wide as the sidebar. */}
      <div ref={toolsRef} className="sb-tools sticky bottom-0 mt-auto py-2">
        {!atomHiddenOn(pathname) && !atomOnTop && (
        <div ref={askRef}>
          <GenerateAIButton calm ariaLabel="Ask Atom" onClick={askAtom} className="sb-item tap h-10 w-full px-3">
            <span className="sb-label">Ask Atom</span>
          </GenerateAIButton>
        </div>
        )}
      </div>
    </nav>
    {mounted && tip && createPortal(
      <div role="tooltip" className="sb-tip" style={{ top: tip.top, left: tip.left }}>
        {tip.label}
        {tip.hint && <kbd>{tip.hint}</kbd>}
      </div>,
      document.body,
    )}
    </>
  );
}

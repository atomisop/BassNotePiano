"use client";

import { useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SCROLL_TOP_EVENT } from "./ScrollAssist";
import { NAV_PENDING_EVENT } from "./NavPendingGate";
import { ADMIN_HUBS, hubWaiting, isAdminPath, locateAdminPage, type AdminNavBadges } from "@/lib/adminNav";
import { HUB_ICON } from "@/components/admin/AdminNav";
import { ArrowUpRight, ChevronRight, EllipsisVertical, ShieldCheck } from "@/components/ui/appIcons";
import { Dialog } from "@/components/ui/Dialog";
import { DockLiquid } from "./DockLiquid";
import { useLinkedChildren } from "@/components/parent/useLinkedChildren";
import {
  accountLinks, communityLinks, currentSection, learningLinks, parentLink, profileLink, websiteLink, type StudentLink,
} from "./studentNavigation";

export interface AppDockProps {
  isAdmin?: boolean;
  badges?: AdminNavBadges;
}

export function AppDock({ isAdmin = false, badges = {} }: AppDockProps) {
  const pathname = usePathname();
  const adminMode = isAdmin && isAdminPath(pathname);
  const kids = useLinkedChildren(!isAdmin);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const at = pending ?? pathname;
  const hub = adminMode ? locateAdminPage(at)?.hub : null;
  const moreCurrent = !learningLinks.some((link) => currentSection(at, link));
  const extra: StudentLink[] = [
    ...(isAdmin ? [{ href: "/admin", label: "Admin overview", icon: ShieldCheck }] : []),
    ...(kids.length ? [parentLink] : []),
    ...communityLinks, ...accountLinks, profileLink, websiteLink,
  ];

  useEffect(() => {
    setPending(null);
    setMoreOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setPending(null), 12000);
    return () => window.clearTimeout(timer);
  }, [pending]);
  useEffect(() => {
    const media = matchMedia("(min-width: 768px)");
    const close = () => { if (media.matches) setMoreOpen(false); };
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, []);
  useEffect(() => {
    const reset = () => {
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
    };
    reset();
    window.addEventListener("focusout", reset);
    window.visualViewport?.addEventListener("resize", reset);
    return () => {
      window.removeEventListener("focusout", reset);
      window.visualViewport?.removeEventListener("resize", reset);
    };
  }, [pathname]);

  function follow(event: MouseEvent, href: string) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
    setMoreOpen(false);
    if (pathname === href) {
      event.preventDefault();
      window.dispatchEvent(new Event(SCROLL_TOP_EVENT));
    } else {
      setPending(href);
      window.dispatchEvent(new CustomEvent(NAV_PENDING_EVENT, { detail: href }));
    }
  }

  return (
    <>
      <div aria-hidden className="mobile-tab-fade kb-hide" />
      <nav className="mobile-tabs kb-hide" data-teacher={adminMode} aria-label={adminMode ? "Admin sections" : "Tabs"}>
        <DockLiquid watch={`${adminMode}:${adminMode ? (hub?.id ?? "") : at}:${moreOpen}`} />
        {adminMode ? ADMIN_HUBS.map((section) => {
          const href = section.pages[0].href;
          const Icon = HUB_ICON[section.id];
          const selected = hub?.id === section.id;
          return (
            <Link key={href} href={href} prefetch={false} onClick={(event) => follow(event, href)}
              aria-current={selected ? "page" : undefined}>
              <Icon size={22} weight={selected ? "fill" : "regular"} aria-hidden />
              <span>{section.label}</span>
              {hubWaiting(section, badges) > 0 && <i className="tab-attention"><span className="sr-only">Needs attention</span></i>}
            </Link>
          );
        }) : (
          <>
            {learningLinks.map(({ href, label, icon: Icon, dataTour, match }) => {
              const selected = !moreOpen && currentSection(at, { href, match });
              return (
                <Link key={href} href={href} onClick={(event) => follow(event, href)}
                  data-tour={dataTour} aria-current={selected ? "page" : undefined}>
                  <Icon size={23} weight={selected ? "fill" : "regular"} aria-hidden />
                  <span>{label}</span>
                </Link>
              );
            })}
            <button type="button" data-tour="nav-more" aria-haspopup="dialog" aria-expanded={moreOpen}
              aria-current={moreCurrent ? "location" : undefined} onClick={() => setMoreOpen(true)}>
              <EllipsisVertical size={23} weight="bold" className="rotate-90" aria-hidden /><span>More</span>
            </button>
          </>
        )}
      </nav>
      <Dialog open={moreOpen} onOpenChange={setMoreOpen} title="More">
        <nav aria-label="More destinations" className="more-links">
          {extra.map(({ href, label, icon: Icon, external, dataTour, match }) => (
            <Link key={href} href={href} prefetch={false} data-tour={dataTour}
              target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}
              aria-current={currentSection(pathname, { href, match }) ? "page" : undefined}
              onClick={(event) => external ? setMoreOpen(false) : follow(event, href)}>
              <Icon aria-hidden size={21} />
              <span>{label}</span>
              {external ? <><span className="sr-only">Opens in a new tab</span><ArrowUpRight size={17} aria-hidden /></> : <ChevronRight size={17} aria-hidden />}
            </Link>
          ))}
        </nav>
      </Dialog>
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { SCROLL_TOP_EVENT } from "@/components/layout/ScrollAssist";
import { NAV_PENDING_EVENT } from "@/components/layout/NavPendingGate";
import { LiquidNavbar, NimbusIcons, type LiquidNavItem, type NimbusFx } from "@/components/ui/liquid-glass-navbar";
import { useTheme } from "@/components/theme/ThemeProvider";
import { NAV_BEND, NAV_SELECTOR } from "@/lib/navSelector";
import { themeMode } from "@/lib/themes";
import { ADMIN_HUBS, isAdminPath, locateAdminPage } from "@/lib/adminNav";

/** Each tab's icon and the little scene it plays when tapped (the liquid navbar's own icons and scenes, 2026-11-29). */
const DOCK_ICONS: Record<string, { icon: React.ReactNode; fx: NimbusFx }> = {
  home: { icon: NimbusIcons.home, fx: "glow" },
  roadmap: { icon: NimbusIcons.map, fx: "plane" },
  lessons: { icon: NimbusIcons.calendar, fx: "drop" },
  friends: { icon: NimbusIcons.friends, fx: "wave" },
  admin: { icon: NimbusIcons.shield, fx: "pop" },
  practice: { icon: NimbusIcons.note, fx: "pop" },
  settings: { icon: NimbusIcons.gear, fx: "spin" },
  // The six admin sections, on an admin page (one menu on a phone, not a student dock plus an admin bar).
  "hub-overview": { icon: NimbusIcons.grid, fx: "pop" },
  "hub-billing": { icon: NimbusIcons.card, fx: "pop" },
  "hub-people": { icon: NimbusIcons.friends, fx: "wave" },
  "hub-classes": { icon: NimbusIcons.calendar, fx: "drop" },
  "hub-inbox": { icon: NimbusIcons.inbox, fx: "pop" },
  "hub-setup": { icon: NimbusIcons.gear, fx: "spin" },
};

export interface AppDockProps {
  /** An admin's dock: Admin takes Friends' place. Friends stays in the top bar and the profile menu for them. */
  isAdmin?: boolean;
  /** The owner switches views with the Admin switch in the top bar, so their student-view dock has Practice where Admin was. */
  isOwner?: boolean;
}

// "About" and "Sign out" live inside Settings now, not as dock icons,
// pinned to the bottom of its nav there, always. "Profile" moved to the
// TopBar as the user's own avatar photo, next to the notification bell.
// "Admin" moved there too, by direct instruction, next to the
// notification bell rather than a sixth dock icon (see TopBar.tsx), since
// it's a role-gated destination for the one admin account, not an
// everyday nav item every signed-in visitor taps.
//
// No "More" overflow, on any width: it briefly existed for mobile, but once
// About/Sign-out moved into Settings, Settings was the only thing it was
// still gatekeeping, every real destination (Lessons included) was already
// a direct icon. An overflow menu hiding exactly one item, itself the
// gateway to the other two, wasn't earning its tap. Same five items,
// mobile and desktop alike, admin or not.
// `dataTour` values are OnboardingTour's hooks (see tourSteps.ts), they
// used to live on Sidebar/MobileTabBar, both now unused. Carrying them over
// here is what keeps the tour actually pointing at real, on-screen buttons
// instead of silently skipping almost every step (`findVisibleTarget`
// treats a missing/invisible target as "skip this one").
const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/roadmap", label: "Roadmap", icon: "roadmap", dataTour: "nav-roadmap" },
  { href: "/lessons", label: "Lessons", icon: "lessons", dataTour: "nav-lessons" },
  { href: "/friends", label: "Friends", icon: "friends", dataTour: "nav-friends" },
  { href: "/account", label: "Settings", icon: "settings", dataTour: "nav-settings" },
] as const;
const ADMIN_NAV_ITEMS = NAV_ITEMS.map((item) => (item.href === "/friends" ? { href: "/admin", label: "Admin", icon: "admin" } : item));
// The owner's student view (2026-12-11, the owner): the Admin switch beside the profile picture replaces the Admin tab, and Practice, the
// one main student screen with no tab, takes its place.
const OWNER_NAV_ITEMS = NAV_ITEMS.map((item) => (item.href === "/friends" ? { href: "/practice", label: "Practice", icon: "practice" } : item));
// On an admin page the dock IS the admin menu: the six sections from `lib/adminNav.ts`, each opening its first page. Home is the profile
// menu's first row there.
const ADMIN_HUB_ITEMS = ADMIN_HUBS.map((hub) => ({ href: hub.pages[0].href, label: hub.label, icon: `hub-${hub.id}` }));
type DockItem = { href: string; label: string; icon: string; dataTour?: string };

/**
 * The phone's bottom navigation: the liquid glass navbar ("Waterline", `components/ui/liquid-glass-navbar.tsx`), an exact copy of its
 * look and mechanics by the owner's choice (2026-11-29; it replaces the Instagram-style dock). A pill of water whose drop stretches to
 * the tab you pick, splits into droplets on a long jump and merges back with a ripple; every tab's icon plays its own scene. Icons only
 * on a phone (the navbar hides the words under 520px), each link still named for a screen reader.
 *
 * Kept from the old dock: every tab is fetched ahead of the tap; the tapped tab lights up at once (before its page arrives); tapping the
 * current tab scrolls to the top; scrolling down shrinks the pill and scrolling up brings it back; the tour's data-tour hooks; the iOS
 * scroll reset after the keyboard closes.
 */
export function AppDock({ isAdmin = false, isOwner = false }: AppDockProps) {
  const pathname = usePathname();
  const adminMode = isAdmin && isAdminPath(pathname);
  const items: readonly DockItem[] = adminMode ? ADMIN_HUB_ITEMS : isAdmin && isOwner ? OWNER_NAV_ITEMS : isAdmin ? ADMIN_NAV_ITEMS : NAV_ITEMS;
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { resolvedTheme } = useTheme();
  // The tab just tapped lights up at once, before the new page has arrived.
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  useEffect(() => setPendingHref(null), [pathname]);
  // Every tab is fetched ahead of the tap, so the move is instant.
  useEffect(() => {
    for (const item of items) router.prefetch(item.href);
  }, [router, items]);
  // Scrolling down shrinks the pill; scrolling up or reaching the top brings it back. Only the page's own scroller (<main>) counts.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    let last = 0;
    const onScroll = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLElement) || el.tagName !== "MAIN") return;
      const top = el.scrollTop;
      if (top < 24) setNarrow(false);
      else if (top - last > 6) setNarrow(true);
      else if (last - top > 6) setNarrow(false);
      last = top;
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);
  useEffect(() => setNarrow(false), [pathname]);

  // Opening a chat focuses its input, and iOS Safari answers by scrolling the whole document to keep the input above the keyboard. The
  // shell is fixed and never scrolls itself, so that offset sticks after the keyboard closes and shows a strip of page under the dock.
  // Snap the document back whenever the route changes or an input loses focus.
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

  function isActive(item: { href: string }) {
    const at = pendingHref ?? pathname;
    // Admin sections: the section the address belongs to (a student's page is People's, Today is Classes').
    if (adminMode) return (locateAdminPage(at)?.hub.pages[0].href ?? "/admin") === item.href;
    // Each page lights the tab it really belongs to, or none (U-nav1): a scale's page is the Roadmap's, the leaderboard is Friends',
    // the profile and About are Settings'. Practice, Streak, billing, Mail and Parent mode have no tab of their own, so no tab is lit
    // there (a wrong tab said "you are in Settings" on a bill).
    const under = (prefixes: string[]) => prefixes.some((p) => at === p || at.startsWith(`${p}/`));
    if (at === item.href) return true;
    if (item.href === "/roadmap") return under(["/scales"]);
    if (item.href === "/practice") return under(["/practice", "/streak"]);
    if (item.href === "/friends") return under(["/leaderboard"]);
    if (item.href === "/account") return under(["/profile", "/about", "/support"]);
    if (item.href === "/admin") return at.startsWith("/admin/");
    return false;
  }
  const active = items.findIndex(isActive);

  const navItems: LiquidNavItem[] = items.map((item) => {
    const current = pathname === item.href;
    const look = DOCK_ICONS[item.icon];
    return {
      label: item.label,
      href: item.href,
      icon: look.icon,
      fx: look.fx,
      // Admin pages are never prerendered (opening some of them marks things read).
      attrs: adminMode ? undefined : { "data-prerender": "", "data-tour": item.dataTour },
      // The current tab again means "take me to the top" (it would only reload the same page).
      onSelect: current
        ? (e) => {
            e.preventDefault();
            window.dispatchEvent(new Event(SCROLL_TOP_EVENT));
          }
        : () => {
            setPendingHref(item.href);
            window.dispatchEvent(new CustomEvent(NAV_PENDING_EVENT, { detail: item.href }));
          },
    };
  });

  return (
    <div className="kb-hide pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)-0.25rem))] z-40 flex justify-center px-4">
      <div
        // Scrolling down shrinks the whole pill, anchored at its bottom so it stays above the home bar.
        style={{
          transform: narrow ? "scale(0.84)" : "scale(1)",
          transformOrigin: "50% 100%",
          transition: reduceMotion ? undefined : "transform 420ms cubic-bezier(0.32, 0.72, 0, 1)",
        }}
        // As wide as the old Instagram-style dock (2026-11-29, owner: "make the dock larger like before"): the pill spans the screen
        // up to 26rem, five equal slots, 58px tall (.dock-nimbus in globals.css).
        className="pointer-events-auto w-full max-w-[26rem]"
      >
        <LiquidNavbar
          className="dock-nimbus"
          items={navItems}
          // -1 lights no tab (a page with no tab of its own).
          active={active}
          defaultActive={Math.max(active, 0)}
          tone={themeMode(resolvedTheme) === "dark" ? "dark" : "light"}
          linkComponent={Link}
          ariaLabel={adminMode ? "Admin sections" : "Tabs"}
          selector={NAV_SELECTOR}
          bend={NAV_BEND}
        />
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import GenericLoading from "@/app/(dashboard)/loading";
import DashboardLoading from "@/app/(dashboard)/dashboard/loading";
import RoadmapLoading from "@/app/(dashboard)/roadmap/loading";
import LessonsLoading from "@/app/(dashboard)/lessons/loading";
import FriendsLoading from "@/app/(dashboard)/friends/loading";
import AccountLoading from "@/app/(dashboard)/account/loading";

export const NAV_PENDING_EVENT = "bnp-nav-pending";

const SKELETONS: Record<string, () => ReactNode> = {
  "/dashboard": () => <DashboardLoading />,
  "/roadmap": () => <RoadmapLoading />,
  "/lessons": () => <LessonsLoading />,
  "/friends": () => <FriendsLoading />,
  "/account": () => <AccountLoading />,
};

// A preloaded page usually arrives within this long; the skeleton shows only when it has not, so a fast tap never flashes it.
const SKELETON_DELAY_MS = 150;

/**
 * Shows the next page's skeleton when a dock tab is tapped and the page has not arrived within a moment, instead of the old page
 * sitting there while the server works. It clears itself as soon as the address changes (the real page, or its own loading screen,
 * takes over). No animation of its own: the arriving page's settle (`.page-arrive`, PageArrive.tsx) is the one motion of a tap.
 */
export function NavPendingGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [pending, setPending] = useState<string | null>(null);
  const waitRef = useRef<number | undefined>(undefined);

  // The real page arrives: drop the skeleton (or the one still waiting to show).
  useEffect(() => {
    window.clearTimeout(waitRef.current);
    setPending(null);
  }, [pathname]);

  useEffect(() => {
    let timer: number | undefined;
    const onPending = (e: Event) => {
      const href = (e as CustomEvent<string>).detail;
      window.clearTimeout(waitRef.current);
      window.clearTimeout(timer);
      waitRef.current = window.setTimeout(() => {
        setPending(href);
        // Never leave a skeleton up for good if a navigation fails.
        timer = window.setTimeout(() => setPending(null), 12_000);
      }, SKELETON_DELAY_MS);
    };
    window.addEventListener(NAV_PENDING_EVENT, onPending);
    return () => {
      window.removeEventListener(NAV_PENDING_EVENT, onPending);
      window.clearTimeout(waitRef.current);
      window.clearTimeout(timer);
    };
  }, []);

  if (pending && pending !== pathname) {
    const Skeleton = SKELETONS[pending] ?? (() => <GenericLoading />);
    return <>{Skeleton()}</>;
  }
  return <>{children}</>;
}

"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

// The pages a person moves between most, fetched in full (not just their loading skeleton) so a tap opens them at once.
// Always the page's own address, never an old one that only redirects (that loads the app twice).
const STUDENT_PAGES = ["/dashboard", "/roadmap", "/practice", "/lessons", "/friends", "/leaderboard", "/account", "/billing/plans"];
const ADMIN_PAGES = ["/admin", "/admin/payments", "/admin/users", "/admin/schedule?view=TODAY", "/admin/support", "/admin/security?section=data", "/account"];

// Once after the app opens, then again only when the tab comes back into view and at least this long has passed.
// Never on a timer: each preload is a full server render per page, paid for in function time.
const AGAIN_AFTER_MS = 5 * 60_000;
const FIRST_DELAY_MS = 2_500;
const GAP_MS = 350;

type Connection = { saveData?: boolean; effectiveType?: string };

/**
 * Fetches every main page in the background, one at a time, a moment after the app opens and again when the person comes back to
 * the tab after a while, so a button or dock tap shows its screen immediately instead of waiting on the server. Production only (the
 * router does not prefetch in development), never for a hidden tab, and skipped on data saver or a very slow connection.
 */
export function PreloadPages({ isAdmin }: { isAdmin: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: Connection }).connection;
    if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "")) return;
    // "full" asks for the whole page's data; the router's own typing only lists it under an internal enum.
    const options = { kind: "full" } as unknown as Parameters<typeof router.prefetch>[1];
    const timers: number[] = [];
    let lastRun = 0;
    const run = () => {
      if (document.visibilityState !== "visible") return;
      if (lastRun && Date.now() - lastRun < AGAIN_AFTER_MS) return;
      lastRun = Date.now();
      const pages = (isAdmin ? ADMIN_PAGES : STUDENT_PAGES).filter((href) => href.split("?")[0] !== pathRef.current);
      pages.forEach((href, i) => timers.push(window.setTimeout(() => router.prefetch(href, options), i * GAP_MS)));
    };
    timers.push(window.setTimeout(run, FIRST_DELAY_MS));
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, isAdmin]);

  return null;
}

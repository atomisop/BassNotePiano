"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { MeStatus } from "@/lib/meStatus";
import { onChange } from "@/lib/liveEvents";

const Ctx = createContext<MeStatus | null>(null);

/** The live status of the signed-in person (see src/lib/meStatus.ts). Null outside the signed-in app. */
export function useMeStatus(): MeStatus | null {
  return useContext(Ctx);
}

const POLL_MS = 60_000;
// Two reasons to look again that land together (a page change and the action that caused it) make one request.
const COALESCE_MS = 1_500;

/**
 * Keeps what several parts of the screen show about the signed-in person current: it is fetched again every minute, when
 * the tab comes back into view, whenever they go to another page, and right away when any part of the app announces a
 * change (window event "bnp:status-changed"). It covers every screen, including the ones AutoRefresh leaves alone, which
 * is why the badge and the banners never lag behind. The first page needs no request: the server already sent `initial`.
 * Reasons that arrive together (a page change right after an action) are folded into one request.
 */
export function MeStatusProvider({ initial, children }: { initial: MeStatus; children: ReactNode }) {
  const [status, setStatus] = useState<MeStatus>(initial);
  const pathname = usePathname();
  const loadRef = useRef<() => void>(() => {});
  const firstPath = useRef(true);

  // Fresh server data (a navigation or router.refresh) wins over what was fetched before it.
  useEffect(() => setStatus(initial), [initial]);

  useEffect(() => {
    let alive = true;
    let inFlight = false;
    let again = false;
    let lastAsked = Date.now();
    async function load() {
      if (inFlight) return;
      if (Date.now() - lastAsked < COALESCE_MS) return;
      inFlight = true;
      lastAsked = Date.now();
      try {
        const res = await fetch("/api/me/status", { cache: "no-store", credentials: "same-origin" });
        if (res.ok && alive) setStatus((await res.json()) as MeStatus);
      } catch {
        // Offline or a hiccup: keep showing the last known values.
      } finally {
        inFlight = false;
        // A change announced while this request was on its way: ask once more so it is not missed.
        if (again && alive) {
          again = false;
          lastAsked = 0;
          void load();
        }
      }
    }
    // An announced change must be heard even right after another request, so it skips the fold-together wait.
    const loadNow = () => {
      if (inFlight) {
        again = true;
        return;
      }
      lastAsked = 0;
      void load();
    };
    loadRef.current = () => void load();
    // A background tab has nothing to show, so it does not ask; it catches up the moment it is shown again (below).
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    // Reading a message announces "messages": the unread badge (now part of this status) looks again.
    const stopMessages = onChange("messages", loadNow);
    const stopNotices = onChange("notifications", loadNow);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("bnp:status-changed", loadNow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      stopMessages();
      stopNotices();
      window.removeEventListener("bnp:status-changed", loadNow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // A new page is a reason to look again (the first one is already fresh from the server).
  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    loadRef.current();
  }, [pathname]);

  return <Ctx.Provider value={status}>{children}</Ctx.Provider>;
}

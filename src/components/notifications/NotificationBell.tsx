"use client";

import { OPEN_NOTIFICATIONS, OPEN_SUPPORT, UNREAD_COUNT, announce, listen } from "@/lib/topBarEvents";
import { notificationTarget } from "@/lib/notificationTargets";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSession } from "next-auth/react";
import { useMeStatus } from "@/components/layout/MeStatusProvider";
import { Bell } from "@/components/ui/appIcons";
import {
  answerFromBellAction,
  fetchNotificationsAction,
  markAllNotificationsReadAction,
  markMailReadAction,
  markNotificationReadAction,
  type NotificationRow,
} from "@/app/(dashboard)/notification-actions";
import { markAllMailReadAction } from "@/app/(dashboard)/mail/actions";
import { playNotificationSound } from "@/lib/notification-sound";
import { announceChange, onChange } from "@/lib/liveEvents";
import { newPaymentToasts, seenBefore } from "@/lib/paymentToasts";
import { toast } from "@/components/ui/Toaster";
import type { InboxTab } from "@/components/notifications/NotificationInbox";

// The bell and its count are in the first bundle (the count comes from the shared status); the inbox panel is its own chunk
// (V9), fetched on hover or focus of the bell, or when something opens it.
const loadInbox = () => import("@/components/notifications/NotificationInbox");
const NotificationInbox = dynamic(() => loadInbox().then((m) => m.NotificationInbox), { ssr: false, loading: () => null });

// Where clicking a notification should take you. Falls back to no link (just marks read) for anything unmapped.
function notificationHref(type: string): string | null {
  return notificationTarget(type);
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  // Set once the panel is first wanted; from then on the lazily loaded panel stays mounted.
  const [panelWanted, setPanelWanted] = useState(false);
  useEffect(() => {
    if (open) setPanelWanted(true);
  }, [open]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [mailUnreadCount, setMailUnreadCount] = useState(0);
  const [mail, setMail] = useState<NotificationRow[]>([]);
  const [tab, setTab] = useState<InboxTab>("NOTIFICATIONS");
  // The Support tab is for students; the team answers from Admin > Support Chat. Its count is part of the shared status.
  const { data: session } = useSession();
  const hasSupport = session?.user?.role !== "ADMIN";
  const meStatus = useMeStatus();
  const supportUnread = meStatus?.unreadMessages ?? 0;
  const statusNotices = meStatus?.unreadNotifications;
  const statusMail = meStatus?.unreadMail;
  const [listLoaded, setListLoaded] = useState(false);
  const badgeCount = unreadCount + mailUnreadCount + (hasSupport ? supportUnread : 0);
  const previousUnreadRef = useRef<number | null>(null);
  // Every notice this tab has already looked at; null until the first poll, which only fills it.
  const seenNoticesRef = useRef<Set<string> | null>(null);

  // When this page opened: notices older than this never pop up as a toast (see seenBefore).
  const openedAtRef = useRef(Date.now());
  const loadingRef = useRef<Promise<void> | null>(null);

  // The lists (notices and mail). Loaded only when the panel opens, when the count goes up, or after an action in the panel:
  // the counts on the bell come from the shared status poll (MeStatusProvider), so nothing here runs on a timer.
  function refresh(): Promise<void> {
    if (loadingRef.current) return loadingRef.current;
    const run = (async () => {
      // Caught, not left to throw: a phone or tablet backgrounded mid-request is a routine way for this to fail (an iPad's
      // "Load failed" in production); the next open or count change simply tries again.
      try {
        const result = await fetchNotificationsAction();
        // A payment that clears (or is turned down) while they are on another page still tells them, as a toast.
        const seed = seenNoticesRef.current ?? seenBefore(result.notifications, openedAtRef.current);
        const { toasts, seen } = newPaymentToasts(result.notifications, seed);
        seenNoticesRef.current = seen;
        for (const t of toasts) toast[t.kind](t.title, { description: t.description });

        setUnreadCount(result.unreadCount);
        setNotifications(result.notifications);
        setMailUnreadCount(result.mailUnreadCount);
        setMail(result.mail);
        setListLoaded(true);
      } catch (err) {
        console.error("Notification list failed to load (non-blocking, will retry):", err);
      } finally {
        loadingRef.current = null;
      }
    })();
    loadingRef.current = run;
    return run;
  }

  // The profile menu (the only way in on phones) opens this panel, and shows this count on the profile picture.
  useEffect(() => listen(OPEN_NOTIFICATIONS, () => setOpen(true)), []);
  useEffect(
    () =>
      listen(OPEN_SUPPORT, () => {
        setTab("SUPPORT");
        setOpen(true);
      }),
    [],
  );
  useEffect(() => announce(UNREAD_COUNT, badgeCount), [badgeCount]);

  // The counts from the shared status. Only chime when the total goes up from a known value (not on the first one, never on a
  // drop), and then load the list too, so a payment result can pop up as a toast.
  useEffect(() => {
    if (statusNotices === undefined || statusMail === undefined) return;
    setUnreadCount(statusNotices);
    setMailUnreadCount(statusMail);
    const total = statusNotices + statusMail;
    const before = previousUnreadRef.current;
    previousUnreadRef.current = total;
    if (before !== null && total > before) {
      playNotificationSound();
      void refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusNotices, statusMail]);

  // Opening the panel loads the lists; something changing while it is open loads them again.
  useEffect(() => {
    if (!open) return;
    void refresh();
    return onChange("notifications", () => void refresh());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  async function handleMarkAllRead() {
    // Optimistic: if the call fails, resync from the server so the badge
    // doesn't claim everything is read when it isn't.
    if (tab === "MAIL") {
      setMail((prev) => prev.map((n) => ({ ...n, read: true })));
      setMailUnreadCount(0);
      try {
        await markAllMailReadAction();
      } catch {
        await refresh();
      }
      return;
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    try {
      await markAllNotificationsReadAction();
    } catch {
      await refresh();
    }
  }

  // A mail row opens its button's page straight away (or the message itself when it has no button), and counts as read either way.
  async function handleMailClick(message: NotificationRow) {
    setOpen(false);
    if (message.read) return;
    setMail((prev) => prev.map((n) => (n.id === message.id ? { ...n, read: true } : n)));
    setMailUnreadCount((prev) => Math.max(0, prev - 1));
    // The message page marks itself read; a page opened from the button does not, so the bell says so.
    if (message.href?.startsWith("/mail/")) return;
    try {
      await markMailReadAction(message.id);
    } catch {
      await refresh();
    }
  }

  // Accept or Decline on a request entry: the answer goes through the same function as its own page, and the entry turns into what was said.
  async function handleAnswer(notification: NotificationRow, accept: boolean) {
    const result = await answerFromBellAction(notification.id, accept).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment, and if it keeps happening, message us." }));
    if (!notification.read) setUnreadCount((prev) => Math.max(0, prev - 1));
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notification.id && n.answer ? { ...n, read: true, answer: { ...n.answer, state: result.ok ? result.state : "GONE" } } : n,
      ),
    );
    if (!result.ok) return void toast.warning(result.error);
    toast.success(accept ? "Accepted" : "Declined");
    announceChange("notifications", "status", "page");
  }

  async function handleNotificationClick(notification: NotificationRow) {
    // An item with no page to open stays here: closing the panel on a tap that goes nowhere looks like a glitch.
    if (notification.href || notificationHref(notification.type)) setOpen(false);
    if (notification.read) return;
    setNotifications((prev) => prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await markNotificationReadAction(notification.id);
    } catch {
      await refresh();
    }
  }

  // Hover or focus is about a quarter second ahead of the click: fetch the panel's code and the lists then, so it opens filled.
  function warm() {
    void loadInbox();
    if (!listLoaded) void refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        // Warm the lists on hover or focus (a pointer is about a quarter second ahead of the click), so the panel opens filled.
        onPointerEnter={warm}
        onFocus={warm}
        aria-label={badgeCount > 0 ? `Notifications, mail and support, ${badgeCount > 9 ? "9+" : badgeCount} unread` : "Notifications, mail and support"}
        aria-expanded={open}
        data-tour="notification-bell"
        className={`tap press relative flex h-9 w-9 items-center justify-center rounded-full bg-neu-base ${
          open
            ? "text-signal-fg shadow-pressed-low"
            : "text-slate-400 shadow-raised-low hover:text-slate-200 hover:shadow-raised-mid active:shadow-pressed-low"
        }`}
      >
        <Bell size={18} strokeWidth={1.5} />
        {badgeCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-slate-50 px-1 text-small font-bold text-slate-950">
            {badgeCount > 9 ? "9+" : badgeCount}
          </span>
        )}
      </button>

      {/* The panel's code loads the first time it is wanted (hover, focus, or open) and then stays mounted, so its exit animation and
          expanded groups keep working. */}
      {panelWanted && (
        <NotificationInbox
          open={open}
          onClose={() => setOpen(false)}
          tab={tab}
          onTab={setTab}
          hasSupport={hasSupport}
          unreadCount={unreadCount}
          mailUnreadCount={mailUnreadCount}
          supportUnread={supportUnread}
          listLoaded={listLoaded}
          notifications={notifications}
          mail={mail}
          onMailClick={handleMailClick}
          onNotificationClick={handleNotificationClick}
          onAnswer={handleAnswer}
          onMarkAllRead={handleMarkAllRead}
        />
      )}
    </>
  );
}

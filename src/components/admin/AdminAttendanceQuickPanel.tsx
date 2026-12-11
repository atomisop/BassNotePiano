"use client";

import { ATTENDANCE_READY_COUNT, OPEN_ATTENDANCE, announce, listen } from "@/lib/topBarEvents";
import { PulsatingDots } from "@/components/ui/pulsating-loader";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Check, ChevronDown, ClipboardCheck, X as XIcon } from "@/components/ui/appIcons";
import { ClassMoveCancelButtons } from "@/components/admin/ClassRowActions";
import { getBookingFeedAction, markAttendanceAction } from "@/app/(dashboard)/admin/schedule/actions";
import { NotifyToggle, useNotifyStudent } from "@/components/admin/NotifyToggle";
import { Collapse } from "@/components/ui/Collapse";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { buttonVariants } from "@/components/ui/button";
import { useDialogFocus } from "@/hooks/useDialogFocus";

const POLL_INTERVAL_MS = 30_000;
const BACKGROUND_REFRESH_MS = 5 * 60_000;
// Present and Absent stay greyed out until this long before the class starts.
const ATTENDANCE_OPENS_MIN_BEFORE = 10;

interface FeedRow {
  bookingId: string;
  studentId: string;
  studentName: string | null;
  studentEmail: string;
  scheduleLabel: string | null;
  scheduledAt: string;
  awaitingPayment?: boolean;
}

interface DayGroup {
  key: string;
  label: string;
  isToday: boolean;
  rows: FeedRow[];
}

const ET = "America/New_York";

function dayKeyOf(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: ET }); // YYYY-MM-DD, Eastern
}

function dayLabelOf(iso: string): string {
  const diff = Math.round((Date.parse(dayKeyOf(iso)) - Date.parse(dayKeyOf(new Date().toISOString()))) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-US", { timeZone: ET, weekday: "short", month: "short", day: "numeric" });
}

function timeOf(iso: string): string {
  return `${new Date(iso).toLocaleTimeString("en-US", { timeZone: ET, hour: "numeric", minute: "2-digit" })} ET`;
}

/**
 * TopBar-level class bookings panel, admin-only. It reads the same active
 * ClassBooking rows as Schedule's bookings tab (see getBookingFeed in
 * classSchedule.ts) and groups them by day, each day a drop-down. Per booking:
 * the student and time on the left; Present and Absent on the right, greyed
 * out until 10 minutes before the class starts (that is when attendance gets
 * taken); and a solid cancel button that works at any time. Present/Absent use
 * the same markAttendanceAction as the full roster, which stays the place to
 * correct a mistake later.
 *
 * Portaled to document.body for the same reason NotificationBell's panel is:
 * an ancestor with a CSS transform would otherwise turn `position: fixed`
 * into "fixed to that ancestor".
 */
export function AdminAttendanceQuickPanel() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [rows, setRows] = useState<FeedRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Which day drop-downs the admin has toggled by hand; anything not in here
  // uses its default (open for today and anything that needs a call).
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [notify, setNotify] = useNotifyStudent("attendance");
  // Ticks so the greyed-out buttons light up on their own as a class nears.
  const [now, setNow] = useState(() => Date.now());
  // Rows just marked or canceled stay hidden for a minute, so a refresh that was already
  // in flight (it still lists them) cannot bring them back.
  const removedRef = useRef<Map<string, number>>(new Map());
  const wrapperRef = useRef<HTMLDivElement>(null);
  // The panel is portaled to document.body, so it is never a DOM descendant of
  // wrapperRef; the outside-click handler has to check both.
  const panelRef = useRef<HTMLDivElement>(null);
  // A Reschedule or Cancel box opened from a row lives outside the panel (in a portal): while it is up, a tap in it or Escape belongs to
  // it, and must not close the panel (which would close the box with it).
  const childDialogRef = useRef(false);
  useDialogFocus<HTMLDivElement>(open, undefined, { trap: false, ref: panelRef });

  useEffect(() => setMounted(true), []);

  async function refresh() {
    try {
      const found = await getBookingFeedAction();
      const cutoff = Date.now() - 60_000;
      removedRef.current.forEach((at, id) => {
        if (at < cutoff) removedRef.current.delete(id);
      });
      setRows(
        found
          .filter((r) => !removedRef.current.has(r.bookingId))
          .map((r) => ({ ...r, scheduledAt: new Date(r.scheduledAt).toISOString() })),
      );
    } catch (err) {
      console.error("Class bookings refresh failed (non-blocking, will retry):", err);
    }
  }

  // The count on the button: loaded once, and again when the tab comes back after a while. The list polls only while the panel
  // is open and the tab is visible (each tick is a server render of the roster).
  const lastLoadRef = useRef(0);
  useEffect(() => {
    lastLoadRef.current = Date.now();
    refresh();
    const clock = setInterval(() => {
      if (document.visibilityState === "visible") setNow(Date.now());
    }, 20_000);
    function handleVisibility() {
      if (document.visibilityState !== "visible") return;
      setNow(Date.now());
      if (Date.now() - lastLoadRef.current < BACKGROUND_REFRESH_MS) return;
      lastLoadRef.current = Date.now();
      refresh();
    }
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(clock);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    const interval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setNow(Date.now());
      lastLoadRef.current = Date.now();
      refresh();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    refresh().finally(() => setLoading(false));
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !childDialogRef.current) setOpen(false);
    }
    function handleClickOutside(e: MouseEvent) {
      if (childDialogRef.current) return;
      const target = e.target as Node;
      if (wrapperRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleClickOutside);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isReady = (iso: string) => new Date(iso).getTime() - ATTENDANCE_OPENS_MIN_BEFORE * 60_000 <= now;
  const readyCount = rows.filter((r) => !r.awaitingPayment && isReady(r.scheduledAt)).length;
  // The profile menu (the only way in on phones) opens this panel and shows this count.
  useEffect(() => listen(OPEN_ATTENDANCE, () => setOpen(true)), []);
  useEffect(() => announce(ATTENDANCE_READY_COUNT, rows.length), [rows.length]);

  const groups = useMemo<DayGroup[]>(() => {
    const map = new Map<string, DayGroup>();
    for (const r of rows) {
      const key = dayKeyOf(r.scheduledAt);
      const group = map.get(key) ?? { key, label: dayLabelOf(r.scheduledAt), isToday: dayLabelOf(r.scheduledAt) === "Today", rows: [] };
      group.rows.push(r);
      map.set(key, group);
    }
    return Array.from(map.values());
    // The clock's day is a dependency so "Today" and "Tomorrow" roll over at midnight on their own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, dayKeyOf(new Date(now).toISOString())]);

  async function handleMark(bookingId: string, attendance: "PRESENT" | "NO_SHOW") {
    setBusyId(bookingId);
    setError(null);
    try {
      await markAttendanceAction(bookingId, attendance, notify);
      removedRef.current.set(bookingId, Date.now());
      setRows((prev) => prev.filter((r) => r.bookingId !== bookingId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusyId(null);
    }
  }

  const gatedClass =
    "tap flex min-h-9 items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-small font-medium transition bg-neu-base shadow-raised-low hover:shadow-raised-mid active:shadow-pressed-low disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-pressed-low disabled:hover:shadow-pressed-low";
  // Absent is the rarer answer, so it is flat red text beside the raised Present: one obvious tap per row.
  const quietGatedClass =
    "tap flex min-h-9 items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-small font-medium transition hover:bg-slate-50/6 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        // The count is part of the name, and the badge is hidden from it, so the spoken name holds what the button shows (axe
        // label-content-name-mismatch, audit G19).
        aria-label={`Class bookings and attendance${rows.length > 0 ? `, ${rows.length} active booking${rows.length === 1 ? "" : "s"}${readyCount > 0 ? `, ${readyCount} ready for attendance` : ""}` : ""}`}
        title="Class bookings and attendance"
        aria-expanded={open}
        className={`tap press relative flex h-9 w-9 items-center justify-center rounded-full bg-neu-base ${
          open
            ? "text-signal-fg shadow-pressed-low"
            : "text-slate-400 shadow-raised-low hover:text-slate-200 hover:shadow-raised-mid active:shadow-pressed-low"
        }`}
      >
        <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={1.5} />
        {rows.length > 0 && (
          // Total active bookings, from the moment each is made until it is
          // marked present, absent or canceled. Always orange, 9+ past nine.
          <span
            aria-hidden
            className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-slate-50 px-1 text-small font-bold text-slate-950"
          >
            {rows.length > 9 ? "9+" : rows.length}
          </span>
        )}
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            ref={panelRef}
            tabIndex={-1}
            className="fixed right-3 top-12 z-[60] max-h-[75dvh] w-[min(26rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl bg-neu-base p-3 shadow-raised-high sm:right-8"
            role="dialog"
            aria-label="Class bookings"
          >
            <div className="flex items-start justify-between gap-3 px-1">
              <div>
                <p className="text-body font-semibold text-slate-100">Class bookings this week</p>
                <p className="text-small text-slate-500">
                  {rows.length} booking{rows.length === 1 ? "" : "s"}
                  {readyCount > 0 ? ` · ${readyCount} ready` : ""}
                </p>
              </div>
              <Link
                href="/admin/schedule?view=ATTENDANCE"
                onClick={() => setOpen(false)}
                className="tap inline-flex shrink-0 items-center text-small font-medium text-slate-400 transition hover:text-slate-100"
              >
                Full view
              </Link>
            </div>

            <NotifyToggle on={notify} onChange={setNotify} label="Notify students when I mark" className="mt-2 px-1" />
            {error && <p className="mt-2 px-1 text-small text-red-400">{error}</p>}

            {loading && rows.length === 0 ? (
              <PulsatingDots className="mt-3 justify-start px-1" />
            ) : groups.length === 0 ? (
              <p className="mt-3 px-1 text-small text-slate-500">No bookings left this week.</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {groups.map((group) => {
                  const readyInGroup = group.rows.filter((r) => !r.awaitingPayment && isReady(r.scheduledAt)).length;
                  const defaultOpen = group.isToday || readyInGroup > 0;
                  const expanded = toggled[group.key] ?? defaultOpen;
                  return (
                    <section key={group.key}>
                      <button
                        type="button"
                        onClick={() => setToggled((prev) => ({ ...prev, [group.key]: !expanded }))}
                        aria-expanded={expanded}
                        className="tap flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left transition hover:bg-slate-50/5"
                      >
                        <span className="text-body font-semibold text-slate-50">{group.label}</span>
                        <span className="text-small text-slate-500">
                          {group.rows.length} class{group.rows.length === 1 ? "" : "es"}
                        </span>
                        {readyInGroup > 0 && (
                          <span className="rounded-full bg-signal px-1.5 py-0.5 text-small font-bold leading-none text-slate-950">
                            {readyInGroup} ready
                          </span>
                        )}
                        <ChevronDown
                          className={`ml-auto h-4 w-4 shrink-0 text-slate-400 transition-transform duration-(--dur-base) ease-(--ease-ios) ${expanded ? "rotate-180" : ""}`}
                          strokeWidth={2}
                          aria-hidden
                        />
                      </button>

                      <Collapse open={expanded}>
                        <div className="mt-1 divide-y divide-slate-50/8 overflow-hidden rounded-xl bg-slate-50/4 ring-1 ring-inset ring-slate-50/8">
                          {group.rows.map((r) => {
                            if (r.awaitingPayment) {
                              return (
                                <div key={r.bookingId} className="flex items-center gap-2 px-3 py-2.5">
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-small font-semibold text-slate-50">{r.studentName ?? r.studentEmail}</p>
                                    <p className="truncate text-small tabular-nums text-slate-500">
                                      {timeOf(r.scheduledAt)}
                                      {r.scheduleLabel ? ` · ${r.scheduleLabel}` : ""} · every week
                                    </p>
                                  </div>
                                  <Link
                                    href="/admin/payments"
                                    onClick={() => setOpen(false)}
                                    className={buttonVariants({ variant: "secondary", size: "sm", className: "shrink-0 text-signal-fg" })}
                                  >
                                    Review payment
                                  </Link>
                                </div>
                              );
                            }
                            const ready = isReady(r.scheduledAt);
                            const busy = busyId === r.bookingId;
                            return (
                              <div key={r.bookingId} className="px-3 py-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <div className="min-w-[8rem] flex-1">
                                    <p className="truncate text-small font-semibold text-slate-50">{r.studentName ?? r.studentEmail}</p>
                                    <p className="truncate text-small tabular-nums text-slate-500">
                                      {timeOf(r.scheduledAt)}
                                      {r.scheduleLabel ? ` · ${r.scheduleLabel}` : ""}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={!ready || busy}
                                    onClick={() => handleMark(r.bookingId, "PRESENT")}
                                    title={ready ? "Mark present" : `Opens ${ATTENDANCE_OPENS_MIN_BEFORE} minutes before class`}
                                    className={`${gatedClass} font-semibold text-slate-50`}
                                  >
                                    {busy ? <MorphingSquare size={11} /> : <Check className="h-3.5 w-3.5" strokeWidth={2} />}
                                    Present
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!ready || busy}
                                    onClick={() => handleMark(r.bookingId, "NO_SHOW")}
                                    title={ready ? "Mark absent" : `Opens ${ATTENDANCE_OPENS_MIN_BEFORE} minutes before class`}
                                    className={`${quietGatedClass} text-red-400`}
                                  >
                                    {busy ? <MorphingSquare size={11} /> : <XIcon className="h-3.5 w-3.5" strokeWidth={2} />}
                                    Absent
                                  </button>
                                  {/* Reschedule and Cancel right in the panel; it stays open while their box is up. */}
                                  <ClassMoveCancelButtons
                                    notifyPlace="attendance"
                                    onDialogChange={(isOpen) => {
                                      childDialogRef.current = isOpen;
                                    }}
                                    onDone={() => void refresh()}
                                    row={{ bookingId: r.bookingId, studentId: r.studentId, name: r.studentName ?? r.studentEmail, scheduledAt: r.scheduledAt, active: true }}
                                  />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </Collapse>
                    </section>
                  );
                })}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

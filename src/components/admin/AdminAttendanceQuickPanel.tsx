"use client";

import { messageTemplates } from "@/lib/messageTemplates";
import { sendMessageAction } from "@/app/(dashboard)/admin/messages/actions";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ATTENDANCE_READY_COUNT, OPEN_ATTENDANCE, announce, listen } from "@/lib/topBarEvents";
import { ArrowRightLeft, Check, ClipboardCheck, MessageSquare, NotebookPen, Undo2, X } from "@/components/ui/appIcons";
import { Dialog } from "@/components/ui/Dialog";
import { buttonVariants } from "@/components/ui/button";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { toast } from "@/components/ui/Toaster";
import { useNotifyStudent } from "@/components/admin/NotifyToggle";
import { RescheduleDialog } from "@/components/admin/ClassRowActions";
import { PersonLink, openPersonSheet } from "@/components/admin/PersonSheet";
import { MakeupOffer } from "@/components/admin/MakeupOffer";
import { StudentNotesEditor } from "@/components/admin/StudentNotesEditor";
import { personActionHref } from "@/lib/commandRecents";
import { adminCancelBookingAction, getBookingFeedAction, markAttendanceAction, nextUpAction, undoAttendanceAction, type NextUp } from "@/app/(dashboard)/admin/schedule/actions";
import { assignmentInbox } from "@/lib/assignmentCatalog";

interface Row {
  bookingId: string;
  studentId: string;
  name: string;
  /** Start, in ms. */
  at: number;
  /** A plan waiting for its first payment: shown, nothing to mark. */
  waiting: boolean;
}

const ET = "America/New_York";
const dayKey = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: ET });
const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-US", { timeZone: ET, hour: "numeric", minute: "2-digit" });
const dayLabel = (ms: number) => new Date(ms).toLocaleDateString("en-US", { timeZone: ET, weekday: "short", month: "short", day: "numeric" });

/**
 * The top bar's attendance button, owner only, at every width (2026-12-30, the owner: "I click it and it opens a little window and lists
 * all the people ... I can just check them right from that window on my phone"). The window lists the classes still waiting for a mark and
 * the rest of today's, each with Present, Absent and Move, then Called out (the class is canceled as a call-out and the makeup kept), Note and Message, and a "Mark all present" for a full day; (reschedule to any day, the studio's own Reschedule); a marked row stays with Undo until the window closes. "Absent" records a no-show, as the No-show button does elsewhere. It reads the same rows and
 * runs the same actions as Today and Schedule > Attendance, and follows their Notify switch (place "attendance"). The badge is Needs
 * you's "classes to mark", so the badge, the alerts and the Overview say the same number; it polls nothing of its own.
 */
export function AdminAttendanceQuickPanel({ initialToMark = 0 }: { initialToMark?: number }) {
  const [toMark, setToMark] = useState(initialToMark);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [marked, setMarked] = useState<Record<string, "PRESENT" | "NO_SHOW">>({});
  // The class being moved to another day. The attendance window steps aside for the calendar and comes back after it.
  const [moving, setMoving] = useState<Row | null>(null);
  // "Mark all present": the first tap asks, the second does it (it uses a credit for each class).
  const [allAsk, setAllAsk] = useState(false);
  // The row asking "called out?", the rows already called out in this window, and the student whose notes are open.
  const [calling, setCalling] = useState<string | null>(null);
  const [calledOut, setCalledOut] = useState<Set<string>>(new Set());
  // The people who called out in this window, so their makeup can be booked right here.
  const [makeups, setMakeups] = useState<Row[]>([]);
  const [noting, setNoting] = useState<Row | null>(null);
  const [allBusy, setAllBusy] = useState(false);
  const [notify] = useNotifyStudent("attendance");
  // Who to get ready for, with their scale, practice and last note.
  const [nextUp, setNextUp] = useState<NextUp | null>(null);
  // "I am running late": asked, sending, sent (for this opening of the window).
  const [lateAsk, setLateAsk] = useState(false);
  const [lateBusy, setLateBusy] = useState(false);
  const [lateSent, setLateSent] = useState(false);
  const router = useRouter();

  useEffect(() => setToMark(initialToMark), [initialToMark]);
  useEffect(() => listen(ATTENDANCE_READY_COUNT, (n) => setToMark(typeof n === "number" ? n : 0)), []);
  // The profile menu's row opens the same window.
  useEffect(() => listen(OPEN_ATTENDANCE, () => setOpen(true)), []);
  useEffect(() => announce(ATTENDANCE_READY_COUNT, toMark), [toMark]);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const feed = await getBookingFeedAction();
      setRows(feed.map((b) => ({ bookingId: b.bookingId, studentId: b.studentId, name: b.studentName ?? b.studentEmail, at: new Date(b.scheduledAt).getTime(), waiting: Boolean(b.awaitingPayment) })));
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setRows(null);
    void load();
    setNextUp(null);
    nextUpAction()
      .then(setNextUp)
      .catch(() => undefined);
  }, [open, load]);

  function startMove(row: Row) {
    setMoving(row);
    setOpen(false);
  }
  function startNote(row: Row) {
    setNoting(row);
    setOpen(false);
  }
  // A call-out: the class is canceled as one, the credit is kept as a makeup, and the makeup can be booked from the toast.
  async function callOut(row: Row) {
    setCalling(null);
    setBusy(row.bookingId);
    const result = await adminCancelBookingAction(row.bookingId, undefined, notify, true).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment." }));
    setBusy(null);
    if (!result.ok) return void toast.error(result.error);
    setCalledOut((prev) => new Set(prev).add(row.bookingId));
    setMakeups((prev) => [...prev.filter((r) => r.studentId !== row.studentId), row]);
    if (row.at <= Date.now()) setToMark((n) => Math.max(0, n - 1));
    const first = row.name.split(" ")[0];
    toast.success(`${first} called out. Their makeup is kept.`);
    router.refresh();
  }
  function endMove() {
    setMoving(null);
    setOpen(true);
  }

  async function mark(row: Row, attendance: "PRESENT" | "NO_SHOW") {
    setBusy(row.bookingId);
    try {
      await markAttendanceAction(row.bookingId, attendance, notify);
      setMarked((m) => ({ ...m, [row.bookingId]: attendance }));
      setToMark((n) => Math.max(0, n - 1));
      router.refresh();
    } catch {
      toast.error("Could not save attendance. Try again.");
    } finally {
      setBusy(null);
    }
  }

  // Everyone still waiting for a mark came: one tap each would be busywork after a full day.
  async function markAllPresent(list: Row[]) {
    setAllAsk(false);
    setAllBusy(true);
    let failed = 0;
    for (const row of list) {
      try {
        await markAttendanceAction(row.bookingId, "PRESENT", notify);
        setMarked((m) => ({ ...m, [row.bookingId]: "PRESENT" }));
        setToMark((n) => Math.max(0, n - 1));
      } catch {
        failed++;
      }
    }
    setAllBusy(false);
    if (failed > 0) toast.error(`${failed} ${failed === 1 ? "class was" : "classes were"} not saved. Mark ${failed === 1 ? "it" : "them"} one by one.`);
    else toast.success(`${list.length} classes marked present.`);
    router.refresh();
  }

  async function undo(row: Row) {
    setBusy(row.bookingId);
    const result = await undoAttendanceAction(row.bookingId, notify).catch(() => ({ ok: false as const, error: "Could not undo that. Try again." }));
    setBusy(null);
    if (!result.ok) return void toast.error(result.error);
    setMarked((m) => {
      const next = { ...m };
      delete next[row.bookingId];
      return next;
    });
    setToMark((n) => n + 1);
    router.refresh();
  }

  const now = Date.now();
  const today = dayKey(now);
  const due = (rows ?? []).filter((r) => !r.waiting && r.at <= now && !calledOut.has(r.bookingId));
  const later = (rows ?? []).filter((r) => !r.waiting && r.at > now && dayKey(r.at) === today && !calledOut.has(r.bookingId));
  const lateIds = [...new Set(later.map((r) => r.studentId))];

  // Each student still to come today gets the "running late" message, in the app and by email, with their own name on it.
  async function tellRunningLate() {
    setLateBusy(true);
    const results = await Promise.all(
      lateIds.map((id) => {
        const t = messageTemplates(later.find((r) => r.studentId === id)!.name.split(" ")[0]).find((x) => x.id === "late")!;
        return sendMessageAction([id], t.title, t.body, true, false).catch(() => ({ ok: false as const, error: "" }));
      }),
    );
    setLateBusy(false);
    setLateAsk(false);
    const failed = results.filter((r) => !r.ok).length;
    if (failed === results.length) return void toast.error("That didn't send. Try again in a moment.");
    setLateSent(true);
    if (failed > 0) toast.warning(`${failed} of ${results.length} messages did not send.`);
    else toast.success(results.length === 1 ? "Told them you are running late." : `Told ${results.length} students you are running late.`);
  }
  // Still waiting for a mark right now (a row marked in this window stays listed with its Undo).
  const left = due.filter((r) => !marked[r.bookingId]);
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  const line = (row: Row, canMark: boolean) => {
    const done = marked[row.bookingId];
    const working = busy === row.bookingId;
    return (
      <li key={row.bookingId} className="grid gap-2.5 rounded-xl bg-neu-base px-3.5 py-3">
        <span className="flex min-w-0 items-baseline justify-between gap-3">
          {/* On an admin screen the name opens the person's sheet (this window steps aside for it); elsewhere it is their page. */}
          <Link
            href={`/admin/users/${row.studentId}`}
            onClick={(e) => {
              setOpen(false);
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0 && openPersonSheet(row.studentId)) e.preventDefault();
            }}
            className="min-w-0 truncate text-body font-medium text-slate-50"
          >
            {row.name}
          </Link>
          <span className="shrink-0 text-small tabular-nums text-slate-400">{dayKey(row.at) === today ? clock(row.at) : `${dayLabel(row.at)}, ${clock(row.at)}`} ET</span>
        </span>
        {working ? (
          <MorphingSquare size={16} className="shrink-0" />
        ) : done ? (
          <span className="flex items-center gap-2">
            <span className="text-small font-medium text-slate-200">{done === "PRESENT" ? "Present" : "Absent"}</span>
            <button type="button" onClick={() => void undo(row)} aria-label={`Undo ${row.name}'s mark`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <Undo2 aria-hidden className="mr-1 h-3.5 w-3.5" />
              Undo
            </button>
          </span>
        ) : (
          <span className="grid grid-cols-3 gap-2">
            <button type="button" disabled={busy !== null || !canMark} onClick={() => void mark(row, "PRESENT")} aria-label={`Mark ${row.name} present`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              <Check aria-hidden className="mr-1 h-3.5 w-3.5" />
              Present
            </button>
            <button type="button" disabled={busy !== null || !canMark} onClick={() => void mark(row, "NO_SHOW")} aria-label={`Mark ${row.name} absent`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              <X aria-hidden className="mr-1 h-3.5 w-3.5" />
              Absent
            </button>
            <button type="button" disabled={busy !== null} onClick={() => startMove(row)} aria-label={`Move ${row.name}'s class to another day`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              <ArrowRightLeft aria-hidden className="mr-1 h-3.5 w-3.5" />
              Move
            </button>
          </span>
        )}
        {/* The rest of what happens around a class, without leaving: a call-out (the makeup is kept), a note, a message. */}
        {!working && !done && (
          <span className={calling === row.bookingId ? "flex flex-wrap items-center gap-1" : "grid grid-cols-3 gap-2"}>
            {calling === row.bookingId ? (
              <>
                <span className="text-small text-slate-300">Cancel it and keep their makeup?</span>
                <button type="button" onClick={() => setCalling(null)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  No
                </button>
                <button type="button" disabled={busy !== null} onClick={() => void callOut(row)} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Yes, called out
                </button>
              </>
            ) : (
              <>
                <button type="button" disabled={busy !== null} onClick={() => setCalling(row.bookingId)} className={buttonVariants({ variant: "ghost", size: "sm", className: "px-1" })}>
                  <X aria-hidden className="mr-1 h-3.5 w-3.5" />
                  Called out
                </button>
                <button type="button" onClick={() => startNote(row)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  <NotebookPen aria-hidden className="mr-1 h-3.5 w-3.5" />
                  Note
                </button>
                <Link href={personActionHref(row.studentId, "message")} onClick={() => setOpen(false)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  <MessageSquare aria-hidden className="mr-1 h-3.5 w-3.5" />
                  Message
                </Link>
              </>
            )}
          </span>
        )}
        {!canMark && !done && !working && <span className="text-caption text-slate-500">Not started yet. You can move it now and mark it once it starts.</span>}
      </li>
    );
  };

  const label = toMark > 0 ? `Attendance, ${toMark} ${toMark === 1 ? "class" : "classes"} to mark` : "Attendance";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        title="Attendance"
        className="tap press relative flex h-9 w-9 items-center justify-center rounded-full bg-neu-base text-slate-400 shadow-raised-low hover:text-slate-200 hover:shadow-raised-mid active:shadow-pressed-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden />
        {toMark > 0 && (
          <span aria-hidden className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-50 px-1 text-caption font-bold leading-none text-slate-950">
            {toMark > 9 ? "9+" : toMark}
          </span>
        )}
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Attendance"
        description={`${rows === null ? "" : `${count(left.length, "class", "classes")} to mark, ${count(later.length, "class", "classes")} later today. `}${notify ? "Students are told when you mark a class." : "Students are not told (Notify is off)."}`}
        footer={
          <Link href="/admin/today" onClick={() => setOpen(false)} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Open Today
          </Link>
        }
      >
        {failed ? (
          <p className="text-small text-slate-300">
            Could not load the classes.{" "}
            <button type="button" onClick={() => void load()} className="underline">
              Try again
            </button>
          </p>
        ) : rows === null ? (
          <div className="flex justify-center py-6">
            <MorphingSquare size={20} />
          </div>
        ) : due.length === 0 && later.length === 0 && makeups.length === 0 ? (
          <p className="text-body text-slate-300">Nothing to mark, and no more classes today.</p>
        ) : (
          <div className="grid gap-4">
            {due.length > 0 && (
              <section aria-label="To mark">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="text-small font-medium text-slate-400">To mark</p>
                  {left.length > 1 &&
                    (allAsk ? (
                      <span className="flex items-center gap-2">
                        <button type="button" onClick={() => setAllAsk(false)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                          Not yet
                        </button>
                        <button type="button" disabled={allBusy || busy !== null} onClick={() => void markAllPresent(left)} className={buttonVariants({ variant: "primary", size: "sm" })}>
                          Yes, all {left.length} came
                        </button>
                      </span>
                    ) : (
                      <button type="button" disabled={allBusy || busy !== null} onClick={() => setAllAsk(true)} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                        {allBusy ? <MorphingSquare size={14} className="mr-1.5 shrink-0" /> : <Check aria-hidden className="mr-1 h-3.5 w-3.5" />}
                        Mark all present
                      </button>
                    ))}
                </div>
                <ul className="grid gap-2">{due.map((r) => line(r, true))}</ul>
              </section>
            )}
            {makeups.length > 0 && (
              <section aria-label="Makeups to book" className="grid gap-3">
                {makeups.map((r) => (
                  <div key={r.bookingId} className="rounded-xl bg-neu-base px-3.5 py-3">
                    <MakeupOffer studentId={r.studentId} first={r.name.split(" ")[0]} notify={notify} />
                  </div>
                ))}
              </section>
            )}
            {nextUp && !calledOut.has(later.find((r) => r.studentId === nextUp.studentId)?.bookingId ?? "") && (
              <section aria-label="Next up" className="rounded-xl bg-neu-base p-3.5">
                <p className="text-small text-slate-400">
                  Next up, {new Date(nextUp.startsAt).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" })} ET
                </p>
                <p className="text-body font-semibold text-slate-50">
                  <PersonLink id={nextUp.studentId} className="hover:underline hover:underline-offset-4">
                    {nextUp.name}
                  </PersonLink>
                </p>
                <p className="mt-0.5 text-small text-slate-300">
                  {[
                    nextUp.firstClass ? "First class" : null,
                    nextUp.inPerson ? "In person" : null,
                    nextUp.scale,
                    nextUp.practicedDaysLast7 === null ? null : `practiced ${nextUp.practicedDaysLast7} of 7 days`,
                    nextUp.credits,
                    nextUp.discordConnected || nextUp.inPerson ? null : "Discord not linked",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {nextUp.note && <p className="mt-1.5 whitespace-pre-line text-small text-slate-400">Last note: {nextUp.note}</p>}
                <Link href={`${assignmentInbox}&student=${encodeURIComponent(nextUp.studentId)}&new=1`} onClick={() => setOpen(false)} className="tap mt-1.5 inline-flex items-center text-small font-medium text-slate-300 underline-offset-4 hover:text-slate-50 hover:underline">
                  Assign an exercise
                </Link>
              </section>
            )}
            {later.length > 0 && (
              <section aria-label="Later today">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-small font-medium text-slate-400">Later today</p>
                  {/* One tap tells everyone still to come; the second tap sends, because it goes to several people. */}
                  {lateSent ? (
                    <span className="text-small text-slate-400">Told them you are running late.</span>
                  ) : lateAsk ? (
                    <span className="flex items-center gap-2">
                      <button type="button" onClick={() => setLateAsk(false)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                        No
                      </button>
                      <button type="button" disabled={lateBusy} onClick={() => void tellRunningLate()} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                        {lateBusy && <MorphingSquare size={12} className="mr-1.5 shrink-0" />}
                        Yes, tell {lateIds.length === 1 ? later[0].name.split(" ")[0] : `all ${lateIds.length}`}
                      </button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setLateAsk(true)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      I am running late
                    </button>
                  )}
                </div>
                <ul className="grid gap-2">{later.map((r) => line(r, false))}</ul>
              </section>
            )}
          </div>
        )}
      </Dialog>
      <Dialog
        open={noting !== null}
        onOpenChange={(next) => {
          if (next) return;
          setNoting(null);
          setOpen(true);
        }}
        title={noting ? `Notes on ${noting.name}` : "Notes"}
        description="Saved to their account. Hide one to keep it from the student."
      >
        {noting && <StudentNotesEditor studentId={noting.studentId} />}
      </Dialog>
      {moving && (
        <RescheduleDialog
          row={{ bookingId: moving.bookingId, studentId: moving.studentId, name: moving.name, scheduledAt: new Date(moving.at).toISOString(), active: true }}
          open
          onClose={endMove}
          notify={notify}
          onDone={() => {
            endMove();
            router.refresh();
          }}
        />
      )}
    </>
  );
}

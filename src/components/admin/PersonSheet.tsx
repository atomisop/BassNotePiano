"use client";

import { SongsEditor } from "@/components/admin/SongsEditor";
import { FavoriteStar } from "@/components/admin/RecentPeople";
import { useCallback, useEffect, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, CalendarPlus, Coins, CreditCard, Music2, NotebookPen, Wrench, X } from "@/components/ui/appIcons";
import { buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/Dialog";
import { Fact, Facts } from "@/components/ui/CardKit";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { StatusDot } from "@/components/ui/StatusDot";
import { toast } from "@/components/ui/Toaster";
import { QuickMessageButton } from "@/components/admin/QuickMessageButton";
import { OverdueBillLine } from "@/components/admin/OverdueBillLine";
import { StudentNotesEditor } from "@/components/admin/StudentNotesEditor";
import { RescheduleDialog } from "@/components/admin/ClassRowActions";
import { AdminWeeklyTimeButton } from "@/components/admin/AdminWeeklyTimeButton";
import { AdminPausePlanButton } from "@/components/admin/AdminPausePlanButton";
import { useNotifyStudent } from "@/components/admin/NotifyToggle";
import { MakeupOffer } from "@/components/admin/MakeupOffer";
import { personPeekAction, type PersonPeek } from "@/app/(dashboard)/admin/person-peek-actions";
import { adminCancelBookingAction } from "@/app/(dashboard)/admin/schedule/actions";
import { giveMakeupClassAction } from "@/app/(dashboard)/admin/payments/credit-actions";
import { personActionHref } from "@/lib/commandRecents";
import { isManagedChildEmail, shownEmail } from "@/lib/planOfferRules";

/**
 * The sheet behind every student's name in the admin (2026-12-30, the owner: "most things accessible right where the screen is").
 * A name anywhere (Today, attendance, Follow up, payments, plans, requests) opens it instead of leaving for the person's page: the
 * facts a teacher checks, their next class with Move and Called out, a note, a message, one makeup credit, and the bigger jobs one
 * tap away with the job already open. Cmd or Ctrl click still opens the full page in a new tab, because the name stays a real link.
 */

const EVENT = "bnp:person-sheet";

/** How many sheets are mounted: outside the admin (the owner's student view) there is none, and a name is just a link. */
let hosts = 0;

export function openPersonSheet(userId: string): boolean {
  if (hosts === 0) return false;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: userId }));
  return true;
}

/** A person's name: a link to their page that opens the sheet on a plain tap. */
export function PersonLink({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const open = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (openPersonSheet(id)) e.preventDefault();
  };
  return (
    <Link href={`/admin/users/${id}`} prefetch={false} onClick={open} className={className}>
      {children}
    </Link>
  );
}

const etWhen = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET";

/** "42 classes taken since Mar 2026 · 1 no-show · called out twice in 60 days", leaving out what is zero. */
export function historyLine(h: PersonPeek["history"]): string {
  if (h.taken === 0 && h.noShows === 0 && h.calledOut60 === 0) return "No classes taken yet";
  return [
    `${h.taken} ${h.taken === 1 ? "class" : "classes"} taken${h.since ? ` since ${h.since}` : ""}`,
    // Worth saying only when there has been a miss to count from, and the run is a real one.
    h.noShows > 0 && h.inARow >= 3 ? `${h.inARow} in a row` : null,
    h.noShows > 0 ? `${h.noShows} ${h.noShows === 1 ? "no-show" : "no-shows"}` : null,
    h.calledOut60 > 0 ? `called out ${h.calledOut60 === 1 ? "once" : `${h.calledOut60} times`} in 60 days` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Mounted once in the admin layout; every PersonLink opens this one sheet. */
export function PersonSheetHost() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [data, setData] = useState<PersonPeek | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"main" | "note" | "songs">("main");
  const [moving, setMoving] = useState(false);
  const [asking, setAsking] = useState<"callout" | "credit" | null>(null);
  const [busy, setBusy] = useState(false);
  // Set once this person called out from the sheet: the next open times are offered for the makeup.
  const [offerMakeup, setOfferMakeup] = useState(false);
  const [notify] = useNotifyStudent("student-changes");

  const load = useCallback((id: string) => {
    setFailed(false);
    personPeekAction(id)
      .then((d) => (d ? setData(d) : setFailed(true)))
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id !== "string" || !id) return;
      setData(null);
      setView("main");
      setAsking(null);
      setOfferMakeup(false);
      setUserId(id);
      load(id);
    };
    hosts++;
    window.addEventListener(EVENT, onOpen);
    return () => {
      hosts--;
      window.removeEventListener(EVENT, onOpen);
    };
  }, [load]);

  const close = () => setUserId(null);
  const first = (data?.name ?? data?.email ?? "").split(" ")[0] || "them";
  const job = buttonVariants({ variant: "secondary", size: "sm", className: "justify-start" });

  async function callOut() {
    if (!data?.nextClass) return;
    setAsking(null);
    setBusy(true);
    const result = await adminCancelBookingAction(data.nextClass.bookingId, undefined, notify, true).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment." }));
    setBusy(false);
    if (!result.ok) return void toast.error(result.error);
    toast.success(`${first} called out. Their makeup is kept.`);
    setOfferMakeup(true);
    load(data.id);
    router.refresh();
  }

  async function addCredit() {
    if (!data) return;
    setAsking(null);
    setBusy(true);
    const result = await giveMakeupClassAction(data.id, notify).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment." }));
    setBusy(false);
    if (!result.ok) return void toast.error(result.error ?? "Could not add the credit.");
    toast.success(`1 credit added for ${first}.`);
    load(data.id);
    router.refresh();
  }

  return (
    <>
      <Dialog
        open={userId !== null && !moving}
        onOpenChange={(next) => !next && close()}
        title={view === "note" ? `Notes on ${data?.name ?? "them"}` : view === "songs" ? `Songs ${first} has learned` : data ? (data.name ?? data.email) : "Loading…"}
        description={view === "note" ? "Saved to their account. Hide one to keep it from the student." : view === "songs" ? "They see this list on their progress report." : data?.name && !isManagedChildEmail(data.email) ? shownEmail(data.email) : undefined}
        footer={
          view !== "main" ? (
            <button type="button" onClick={() => setView("main")} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Back
            </button>
          ) : data ? (
            <Link href={`/admin/users/${data.id}`} onClick={close} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Open full page
            </Link>
          ) : undefined
        }
      >
        {failed ? (
          <p className="text-small text-slate-300">
            Could not load this person.{" "}
            <button type="button" onClick={() => userId && load(userId)} className="underline">
              Try again
            </button>
          </p>
        ) : !data ? (
          <div className="flex justify-center py-6">
            <MorphingSquare size={20} />
          </div>
        ) : view === "note" ? (
          <StudentNotesEditor studentId={data.id} />
        ) : view === "songs" ? (
          <SongsEditor studentId={data.id} />
        ) : (
          <div className="grid gap-4">
            {data.banned && <StatusDot tone="danger">Banned</StatusDot>}
            <div className="-mb-2 -mt-1 flex items-center justify-between gap-2">
              <p className="text-small text-slate-400">{historyLine(data.history)}</p>
              <FavoriteStar id={data.id} name={data.name ?? data.email} />
            </div>
            {data.family.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Family">
                <span className="text-small text-slate-500">Family</span>
                {data.family.map((f) => (
                  <button key={f.id} type="button" onClick={() => openPersonSheet(f.id)} className="tap inline-flex items-center rounded-full bg-slate-50/8 px-3 py-1 text-small text-slate-100 hover:bg-slate-50/12">
                    {f.name}
                    <span className="ml-1.5 text-slate-400">{f.relation}</span>
                  </button>
                ))}
              </div>
            )}
            <Facts columns={2}>
              {data.facts.slice(0, 6).map((f) => (
                <Fact key={f.label} label={f.label} value={f.value} tone={f.label === "Bill" && data.overdue ? "danger" : f.warn ? "warning" : "default"} />
              ))}
            </Facts>
            {data.overdue && <OverdueBillLine bill={data.overdue} userId={data.id} name={first} canMarkPaid={data.canMarkPaid} showLabel={false} onChanged={() => load(data.id)} />}

            {offerMakeup && (
              <div className="rounded-xl bg-neu-base p-3.5">
                <MakeupOffer studentId={data.id} first={first} notify={notify} onBooked={() => load(data.id)} />
              </div>
            )}
            {data.nextClass && (
              <div className="rounded-xl bg-neu-base p-3.5">
                <p className="text-small text-slate-400">Next class</p>
                <p className="text-body font-medium text-slate-50">{etWhen(data.nextClass.scheduledAt)}</p>
                {asking === "callout" ? (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <span className="text-small text-slate-300">Cancel it and keep their makeup?</span>
                    <button type="button" onClick={() => setAsking(null)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      No
                    </button>
                    <button type="button" disabled={busy} onClick={() => void callOut()} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                      Yes, called out
                    </button>
                  </div>
                ) : (
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button type="button" disabled={busy} onClick={() => setMoving(true)} className={job}>
                      <ArrowRightLeft aria-hidden className="h-4 w-4" />
                      Move it
                    </button>
                    <button type="button" disabled={busy} onClick={() => setAsking("callout")} className={job}>
                      <X aria-hidden className="h-4 w-4" />
                      Called out
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* The plan's own tools, where they are needed: move the weekly time (a new time can be made there), pause or resume. */}
            {data.plan && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-neu-base p-3.5" role="group" aria-label="Their plan">
                <span className="mr-auto text-small text-slate-400">{data.plan.paused ? "Plan paused" : "Their plan"}</span>
                {!data.plan.paused && <AdminWeeklyTimeButton planId={data.plan.id} compact />}
                <AdminPausePlanButton planId={data.plan.id} state={{ paused: data.plan.paused, until: data.plan.until }} compact />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2" role="group" aria-label={`Jobs for ${first}`}>
              {data.canEnroll && (
                <Link href={`/admin/payment-plans?section=enroll&student=${data.id}`} onClick={close} className={buttonVariants({ variant: "primary", size: "sm", className: "col-span-2 justify-start" })}>
                  <CalendarPlus aria-hidden className="h-4 w-4" />
                  {data.plan ? "Activate their plan" : "Enroll them"}
                </Link>
              )}
              <Link href={personActionHref(data.id, "book")} onClick={close} className={job}>
                <CalendarPlus aria-hidden className="h-4 w-4" />
                Book a class
              </Link>
              <button type="button" onClick={() => setView("note")} className={job}>
                <NotebookPen aria-hidden className="h-4 w-4" />
                Note
              </button>
              {data.canMarkPaid &&
                (asking === "credit" ? (
                  <button type="button" disabled={busy} onClick={() => void addCredit()} className={buttonVariants({ variant: "primary", size: "sm", className: "justify-start" })}>
                    <Coins aria-hidden className="h-4 w-4" />
                    Yes, add 1 credit
                  </button>
                ) : (
                  <button type="button" disabled={busy} onClick={() => setAsking("credit")} className={job}>
                    <Coins aria-hidden className="h-4 w-4" />
                    Add 1 credit
                  </button>
                ))}
              <Link href={personActionHref(data.id, "credits")} onClick={close} className={job}>
                <Coins aria-hidden className="h-4 w-4" />
                More credits
              </Link>
              <Link href={personActionHref(data.id, "plan")} onClick={close} className={job}>
                <Wrench aria-hidden className="h-4 w-4" />
                Plan
              </Link>
              <Link href={personActionHref(data.id, "payments")} onClick={close} className={job}>
                <CreditCard aria-hidden className="h-4 w-4" />
                Payments
              </Link>
              <button type="button" onClick={() => setView("songs")} className={job}>
                <Music2 aria-hidden className="h-4 w-4" />
                Songs
              </button>
              <Link href={`/progress?user=${data.id}`} onClick={close} className={job}>
                <NotebookPen aria-hidden className="h-4 w-4" />
                Progress report
              </Link>
              <Link href={`/billing/statement?user=${data.id}`} onClick={close} className={job}>
                <CreditCard aria-hidden className="h-4 w-4" />
                Year statement
              </Link>
            </div>
            <QuickMessageButton userId={data.id} name={data.name ?? data.email} />
            <p className="text-caption text-slate-500">{notify ? `${first} is told about changes made here.` : `${first} is not told about changes made here (Notify is off).`}</p>
          </div>
        )}
      </Dialog>
      {data?.nextClass && moving && (
        <RescheduleDialog
          row={{ bookingId: data.nextClass.bookingId, studentId: data.id, name: data.name ?? data.email, scheduledAt: data.nextClass.scheduledAt, active: true }}
          open
          onClose={() => setMoving(false)}
          notify={notify}
          onDone={() => {
            setMoving(false);
            load(data.id);
            router.refresh();
          }}
        />
      )}
    </>
  );
}

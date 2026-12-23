"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, MoveRight, X } from "@/components/ui/appIcons";
import { Dialog } from "@/components/ui/Dialog";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/Toaster";
import { formatEtShort as formatDateTime, labelForDay } from "@/lib/classScheduleLabels";
import { creditsLabelFromStored } from "@/lib/classCreditPricing";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { BookingCalendar, dayKey } from "@/app/(dashboard)/lessons/BookingCalendar"; // Eastern, like the band and the weekly time: the same words on the server and in the browser
import type { ChildClass } from "@/lib/parentChildren";
import { childOpenSlotsAction, parentBookClassAction, parentCancelClassAction, parentMoveClassAction, type OpenClassSlot } from "@/app/(dashboard)/parent/actions";

/** A child's classes: what is coming (move or cancel each), what has passed, and booking another with their credits. */
export function ChildClasses({
  childId,
  upcoming,
  recent,
  creditsLabel,
  openMoveFor,
}: {
  childId: string;
  upcoming: ChildClass[];
  recent: ChildClass[];
  creditsLabel: string;
  /** A class to open the move picker for straight away (the child asked to move or skip it: /parent/<child>?move=<class>). */
  openMoveFor?: string | null;
}) {
  const router = useRouter();
  // null: closed. "book": a new class. A class id: moving that class.
  const [picking, setPicking] = useState<"book" | string | null>(null);
  const [slots, setSlots] = useState<OpenClassSlot[] | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState<string | null>(null);

  // Opened from the child's "move or skip this" notice: that class's picker opens at once, with Skip right there too.
  const handled = useRef(false);
  useEffect(() => {
    if (!openMoveFor || handled.current) return;
    handled.current = true;
    // The link has done its job: a reload should not open the picker again.
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (upcoming.some((c) => c.id === openMoveFor)) {
      setAsked(openMoveFor);
      void openPicker(openMoveFor);
    } else {
      toast.info("That class is no longer coming up.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the class the link named
  }, [openMoveFor]);

  async function openPicker(target: "book" | string) {
    setPicking(target);
    setSlots(null);
    setError(null);
    setDay(null);
    // The server leaves out every time the rules would refuse for this child (U8), so what is offered can be picked.
    const result = await childOpenSlotsAction(childId, target === "book" ? null : target).catch(() => ({ ok: false as const, error: "Could not load the times." }));
    if (!result.ok) {
      toast.warning(result.error);
      return setPicking(null);
    }
    setSlots(result.slots);
    // Open on the first day with a time, so times are on screen at once (the same as the student's calendar).
    setDay(result.slots[0] ? dayKey(result.slots[0].occurrenceDateMs) : null);
  }

  async function choose(slot: OpenClassSlot) {
    if (!picking) return;
    const key = `${slot.scheduleId}:${slot.occurrenceDateMs}:${slot.chunkIndex}`;
    setBusy(key);
    setError(null);
    const result = await (picking === "book"
      ? parentBookClassAction(childId, slot.scheduleId, slot.occurrenceDateMs, slot.chunkIndex)
      : parentMoveClassAction(childId, picking, slot.scheduleId, slot.occurrenceDateMs, slot.chunkIndex)
    ).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment, and if it keeps happening, message us." }));
    setBusy(null);
    // Shown inside the sheet, beside the times, so the parent can pick another one at once.
    if (!result.ok) return setError(result.error);
    toast.success(picking === "book" ? `Booked ${formatDateTime(slot.scheduledAt)}` : `Moved to ${formatDateTime(slot.scheduledAt)}`);
    setPicking(null);
    router.refresh();
  }

  // Skipping a class: one tap, then a few seconds to Undo, then one line with what came back. The same word and the same place
  // (a More menu) as the child's own Lessons screen (U36).
  async function skip(c: ChildClass) {
    setPicking(null);
    setBusy(c.id);
    const dayText = formatDateTime(c.scheduledAt).replace(/, \d+:\d+ [AP]M ET$/, "");
    const hold = await toast.held(`Skipping ${dayText}`, () => parentCancelClassAction(childId, c.id).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment, and if it keeps happening, message us." })), { mail: true });
    setBusy(null);
    if (hold.undone) return;
    const result = hold.value;
    if (!result.ok) return void toast.warning(result.error);
    toast.success(`Skipped ${dayText}. ${creditsLabelFromStored(c.creditsSpent)} back.`);
    router.refresh();
  }

  const dayTimes = (slots ?? []).filter((slot) => dayKey(slot.occurrenceDateMs) === day);
  const askedClass = picking && picking !== "book" && picking === asked ? upcoming.find((c) => c.id === picking) ?? null : null;

  return (
    <section className="mt-6" aria-label="Classes">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-small text-slate-500">
          <span className="font-medium tabular-nums text-slate-100">{creditsLabel}</span>
        </p>
        <button type="button" onClick={() => void openPicker("book")} className={buttonVariants({ variant: "primary", size: "sm" })}>
          <CalendarPlus aria-hidden className="mr-1.5 h-4 w-4" />
          Book a class
        </button>
      </div>

      {upcoming.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-neu-base p-5 text-small text-slate-500 shadow-raised-low">No classes coming up.</p>
      ) : (
        // Rows, not boxes: the day and time to read, and every change behind one quiet More menu, as on the child's own screen.
        <ul className="mt-3 divide-y divide-slate-50/8 rounded-card bg-neu-base px-4 shadow-raised-low md:px-5" aria-label="Upcoming classes">
          {upcoming.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-body font-semibold tabular-nums text-slate-50">{formatDateTime(c.scheduledAt)}</p>
                {labelForDay(c.label, c.scheduledAt) && <p className="truncate text-small text-slate-500">{c.label}</p>}
              </div>
              <div className="-mr-2 shrink-0">
                {busy === c.id ? (
                  <MorphingSquare size={14} className="mr-3" />
                ) : (
                  <ActionMenu label="More" align="right">
                    <button type="button" onClick={() => void openPicker(c.id)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      <MoveRight aria-hidden className="mr-1.5 h-3.5 w-3.5" />
                      Move this class
                    </button>
                    <button type="button" onClick={() => void skip(c)} className={buttonVariants({ variant: "ghost", size: "sm", className: "text-red-300 hover:text-red-200" })}>
                      <X aria-hidden className="mr-1.5 h-3.5 w-3.5" />
                      Skip this class
                    </button>
                  </ActionMenu>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {recent.length > 0 && (
        <div className="mt-6">
          <h2 className="px-1 text-small font-semibold uppercase tracking-caps text-slate-400">Recent classes</h2>
          <ul className="mt-2 divide-y divide-slate-50/8 px-1" aria-label="Recent classes">
            {recent.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-small">
                <span className="tabular-nums text-slate-300">{formatDateTime(c.scheduledAt)}</span>
                {/* Attended is the healthy state, so it stays a quiet word; a missed class carries the colour. */}
                <span className={c.attended === false ? "font-medium text-yellow-300" : "text-slate-500"}>{c.attended === true ? "Attended" : c.attended === false ? "Missed" : "Not marked"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Dialog
        open={picking !== null}
        onOpenChange={(open) => {
          if (busy !== null || open) return;
          setPicking(null);
        }}
        title={picking === "book" ? "Book a class for them" : "Move the class to"}
      >
        {askedClass && (
          // Arrived from the child's "move or skip this": both answers are here, so nothing else has to be found.
          <div className="mb-4 flex flex-col gap-3 rounded-control bg-signal/10 p-3 text-small text-slate-200 sm:flex-row sm:items-center sm:justify-between">
            <p>They asked to move or skip this class. Pick a new time below, or skip it.</p>
            <button type="button" disabled={busy !== null} onClick={() => void skip(askedClass)} className={buttonVariants({ variant: "secondary", size: "sm", className: "shrink-0" })}>
              <X aria-hidden className="h-3.5 w-3.5" />
              Skip this class
            </button>
          </div>
        )}
        {slots === null ? (
          <div className="flex justify-center py-6">
            <MorphingSquare size={20} />
          </div>
        ) : slots.length === 0 ? (
          <p className="text-small text-slate-400">No open class times they can take right now.</p>
        ) : (
          // The same calendar the child books with (U8): a day, then that day's times, never one long list.
          <div className="space-y-4">
            <BookingCalendar occurrences={slots.map((slot) => ({ occurrenceDateMs: slot.occurrenceDateMs, isBooked: false }))} selectedDateKey={day} onSelectDate={setDay} />
            {day && (
              <div>
                <p className="mb-2 text-small font-semibold text-slate-50">
                  {new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}
                </p>
                {dayTimes.length === 0 ? (
                  <p className="text-small text-slate-500">No times that day.</p>
                ) : (
                  <ul className="grid grid-cols-2 gap-2">
                    {dayTimes.map((slot) => {
                      const key = `${slot.scheduleId}:${slot.occurrenceDateMs}:${slot.chunkIndex}`;
                      return (
                        <li key={key}>
                          <button type="button" disabled={busy !== null} onClick={() => void choose(slot)} className="tap flex w-full items-center justify-between gap-2 rounded-control bg-neu-base px-4 py-2.5 text-left text-small font-semibold tabular-nums text-slate-100 shadow-raised-low transition hover:text-slate-50 active:shadow-pressed-low disabled:opacity-60">
                            <span>{timeOf(slot.scheduledAt)}</span>
                            {busy === key && <MorphingSquare size={12} />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
            {error && (
              <p role="alert" className="text-small text-red-400">
                {error}
              </p>
            )}
          </div>
        )}
      </Dialog>
    </section>
  );
}

/** "5:00 PM ET": a class's start in the studio's Eastern time, with the zone once. */
function timeOf(iso: string): string {
  return `${new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET`;
}

"use client";

import { creditsLabelFromStored } from "@/lib/classCreditPricing";
import { Avatar } from "@/components/ui/Avatar";
import { formatEtShort, formatEtEndTime } from "@/lib/classScheduleLabels";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { BookingAttendance } from "@/components/admin/BookingAttendance";
import { ClassMoveCancelButtons } from "@/components/admin/ClassRowActions";
import { AdminEmptyState as EmptyState } from "@/components/admin/AdminEmptyState";
import { ClipboardCheck } from "@/components/ui/appIcons";
import { NotifyPlaceToggle, useNotifyStudent } from "@/components/admin/NotifyToggle";
import { Meta } from "@/components/ui/CardKit";

interface RosterFocus {
  scaleOrder: number | null;
  scaleLabel: string;
  action: string;
}

interface RosterEntry {
  bookingId: string;
  studentId: string;
  studentName: string | null;
  studentEmail: string;
  studentImage: string | null;
  status: "SCHEDULED" | "CANCELED" | "COMPLETED";
  attendance: "PRESENT" | "NO_SHOW" | null;
  /** Credits this booking costs once attendance is taken. */
  creditsSpent: number;
  /** Taught in person: no Discord call is made for it. */
  inPerson: boolean;
  /** Shared across every row from the same family booking, null for a solo booking. */
  familyBookingGroupId: string | null;
  focus: RosterFocus;
  practicedDaysLast7: number | null;
}

interface OccurrenceGroup {
  scheduleId: string;
  label: string | null;
  dayOfWeek: number;
  occurrenceDateMs: number;
  scheduledAt: string;
  roster: RosterEntry[];
}

export interface AdminAttendanceRosterProps {
  occurrences: OccurrenceGroup[];
  onMarkAttendance: (bookingId: string, attendance: "PRESENT" | "NO_SHOW", notify?: boolean) => Promise<void>;
  onUndoAttendance: (bookingId: string, notify?: boolean) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** The Online / In person switch: in person means no Discord call for that class. */
  onSetInPerson?: (bookingId: string, inPerson: boolean, notify?: boolean) => Promise<{ ok: true } | { ok: false; error: string }>;
}

type Bucket = "needs" | "upcoming" | "done";

function bucketOf(occ: OccurrenceGroup): Bucket {
  const active = occ.roster.filter((r) => r.status !== "CANCELED");
  const happened = new Date(occ.scheduledAt).getTime() <= Date.now();
  if (happened && active.some((r) => r.status === "SCHEDULED" && !r.attendance)) return "needs";
  return happened ? "done" : "upcoming";
}

const SECTIONS: { id: Bucket; title: string; hint: string }[] = [
  { id: "needs", title: "Needs a call", hint: "Classes that already happened and still need Present or No-show. Oldest first." },
  { id: "upcoming", title: "Coming up", hint: "Soonest first." },
  { id: "done", title: "Done", hint: "Already marked. Newest first." },
];

/** One class's students as rows of the group's list: the time leads each row, so a one-student class is one row, not a box (audit A9). */
function ClassRows({ occ, onMarkAttendance, onUndoAttendance, onSetInPerson }: { occ: OccurrenceGroup } & Omit<AdminAttendanceRosterProps, "occurrences">) {
  // Follows the "Notify students" switch at the top of the roster.
  const [notify] = useNotifyStudent("attendance");
  const active = occ.roster.filter((r) => r.status !== "CANCELED");
  const isFamily = active.length > 0 && active[0]!.familyBookingGroupId !== null;
  return (
    <>
      {active.map((entry) => {
        const name = entry.studentName ?? "Student";
        return (
          <li key={entry.bookingId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-slate-50/8 px-4 py-3 first:border-t-0">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar image={entry.studentImage} label={name} size="sm" className="h-8 w-8" />
              <div className="min-w-0">
                <p className="truncate text-body font-semibold text-slate-50">{name}</p>
                <Meta
                  className="truncate"
                  items={[
                    <span key="when" className="tabular-nums text-slate-300">{formatEtShort(occ.scheduledAt)}</span>,
                    occ.label,
                    isFamily ? `Family · ${active.length}` : null,
                    entry.focus.scaleLabel || null,
                    // The real daily practice, or nothing: the curriculum's next step read "Put in the practice" on every row (T11).
                    entry.practicedDaysLast7 !== null ? `Practiced ${entry.practicedDaysLast7}/7 days` : null,
                  ]}
                />
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <BookingAttendance
                bookingId={entry.bookingId}
                status={entry.status}
                attendance={entry.attendance}
                scheduledAt={occ.scheduledAt}
                creditsSpent={entry.creditsSpent}
                inPerson={entry.inPerson}
                onMark={(id, a) => onMarkAttendance(id, a, notify)}
                onUndo={(id) => onUndoAttendance(id, notify)}
                onSetInPerson={onSetInPerson ? (id, v) => onSetInPerson(id, v, notify) : undefined}
              />
              <ClassMoveCancelButtons
                folded
                notifyPlace="attendance"
                row={{ bookingId: entry.bookingId, studentId: entry.studentId, name, scheduledAt: occ.scheduledAt, active: entry.status === "SCHEDULED" }}
              />
            </div>
          </li>
        );
      })}
    </>
  );
}

/** A group's classes as one list, a few at a time. */
function GroupList({ items, initial, ...props }: { items: OccurrenceGroup[]; initial: number } & Omit<AdminAttendanceRosterProps, "occurrences">) {
  const [limit, setLimit] = useState(initial);
  return (
    <>
      <ul className="overflow-hidden rounded-card bg-neu-base shadow-raised-low">
        {items.slice(0, limit).map((occ) => (
          <ClassRows key={`${occ.scheduleId}:${occ.occurrenceDateMs}`} occ={occ} {...props} />
        ))}
      </ul>
      {items.length > limit && (
        <div className="mt-2 flex justify-center">
          <button type="button" onClick={() => setLimit((n) => n + 10)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Show {Math.min(10, items.length - limit)} more ({items.length - limit} left)
          </button>
        </div>
      )}
    </>
  );
}

export function AdminAttendanceRoster({ occurrences, onMarkAttendance, onUndoAttendance, onSetInPerson }: AdminAttendanceRosterProps) {
  if (occurrences.length === 0) {
    return <EmptyState icon={<ClipboardCheck />} title="No classes to mark" description="Classes from the last 60 days show up here for attendance." />;
  }
  const buckets: Record<Bucket, OccurrenceGroup[]> = { needs: [], upcoming: [], done: [] };
  // A class whose every booking was canceled has no row to show, so it is not counted either.
  for (const occ of occurrences) if (occ.roster.some((r) => r.status !== "CANCELED")) buckets[bucketOf(occ)].push(occ);
  const time = (o: OccurrenceGroup) => new Date(o.scheduledAt).getTime();
  buckets.needs.sort((a, b) => time(a) - time(b));
  buckets.upcoming.sort((a, b) => time(a) - time(b));
  buckets.done.sort((a, b) => time(b) - time(a));

  return (
    <div className="space-y-6">
      <NotifyPlaceToggle place="attendance" label="Notify students when I mark or change a class" />
      {SECTIONS.filter((s) => buckets[s.id].length > 0).map((s) => (
        <section key={s.id}>
          {/* A quiet group title with its count; the classes that still need a call get the one warm count. */}
          <h2 className="mb-2 flex items-center gap-1.5 px-1 text-caption font-medium uppercase tracking-caps text-slate-500">
            {s.title}
            <span
              className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-caption font-semibold normal-case tabular-nums ${s.id === "needs" ? "bg-yellow-300/15 text-yellow-300" : "bg-slate-50/8 text-slate-300"}`}
            >
              {buckets[s.id].length}
            </span>
          </h2>
          <GroupList items={buckets[s.id]} initial={s.id === "done" ? 4 : 8} onMarkAttendance={onMarkAttendance} onUndoAttendance={onUndoAttendance} onSetInPerson={onSetInPerson} />
        </section>
      ))}
    </div>
  );
}

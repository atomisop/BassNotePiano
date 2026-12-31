// A student's month on one page (2026-12-31): classes, practice, scales, songs and the teacher's notes. The rules with no
// database in them live here and are tested (tests/progressReport.test.ts); the rows come from progressReportData.ts.

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface ReportMonth {
  /** "2026-12" */
  key: string;
  /** "December 2026" */
  label: string;
  /** The month before, and the one after unless that is in the future. */
  prev: string;
  next: string | null;
  days: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const shift = (y: number, m: number, by: number) => {
  const i = y * 12 + (m - 1) + by;
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
};

/** The month asked for ("2026-11"), or the current Eastern month when the value is missing, malformed, too old or in the future. */
export function reportMonth(raw: string | undefined, todayKey: string): ReportMonth {
  const current = todayKey.slice(0, 7);
  const ok = typeof raw === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) && raw <= current && raw >= "2020-01";
  const key = ok ? raw : current;
  const [y, m] = key.split("-").map(Number);
  const next = shift(y, m, 1);
  return { key, label: `${MONTHS[m - 1]} ${y}`, prev: shift(y, m, -1), next: next <= current ? next : null, days: new Date(Date.UTC(y, m, 0)).getUTCDate() };
}

export type ClassOutcome = "Came" | "Absent" | "Called out" | "Coming up" | "Not marked yet";

/**
 * What a class row says on the report, or null for one that does not belong on it: a class the studio canceled or a pause
 * removed is nobody's attendance.
 */
export function classOutcome(c: { status: string; attendance: string | null; canceledReason: string | null; scheduledAt: Date }, now: Date, calledOutReason: string): ClassOutcome | null {
  if (c.status === "CANCELED") return c.canceledReason?.startsWith(calledOutReason) ? "Called out" : null;
  if (c.attendance === "PRESENT") return "Came";
  if (c.attendance === "NO_SHOW") return "Absent";
  return c.scheduledAt.getTime() > now.getTime() ? "Coming up" : "Not marked yet";
}

/** "Came to 3 of 4 classes. Practiced on 12 of 31 days." Parts with nothing to say are left out. */
export function reportSummary(input: { came: number; absent: number; calledOut: number; practiceDays: number; daysSoFar: number }): string {
  const held = input.came + input.absent + input.calledOut;
  const parts: string[] = [];
  if (held > 0) parts.push(`Came to ${input.came} of ${held} ${held === 1 ? "class" : "classes"}.`);
  if (input.daysSoFar > 0) parts.push(input.practiceDays > 0 ? `Practiced on ${input.practiceDays} of ${input.daysSoFar} days.` : "No full practice day yet.");
  return parts.join(" ");
}

/** A song title as it is kept: one line, no control characters, at most 120 characters. Empty when nothing is left. */
export function cleanSongTitle(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return String(raw ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

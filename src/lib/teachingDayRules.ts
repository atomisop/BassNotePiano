// Pure date rules for the Today screen (/admin/schedule?view=TODAY&day=YYYY-MM-DD). No database, so they are tested on their own.
// Every day here is an Eastern calendar day written as "YYYY-MM-DD", the same key `etDayKey` makes.

const KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The Eastern calendar day of an instant, as "YYYY-MM-DD". */
export function easternDay(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** The `?day=` from the address when it is a real date, else today. A typo never breaks the page. */
export function parseDayParam(param: string | string[] | undefined, today: string): string {
  const raw = Array.isArray(param) ? param[0] : param;
  const m = raw ? KEY.exec(raw.trim()) : null;
  if (!m) return today;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  // Rejects 2026-02-31 and the like, which Date would quietly roll into March.
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return today;
  if (y < 2000 || y > 2100) return today;
  return raw!.trim();
}

/** The day `delta` days before or after `key`. */
export function shiftDay(key: string, delta: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/**
 * The instant an Eastern day starts. Midnight Eastern is 04:00 UTC in summer time and 05:00 UTC in winter; the clocks change at 2am,
 * so midnight always has the offset of the day before the change and one check is enough.
 */
export function easternDayStart(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  const summer = new Date(Date.UTC(y, m - 1, d, 4));
  return easternDay(summer) === key ? summer : new Date(Date.UTC(y, m - 1, d, 5));
}

/** A window of instants that surely holds the whole Eastern day (rows are then kept by their own Eastern day). */
export function easternDayWindow(key: string): { from: Date; to: Date } {
  const start = easternDayStart(key);
  return { from: start, to: new Date(start.getTime() + 26 * 3_600_000) };
}

/** "Today", "Tomorrow", "Yesterday", else the weekday: the word above a day's classes. */
export function dayWord(key: string, today: string): string {
  if (key === today) return "Today";
  if (key === shiftDay(today, 1)) return "Tomorrow";
  if (key === shiftDay(today, -1)) return "Yesterday";
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });
}

/** "Wednesday, March 12" for the day line under the arrows. */
export function dayLong(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
}

/** The line between the arrows: "Today, March 12", or "Wednesday, March 12" for a day that is not next to today. */
export function dayTitle(key: string, today: string): string {
  const [weekday, date] = dayLong(key).split(", ");
  const word = dayWord(key, today);
  return `${word === weekday ? weekday : word}, ${date}`;
}

/** The Today screen's address for a day: /admin/schedule?view=TODAY for today itself, so the everyday link stays short. */
export function todayHref(key: string, today: string): string {
  return key === today ? "/admin/schedule?view=TODAY" : `/admin/schedule?view=TODAY&day=${key}`;
}

interface TeachingDate {
  dayKey: string;
  weekday: string;
  day: number;
  students: number;
  firstClassAt: Date | null;
}

/** Seven Eastern dates, including quiet days. Group bookings can share a start time. */
export function teachingWeek(today: string, bookings: readonly { scheduledAt: Date }[]): TeachingDate[] {
  const days = Array.from({ length: 7 }, (_, i): TeachingDate => {
    const dayKey = shiftDay(today, i);
    const date = new Date(dayKey + "T12:00:00Z");
    return {
      dayKey,
      weekday: date.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short" }),
      day: date.getUTCDate(),
      students: 0,
      firstClassAt: null,
    };
  });
  const dates = new Map(days.map((day) => [day.dayKey, day]));
  for (const { scheduledAt } of bookings) {
    const day = dates.get(easternDay(scheduledAt));
    if (!day) continue;
    day.students += 1;
    if (!day.firstClassAt || scheduledAt < day.firstClassAt) day.firstClassAt = scheduledAt;
  }
  return days;
}

/**
 * The day in one line for the top of Today (2026-12-30): who came, who was absent, who called out, what is still to mark and what is
 * still to come. Parts with nothing in them are left out; a day with no classes says nothing.
 */
export function daySummaryLine(students: { attendance: "PRESENT" | "NO_SHOW" | null; startsAt: Date }[], calledOut: number, now: Date): string | null {
  const came = students.filter((s) => s.attendance === "PRESENT").length;
  const absent = students.filter((s) => s.attendance === "NO_SHOW").length;
  const open = students.filter((s) => s.attendance === null);
  const toMark = open.filter((s) => s.startsAt.getTime() <= now.getTime()).length;
  const toCome = open.length - toMark;
  const parts = [
    came ? `${came} came` : null,
    absent ? `${absent} absent` : null,
    calledOut ? `${calledOut} called out` : null,
    toMark ? `${toMark} to mark` : null,
    toCome ? `${toCome} still to come` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

export interface WeekClass {
  bookingId: string;
  studentId: string;
  name: string;
  scheduledAt: Date;
  attendance: "PRESENT" | "NO_SHOW" | null;
}

export interface WeekDay {
  /** "2026-12-31" */
  key: string;
  /** "Thu, Dec 31" */
  label: string;
  isToday: boolean;
  classes: WeekClass[];
}

/**
 * Seven Eastern days from `start`, each with its classes in time order (2026-12-31, the week at a glance). A day with no class
 * is still a row, so a free day reads as free. `today` marks today's row.
 */
export function groupWeek(start: string, today: string, classes: readonly WeekClass[]): WeekDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const key = shiftDay(start, i);
    const [y, m, d] = key.split("-").map(Number);
    return {
      key,
      label: new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }),
      isToday: key === today,
      classes: classes.filter((c) => easternDay(c.scheduledAt) === key).sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime() || a.name.localeCompare(b.name)),
    };
  });
}

/** Which week to show: 0 is the seven days from today, 1 the seven after, and so on up to 8 weeks out; -1 to -8 look back. */
export function weekOffset(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= -8 && n <= 8 ? n : 0;
}

/** A class counts as "next up" from before it starts until this long after its start (a 45 minute class, with a little grace). */
export const NEXT_UP_GRACE_MS = 50 * 60_000;

/**
 * The student to get ready for: the first one today, in time order, who is not marked yet and whose class has not been over for
 * long. Null when the day is done.
 */
export function pickNextUp<S extends { attendance: unknown }>(slots: readonly { startsAt: Date; students: readonly S[] }[], now: Date): { startsAt: Date; student: S } | null {
  for (const slot of [...slots].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())) {
    if (slot.startsAt.getTime() < now.getTime() - NEXT_UP_GRACE_MS) continue;
    const student = slot.students.find((s) => s.attendance === null);
    if (student) return { startsAt: slot.startsAt, student };
  }
  return null;
}

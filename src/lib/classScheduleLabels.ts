// Split out from classSchedule.ts on purpose: that module pulls in Prisma,
// which must never end up in a "use client" bundle (both the student booking
// view and the admin attendance roster format occurrence times client-side).
// Same pattern as classCreditPricing.ts / classRegistrationLabels.ts.

import { CLASS_MINUTES, CREDITS_PER_CLASS } from "@/lib/classCreditPricing";

/** "Thursday, Oct 15, 11:00 AM ET": class times in notices and emails always read in Eastern time, wherever the server runs. */
export function formatEtDateTime(date: Date): string {
  const text = date.toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return `${text} ET`;
}

const ET = "America/New_York";

function getEtOffsetMinutes(utcInstant: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ET,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(utcInstant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const hour = get("hour") % 24; // some engines report midnight as "24"
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), hour, get("minute"), get("second"));
  return (asUtc - utcInstant.getTime()) / 60_000;
}

/** Converts an ET wall-clock date+time to the UTC instant it represents. */
export function etWallTimeToUtc(year: number, month: number, day: number, hour: number, minute: number): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const offsetMinutes = getEtOffsetMinutes(guess); // negative for ET (e.g. -300 EST, -240 EDT)
  const first = new Date(guess.getTime() - offsetMinutes * 60_000);
  // The offset was read at the guess (the wall time read as UTC), which is 4 or 5 hours off the real instant. On the two clock-change
  // Sundays that lands on the other side of the change for times between about 2:00 and 7:00 ET, so read it again at the answer.
  const second = getEtOffsetMinutes(first);
  if (second === offsetMinutes) return first;
  const retry = new Date(guess.getTime() - second * 60_000);
  // A wall time the spring change skips (2:30 AM) has no instant of its own: keep the first answer, an hour later.
  return getEtOffsetMinutes(retry) === second ? retry : first;
}

/** "Sat, Oct 31, 2:00 PM": a class time in Eastern, wherever the screen or server runs. Admin screens use this so one class never reads as two times. */
export function formatEtShort(when: string | Date, opts: { weekday?: boolean } = { weekday: true }): string {
  // Labelled "ET" like every class time (DESIGN.md "Times"; audit P5-1: parent mode showed Eastern times with no zone).
  const label = new Date(when).toLocaleString("en-US", {
    timeZone: ET,
    ...(opts.weekday === false ? {} : { weekday: "short" as const }),
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return `${label} ET`;
}

/** The Eastern clock time a booking that spent `credits` ends at. */
export function formatEtEndTime(scheduledAtIso: string, credits: number): string {
  const end = new Date(new Date(scheduledAtIso).getTime() + (credits / CREDITS_PER_CLASS) * CLASS_MINUTES * 60_000);
  return end.toLocaleTimeString("en-US", { timeZone: ET, hour: "numeric", minute: "2-digit" });
}

/**
 * "Sat, Nov 28, 4:00 PM ET". Every class time a person reads is in the studio's Eastern time with the zone written (the owner, 2026-11-28:
 * one class once read as "4:00 PM ET", "9:00 PM UTC" and "9:00 PM" on three screens). `_timeZone` is ignored and kept so older callers
 * still compile.
 */
export function formatDateTime(iso: string, _timeZone?: string) {
  // formatEtShort already writes the zone: adding it again read "7:00 PM ET ET" (U13).
  return formatEtShort(iso);
}

/** The Eastern clock time a booking that spent `credits` ends at: a class (CREDITS_PER_CLASS credits) runs CLASS_MINUTES. */
export function formatEndTime(scheduledAtIso: string, credits: number, _timeZone?: string): string {
  return formatEtEndTime(scheduledAtIso, credits);
}

/**
 * "11:00" + 60 minutes = "12:00". A weekly window (say 11:00 AM to 3:00 PM) is
 * cut into back-to-back bookable pieces (chunksForSchedule in classSchedule.ts),
 * and each piece starts `offsetMin` after the window does. Anything that shows
 * the time of a chosen piece must add its offset, or every piece of a window
 * reads as the window's own start time.
 */
export function addMinutesToHHmm(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = h * 60 + m + minutes;
  const wrapped = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

/** Whole classes a weekly window holds: one starts every hour, and a class needs CLASS_MINUTES free. */
export function classesInWindow(durationMin: number): number {
  return durationMin < CLASS_MINUTES ? 0 : Math.floor((durationMin - CLASS_MINUTES) / 60) + 1;
}

/** Internal credits as whole classes, for showing a balance ("3 classes"). */
export function creditsToClasses(credits: number): number {
  return Math.floor(credits / CREDITS_PER_CLASS);
}

const WEEKDAY_WORDS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/**
 * A window's name to show beside one class, or null when the name would contradict the day (U14). A window called
 * "Wednesday evening" can hold a class that was moved to a Friday, and "Friday, Dec 11 · Wednesday evening" reads as two
 * different days, so the name is left out whenever it names a weekday other than the class's own Eastern weekday.
 */
export function labelForDay(label: string | null | undefined, when: string | Date): string | null {
  if (!label) return null;
  const words = label.toLowerCase().match(/[a-z]+/g) ?? [];
  const named = WEEKDAY_WORDS.filter((day) => words.some((w) => w === day || w === `${day}s`));
  if (named.length === 0) return label;
  const classDay = new Date(when).toLocaleDateString("en-US", { timeZone: ET, weekday: "long" }).toLowerCase();
  return named.every((day) => day === classDay) ? label : null;
}

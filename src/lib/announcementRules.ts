import { easternDay, easternDayStart, shiftDay } from "@/lib/teachingDayRules";

/** How far ahead an announcement's last day may be set. */
export const MAX_ANNOUNCEMENT_DAYS = 366;

/**
 * The instant an announcement stops showing when its last day is `lastDay` ("YYYY-MM-DD", Eastern): the start of the next Eastern day,
 * so it shows through the whole of its last day. Empty means no end. Anything else (a typo, a past day, a day too far out) is an error
 * message for the form, never a silent guess.
 */
export function announcementEndsAt(lastDay: string | null | undefined, now: Date = new Date()): { ok: true; endsAt: Date | null } | { ok: false; error: string } {
  const raw = (lastDay ?? "").trim();
  if (!raw) return { ok: true, endsAt: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(`${raw}T12:00:00Z`)) || shiftDay(raw, 0) !== raw) {
    return { ok: false, error: "Pick a real date for the last day." };
  }
  const today = easternDay(now);
  if (raw < today) return { ok: false, error: "The last day can't be in the past." };
  if (raw > shiftDay(today, MAX_ANNOUNCEMENT_DAYS)) return { ok: false, error: "Pick a last day within a year." };
  return { ok: true, endsAt: easternDayStart(shiftDay(raw, 1)) };
}

/** The last day an announcement shows ("YYYY-MM-DD", Eastern), for the form; null when it has no end. */
export function announcementLastDay(endsAt: Date | null | undefined): string | null {
  if (!endsAt) return null;
  return easternDay(new Date(endsAt.getTime() - 1));
}

/** Whether an announcement is on screen now: turned on and not past its end. */
export function announcementShowing(a: { active: boolean; endsAt: Date | null }, now: Date = new Date()): boolean {
  return a.active && (a.endsAt === null || a.endsAt.getTime() > now.getTime());
}

/** Scheduled announcements go out at this hour (Eastern) on their first day. */
export const ANNOUNCEMENT_SEND_HOUR = 8;

/**
 * When a scheduled announcement goes out, for a first day `firstDay` ("YYYY-MM-DD", Eastern): 8am Eastern that day. Empty or today
 * means now (null). A past day, a day over a year out or a typo is an error for the form.
 */
export function announcementStartsAt(firstDay: string | null | undefined, now: Date = new Date()): { ok: true; startsAt: Date | null } | { ok: false; error: string } {
  const raw = (firstDay ?? "").trim();
  if (!raw) return { ok: true, startsAt: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(`${raw}T12:00:00Z`)) || shiftDay(raw, 0) !== raw) {
    return { ok: false, error: "Pick a real date to send it." };
  }
  const today = easternDay(now);
  if (raw < today) return { ok: false, error: "The send day can't be in the past." };
  if (raw === today) return { ok: true, startsAt: null };
  if (raw > shiftDay(today, MAX_ANNOUNCEMENT_DAYS)) return { ok: false, error: "Pick a send day within a year." };
  return { ok: true, startsAt: new Date(easternDayStart(raw).getTime() + ANNOUNCEMENT_SEND_HOUR * 3_600_000) };
}

/** A scheduled announcement nobody sees yet. */
export function announcementWaiting(a: { startsAt: Date | null; publishedAt: Date | null }): boolean {
  return a.startsAt !== null && a.publishedAt === null;
}

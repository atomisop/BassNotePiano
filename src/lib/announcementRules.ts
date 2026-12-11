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

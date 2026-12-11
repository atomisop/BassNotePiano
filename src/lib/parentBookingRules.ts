// Pure rules for booking and moving a child's class from Parent mode (U8). No database here, so the browser and the tests share them.
import { weekRangeForOccurrence } from "@/lib/bookingRules";

/** One of the child's own classes, as the open-times filter needs it. */
export interface ChildClassDay {
  id: string;
  /** The ET calendar day of the class, as UTC midnight (ClassBooking.occurrenceDate). */
  occurrenceDateMs: number;
  status: "SCHEDULED" | "COMPLETED";
}

/**
 * Whether the rules would refuse booking (or moving `movingId` to) a class on this day: one class a day, and for a child on a
 * running plan one class a week (Sunday to Saturday, the plan pays for one). The parent's picker leaves such times out
 * instead of offering them and then refusing.
 */
export function childRuleRefuses(
  occurrenceDateMs: number,
  classes: ChildClassDay[],
  opts: { weeklyLimited: boolean; movingId?: string | null },
): boolean {
  const others = classes.filter((c) => c.id !== opts.movingId);
  if (others.some((c) => c.status === "SCHEDULED" && c.occurrenceDateMs === occurrenceDateMs)) return true;
  if (!opts.weeklyLimited) return false;
  const { start, end } = weekRangeForOccurrence(new Date(occurrenceDateMs));
  return others.some((c) => c.occurrenceDateMs >= start.getTime() && c.occurrenceDateMs < end.getTime());
}

/**
 * A booking error worded for the parent. The rules speak to the student ("You already have your class...", "from the Extra
 * sessions tab"), and Parent mode has no such tab, so the known ones are said about the child instead.
 */
export function forParent(message: string): string {
  if (/already have your class for that week/i.test(message)) {
    return "They already have their class that week, and their plan pays for one a week. Pick a day in another week.";
  }
  if (/only book one class per day/i.test(message)) return "They already have a class that day. Pick another day.";
  const credits = message.match(/^You need (.+) available\. You have (.+) free right now\.$/);
  if (credits) return `They need ${credits[1]} for that class and have ${credits[2]} free.`;
  return message;
}

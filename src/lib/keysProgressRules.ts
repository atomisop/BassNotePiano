/**
 * Pure rules behind the piano keys used as progress (KeysProgress, "Stage" redesign). One octave of seven white keys; a key is lit when
 * its step is done.
 */

/** Any amount above zero lights its key (a day with practice minutes, for example). */
export function litFromAmounts(values: number[]): boolean[] {
  return values.map((v) => v > 0);
}

/**
 * The week before a class as an octave: one key lights for each day that has passed, so all seven are lit on the day of the class. A
 * class more than a week away lights none. Days are whole 24 hour steps rounded up, so a class tomorrow morning is "1 day".
 */
export function classCountdownKeys(startsAt: Date | string, now: Date = new Date()): { lit: boolean[]; label: string } {
  const days = Math.max(0, Math.ceil((new Date(startsAt).getTime() - now.getTime()) / 86_400_000));
  const left = Math.min(7, days);
  const lit = Array.from({ length: 7 }, (_, i) => i < 7 - left);
  const label = days === 0 ? "Your next class is today" : days === 1 ? "1 day until your next class" : `${days} days until your next class`;
  return { lit, label };
}

/**
 * A streak as an octave: the last seven days ending today, a key lit for each day the streak covers. Today's key lights once today's
 * practice is done; until then the streak runs up to yesterday, so the keys before today carry it.
 */
export function streakKeys(streak: number, completedToday: boolean): { lit: boolean[]; current: number; label: string } {
  const days = Math.max(0, Math.floor(streak));
  const lit = Array.from({ length: 7 }, (_, i) => {
    if (i === 6) return completedToday && days > 0;
    const daysBeforeToday = 6 - i;
    const coveredBeforeToday = completedToday ? days - 1 : days;
    return daysBeforeToday <= coveredBeforeToday;
  });
  const label =
    days === 0 ? "No streak yet" : `${days}-day streak${completedToday ? ", practiced today" : ", practice today to keep it"}`;
  return { lit, current: 6, label };
}

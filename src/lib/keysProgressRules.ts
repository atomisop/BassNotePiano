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

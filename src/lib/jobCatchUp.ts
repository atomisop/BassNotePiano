import { prisma } from "@/lib/prisma";
import { pausedJobNames } from "@/lib/jobPause";

// A daily job that Netlify did not run (a gap in its scheduler, a failed deploy window) used to stay red until the next day's
// run. This runs it as soon as the scheduler is back. It is only for jobs that are safe to run late: each one's own comment says a
// missed run catches up on the next one (existence-based or date-based), so running it a few hours late does the same work.

export interface DailySlot {
  name: string;
  hourUtc: number;
  minuteUtc: number;
}

/** In the order they run each day, so a job that depends on an earlier one (reservations after credit expiry) keeps that order. */
export const CATCH_UP_SLOTS: DailySlot[] = [
  { name: "credit-expiry", hourUtc: 9, minuteUtc: 0 },
  { name: "payment-plan-reservations", hourUtc: 9, minuteUtc: 30 },
  { name: "admin-daily-summary", hourUtc: 12, minuteUtc: 0 },
  // Both safe late: auto-approvals acts only on what is ready now (and nothing while the owner's switches are off); the probe sends one test email.
  { name: "auto-approvals", hourUtc: 13, minuteUtc: 0 },
  { name: "mail-chain-probe", hourUtc: 13, minuteUtc: 0 },
];

/** The normal scheduler gets this long to run a job before the catch-up steps in, so the two never run the same job together. */
export const CATCH_UP_GRACE_MINUTES = 20;

/** The most recent time this slot was due: today's, or yesterday's if today's has not come yet. */
export function latestSlotTime(slot: DailySlot, now: Date): Date {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), slot.hourUtc, slot.minuteUtc);
  return new Date(today <= now.getTime() ? today : today - 86_400_000);
}

/** Pure, so it is tested: which slots were due, are past their grace, and have no successful run since they were due. */
export function dueCatchUps(now: Date, lastOk: Record<string, Date | null>, slots: DailySlot[] = CATCH_UP_SLOTS): { name: string; slot: Date }[] {
  const due: { name: string; slot: Date }[] = [];
  for (const slot of slots) {
    const scheduled = latestSlotTime(slot, now);
    if (now.getTime() - scheduled.getTime() < CATCH_UP_GRACE_MINUTES * 60_000) continue;
    const last = lastOk[slot.name];
    if (last && last.getTime() >= scheduled.getTime()) continue;
    due.push({ name: slot.name, slot: scheduled });
  }
  return due;
}

/**
 * Pure, so it is tested: when nothing is due, the earliest moment anything could become due (a slot still inside its grace becomes due
 * when the grace ends; a slot already done becomes due again at tomorrow's time plus the grace). Null when something is due now.
 */
export function nextCatchUpCheck(now: Date, lastOk: Record<string, Date | null>, slots: DailySlot[] = CATCH_UP_SLOTS): Date | null {
  if (dueCatchUps(now, lastOk, slots).length > 0) return null;
  const grace = CATCH_UP_GRACE_MINUTES * 60_000;
  let earliest = Infinity;
  for (const slot of slots) {
    const scheduled = latestSlotTime(slot, now).getTime();
    const last = lastOk[slot.name];
    const next = last && last.getTime() >= scheduled ? scheduled + 86_400_000 + grace : scheduled + grace;
    earliest = Math.min(earliest, next);
  }
  return Number.isFinite(earliest) ? new Date(earliest) : null;
}

/** A claim older than this with still no successful run means the late run was stopped (a time limit) or failed: it may be tried again. */
export const CATCH_UP_RETRY_MS = 2 * 3_600_000;

/** Claims a missed slot: once, or again once an earlier claim is CATCH_UP_RETRY_MS old (only one of two racing runs wins the retake). */
async function claimSlot(key: string, now: Date): Promise<boolean> {
  const made = await prisma.appSetting
    .create({ data: { key, value: now.toISOString() } })
    .then(() => true)
    .catch(() => false);
  if (made) return true;
  const old = await prisma.appSetting.findUnique({ where: { key } });
  if (!old || now.getTime() - Date.parse(old.value) < CATCH_UP_RETRY_MS) return false;
  const retaken = await prisma.appSetting.updateMany({ where: { key, value: old.value }, data: { value: now.toISOString() } });
  return retaken.count === 1;
}

/**
 * Runs each missed slot once. A slot is claimed first (a row in AppSetting keyed by job and slot time, which can only be created once),
 * so two overlapping catch-ups, or a retry, cannot run the same missed slot twice. If the late run fails or is stopped at the time limit,
 * the failure is recorded by runJob and reaches the owner through the watchdog, and the slot is tried again only after CATCH_UP_RETRY_MS,
 * so it is retried but never hammered every ten minutes.
 */
export async function runCatchUps(
  runners: Record<string, () => Promise<unknown>>,
  now = new Date(),
  onNothingDue?: (nextCheck: Date) => void,
): Promise<string[]> {
  const lastOk: Record<string, Date | null> = {};
  for (const slot of CATCH_UP_SLOTS) {
    const row = await prisma.jobRun.findFirst({ where: { name: slot.name, ok: true }, orderBy: { ranAt: "desc" }, select: { ranAt: true } });
    lastOk[slot.name] = row?.ranAt ?? null;
  }
  const ran: string[] = [];
  const nextCheck = nextCatchUpCheck(now, lastOk);
  if (nextCheck) {
    onNothingDue?.(nextCheck);
    return ran;
  }
  // A job the owner paused stays paused: never run it late.
  const paused = await pausedJobNames().catch(() => new Set<string>());
  for (const { name, slot } of dueCatchUps(now, lastOk)) {
    if (paused.has(name)) continue;
    const run = runners[name];
    if (!run) continue;
    const claimed = await claimSlot(`catch-up:${name}:${slot.toISOString()}`, now);
    if (!claimed) continue;
    try {
      await run();
      ran.push(name);
    } catch (err) {
      console.error(`Catch-up of ${name} failed:`, err);
    }
  }
  return ran;
}

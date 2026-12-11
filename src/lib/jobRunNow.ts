import { prisma } from "@/lib/prisma";
import { JOB_MAX_SILENCE_HOURS, wakeJob } from "@/lib/jobRun";
import { isJobPaused } from "@/lib/jobPause";
import { RUN_NOW_LOCK_STALE_MS, runNowBlock, runNowLockKey } from "@/lib/jobRunNowRules";

// "Run now" on System > Automatic tasks (owner only, see jobActions.ts). It calls the very function each schedule calls: the run
// exported by the job's file in netlify/functions, which wraps its work in runJob, so the run is recorded like a scheduled one and a
// paused task still does nothing. Loaded only when pressed, so the pages never carry the jobs' code.

type Run = () => Promise<unknown>;

const RUNNERS: Record<string, () => Promise<Run>> = {
  "credit-expiry": async () => (await import("../../netlify/functions/credit-expiry")).runCreditExpiry,
  "payment-plan-installments": async () => (await import("../../netlify/functions/payment-plan-installments")).runPaymentPlanInstallments,
  "payment-plan-reservations": async () => (await import("../../netlify/functions/payment-plan-reservations")).runPaymentPlanReservations,
  "practice-reminders": async () => (await import("../../netlify/functions/practice-reminders")).runPracticeReminders,
  "admin-daily-summary": async () => (await import("../../netlify/functions/admin-daily-summary")).runAdminDailySummary,
  "class-reminders": async () => (await import("../../netlify/functions/class-reminders")).runClassReminders,
  "attendance-auto-charge": async () => (await import("../../netlify/functions/attendance-auto-charge")).runAttendanceAutoChargeJob,
  "auto-approvals": async () => (await import("../../netlify/functions/auto-approvals")).runAutoApprovals,
  "discord-class-channels": async () => (await import("../../netlify/functions/discord-class-channels")).runDiscordClassChannels,
  "mail-chain-probe": async () => (await import("../../netlify/functions/mail-chain-probe")).runMailChainProbe,
  "db-backup": async () => (await import("../../netlify/functions/db-backup")).runDbBackup,
  "slot-waitlist": async () => (await import("../../netlify/functions/slot-waitlist")).runSlotWaitlist,
  "job-watchdog": async () => (await import("../../netlify/functions/job-watchdog")).runJobWatchdog,
  "job-catch-up": async () => (await import("../../netlify/functions/job-catch-up")).runJobCatchUp,
};

/** The tasks that have a Run now (every watched task). */
export function runnableJobNames(): string[] {
  return Object.keys(RUNNERS).filter((name) => Object.prototype.hasOwnProperty.call(JOB_MAX_SILENCE_HOURS, name));
}

export type RunNowResult = { ok: true; outcome: "done" } | { ok: false; error: string; failed?: boolean };

/**
 * Runs one task now, once: refused while it is paused, while a run from here is still going, or (for a daily task) when it already
 * ran fine today. The run happens inside this request and the answer waits for it: nothing keeps working after the answer (on a
 * serverless host that work could be stopped at any moment, half done). A run stopped at the request's time limit is still recorded,
 * because runJob writes a "started" row first (the task list then says it stopped before it finished), and its lock counts as
 * abandoned after RUN_NOW_LOCK_STALE_MS, a little longer than any request may run. `run` replaces the task's real run in tests.
 */
export async function runJobNow(name: string, options: { now?: Date; run?: Run } = {}): Promise<RunNowResult> {
  const now = options.now ?? new Date();
  const known = Object.prototype.hasOwnProperty.call(JOB_MAX_SILENCE_HOURS, name) && Object.prototype.hasOwnProperty.call(RUNNERS, name);
  const [paused, lastOk] = known
    ? await Promise.all([
        isJobPaused(name).catch(() => false),
        prisma.jobRun.findFirst({ where: { name, ok: true }, orderBy: { ranAt: "desc" }, select: { ranAt: true } }),
      ])
    : [false, null];
  const blocked = runNowBlock({ name, maxSilenceHours: known ? JOB_MAX_SILENCE_HOURS[name] : null, paused, lastOkAt: lastOk?.ranAt ?? null, now });
  if (blocked) return { ok: false, error: blocked };

  // One at a time: the lock row can only be made once. A lock left by a run that was stopped mid-way is cleared first.
  const key = runNowLockKey(name);
  await prisma.appSetting.deleteMany({ where: { key, updatedAt: { lt: new Date(now.getTime() - RUN_NOW_LOCK_STALE_MS) } } });
  const claimed = await prisma.appSetting
    .create({ data: { key, value: now.toISOString() } })
    .then(() => true)
    .catch(() => false);
  if (!claimed) return { ok: false, error: "It is already running. Give it a minute." };

  try {
    const run = options.run ?? (await RUNNERS[name]().catch(() => null));
    if (!run) return { ok: false, error: "Could not load that task." };
    // A frequent task resting on this server (nothing to do, restJob) must still run when the owner asks.
    wakeJob(name);
    await run();
    return { ok: true, outcome: "done" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 300) : "It failed.", failed: true };
  } finally {
    await prisma.appSetting.deleteMany({ where: { key } }).catch(() => undefined);
  }
}

import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { isJobPaused, pausedJobNames } from "@/lib/jobPause";

/** How long a job that did nothing may go without a new run row: the watchdog windows are all 2 hours or more. */
const QUIET_RUN_MS = 60 * 60 * 1000;

/** When this server last saw (or wrote) a run row for each job that runs quietly. Per server, never stored. */
const lastRowAt = new Map<string, number>();

/** Until when a frequent job knows it has nothing to do, per server (see restJob). Never stored. */
const restingUntil = new Map<string, number>();

/** The longest a job may rest: the watchdog's shortest window is 2 hours, and a quiet run writes a row at most once an hour. */
export const MAX_REST_MS = 90 * 60 * 1000;

/**
 * A frequent job that found nothing to do, and knows nothing can come up before `until` (the next class is hours away, no daily job is
 * due), says so here. Until then its runs on this server touch nothing at all, not even the pause check, so the database can sleep
 * (Neon bills for every minute it is awake). Capped at MAX_REST_MS. A different server, or a cold start, simply looks again.
 */
export function restJob(name: string, until: number, now = Date.now()): void {
  restingUntil.set(name, Math.min(until, now + MAX_REST_MS));
}

/** Ends a rest early (tests, or a run that found work). */
export function wakeJob(name: string): void {
  restingUntil.delete(name);
}

/** Whether a job is resting on this server right now. */
export function isResting(name: string, now = Date.now()): boolean {
  return (restingUntil.get(name) ?? 0) > now;
}

/**
 * Runs one scheduled job and records that it ran, and whether it worked, so a job that stops shows up.
 *
 * `quietWhen`: a job that runs every minute or two (the Discord one) wrote a row on every run, 1,440 rows a day of "nothing to
 * do" (2026-11-02 audit). When it says the run was idle, a row is written only if the last one is older than QUIET_RUN_MS,
 * which keeps the watchdog honest and the table small. A failure is always recorded.
 */
export async function runJob<T>(name: string, fn: () => Promise<T>, options?: { quietWhen?: (result: T) => boolean }): Promise<T> {
  // Resting (restJob): nothing to do, known without asking the database.
  if (isResting(name)) return { statusCode: 200, body: "resting" } as unknown as T;
  // A job the owner paused does nothing and records nothing (so it never looks like a failure). If the pause cannot be read, it runs.
  if (await isJobPaused(name).catch(() => false)) {
    console.log(`${name} is paused: skipped.`);
    return { statusCode: 200, body: "paused" } as unknown as T;
  }
  // A run that can be stopped at the function's time limit leaves no trace of its own, so (except for the quiet frequent jobs) a row
  // saying "started" is written first and turned into the result at the end. A run killed mid-way leaves that row, which the watchdog
  // reads as a failure once it is older than RUNNING_GRACE_MS (evaluateJob), instead of the job only looking late a day later.
  const startRow = options?.quietWhen
    ? null
    : await prisma.jobRun.create({ data: { name, ok: false, note: JOB_STARTED_NOTE } }).catch(() => null);
  try {
    const result = await fn();
    if (startRow) {
      await prisma.jobRun.update({ where: { id: startRow.id }, data: { ok: true, note: null, ranAt: new Date() } }).catch(() => null);
      lastRowAt.set(name, Date.now());
      return result;
    }
    if (options?.quietWhen?.(result)) {
      // This server already saw a recent row: skip even the read that checks for one (an idle every-minute job otherwise reads it
      // every run). A different server only ever costs one extra row, and the watchdog's windows are all 2 hours or more.
      const seen = lastRowAt.get(name);
      if (seen && Date.now() - seen < QUIET_RUN_MS) return result;
      const last = await prisma.jobRun.findFirst({ where: { name }, orderBy: { ranAt: "desc" }, select: { ranAt: true } }).catch(() => null);
      if (last && Date.now() - last.ranAt.getTime() < QUIET_RUN_MS) {
        lastRowAt.set(name, last.ranAt.getTime());
        return result;
      }
    }
    const row = await prisma.jobRun.create({ data: { name, ok: true } }).catch(() => null);
    if (row) lastRowAt.set(name, row.ranAt.getTime());
    return result;
  } catch (err) {
    wakeJob(name);
    lastRowAt.delete(name); // the newest row is about to be a failure: the next quiet run must look again
    const note = err instanceof Error ? err.message.slice(0, 300) : "failed";
    if (startRow) await prisma.jobRun.update({ where: { id: startRow.id }, data: { ok: false, note, ranAt: new Date() } }).catch(() => undefined);
    else await prisma.jobRun.create({ data: { name, ok: false, note } }).catch(() => undefined);
    throw err;
  }
}

/** The note on a run that has started and not finished yet. */
export const JOB_STARTED_NOTE = "Started and has not finished";
/** A started run older than this was stopped before it finished (scheduled functions are stopped at 30 seconds, background ones at 15 minutes). */
export const RUNNING_GRACE_MS = 20 * 60 * 1000;
/** What the owner reads for such a run. */
export const JOB_STOPPED_NOTE = "Stopped before it finished, most likely at the time limit. The next run tries again.";

/** How long each scheduled job is allowed to go without running before it counts as stopped, in hours. */
export const JOB_MAX_SILENCE_HOURS: Record<string, number> = {
  "credit-expiry": 30,
  "payment-plan-installments": 30,
  "payment-plan-reservations": 30,
  "practice-reminders": 30,
  "admin-daily-summary": 30,
  "class-reminders": 2,
  "attendance-auto-charge": 3,
  "auto-approvals": 30,
  "discord-class-channels": 2,
  "mail-chain-probe": 30,
  "db-backup": 30,
  "slot-waitlist": 3,
  // The watchdog itself runs every 30 minutes; the outside monitor is what notices if it stops.
  "job-watchdog": 3,
  "job-catch-up": 3,
};

/**
 * Jobs added after the rest. A job that has never run only counts as stopped
 * once its window has passed since this moment, so shipping a new job does
 * not raise a false alarm before its first run.
 */
export const JOB_ADDED_AT: Record<string, string> = {
  "job-watchdog": "2026-10-08T00:00:00Z",
  "mail-chain-probe": "2026-10-09T00:00:00Z",
  "db-backup": "2026-10-09T00:00:00Z",
  "attendance-auto-charge": "2026-10-13T00:00:00Z",
  "slot-waitlist": "2026-10-22T00:00:00Z",
  "job-catch-up": "2026-10-28T23:00:00Z",
};

export type JobState = "ok" | "waiting" | "failed" | "late" | "never" | "paused";

export interface JobStatus {
  name: string;
  state: JobState;
  lastRanAt: Date | null;
  /** The error from the last run when it failed. */
  note: string | null;
  maxSilenceHours: number;
}

/** Stopped means failed, late, or never run although the system has been recording for longer than the window. */
export function isStopped(state: JobState): boolean {
  return state === "failed" || state === "late" || state === "never";
}

/**
 * Pure, so it is tested. `trackingSince` is when the oldest job run was
 * recorded: a job with no run at all is only "never" once the system has been
 * recording for longer than that job's window (and the job itself existed).
 */
export function evaluateJob(input: {
  name: string;
  maxSilenceHours: number;
  last: { ranAt: Date; ok: boolean; note: string | null } | null;
  trackingSince: Date | null;
  addedAt?: Date | null;
  now: Date;
  /** The owner paused this job: it is not late or failed, it is stopped on purpose. */
  paused?: boolean;
}): JobStatus {
  const { name, maxSilenceHours, last, trackingSince, addedAt, now, paused } = input;
  const windowMs = maxSilenceHours * 3_600_000;
  if (paused) return { name, state: "paused", lastRanAt: last?.ranAt ?? null, note: null, maxSilenceHours };
  if (!last) {
    const clockStart = Math.max(trackingSince?.getTime() ?? Infinity, addedAt?.getTime() ?? 0);
    const state: JobState = Number.isFinite(clockStart) && now.getTime() - clockStart > windowMs ? "never" : "waiting";
    return { name, state, lastRanAt: null, note: null, maxSilenceHours };
  }
  // A run still going (it started a moment ago) is not a failure; one that started long ago and never finished was stopped.
  if (!last.ok && last.note === JOB_STARTED_NOTE) {
    if (now.getTime() - last.ranAt.getTime() < RUNNING_GRACE_MS) return { name, state: "ok", lastRanAt: last.ranAt, note: null, maxSilenceHours };
    return { name, state: "failed", lastRanAt: last.ranAt, note: JOB_STOPPED_NOTE, maxSilenceHours };
  }
  const state: JobState = !last.ok ? "failed" : now.getTime() - last.ranAt.getTime() > windowMs ? "late" : "ok";
  return { name, state, lastRanAt: last.ranAt, note: last.ok ? null : last.note, maxSilenceHours };
}

export async function getJobStatuses(now = new Date()): Promise<JobStatus[]> {
  const names = Object.keys(JOB_MAX_SILENCE_HOURS);
  // Each job's latest run in ONE query (DISTINCT ON, served by the (name, ranAt) index) instead of one query per job: this runs on
  // every admin page load, and 14 round trips to the database added up (2026-10-31 speed pass).
  const [oldest, paused, latest] = await Promise.all([
    prisma.jobRun.findFirst({ orderBy: { ranAt: "asc" }, select: { ranAt: true } }),
    pausedJobNames().catch(() => new Set<string>()),
    prisma.$queryRaw<{ name: string; ranAt: Date; ok: boolean; note: string | null }[]>`
      SELECT DISTINCT ON ("name") "name", "ranAt", "ok", "note"
      FROM "JobRun"
      WHERE "name" = ANY(${names})
      ORDER BY "name", "ranAt" DESC`,
  ]);
  const lastByName = new Map(latest.map((r) => [r.name, { ranAt: r.ranAt, ok: r.ok, note: r.note }]));
  return Object.entries(JOB_MAX_SILENCE_HOURS).map(([name, maxSilenceHours]) => {
    const added = JOB_ADDED_AT[name];
    return evaluateJob({ name, maxSilenceHours, last: lastByName.get(name) ?? null, trackingSince: oldest?.ranAt ?? null, addedAt: added ? new Date(added) : null, now, paused: paused.has(name) });
  });
}

/** The stopped jobs, worked out once per page load (the admin side cards and "needs you" both ask while one page renders). */
export const findStoppedJobsOnce = cache(() => findStoppedJobs());

/** Names of the jobs that have not run (or last failed) within their allowed window, or never ran at all. */
export async function findStoppedJobs(now = new Date()): Promise<string[]> {
  return (await getJobStatuses(now)).filter((s) => isStopped(s.state)).map((s) => s.name);
}

/** Run records older than this are removed by the daily job: the Discord check alone writes one a minute. */
export const JOB_RUN_KEEP_DAYS = 30;

export async function purgeOldJobRuns(now: Date = new Date()): Promise<number> {
  const { count } = await prisma.jobRun.deleteMany({ where: { ranAt: { lt: new Date(now.getTime() - JOB_RUN_KEEP_DAYS * 86_400_000) } } });
  return count;
}

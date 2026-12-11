import { prisma } from "@/lib/prisma";

const DAY_MS = 86_400_000;

// Rows kept only to count tries inside a window. The longest Atom window is a day and the sign-in lockout is set in
// minutes, so these keep well past any window that reads them.
export const ATOM_LIMIT_KEEP_DAYS = 2;
export const FAILED_LOGIN_KEEP_DAYS = 30;
// Markers in AppSetting that only stop a thing happening twice in a short span.
export const CATCH_UP_CLAIM_KEEP_DAYS = 7;
export const RUN_NOW_LOCK_KEEP_DAYS = 1;

export type StaleRowsPurged = { atomLimits: number; failedLogins: number; markers: number };

/** Removes rows that only ever counted recent tries or guarded a short span, so these tables stop growing for ever. */
export async function purgeStaleRows(now: Date = new Date()): Promise<StaleRowsPurged> {
  const before = (days: number) => new Date(now.getTime() - days * DAY_MS);
  const atomLimits = await prisma.assistantRateLimit.deleteMany({ where: { createdAt: { lt: before(ATOM_LIMIT_KEEP_DAYS) } } });
  const failedLogins = await prisma.failedLoginAttempt.deleteMany({ where: { createdAt: { lt: before(FAILED_LOGIN_KEEP_DAYS) } } });
  const markers = await prisma.appSetting.deleteMany({
    where: {
      OR: [
        { key: { startsWith: "catch-up:" }, updatedAt: { lt: before(CATCH_UP_CLAIM_KEEP_DAYS) } },
        { key: { startsWith: "job-run-now:" }, updatedAt: { lt: before(RUN_NOW_LOCK_KEEP_DAYS) } },
      ],
    },
  });
  return { atomLimits: atomLimits.count, failedLogins: failedLogins.count, markers: markers.count };
}

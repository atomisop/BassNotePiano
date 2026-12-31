import { schedule } from "@netlify/functions";
import { prisma } from "../../src/lib/prisma";
import { runJob, purgeOldJobRuns } from "../../src/lib/jobRun";
import { expireSettledGroupStarts } from "../../src/lib/groupStartCleanup";
import { createNotification } from "../../src/lib/notifications";
import { expireDueCreditGrants, warnExpiringSoonCreditGrants } from "../../src/lib/creditLedger";
import { expireTimedDiscounts } from "../../src/lib/referrals";
import { purgeOldIdempotencyKeys } from "../../src/lib/idempotency";
import { purgeOldEmailLogs } from "../../src/lib/emailLog";
import { purgeStaleRows } from "../../src/lib/cleanup";
import { hasQueuedEmails, sendQueuedEmails } from "../../src/lib/emailOutbox";
import { sendTrialNotices } from "../../src/lib/trialNotices";
import { sendMakeupNudges } from "../../src/lib/callOuts";
import { autoApproveReadyScales } from "../../src/lib/scaleApproval";
import { sendAutoMessages } from "../../src/lib/autoMessages";
import { CREDITS_PER_CLASS, creditsLabelFromStored } from "../../src/lib/classCreditPricing";

// Runs daily at 09:00 UTC, off-hours, and deliberately ahead of
// payment-plan-reservations.ts (09:30) so a plan whose final cycle's
// credits expire this same morning is evaluated by that job with its grant
// already marked expired, not a stale "still live" read from earlier in the
// day. Also ahead of payment-plan-installments.ts (16:00), which is
// unrelated but staggered the same way practice-reminders.ts (15:00) and
// payment-plan-installments.ts already are.
//
// Two phases, same "upcoming, then overdue" shape payment-plan-
// installments.ts already uses for its own due/overdue reminders, mutually
// exclusive by construction (a grant's expiresAt is either still in the
// future, the warning phase's whole domain, or already past, the sweep
// phase's), so the two never double up on the same grant in one run.
// The job body is exported so the catch-up (src/lib/jobCatchUp.ts) can run it when a scheduled run was missed.
export const runCreditExpiry = () =>
  runJob("credit-expiry", async () => {
  // One shared instant for both phases (rather than each defaulting its own
  // `now` independently a few lines apart), keeps "expiring soon" and
  // "expired" strictly non-overlapping even at the exact millisecond a
  // grant's expiresAt falls between the two calls, not just almost always.
  const now = new Date();

  const warned = await warnExpiringSoonCreditGrants(now);
  for (const summary of warned) {
    const daysLeft = Math.max(1, Math.round((summary.expiresAt.getTime() - now.getTime()) / 86_400_000));
    await createNotification({
      userId: summary.userId,
      type: "CREDITS_EXPIRING_SOON",
      title: "Unused credits expiring soon",
      body: `${creditsLabelFromStored(summary.creditsRemaining)} from your payment plan ${
        summary.creditsRemaining === CREDITS_PER_CLASS ? "expires" : "expire"
      } in ${daysLeft} day${daysLeft === 1 ? "" : "s"}. Book a class before then to use ${summary.creditsRemaining === CREDITS_PER_CLASS ? "it" : "them"}.`,
      emailCategory: "payments",
    }).catch((err) => console.error(`CREDITS_EXPIRING_SOON notification failed for user ${summary.userId} (non-blocking):`, err));
  }

  const expired = await expireDueCreditGrants(now);
  for (const summary of expired) {
    await createNotification({
      userId: summary.userId,
      type: "CREDITS_EXPIRED",
      title: "Unused credits expired",
      body: `${creditsLabelFromStored(summary.creditsExpired)} expired at the end of its paid cycle.`,
      emailCategory: "payments",
    }).catch((err) => console.error(`CREDITS_EXPIRED notification failed for user ${summary.userId} (non-blocking):`, err));
  }

  const discountsEnded = await expireTimedDiscounts(now);
  console.log(`Timed discounts ended: ${discountsEnded}.`);

  const keysPurged = await purgeOldIdempotencyKeys(now);
  console.log(`Old once-only keys removed: ${keysPurged}.`);

  const emailLogsPurged = await purgeOldEmailLogs(now);
  console.log(`Email records older than 180 days removed: ${emailLogsPurged}.`);

  const jobRunsPurged = await purgeOldJobRuns(now);
  console.log(`Job run records older than 30 days removed: ${jobRunsPurged}.`);

  const stale = await purgeStaleRows(now);
  console.log(`Old Atom limit rows removed: ${stale.atomLimits}; old failed sign-ins: ${stale.failedLogins}; old markers: ${stale.markers}.`);

  // Safety net for announcement and message emails a background run did not finish.
  if (await hasQueuedEmails()) await sendQueuedEmails({ budgetMs: 8_000 }).catch((err) => console.error("Email outbox catch-up failed:", err));

  // Sign-in and verification codes are single use and expire within minutes; the rows were kept for ever (175 of 189 stale, 2026-11-02).
  const codesPurged = await prisma.verificationCode.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 7 * 86_400_000) } } });
  console.log(`Expired verification codes removed: ${codesPurged.count}.`);

  const groupStartsClosed = await expireSettledGroupStarts();
  console.log(`Settled group first payments closed: ${groupStartsClosed}.`);

  const trials = await sendTrialNotices(now);
  console.log(`Trial notices: ${trials.ending} ending soon, ${trials.ended} ended.`);

  // Makeups still to book (a class the studio canceled, or a call-out): reminded 3 and 10 days after the missed class.
  const makeupNudges = await sendMakeupNudges(now).catch((err) => {
    console.error("Makeup reminders failed:", err);
    return 0;
  });
  console.log(`Makeup reminders sent: ${makeupNudges}.`);

  // Messages the owner asked to have sent for them (both off unless turned on): a welcome, and one "we miss you".
  const auto = await sendAutoMessages(now).catch((err) => {
    console.error("Automatic messages failed:", err);
    return { welcomed: 0, missed: 0 };
  });
  console.log(`Automatic messages: ${auto.welcomed} welcomed, ${auto.missed} we miss you.`);

  // "Open the next scale by itself" (off unless the owner turned it on): students who are ready get their next scale.
  const scalesOpened = await autoApproveReadyScales().catch((err) => {
    console.error("Opening ready scales failed:", err);
    return 0;
  });
  console.log(`Next scales opened automatically: ${scalesOpened}.`);

  const totalExpired = expired.reduce((sum, s) => sum + s.creditsExpired, 0);
  console.log(
    `Credit expiry: warned ${warned.length} grant(s) expiring soon, expired ${expired.length} grant(s) totaling ${totalExpired} credit(s).`,
  );
  return { statusCode: 200 };
});

export const handler = schedule("0 9 * * *", async () => runCreditExpiry());

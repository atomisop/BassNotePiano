import { schedule } from "@netlify/functions";
import { restJob, runJob } from "../../src/lib/jobRun";
import { runCatchUps } from "../../src/lib/jobCatchUp";
import { runCreditExpiry } from "./credit-expiry";
import { runPaymentPlanReservations } from "./payment-plan-reservations";
import { runAdminDailySummary } from "./admin-daily-summary";
import { runAutoApprovals } from "./auto-approvals";
import { runMailChainProbe } from "./mail-chain-probe";

// Every 10 minutes: runs a daily job that was missed (see src/lib/jobCatchUp.ts). Quiet when nothing was missed. It has its own run
// so a slow catch-up never eats the watchdog's time, and it is itself watched (JOB_MAX_SILENCE_HOURS).
export const runJobCatchUp = () =>
  runJob("job-catch-up", async () => {
    const ran = await runCatchUps({
      "credit-expiry": runCreditExpiry,
      "payment-plan-reservations": runPaymentPlanReservations,
      "admin-daily-summary": runAdminDailySummary,
      "auto-approvals": runAutoApprovals,
      "mail-chain-probe": runMailChainProbe,
      // Nothing missed: no daily job can become late before the next slot's grace ends, so this server rests until then (at most
      // 90 minutes) instead of reading the run table every 10 minutes.
    }, new Date(), (next) => restJob("job-catch-up", next.getTime()));
    console.log(ran.length === 0 ? "Job catch-up: nothing missed." : `Job catch-up: ran ${ran.join(", ")} late.`);
    return { statusCode: 200, body: ran.length === 0 ? "idle" : "ran" };
  }, { quietWhen: (r) => r.body === "idle" });

export const handler = schedule("*/10 * * * *", async () => runJobCatchUp());

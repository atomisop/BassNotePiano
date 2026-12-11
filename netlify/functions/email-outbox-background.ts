import { sendQueuedEmails } from "../../src/lib/emailOutbox";
import { reportError } from "../../src/lib/reportError";

// A Netlify background function (the "-background" name makes it one): asked by kickEmailOutbox right after an announcement or a
// bulk message is queued, it answers at once and then has up to 15 minutes to send. It only ever sends what an admin already queued
// (rows in AppSetting), and only one runner sends at a time, so being asked twice is harmless. Whatever it cannot finish is carried on
// by the next ask or by the daily cleanup job (credit-expiry).
export const handler = async () => {
  try {
    await sendQueuedEmails({ budgetMs: 14 * 60_000 });
  } catch (err) {
    reportError(err, "Background email send failed");
  }
  return { statusCode: 202 };
};

import { after } from "next/server";
import { reportError } from "@/lib/reportError";

/**
 * Runs `work` after the response has gone back (T2): an approval or a credit change answers as soon as the money is recorded, and its
 * receipt, emails and bell notices follow. Next keeps the request's context for it (the Notify switch, `withStudentNotice`, still
 * applies) and Netlify keeps the function alive until it ends. Outside a request (a scheduled job, a test) there is no "after", so the
 * work runs right here, before this returns. A failure is reported, never thrown: the money part already happened.
 */
export async function runAfterResponse(label: string, work: () => Promise<unknown>): Promise<void> {
  const safe = async () => {
    try {
      await work();
    } catch (err) {
      reportError(err, label);
    }
  };
  try {
    after(safe);
  } catch {
    await safe();
  }
}

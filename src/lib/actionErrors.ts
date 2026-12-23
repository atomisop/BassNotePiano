import { revalidatePath } from "next/cache";
import { reportError } from "@/lib/reportError";

/**
 * What a server action tells the person when it catches an error. An error the code raised on purpose (a rule, a rate limit) is
 * shown as it is. Anything else is a bug or an outage: the person reads the plain fallback, and the error itself goes to GlitchTip
 * (reportError) so it is not lost in a server log nobody reads.
 */
export function knownOrReported(err: unknown, known: boolean, where: string, fallback = "That didn't go through. Try again in a moment, and if it keeps happening, message us."): string {
  if (known && err instanceof Error) {
    // "X just changed. Refresh and try again." means the screen is out of date: refresh it from here, so the person only tries again.
    if (/ just changed\. Refresh and try again\.$/.test(err.message)) {
      try {
        revalidatePath("/", "layout");
        return err.message.replace(/ Refresh and try again\.$/, " The screen now shows the latest, so check it and try again.");
      } catch {
        return err.message;
      }
    }
    return err.message;
  }
  reportError(err, where);
  return fallback;
}

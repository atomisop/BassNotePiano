import { reportError } from "@/lib/reportError";

/**
 * What a server action tells the person when it catches an error. An error the code raised on purpose (a rule, a rate limit) is
 * shown as it is. Anything else is a bug or an outage: the person reads the plain fallback, and the error itself goes to GlitchTip
 * (reportError) so it is not lost in a server log nobody reads.
 */
export function knownOrReported(err: unknown, known: boolean, where: string, fallback = "That didn't go through. Try again in a moment, and if it keeps happening, message us."): string {
  if (known && err instanceof Error) return err.message;
  reportError(err, where);
  return fallback;
}

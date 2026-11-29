/**
 * The studio's Zelle address, from ZELLE_HANDLE. Read on the server only.
 *
 * It used to fall back to "payments@yourplatform.com" when the variable was missing, so a deploy without it would have told students to
 * send real money to a placeholder address on a domain the studio does not own (audit S13, 2026-11-28). Without the variable the pay
 * screen now shows a sentence nobody can pay, and the error is reported once, so the owner hears about it.
 */
import { reportError } from "@/lib/reportError";
import { MISSING_ZELLE_HANDLE } from "@/lib/zelleHandleText";

export { MISSING_ZELLE_HANDLE };

let reported = false;

export function zelleHandle(): string {
  const value = process.env.ZELLE_HANDLE?.trim();
  if (value) return value;
  if (!reported) {
    reported = true;
    reportError(new Error("ZELLE_HANDLE is not set: the pay screen cannot show where to send money"), "zelleHandle");
  }
  return MISSING_ZELLE_HANDLE;
}

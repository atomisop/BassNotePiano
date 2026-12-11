/**
 * What "Send sign-up link" answers. When the email cannot go out (the mail service refused it, or a link already went today), it also
 * hands back the link itself and the person's phone, so the owner can copy it or text it right there instead of a dead end (T21).
 */
export type SignUpLinkResult = { ok: true; message: string } | { ok: false; error: string; link?: string; phone?: string | null };

/** The sign-up page with their address filled in, the same link the studio's email carries. */
export function signUpPath(email: string): string {
  return `/register?email=${encodeURIComponent(email.trim().toLowerCase())}`;
}

/** The text message body for "Text it". */
export function signUpTextBody(link: string): string {
  return `Create your Bass Note Piano account here: ${link}`;
}

/** An `sms:` link a phone opens with the message filled in, or null when there is no number to text. */
export function smsHref(phone: string | null | undefined, body: string): string | null {
  const dial = (phone ?? "").replace(/[^\d+]/g, "");
  if (dial.replace(/\D/g, "").length < 7) return null;
  return `sms:${dial}?&body=${encodeURIComponent(body)}`;
}

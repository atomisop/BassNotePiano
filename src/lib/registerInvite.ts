import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rateLimit";
import { ensureReferralCode } from "@/lib/referrals";
import { getAppUrl, sendPersonalEmail } from "@/lib/email";
import { logAudit } from "@/lib/audit";
import { reportError } from "@/lib/reportError";

/** What happened when a student asked us to email someone an invitation to create an account. */
export type RegisterInviteResult = "sent" | "exists" | "recent" | "invalid" | "failed";

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESEND_AFTER_MS = 14 * 24 * 60 * 60 * 1000;

/** Why they are asked: "classes" (a family plan or booking together, the default) or "parent" (a parent who wants to link to them). */
export type RegisterInvitePurpose = "classes" | "parent";

/**
 * The sender as the invitation names them: the first word of their name, letters only, at most 24 characters. The name on an account is free
 * text (up to 120 characters), and this email goes out under the studio's name, so a "name" like "Security alert: verify at evil.example"
 * must never reach the inbox as the studio's words (security audit S3, 2026-11-30).
 */
export function inviteSenderName(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  const clean = first.replace(/[^\p{L}'-]/gu, "").slice(0, 24);
  return clean.length >= 2 ? clean : "A student";
}

/**
 * The invitation's words. A parent's says what accepting means; the account is made with the invited address so the request can find it.
 * The subject is fixed and never carries the sender's name.
 */
export function registerInviteText(who: string, purpose: RegisterInvitePurpose): { subject: string; body: string; label: string } {
  if (purpose === "parent") {
    return {
      subject: "You are invited to Bass Note Piano",
      body: `${who} would like to be your parent account at Bass Note Piano, to help with your classes. Create an account with this email address and you will be asked to accept. Nothing is shared unless you say yes.`,
      label: "Create your account",
    };
  }
  return {
    subject: "You are invited to Bass Note Piano",
    body: `${who} would like you in their classes at Bass Note Piano. Create an account with this email address and they can add you.`,
    label: "Create your account",
  };
}

const markerKey = (email: string) => `register-invite:${createHash("sha256").update(email).digest("hex").slice(0, 32)}`;
/** The studio may send an applicant the sign-up link again the next day (a student's invitation waits 14). */
const STUDIO_RESEND_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Emails someone who has no account yet an invitation to create one, from a student who is setting up a family plan or booking for the
 * family. Never to an address that already has an account, at most one invitation to the same address every 14 days (whoever sends it),
 * and a daily limit per sender, so it cannot be used to mail strangers. The invitation carries the sender's own invite link.
 * `fromStudio`: the studio sending someone from the class form the sign-up link (Contacts). It comes from Bass Note Piano, opens sign-up with
 * their address filled in, carries no referral code, and may go again after a day.
 */
export async function sendRegisterInvite(senderId: string, rawEmail: string, opts: { fromStudio?: boolean; purpose?: RegisterInvitePurpose } = {}): Promise<RegisterInviteResult> {
  // Whether an address already has an account is an answer worth guarding, so even the "exists" and "recent" answers are limited.
  await consumeRateLimit(prisma, `register-invite-lookup:${senderId}`, { windowMinutes: 60, max: 30, message: "Too many tries. Please wait a while and try again." });
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_SHAPE.test(email) || email.length > 254) return "invalid";
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) return "exists";

  const marker = await prisma.appSetting.findUnique({ where: { key: markerKey(email) }, select: { value: true } });
  if (marker && Date.now() - Number(marker.value) < (opts.fromStudio ? STUDIO_RESEND_AFTER_MS : RESEND_AFTER_MS)) return "recent";

  await consumeRateLimit(prisma, `register-invite:${senderId}`, { windowMinutes: 24 * 60, max: 10, message: "Too many invitations today. Try again tomorrow." });

  const sender = await prisma.user.findUniqueOrThrow({ where: { id: senderId }, select: { name: true, email: true } });
  try {
    if (opts.fromStudio) {
      // From the studio itself (Contacts): no referral code, the address filled in.
      await sendPersonalEmail(email, "Create your Bass Note Piano account", "Your classes at Bass Note Piano are ready to set up. Create an account with this email address and we can choose your weekly time.", {
        link: { label: "Create your account", url: getAppUrl(`/register?email=${encodeURIComponent(email)}`) },
      });
    } else {
      const code = await ensureReferralCode(senderId);
      const who = inviteSenderName(sender.name);
      const text = registerInviteText(who, opts.purpose ?? "classes");
      await sendPersonalEmail(email, text.subject, text.body, {
        link: { label: text.label, url: getAppUrl(`/register?ref=${encodeURIComponent(code)}&email=${encodeURIComponent(email)}`) },
      });
    }
  } catch (err) {
    // The email service refused the address or is down: nothing was sent, so nothing is recorded and they can try again.
    reportError(err, "registerInvite");
    return "failed";
  }
  await prisma.appSetting.upsert({ where: { key: markerKey(email) }, create: { key: markerKey(email), value: String(Date.now()) }, update: { value: String(Date.now()) } });
  await logAudit({ actorId: senderId, actorEmail: sender.email, action: "invite.register", targetType: "Email", targetId: markerKey(email), detail: opts.fromStudio ? `Sent ${email} the studio's sign-up link` : `Invited ${email} to create an account` }).catch(() => undefined);
  return "sent";
}

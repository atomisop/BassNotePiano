import { prisma } from "@/lib/prisma";
import { assertParentOf } from "@/lib/parentLinks";
import { createAndSendCode, verifyCode } from "@/lib/verification";
import { consumeRateLimit, RateLimitError } from "@/lib/rateLimit";
import { isManagedChildEmail, isOfferEmail, normalizeOfferEmail } from "@/lib/planOfferRules";
import { sendPersonalEmail } from "@/lib/email";
import { logAudit } from "@/lib/audit";

/**
 * "Give your kid their own login" (Parent mode, a kid with no email of their own). The parent types the kid's email; a code is sent to
 * that inbox (the CHANGE_EMAIL purpose, so only someone who can read it can finish); the parent enters it and the address becomes the
 * kid's. The kid then signs in with "Email me a code". The parent still manages the account afterwards, as with any linked child, and
 * the link can now be ended like any other (they are no longer a kid with no way in).
 */

export class KidLoginError extends Error {}

async function managedKid(parentId: string, childId: string) {
  await assertParentOf(parentId, childId);
  const kid = await prisma.user.findUnique({ where: { id: childId }, select: { id: true, name: true, email: true } });
  if (!kid || !isManagedChildEmail(kid.email)) throw new KidLoginError("This kid already has their own email.");
  return kid;
}

async function checkFree(email: string): Promise<void> {
  if (!isOfferEmail(email) || isManagedChildEmail(email)) throw new KidLoginError("That email does not look right.");
  const taken = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
  if (taken) throw new KidLoginError("That email already has an account. Use another one.");
}

export async function startKidLogin(parentId: string, childId: string, rawEmail: string): Promise<void> {
  const email = normalizeOfferEmail(rawEmail);
  await managedKid(parentId, childId);
  try {
    await consumeRateLimit(prisma, `kid-login:${parentId}`, { windowMinutes: 60, max: 6, message: "Too many tries. Please wait a while." });
  } catch (err) {
    if (err instanceof RateLimitError) throw new KidLoginError(err.message);
    throw err;
  }
  await checkFree(email);
  const sent = await createAndSendCode({ email, userId: childId, purpose: "CHANGE_EMAIL", payload: { kidLogin: true, email } });
  if (!sent.ok) throw new KidLoginError("Could not send the code. Try again in a moment.");
}

export async function finishKidLogin(parentId: string, childId: string, rawEmail: string, code: string): Promise<{ name: string }> {
  const email = normalizeOfferEmail(rawEmail);
  const kid = await managedKid(parentId, childId);
  const checked = await verifyCode(email, "CHANGE_EMAIL", String(code ?? "").trim());
  if (!checked.ok) {
    throw new KidLoginError(
      checked.reason === "incorrect" ? "That code is not right." : checked.reason === "expired" ? "That code expired. Send a new one." : checked.reason === "too_many_attempts" ? "Too many tries. Send a new code." : "Send a code first.",
    );
  }
  // The code must be the one sent for THIS kid (a code for someone else's change of email does not move this account).
  if (checked.userId !== childId) throw new KidLoginError("That code is not for this kid. Send a new one.");
  await checkFree(email);
  const done = await prisma.user.updateMany({ where: { id: childId, email: kid.email }, data: { email, emailVerified: new Date() } });
  if (done.count !== 1) throw new KidLoginError("This kid's account just changed. Refresh and try again.");
  await logAudit({ actorId: parentId, action: "parent.kid-login", targetType: "User", targetId: childId, detail: `Gave ${kid.name ?? "their kid"} their own email` }).catch(() => undefined);
  const first = (kid.name ?? "").split(" ")[0] || "there";
  await sendPersonalEmail(
    email,
    "You can sign in to Bass Note Piano",
    "Your parent set up your own sign-in. Open the link, type this email and choose \"Email me a code instead\". Your lessons, practice and classes are all there.",
    { firstName: first, link: { label: "Sign in", url: `${(process.env.NEXTAUTH_URL ?? "https://www.bassnotepiano.com").replace(/\/+$/, "")}/login` } },
  ).catch((err) => console.error("Kid login email failed (non-blocking):", err));
  return { name: kid.name ?? "Your kid" };
}

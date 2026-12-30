import { prisma } from "@/lib/prisma";
import { assertParentOf } from "@/lib/parentLinks";
import { createAndSendCode, verifyCode } from "@/lib/verification";
import { consumeRateLimit, RateLimitError } from "@/lib/rateLimit";
import { isManagedChildEmail, isOfferEmail, managedChildEmail, normalizeOfferEmail } from "@/lib/planOfferRules";
import { randomBytes } from "crypto";
import { hasFirstAndLastName, MAX_PERSON_NAME_LENGTH } from "@/lib/studentName";
import { MAX_LINKED_CHILDREN } from "@/lib/parentLinks";
import { sendPersonalEmail } from "@/lib/email";
import { logAudit } from "@/lib/audit";
import { LATEST_ENTRY } from "@/lib/changelog";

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


/**
 * Parent mode: add a kid by name, with no email or account of their own. They get an account this parent manages (never-delivered
 * address, no password, linked and accepted at once: the parent is making it, so nobody else is being asked). The parent opens the kid's
 * profile from their menu, starts a plan for them, and can give them their own login later.
 */
export async function addKidByName(parentId: string, rawName: string): Promise<{ id: string; name: string }> {
  const name = String(rawName ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_PERSON_NAME_LENGTH);
  if (!hasFirstAndLastName(name)) throw new KidLoginError("Write your kid's first and last name.");
  const parent = await prisma.user.findUnique({ where: { id: parentId }, select: { role: true, bannedAt: true, email: true } });
  if (!parent || parent.bannedAt || parent.role !== "STUDENT") throw new KidLoginError("This account cannot add kids.");
  if (isManagedChildEmail(parent.email)) throw new KidLoginError("A kid's profile cannot add kids.");
  // A child account (someone else's kid) is not a parent.
  if (await prisma.parentLink.findFirst({ where: { childId: parentId, status: "ACCEPTED" }, select: { id: true } })) throw new KidLoginError("A child account cannot add kids.");
  try {
    await consumeRateLimit(prisma, `kid-add:${parentId}`, { windowMinutes: 60, max: 5, message: "Too many kids added at once. Please wait a while." });
  } catch (err) {
    if (err instanceof RateLimitError) throw new KidLoginError(err.message);
    throw err;
  }
  const links = await prisma.parentLink.findMany({ where: { parentId, status: { in: ["PENDING", "ACCEPTED"] } }, select: { child: { select: { name: true } } } });
  if (links.length >= MAX_LINKED_CHILDREN) throw new KidLoginError(`You can have up to ${MAX_LINKED_CHILDREN} kids linked.`);
  if (links.some((l) => (l.child.name ?? "").toLowerCase() === name.toLowerCase())) throw new KidLoginError(`${name} is already one of your kids.`);
  const now = new Date();
  const kid = await prisma.user.create({
    data: {
      email: managedChildEmail(randomBytes(8).toString("hex")),
      name,
      role: "STUDENT",
      emailVerified: now,
      onboardedAt: now,
      // A kid's profile skips the grown-up welcome tour and "What's new" (the parent opens it to use it).
      onboardingTourSeenAt: now,
      lastSeenPatchVersion: LATEST_ENTRY.version,
      parentLinksAsChild: { create: { parentId, status: "ACCEPTED", respondedAt: now } },
    },
    select: { id: true, name: true },
  });
  await logAudit({ actorId: parentId, action: "parent.kid-add", targetType: "User", targetId: kid.id, detail: `Added ${name} by name (no email)` }).catch(() => undefined);
  return { id: kid.id, name };
}

/**
 * The studio's side of "add a kid by name" (owner only, Parent links on the parent's page): a kid with no email of their own, made
 * under an account the studio already knows, such as a parent who signed up with their own email for a kid who had none. A first
 * name is enough (the parent pays, so a kid's name is never matched against a bank email). Same account as addKidByName makes:
 * managed, linked and accepted at once, opened from the parent's profile menu.
 */
export async function adminAddKidByName(adminId: string, parentId: string, rawName: string): Promise<{ id: string; name: string; parentName: string }> {
  const name = String(rawName ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_PERSON_NAME_LENGTH);
  if (!/\p{L}/u.test(name)) throw new KidLoginError("Write the kid's name.");
  const parent = await prisma.user.findUnique({ where: { id: parentId }, select: { role: true, bannedAt: true, email: true, name: true } });
  if (!parent || parent.bannedAt || parent.role !== "STUDENT") throw new KidLoginError("This account cannot have kids added.");
  if (isManagedChildEmail(parent.email)) throw new KidLoginError("This is a kid's profile. Add the kid on the parent's page.");
  if (await prisma.parentLink.findFirst({ where: { childId: parentId, status: "ACCEPTED" }, select: { id: true } })) throw new KidLoginError("This is a child account. Add the kid on the parent's page.");
  const links = await prisma.parentLink.findMany({ where: { parentId, status: { in: ["PENDING", "ACCEPTED"] } }, select: { child: { select: { name: true } } } });
  if (links.length >= MAX_LINKED_CHILDREN) throw new KidLoginError(`An account can have up to ${MAX_LINKED_CHILDREN} kids linked.`);
  if (links.some((l) => (l.child.name ?? "").toLowerCase() === name.toLowerCase())) throw new KidLoginError(`${name} is already one of their kids.`);
  const now = new Date();
  const kid = await prisma.user.create({
    data: {
      email: managedChildEmail(randomBytes(8).toString("hex")),
      name,
      role: "STUDENT",
      emailVerified: now,
      onboardedAt: now,
      onboardingTourSeenAt: now,
      lastSeenPatchVersion: LATEST_ENTRY.version,
      parentLinksAsChild: { create: { parentId, status: "ACCEPTED", respondedAt: now } },
    },
    select: { id: true },
  });
  await logAudit({ actorId: adminId, action: "parent.kid-add", targetType: "User", targetId: kid.id, detail: `The studio added ${name} by name (no email) under ${parent.email}` }).catch(() => undefined);
  return { id: kid.id, name, parentName: parent.name ?? parent.email };
}

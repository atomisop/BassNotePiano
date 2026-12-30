import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";
import { isManagedChildEmail, managedChildEmail } from "@/lib/planOfferRules";
import { MAX_PERSON_NAME_LENGTH } from "@/lib/studentName";
import { LATEST_ENTRY } from "@/lib/changelog";

/**
 * "This account has really been the kid's" (owner only, Parent links on the account's page). A parent signed up with their own email
 * for a kid who had none, so the account carries the kid's lessons, practice, credits, classes and plan under the parent's sign-in.
 * Nothing is copied from one account to another, because that is where things get lost. Instead the ACCOUNT ITSELF becomes the kid's
 * profile: it keeps its id and every record that hangs off it, takes the kid's name, and gives up its email, phone and password,
 * exactly like a kid added by name. A NEW account is made for the parent with that same email, phone and password, already linked as
 * the kid's parent. So the parent signs in exactly as before, lands on their own account, and opens the kid from the profile menu.
 *
 * Money follows the parent: the kid's running plan joins a parent plan the parent pays (same price, time, credits and bill dates),
 * names the bank knows the payer by move to the parent, and so does a payment lock. Anything the old account paid for or managed
 * for OTHER people (kids, groups, a second parent it asked) moves to the parent too. One transaction: all of it or none of it.
 */

export class AccountSplitError extends Error {}

export interface AccountSplitResult {
  kidId: string;
  kidName: string;
  parentId: string;
  parentName: string;
  /** The kid's running plan is now paid by the parent as a parent plan. */
  planMoved: boolean;
  /** A plan still waiting for its first payment was left as it is (it has no bill history to carry over). */
  planWaiting: boolean;
}

/** An empty kid profile of the same name (added by name a moment ago) is the one case that is safe to remove: it holds nothing. */
async function emptyKidOfSameName(parentId: string, name: string): Promise<string | null | "busy"> {
  const links = await prisma.parentLink.findMany({ where: { parentId, status: { in: ["PENDING", "ACCEPTED"] } }, select: { child: { select: { id: true, name: true, email: true, classCredits: true } } } });
  const same = links.map((l) => l.child).find((c) => (c.name ?? "").trim().toLowerCase() === name.toLowerCase());
  if (!same) return null;
  if (!isManagedChildEmail(same.email) || same.classCredits > 0) return "busy";
  const [plans, classes, payments, lessons, scales, practice] = await Promise.all([
    prisma.paymentPlan.count({ where: { userId: same.id } }),
    prisma.classBooking.count({ where: { studentId: same.id } }),
    prisma.zellePayment.count({ where: { userId: same.id } }),
    prisma.lessonProgress.count({ where: { userId: same.id } }),
    prisma.scaleProgress.count({ where: { userId: same.id } }),
    prisma.fingerPracticeDay.count({ where: { userId: same.id } }),
  ]);
  return plans + classes + payments + lessons + scales + practice > 0 ? "busy" : same.id;
}

export async function makeAccountTheKids(adminId: string, accountId: string, rawKidName: string): Promise<AccountSplitResult> {
  const kidName = String(rawKidName ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_PERSON_NAME_LENGTH);
  if (!/\p{L}/u.test(kidName)) throw new AccountSplitError("Write the kid's name.");

  const account = await prisma.user.findUnique({
    where: { id: accountId },
    select: { id: true, name: true, email: true, emailCanonical: true, emailVerified: true, passwordHash: true, phone: true, phoneVerifiedAt: true, pendingPhone: true, role: true, bannedAt: true, paymentLockedAt: true },
  });
  if (!account) throw new AccountSplitError("That account no longer exists.");
  if (account.role !== "STUDENT") throw new AccountSplitError("A staff account cannot become a kid's profile.");
  if (account.bannedAt) throw new AccountSplitError("This account is banned. Lift the ban before changing whose it is.");
  if (isManagedChildEmail(account.email)) throw new AccountSplitError("This is already a kid's profile.");
  if (await prisma.parentLink.findFirst({ where: { childId: accountId, status: "ACCEPTED" }, select: { id: true } })) throw new AccountSplitError("This account already has a parent, so it is already a kid's account.");
  const parentName = (account.name ?? "").trim();
  if (!parentName) throw new AccountSplitError("Give this account the parent's name first (Edit details), then move it.");
  if (parentName.toLowerCase() === kidName.toLowerCase()) throw new AccountSplitError("The kid's name is the same as the name on the account. Change the account's name to the parent's first (Edit details), so each has their own.");

  const spare = await emptyKidOfSameName(accountId, kidName);
  if (spare === "busy") throw new AccountSplitError(`${kidName} already has a profile under this account with classes, credits or lessons on it, so the two cannot be joined here.`);

  const plans = await prisma.paymentPlan.findMany({ where: { userId: accountId, status: "ACTIVE" }, select: { id: true, familyGroupId: true, installmentsPaid: true } });
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    // The lock every other change to this person takes, so a payment or a booking landing at this moment waits its turn.
    await tx.$executeRaw`SELECT 1 FROM "User" WHERE id = ${accountId} FOR UPDATE`;
    if (spare) await tx.user.delete({ where: { id: spare } });

    // 1. The account becomes the kid's profile: no way in of its own, and every open session ends.
    await tx.user.update({
      where: { id: accountId },
      data: {
        name: kidName,
        email: managedChildEmail(randomBytes(8).toString("hex")),
        emailCanonical: null,
        passwordHash: null,
        phone: null,
        phoneVerifiedAt: null,
        pendingPhone: null,
        paymentLockedAt: null,
        sessionVersion: { increment: 1 },
      },
    });
    await tx.verificationCode.deleteMany({ where: { OR: [{ userId: accountId }, { email: account.email }], consumedAt: null } });
    await tx.knownDevice.deleteMany({ where: { userId: accountId } });

    // 2. The parent's own account, with the sign-in the old one had.
    const parent = await tx.user.create({
      data: {
        name: parentName,
        email: account.email,
        emailCanonical: account.emailCanonical,
        emailVerified: account.emailVerified ?? now,
        passwordHash: account.passwordHash,
        phone: account.phone,
        phoneVerifiedAt: account.phoneVerifiedAt,
        pendingPhone: account.pendingPhone,
        paymentLockedAt: account.paymentLockedAt,
        role: "STUDENT",
        onboardedAt: now,
        onboardingTourSeenAt: now,
        lastSeenPatchVersion: LATEST_ENTRY.version,
      },
      select: { id: true },
    });

    // 3. What the old account did AS A GROWN-UP goes with the grown-up: kids it manages, a second parent it asked, groups it pays
    //    for, the names its bank knows it by, and the phones that get its reminders.
    await tx.parentLink.updateMany({ where: { parentId: accountId }, data: { parentId: parent.id } });
    await tx.coParentInvite.updateMany({ where: { parentId: accountId }, data: { parentId: parent.id } });
    await tx.familyPlanGroup.updateMany({ where: { payerId: accountId }, data: { payerId: parent.id } });
    await tx.payerAlias.updateMany({ where: { userId: accountId }, data: { userId: parent.id } });
    await tx.pushSubscription.updateMany({ where: { userId: accountId }, data: { userId: parent.id } });

    // 4. The parent manages the kid from now on.
    await tx.parentLink.create({ data: { parentId: parent.id, childId: accountId, status: "ACCEPTED", respondedAt: now } });

    // 5. The kid's running plan is paid by the parent: a parent plan of one, at the price, time and dates it already has.
    let planMoved = false;
    let planWaiting = false;
    for (const plan of plans) {
      if (plan.familyGroupId) {
        planMoved = true; // already in a group this account paid for; step 3 made the parent its payer
        continue;
      }
      if (plan.installmentsPaid < 1) {
        planWaiting = true;
        continue;
      }
      const group = await tx.familyPlanGroup.create({ data: { payerId: parent.id, kind: "PARENT" } });
      await tx.paymentPlan.update({ where: { id: plan.id }, data: { familyGroupId: group.id } });
      planMoved = true;
    }
    return { parentId: parent.id, planMoved, planWaiting };
  });

  await logAudit({
    actorId: adminId,
    action: "account.make-kid",
    targetType: "User",
    targetId: accountId,
    detail: `Made this account ${kidName}'s profile and gave ${parentName} (${account.email}) a parent account${result.planMoved ? "; the plan is now paid by the parent" : ""}`,
  }).catch(() => undefined);

  const first = kidName.split(" ")[0];
  await createNotification({
    userId: result.parentId,
    type: "PARENT_LINK_ACCEPTED",
    emailCategory: "roleUpdates",
    title: `${first} now has their own profile`,
    body: `We set your account up as a parent account. ${first}'s lessons, practice, credits and classes are on ${first}'s own profile now, and nothing was lost. Sign in with the same email and password as before, then tap your profile picture and choose ${first} to open their profile. Bills still come to you.`,
    cta: { label: "Open Parent mode", path: "/parent" },
  }).catch((err) => console.error("Account split notice failed (non-blocking):", err));

  return { kidId: accountId, kidName, parentId: result.parentId, parentName, ...{ planMoved: result.planMoved, planWaiting: result.planWaiting } };
}

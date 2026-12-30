import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerSession: async () => null, getServerAuthSession: async () => null, authOptions: {} }));
import { AccountSplitError, makeAccountTheKids } from "@/lib/accountSplit";
import { adminAddKidByName } from "@/lib/kidLogin";
import { assertParentOf, managedChildrenOf } from "@/lib/parentLinks";
import { listParentBills } from "@/lib/parentChildren";
import { findMoneyIssues } from "@/lib/moneyCheck";
import { isManagedChildEmail } from "@/lib/planOfferRules";
import { canonicalEmail } from "@/lib/canonicalEmail";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("spl");
const DAY = 86_400_000;
const ids: string[] = [];
const scheduleIds: string[] = [];

/** A parent who signed up with their own email for a kid: the account carries the kid's classes, credits and plan. */
async function sharedAccount(label: string, extra: Record<string, unknown> = {}) {
  const u = await makeUser(`${tag}${label}`, "Dawit Montero", { emailVerified: new Date(), onboardedAt: new Date(), passwordHash: `hash-${label}`, classCredits: 6, ...extra });
  await prisma.user.update({ where: { id: u.id }, data: { emailCanonical: canonicalEmail(u.email) } });
  ids.push(u.id);
  return u;
}

afterAll(async () => {
  const links = await prisma.parentLink.findMany({ where: { OR: [{ parentId: { in: ids } }, { childId: { in: ids } }] }, select: { parentId: true, childId: true } });
  const all = [...new Set([...ids, ...links.flatMap((l) => [l.parentId, l.childId])])];
  await prisma.parentLink.deleteMany({ where: { OR: [{ parentId: { in: all } }, { childId: { in: all } }] } });
  await prisma.notification.deleteMany({ where: { userId: { in: all } } });
  await prisma.mailMessage.deleteMany({ where: { userId: { in: all } } }).catch(() => undefined);
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: all } }, { targetId: { in: all } }] } });
  await prisma.classBooking.deleteMany({ where: { studentId: { in: all } } });
  await prisma.creditGrant.deleteMany({ where: { userId: { in: all } } });
  await prisma.zellePayment.deleteMany({ where: { userId: { in: all } } });
  await prisma.paymentPlan.deleteMany({ where: { userId: { in: all } } });
  await prisma.familyPlanGroup.deleteMany({ where: { payerId: { in: all } } });
  await prisma.payerAlias.deleteMany({ where: { userId: { in: all } } });
  await prisma.classSchedule.deleteMany({ where: { id: { in: scheduleIds } } });
  await prisma.user.deleteMany({ where: { id: { in: all } } });
});

describe("Transfer history: an account that was really the kid's becomes the kid's profile", () => {
  it("keeps every record on the kid, gives the parent the same sign-in, and has the parent pay the plan", async () => {
    const owner = await makeUser(`${tag}owner`, "Owner Person", { role: "ADMIN" });
    ids.push(owner.id);
    const account = await sharedAccount("a");
    const email = account.email;
    const schedule = await prisma.classSchedule.create({ data: { dayOfWeek: 3, startTime: "05:10", durationMin: 45, creditCost: 2, label: `${tag} split` } });
    scheduleIds.push(schedule.id);
    const plan = await prisma.paymentPlan.create({
      data: { userId: account.id, cadence: "MIN_60_WEEKLY", term: "TERM_6", installmentAmountCents: 17999, creditsPerInstallment: 8, termMonths: 6, installmentsPaid: 2, nextDueDate: new Date(Date.now() + 20 * DAY), reservedScheduleId: schedule.id, reservedChunkIndex: 0 },
    });
    await prisma.zellePayment.create({ data: { userId: account.id, purpose: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: plan.id, installmentNumber: 1, amountCents: 17999, zelleHandle: "t", status: "VERIFIED" } });
    await prisma.zellePayment.create({ data: { userId: account.id, purpose: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: plan.id, installmentNumber: 2, amountCents: 17999, zelleHandle: "t", status: "VERIFIED" } });
    const at = new Date(Date.now() + 3 * DAY);
    const booking = await prisma.classBooking.create({ data: { studentId: account.id, scheduleId: schedule.id, occurrenceDate: new Date(at.toISOString().slice(0, 10)), scheduledAt: at, creditsSpent: 2, status: "SCHEDULED", reservedByPlanId: plan.id } });
    await prisma.creditGrant.create({ data: { userId: account.id, source: "PAYMENT_PLAN_INSTALLMENT", creditsGranted: 8, creditsRemaining: 6, expiresAt: new Date(Date.now() + 20 * DAY) } });
    await prisma.payerAlias.create({ data: { userId: account.id, name: "DAWIT T MONTERO" } });

    const done = await makeAccountTheKids(owner.id, account.id, " Yosef ");
    expect(done).toMatchObject({ kidId: account.id, kidName: "Yosef", parentName: "Dawit Montero", planMoved: true, planWaiting: false });

    // The same row is now the kid: its name, no way in of its own, every open session ended, and everything still on it.
    const kid = await prisma.user.findUniqueOrThrow({ where: { id: account.id } });
    expect(kid.name).toBe("Yosef");
    expect(isManagedChildEmail(kid.email)).toBe(true);
    expect(kid.passwordHash).toBeNull();
    expect(kid.phone).toBeNull();
    expect(kid.sessionVersion).toBe(account.sessionVersion + 1);
    expect(kid.classCredits).toBe(6);
    expect((await prisma.classBooking.findUniqueOrThrow({ where: { id: booking.id } })).studentId).toBe(kid.id);
    expect(await prisma.creditGrant.count({ where: { userId: kid.id, creditsRemaining: 6 } })).toBe(1);
    expect(await prisma.zellePayment.count({ where: { userId: kid.id, status: "VERIFIED" } })).toBe(2);

    // The parent has the email and the very same password, and manages the kid.
    const parent = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(parent.id).toBe(done.parentId);
    expect(parent.id).not.toBe(kid.id);
    expect(parent).toMatchObject({ name: "Dawit Montero", passwordHash: "hash-a", role: "STUDENT", emailCanonical: canonicalEmail(email) });
    expect(parent.emailVerified).not.toBeNull();
    await expect(assertParentOf(parent.id, kid.id)).resolves.toBeUndefined();
    expect((await managedChildrenOf(parent.id)).map((c) => c.id)).toEqual([kid.id]);

    // The plan is the same plan (price, dates, bills paid, weekly time), now in a parent plan the parent pays.
    const moved = await prisma.paymentPlan.findUniqueOrThrow({ where: { id: plan.id }, include: { familyGroup: true } });
    expect(moved).toMatchObject({ userId: kid.id, status: "ACTIVE", installmentAmountCents: 17999, installmentsPaid: 2, reservedScheduleId: schedule.id });
    expect(moved.nextDueDate.getTime()).toBe(plan.nextDueDate.getTime());
    expect(moved.familyGroup).toMatchObject({ kind: "PARENT", payerId: parent.id });
    // The bank's name for the payer goes with the payer.
    expect(await prisma.payerAlias.count({ where: { userId: parent.id, name: "DAWIT T MONTERO" } })).toBe(1);
    expect(await prisma.payerAlias.count({ where: { userId: kid.id } })).toBe(0);
    // The parent is shown the kid's next bill when it opens, and the money check finds nothing odd.
    const bills = await listParentBills(parent.id, "t");
    expect(bills.every((b) => b.childIds.includes(kid.id))).toBe(true);
    expect((await findMoneyIssues()).filter((i) => i.personId === kid.id || i.personId === parent.id)).toHaveLength(0);

    // It cannot be run twice, and the parent's new account is not a kid's profile.
    await expect(makeAccountTheKids(owner.id, kid.id, "Yosef")).rejects.toBeInstanceOf(AccountSplitError);
  });

  it("removes an empty profile of the same name added a moment ago, and refuses when names or accounts do not fit", async () => {
    const owner = await makeUser(`${tag}owner2`, "Owner Person", { role: "ADMIN" });
    ids.push(owner.id);
    const account = await sharedAccount("b");
    const empty = await adminAddKidByName(owner.id, account.id, "Yosef");
    const done = await makeAccountTheKids(owner.id, account.id, "yosef");
    expect(await prisma.user.findUnique({ where: { id: empty.id } })).toBeNull();
    // One Yosef, under the parent's new account.
    expect((await managedChildrenOf(done.parentId)).map((c) => c.id)).toEqual([account.id]);

    const same = await sharedAccount("c");
    await expect(makeAccountTheKids(owner.id, same.id, "dawit montero")).rejects.toThrow(/same as the name on the account/);
    await expect(makeAccountTheKids(owner.id, same.id, " 12 ")).rejects.toThrow(/Write the kid's name/);
    await expect(makeAccountTheKids(owner.id, owner.id, "Yosef")).rejects.toThrow(/staff account/);
    // Nothing changed for the refused one.
    expect((await prisma.user.findUniqueOrThrow({ where: { id: same.id } })).email).toBe(same.email);
  });

  it("carries the kids and groups the account already looked after over to the parent", async () => {
    const owner = await makeUser(`${tag}owner3`, "Owner Person", { role: "ADMIN" });
    ids.push(owner.id);
    const account = await sharedAccount("d");
    const sister = await adminAddKidByName(owner.id, account.id, "Sara");
    const group = await prisma.familyPlanGroup.create({ data: { payerId: account.id, kind: "PARENT" } });
    const done = await makeAccountTheKids(owner.id, account.id, "Yosef");
    await expect(assertParentOf(done.parentId, sister.id)).resolves.toBeUndefined();
    expect((await prisma.familyPlanGroup.findUniqueOrThrow({ where: { id: group.id } })).payerId).toBe(done.parentId);
    // The kid's profile looks after nobody.
    expect(await prisma.parentLink.count({ where: { parentId: account.id } })).toBe(0);
  });
});

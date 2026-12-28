import { prisma } from "@/lib/prisma";
import { getPricingConfig } from "@/lib/pricing";
import { discountedPlanPriceCents } from "@/lib/classCreditPricing";
import { getDiscountPercent, getPersonalDiscount } from "@/lib/accountDiscounts";
import { groupShareCents, sharedClassPriceCents } from "@/lib/groupShares";
import { noticePlanUpdated } from "@/lib/studentNotices";
import { logAudit } from "@/lib/audit";
import { reportError } from "@/lib/reportError";

/**
 * The shared class discount follows the schedule by itself. People of one group or parent plan who keep the SAME weekly time take one
 * class together and each get the discount (Billing > Prices, "Shared class discount"); someone who no longer shares a time loses
 * it. Run after anything that moves or ends a plan's weekly time, so the owner never has to remember the switch. The owner's own
 * switch in Plan settings still works for cases this cannot see (two people on separate plans of their own).
 *
 * A price changes from the next bill; a bill already open is left as it was asked for.
 */

type Slot = { scheduleId: string | null; chunkIndex: number | null };

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** What a plan's price becomes with the discount on (`base` is the price before it) or off. Null when on would not lower it. */
export async function sharedClassPrice(
  plan: { userId: string; term: string; familyGroupId: string | null; listAmountCents: number | null; installmentAmountCents: number; sharedClassListCents: number | null },
  on: boolean,
): Promise<{ price: number; nextBase: number; base: number } | null> {
  const base = plan.listAmountCents ?? plan.installmentAmountCents;
  let nextBase: number;
  if (on) {
    const rate = (await getPricingConfig()).sharedClassDiscountRate;
    if (!(rate > 0) || base <= 0) return null;
    nextBase = sharedClassPriceCents(base, rate);
    if (nextBase >= base) return null;
  } else {
    if (plan.sharedClassListCents === null) return null;
    nextBase = plan.sharedClassListCents;
  }
  // What is theirs alone still applies on top: a scholarship on a group plan (groupShares.ts), any personal discount on a solo plan.
  const price = plan.familyGroupId
    ? groupShareCents(nextBase, plan.term, (await getPersonalDiscount(plan.userId)).scholarshipPercent)
    : discountedPlanPriceCents(nextBase, await getDiscountPercent(plan.userId, plan.term));
  return { price, nextBase, base };
}

/** Brings these plans' discount in line with who they share a weekly time with now. `mayTurnOn` false only ever takes it away. */
async function refresh(planIds: string[], mayTurnOn: boolean): Promise<void> {
  for (const id of new Set(planIds)) {
    const plan = await prisma.paymentPlan.findUnique({ where: { id }, include: { familyGroup: { select: { payerId: true } }, user: { select: { name: true } } } });
    if (!plan || plan.status !== "ACTIVE" || !plan.familyGroupId) continue;
    const shares =
      plan.reservedScheduleId !== null &&
      (await prisma.paymentPlan.count({
        where: { familyGroupId: plan.familyGroupId, status: "ACTIVE", id: { not: plan.id }, reservedScheduleId: plan.reservedScheduleId, reservedChunkIndex: plan.reservedChunkIndex },
      })) > 0;
    const has = plan.sharedClassListCents !== null;
    if (shares === has || (shares && !mayTurnOn)) continue;
    const next = await sharedClassPrice(plan, shares);
    if (!next) continue;
    // Only the plan as it was read: two moves at once never apply the change twice.
    const done = await prisma.paymentPlan.updateMany({
      where: { id: plan.id, status: "ACTIVE", sharedClassListCents: plan.sharedClassListCents, installmentAmountCents: plan.installmentAmountCents },
      data: { installmentAmountCents: next.price, listAmountCents: next.price < next.nextBase ? next.nextBase : null, sharedClassListCents: shares ? next.base : null },
    });
    if (done.count !== 1) continue;
    await logAudit({ actorId: null, action: "plan.shared-class", targetType: "PaymentPlan", targetId: plan.id, detail: `Shared class discount ${shares ? "on" : "off"} by itself (weekly time changed): ${usd(plan.installmentAmountCents)} to ${usd(next.price)} a bill` }).catch(() => undefined);
    // The person who pays is told (the parent or group payer; a person on their own plan is the payer).
    const payerId = plan.familyGroup?.payerId ?? plan.userId;
    const who = payerId === plan.userId ? "Your" : `${(plan.user.name ?? "A family member").split(" ")[0]}'s`;
    const priceWords = next.price === 0 ? "covered by a scholarship" : `${usd(next.price)} every 28 days`;
    await noticePlanUpdated({
      userId: payerId,
      title: shares ? "Shared class discount added" : "Shared class discount ended",
      body: shares
        ? `${who} weekly class is now taken together with a family member, so from the next bill that plan is ${priceWords} instead of ${usd(plan.installmentAmountCents)}.`
        : `${who} weekly class is no longer taken together with a family member, so from the next bill that plan is ${priceWords} instead of ${usd(plan.installmentAmountCents)}.`,
    }).catch((err) => console.error("Shared class notice failed (non-blocking):", err));
  }
}

async function matesAt(groupId: string, slot: Slot, exceptPlanId: string): Promise<string[]> {
  if (!slot.scheduleId || slot.chunkIndex === null) return [];
  const rows = await prisma.paymentPlan.findMany({ where: { familyGroupId: groupId, status: "ACTIVE", id: { not: exceptPlanId }, reservedScheduleId: slot.scheduleId, reservedChunkIndex: slot.chunkIndex }, select: { id: true } });
  return rows.map((r) => r.id);
}

/** After a plan's weekly time moved: the plan and whoever it shares with now may gain the discount; whoever it left may lose it. Never throws. */
export async function syncSharedClassAfterMove(planId: string, oldSlot: Slot): Promise<void> {
  try {
    const plan = await prisma.paymentPlan.findUnique({ where: { id: planId }, select: { id: true, familyGroupId: true, reservedScheduleId: true, reservedChunkIndex: true } });
    if (!plan?.familyGroupId) return;
    const left = await matesAt(plan.familyGroupId, oldSlot, plan.id);
    const joined = await matesAt(plan.familyGroupId, { scheduleId: plan.reservedScheduleId, chunkIndex: plan.reservedChunkIndex }, plan.id);
    await refresh([plan.id, ...joined], true);
    await refresh(left, false);
  } catch (err) {
    reportError(err, "shared class discount after a weekly time move");
  }
}

/** After a plan ended or left its group: whoever shared its weekly time and now has it alone loses the discount. Never throws. */
export async function syncSharedClassAfterLeave(groupId: string | null, slot: Slot, leftPlanId: string): Promise<void> {
  if (!groupId) return;
  try {
    await refresh(await matesAt(groupId, slot, leftPlanId), false);
  } catch (err) {
    reportError(err, "shared class discount after a plan ended");
  }
}

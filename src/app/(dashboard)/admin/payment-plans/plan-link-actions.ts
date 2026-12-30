"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { getPricingConfig } from "@/lib/pricing";
import { knownOrReported } from "@/lib/actionErrors";
import { ClassScheduleError } from "@/lib/classScheduleManage";
import { addPlanLinkTime, cancelPlanOffer, createPlanOffer, getPlanLinkContext, PlanOfferError, renewPlanOfferLink, searchPlanLinkPeople, type CreatedPlanOffer, type PlanLinkContext, type PlanLinkPerson } from "@/lib/planOffers";
import { parseOfferTerm, parsePlanOfferDetails, quotePlanOffer, type OfferQuote } from "@/lib/planOfferRules";

// Server Actions are their own endpoints: the owner check here is the real one, not the page's.
async function requireOwner() {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/admin/payment-plans?section=links");
  if (session.user.role !== "ADMIN" || !isOwnerEmail(session.user.email)) redirect("/dashboard");
  return session.user;
}

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

export async function planLinkContextAction(email: string): Promise<Result<{ context: PlanLinkContext }>> {
  await requireOwner();
  try {
    return { ok: true, context: await getPlanLinkContext(email) };
  } catch (err) {
    return { ok: false, error: knownOrReported(err, err instanceof PlanOfferError, "plan links", "Could not look that up.") };
  }
}

/** The builder's "who pays" search, by name, email or phone. Owner only, like everything here. */
export async function planLinkSearchAction(query: string): Promise<PlanLinkPerson[]> {
  await requireOwner();
  try {
    return await searchPlanLinkPeople(query);
  } catch (err) {
    knownOrReported(err, false, "plan links", "Could not search.");
    return [];
  }
}

/** The price as the builder shows it while the owner picks: the plain price, which a scholarship or personal discount only lowers. */
export async function planLinkQuoteAction(input: { email: string; term: string; details: unknown }): Promise<Result<{ quote: OfferQuote }>> {
  await requireOwner();
  const term = parseOfferTerm(input.term);
  if (!term) return { ok: false, error: "Pick 1 Month, 3 Months or 6 Months." };
  const details = parsePlanOfferDetails(input.details, input.email);
  if ("error" in details) return { ok: false, error: details.error };
  return { ok: true, quote: quotePlanOffer(details, term, await getPricingConfig()) };
}

export async function createPlanLinkAction(input: { email: string; term: string; details: unknown; note: string; sendEmail: boolean }): Promise<Result<{ created: CreatedPlanOffer }>> {
  const owner = await requireOwner();
  try {
    const created = await createPlanOffer(owner.id, input);
    revalidatePath("/admin/payment-plans");
    return { ok: true, created };
  } catch (err) {
    return { ok: false, error: knownOrReported(err, err instanceof PlanOfferError, "plan links", "Could not make the link.") };
  }
}

export async function renewPlanLinkAction(offerId: string, sendEmail: boolean): Promise<Result<{ url: string; emailed: boolean }>> {
  const owner = await requireOwner();
  try {
    const out = await renewPlanOfferLink(owner.id, offerId, { sendEmail });
    revalidatePath("/admin/payment-plans");
    return { ok: true, ...out };
  } catch (err) {
    return { ok: false, error: knownOrReported(err, err instanceof PlanOfferError, "plan links", "Could not make a new link.") };
  }
}

export async function cancelPlanLinkAction(offerId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const owner = await requireOwner();
  try {
    await cancelPlanOffer(owner.id, offerId);
    revalidatePath("/admin/payment-plans");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: knownOrReported(err, err instanceof PlanOfferError, "plan links", "Could not cancel the link.") };
  }
}

/** "Another time…" in the builder: make (or find) that weekly time now and hand back the refreshed choices with it picked. */
export async function planLinkAddTimeAction(email: string, time: { dayOfWeek: number; startTime: string }): Promise<Result<{ context: PlanLinkContext; key: string | null; created: boolean }>> {
  const owner = await requireOwner();
  try {
    const made = await addPlanLinkTime(owner.id, String(email), { dayOfWeek: Number(time?.dayOfWeek), startTime: String(time?.startTime ?? "") });
    if (made.created) revalidatePath("/", "layout");
    return { ok: true, ...made };
  } catch (err) {
    return { ok: false, error: knownOrReported(err, err instanceof PlanOfferError || err instanceof ClassScheduleError, "plan links", "Could not add that time.") };
  }
}

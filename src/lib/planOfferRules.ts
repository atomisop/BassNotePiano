import type { PaymentPlanTerm } from "@prisma/client";
import { sharedClassPriceCents, sharesWeeklyTime } from "@/lib/groupShares";
import {
  calculateFamilyBundleTotal,
  calculatePaymentPlanRate,
  isPlanTermOffered,
  MAX_FAMILY_MEMBERS,
  OFFERED_PLAN_CADENCE,
  type PricingConfig,
} from "@/lib/classCreditPricing";

/**
 * Plan links (Billing > Plans > Plan links): the rules with no database in them. What a link holds, how it is checked, what it
 * costs, and the never-delivered address a child account gets when the parent has no email for them. Database work is in
 * planOffers.ts.
 */

/** How long a plan link stays open. */
export const PLAN_OFFER_DAYS = 14;

/** One weekly time and the Eastern date of its first class (YYYY-MM-DD, on that weekday). */
export interface OfferSlot {
  scheduleId: string;
  chunkIndex: number;
  firstClassDate: string;
}

/**
 * A child on a parent plan. A first name is enough. `email` is null when the parent has none for them (the usual case): the child
 * then gets an account the parent manages.
 */
export interface OfferChild extends OfferSlot {
  name: string;
  email: string | null;
}

/** Someone else on a group plan. They need their own account and say yes to the group themselves. */
export interface OfferMember {
  name: string;
  email: string;
}

export type PlanOfferDetails =
  | { kind: "SOLO"; self: OfferSlot }
  /** `self` is the parent's own weekly time when they learn too, else null. */
  | { kind: "PARENT"; children: OfferChild[]; self: OfferSlot | null }
  /** The weekly time is the payer's own (the others book their own class times), as with every group plan. */
  | { kind: "GROUP"; members: OfferMember[]; self: OfferSlot };

export type PlanOfferKindName = PlanOfferDetails["kind"];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeOfferEmail(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

export function isOfferEmail(email: string): boolean {
  return email.length <= 254 && EMAIL.test(email);
}

const cleanName = (raw: unknown) => (typeof raw === "string" ? raw.trim().replace(/\s+/g, " ").slice(0, 120) : "");

function parseSlot(raw: unknown, who: string): OfferSlot | { error: string } {
  const s = (raw ?? {}) as Record<string, unknown>;
  if (typeof s.scheduleId !== "string" || !s.scheduleId || !Number.isInteger(s.chunkIndex) || (s.chunkIndex as number) < 0) {
    return { error: `Pick a weekly time for ${who}.` };
  }
  if (typeof s.firstClassDate !== "string" || !YMD.test(s.firstClassDate)) return { error: `Pick the first class for ${who}.` };
  return { scheduleId: s.scheduleId, chunkIndex: s.chunkIndex as number, firstClassDate: s.firstClassDate };
}

const slotKey = (s: OfferSlot) => `${s.scheduleId}:${s.chunkIndex}`;

/**
 * Checks what the owner typed (or what a stored link holds) and returns it cleaned up, or the first plain reason it cannot be a link.
 * `payerEmail` is the person the link is for.
 */
export function parsePlanOfferDetails(raw: unknown, payerEmail: string): PlanOfferDetails | { error: string } {
  const d = (raw ?? {}) as Record<string, unknown>;
  const payer = normalizeOfferEmail(payerEmail);
  if (d.kind === "SOLO") {
    const self = parseSlot(d.self, "them");
    return "error" in self ? self : { kind: "SOLO", self };
  }
  if (d.kind === "PARENT") {
    const list = Array.isArray(d.children) ? d.children : [];
    if (list.length < 1) return { error: "Add at least one child." };
    const children: OfferChild[] = [];
    for (const [i, entry] of list.entries()) {
      const c = (entry ?? {}) as Record<string, unknown>;
      const name = cleanName(c.name);
      const label = name || `child ${i + 1}`;
      // A first name is enough: the parent pays, so a kid's name is never matched against a bank email.
      if (!/[^\d!-\/:-@[-`{-~\s]/.test(name)) return { error: `Write ${label}'s name.` };
      const email = normalizeOfferEmail(c.email) || null;
      if (email && !isOfferEmail(email)) return { error: `${label}'s email does not look right. Leave it empty if they have none.` };
      if (email && email === payer) return { error: `${label} needs their own email, or none.` };
      const slot = parseSlot(c, label);
      if ("error" in slot) return slot;
      children.push({ name, email, ...slot });
    }
    const emails = children.map((c) => c.email).filter((e): e is string => Boolean(e));
    if (new Set(emails).size !== emails.length) return { error: "Two children have the same email." };
    const names = children.map((c) => c.name.toLowerCase());
    if (new Set(names).size !== names.length) return { error: "Two children have the same name." };
    let self: OfferSlot | null = null;
    if (d.self) {
      const parsed = parseSlot(d.self, "the parent");
      if ("error" in parsed) return parsed;
      self = parsed;
    }
    // Two people on one weekly time is allowed here: the owner builds the link, and people of one family on the same time share one
    // class (one seat), exactly as a group plan's members do. sharedOfferTimes says who shares, so the screens can show it.
    const slots = [...children, ...(self ? [self] : [])];
    if (slots.length > MAX_FAMILY_MEMBERS) return { error: `A plan can have up to ${MAX_FAMILY_MEMBERS} people.` };
    return { kind: "PARENT", children, self };
  }
  if (d.kind === "GROUP") {
    const list = Array.isArray(d.members) ? d.members : [];
    if (list.length < 1) return { error: "Add at least one more person to the group." };
    const members: OfferMember[] = [];
    for (const [i, entry] of list.entries()) {
      const m = (entry ?? {}) as Record<string, unknown>;
      const name = cleanName(m.name);
      const email = normalizeOfferEmail(m.email);
      const label = name || `person ${i + 1}`;
      if (!isOfferEmail(email)) return { error: `Write ${label}'s email. Everyone in a group needs their own account.` };
      if (email === payer) return { error: `${label} has the same email as the person paying.` };
      members.push({ name, email });
    }
    if (new Set(members.map((m) => m.email)).size !== members.length) return { error: "Someone is listed twice." };
    if (members.length + 1 > MAX_FAMILY_MEMBERS) return { error: `A group plan can have up to ${MAX_FAMILY_MEMBERS} people.` };
    const self = parseSlot(d.self, "the group");
    return "error" in self ? self : { kind: "GROUP", members, self };
  }
  return { error: "Pick who the plan is for." };
}

/**
 * The weekly times of a parent link that more than one person is on, with who shares each ("You" stands for the parent). People on
 * the same time take one class together.
 */
export function sharedOfferTimes(details: PlanOfferDetails): { key: string; names: string[] }[] {
  if (details.kind !== "PARENT") return [];
  const byTime = new Map<string, string[]>();
  for (const c of details.children) byTime.set(slotKey(c), [...(byTime.get(slotKey(c)) ?? []), c.name]);
  if (details.self) byTime.set(slotKey(details.self), [...(byTime.get(slotKey(details.self)) ?? []), "You"]);
  return [...byTime.entries()].filter(([, names]) => names.length > 1).map(([key, names]) => ({ key, names }));
}

/** Everyone who gets a plan of their own from this link. */
export function offerPeopleCount(details: PlanOfferDetails): number {
  if (details.kind === "SOLO") return 1;
  if (details.kind === "PARENT") return details.children.length + (details.self ? 1 : 0);
  return details.members.length + 1;
}

export interface OfferQuote {
  /** What each person costs every 28 days. */
  perPersonCents: number;
  people: number;
  /** What the payer sends every 28 days (and for the first payment). */
  perBillCents: number;
  /** How many 28-day bills the plan has. */
  bills: number;
  totalCents: number;
  /** People who share a weekly class with someone else on the link (0 when nobody does), and what each of them pays. */
  sharing: number;
  sharedPersonCents: number;
  /** How the price is reached, for the person who pays: the regular price, then every discount by name. */
  breakdown: OfferPriceBreakdown;
}

/** The regular price per 28 days (everyone at the 1 Month price, each on their own), and each discount taken off it, largest reason first. */
export interface OfferPriceBreakdown {
  regularCents: number;
  discounts: { label: string; cents: number }[];
}

/**
 * The plain price of a link before anything personal (a scholarship or a personal discount, which only ever lower it): the solo price
 * for one person, the group rate for a parent paying for two or more and for every group. The same numbers createParentPlans and
 * createFamilyPlans charge.
 */
export function quotePlanOffer(details: PlanOfferDetails, term: PaymentPlanTerm, pricing: PricingConfig): OfferQuote {
  const people = offerPeopleCount(details);
  const rate = calculatePaymentPlanRate(OFFERED_PLAN_CADENCE, term, pricing);
  const groupRate = details.kind === "GROUP" || (details.kind === "PARENT" && people >= 2);
  const perPersonCents = groupRate ? calculateFamilyBundleTotal(OFFERED_PLAN_CADENCE, term, people, pricing).perStudentMonthlyCents : rate.installmentAmountCents;
  // People of one family on the same weekly time take one class together, each with the shared class discount (as createParentPlans charges).
  const sharing = details.kind === "PARENT" ? sharesWeeklyTime([...details.children, ...(details.self ? [details.self] : [])]).filter(Boolean).length : 0;
  const sharedPersonCents = sharing > 0 ? sharedClassPriceCents(perPersonCents, pricing.sharedClassDiscountRate) : perPersonCents;
  const perBillCents = perPersonCents * (people - sharing) + sharedPersonCents * sharing;
  // Every discount by name, so the person who pays sees where the price comes from. The lines add up to the price exactly.
  const monthlyCents = calculatePaymentPlanRate(OFFERED_PLAN_CADENCE, "MONTHLY", pricing).installmentAmountCents;
  const pct = (rateOff: number) => `${Math.round(rateOff * 100)}% off`;
  const termRate = term === "TERM_3" ? pricing.term3DiscountRate : term === "TERM_6" ? pricing.term6DiscountRate : 0;
  const discounts = [
    { label: `${offerPlanName(term)} (${pct(termRate)})`, cents: (monthlyCents - rate.installmentAmountCents) * people },
    { label: `Group of ${people} (${pct(pricing.familyDiscountRate)})`, cents: (rate.installmentAmountCents - perPersonCents) * people },
    { label: `Shared class, ${sharing} people together (${pct(pricing.sharedClassDiscountRate)})`, cents: (perPersonCents - sharedPersonCents) * sharing },
  ].filter((d) => d.cents > 0);
  return { perPersonCents, people, perBillCents, bills: rate.termMonths, totalCents: perBillCents * rate.termMonths, sharing, sharedPersonCents, breakdown: { regularCents: monthlyCents * people, discounts } };
}

const quoteUsd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** "2 people at $179.99 each." or, with a shared class, who pays what. Empty for one person. */
export function offerPeoplePriceLine(quote: OfferQuote): string {
  if (quote.people <= 1) return "";
  if (quote.sharing === 0 || quote.sharedPersonCents === quote.perPersonCents) return `${quote.people} people at ${quoteUsd(quote.perPersonCents)} each.`;
  const rest = quote.people - quote.sharing;
  const shared = `${quote.sharing} share a class at ${quoteUsd(quote.sharedPersonCents)} each (${quoteUsd(quote.perPersonCents)} each on their own times)`;
  return rest > 0 ? `${quote.people} people: ${shared}, and ${rest} at ${quoteUsd(quote.perPersonCents)}.` : `${quote.people} people: ${shared}.`;
}

export function parseOfferTerm(raw: unknown): PaymentPlanTerm | null {
  return raw === "MONTHLY" || raw === "TERM_3" || raw === "TERM_6" ? (isPlanTermOffered(raw) ? raw : null) : null;
}

/** "1 Month", "3 Months", "6 Months": how plans are named everywhere a person reads them. */
export function offerTermName(term: PaymentPlanTerm): string {
  return term === "MONTHLY" ? "1 Month" : term === "TERM_3" ? "3 Months" : term === "TERM_6" ? "6 Months" : "12 Months";
}

/** "3 Month plan": a plan's name in a sentence or a title. */
export function offerPlanName(term: PaymentPlanTerm): string {
  return term === "MONTHLY" ? "1 Month plan" : term === "TERM_3" ? "3 Month plan" : term === "TERM_6" ? "6 Month plan" : "12 Month plan";
}

/**
 * A child the parent has no email for gets an account with this kind of address: the `.invalid` top-level domain can never be
 * delivered to (RFC 2606), and sendEmail skips it anyway, so nothing meant for the child is ever sent anywhere.
 */
export const MANAGED_CHILD_EMAIL_DOMAIN = "managed.bassnotepiano.invalid";

export function managedChildEmail(randomHex: string): string {
  return `child-${randomHex.toLowerCase()}@${MANAGED_CHILD_EMAIL_DOMAIN}`;
}

export function isManagedChildEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.trim().toLowerCase().endsWith(`@${MANAGED_CHILD_EMAIL_DOMAIN}`);
}

/** An account's email as the studio's screens show it: a kid with none of their own reads as such, never as the placeholder address. */
export function shownEmail(email: string): string;
export function shownEmail(email: string | null | undefined): string | null | undefined;
export function shownEmail(email: string | null | undefined): string | null | undefined {
  return isManagedChildEmail(email) ? "No email · managed by parent" : email;
}

/**
 * What the owner typed to find the person who pays, split into what to look for: the text as typed (a name or an email), and its
 * digits when it reads as a phone number (so "(555) 123-4567" finds +15551234567). Null when there is too little to search.
 */
export function planLinkSearchTerms(raw: unknown): { text: string; digits: string | null } | null {
  const text = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  if (text.length < 2) return null;
  const digits = text.replace(/\D/g, "");
  const phoneLike = digits.length >= 3 && /^[\d\s().+-]+$/.test(text);
  return { text, digits: phoneLike ? digits : null };
}

/** Where a link stands for the person who opens it. */
export type OfferAccess =
  | { state: "gone" }
  | { state: "expired" }
  | { state: "canceled" }
  | { state: "accepted-by-other" }
  | { state: "signed-out" }
  | { state: "wrong-account" }
  | { state: "ready" }
  | { state: "accepted" };

export function offerAccess(
  offer: { status: "OPEN" | "ACCEPTED" | "CANCELED"; email: string; expiresAt: Date; acceptedById: string | null } | null,
  viewer: { id: string; email: string } | null,
  now: Date,
): OfferAccess {
  if (!offer) return { state: "gone" };
  if (offer.status === "CANCELED") return { state: "canceled" };
  if (offer.status === "ACCEPTED") {
    if (!viewer) return { state: "signed-out" };
    return offer.acceptedById === viewer.id ? { state: "accepted" } : { state: "accepted-by-other" };
  }
  if (offer.expiresAt.getTime() <= now.getTime()) return { state: "expired" };
  if (!viewer) return { state: "signed-out" };
  return normalizeOfferEmail(viewer.email) === normalizeOfferEmail(offer.email) ? { state: "ready" } : { state: "wrong-account" };
}

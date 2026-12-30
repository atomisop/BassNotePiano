import { createHash, randomBytes } from "crypto";
import type { PaymentPlanTerm, PlanOffer, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ensureWeeklyWindow } from "@/lib/classScheduleManage";
import { sendPersonalEmail } from "@/lib/email";
import { getPricingConfig } from "@/lib/pricing";
import { zelleHandle } from "@/lib/zelleHandle";
import { etWallTimeToUtc } from "@/lib/classSchedule";
import { OFFERED_PLAN_CADENCE, PLAN_CADENCE_CREDITS_PER_WEEK } from "@/lib/classCreditPricing";
import { assertWeeklyTimeOpen } from "@/lib/weeklyTimeOptions";
import { PaymentPlanError, createFamilyPlans, createParentPlans } from "@/lib/paymentPlans";
import { applyPlanSetup, planSetupSlotsFor, previewPlanSetup, weeklyTimeFacts, type PlanSetupSlot } from "@/lib/planSetup";
import { checkFirstClass } from "@/lib/planSetupRules";
import { sendFamilyInvite, inviteIsFresh, FamilyInviteError } from "@/lib/familyInvites";
import { hasParentControl, ParentLinkError, sendParentLink } from "@/lib/parentLinks";
import { reportError } from "@/lib/reportError";
import { usernameCandidates, usernameProblem } from "@/lib/usernameRules";
import { PRICE_CHANGED_MESSAGE } from "@/lib/planCheckout";
import { LATEST_ENTRY } from "@/lib/changelog";
import {
  isOfferEmail,
  MANAGED_CHILD_EMAIL_DOMAIN,
  managedChildEmail,
  normalizeOfferEmail,
  offerAccess,
  offerPlanName,
  offerTermName,
  parseOfferTerm,
  parsePlanOfferDetails,
  PLAN_OFFER_DAYS,
  planLinkSearchTerms,
  quotePlanOffer,
  type OfferAccess,
  type OfferQuote,
  type OfferSlot,
  type PlanOfferDetails,
} from "@/lib/planOfferRules";

/**
 * Plan links (Billing > Plans > Plan links). The owner builds a plan for one email (just them, a parent and their kids, or a group),
 * and the person opens the link, signs in or signs up with that email, agrees to the terms and accepts. Nothing exists before that:
 * the acceptance calls the ordinary plan code (Set up plan for one person, createParentPlans, createFamilyPlans), so prices, weekly
 * times and bills follow exactly the same rules as everywhere else. The link's secret is never stored, only its hash.
 */

export class PlanOfferError extends Error {}

const DAY = 86_400_000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(24).toString("base64url");

/** Only the link's own characters: anything else can never be a link we made. */
const tokenLooksRight = (token: unknown): token is string => typeof token === "string" && /^[A-Za-z0-9_-]{32}$/.test(token);

export function planOfferPath(token: string): string {
  return `/plan/${token}`;
}

function appOrigin(): string {
  return (process.env.NEXTAUTH_URL ?? process.env.APP_URL ?? "https://www.bassnotepiano.com").replace(/\/+$/, "");
}

export function planOfferUrl(token: string): string {
  return `${appOrigin()}${planOfferPath(token)}`;
}

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** The Eastern date as a stand-in UTC midnight, the convention of classSchedule.ts. */
function ymdParts(ymd: string): [number, number, number] {
  const [y, m, d] = ymd.split("-").map(Number);
  return [y, m, d];
}

// ---------------------------------------------------------------------------
// The builder
// ---------------------------------------------------------------------------

export interface PlanLinkAccount {
  id: string;
  name: string | null;
  /** A plan that is running now (a link cannot change one: Set up plan on their page does that). */
  runningPlan: string | null;
}

export interface PlanLinkContext {
  email: string;
  account: PlanLinkAccount | null;
  slots: PlanSetupSlot[];
}

/** What the builder needs for one email: whether it has an account (and a plan running), and the weekly times that can be picked. */
export async function getPlanLinkContext(rawEmail: string): Promise<PlanLinkContext> {
  const email = normalizeOfferEmail(rawEmail);
  const user = isOfferEmail(email)
    ? await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true, name: true, email: true } })
    : null;
  const own = user ? await prisma.paymentPlan.findMany({ where: { userId: user.id, status: { in: ["ACTIVE", "COMPLETED"] } }, select: { id: true, status: true, installmentsPaid: true, term: true } }) : [];
  const running = own.find((p) => p.status === "ACTIVE" && p.installmentsPaid > 0);
  const slots = await planSetupSlotsFor({ userIds: user ? [user.id] : [], planIds: own.map((p) => p.id), email });
  return {
    email,
    account: user ? { id: user.id, name: user.name, runningPlan: running ? `${offerPlanName(running.term)}, running` : null } : null,
    slots,
  };
}

/** Someone the owner can make a link for, found by name, email or phone. */
export interface PlanLinkPerson {
  key: string;
  name: string;
  /** Null when we only have a phone number for them: a link needs an email, so they cannot be picked yet. */
  email: string | null;
  phone: string | null;
  /** Where we know them from. */
  source: "ACCOUNT" | "CLASS_FORM" | "ADDED";
  /** A plan running now, for an account ("3 Month plan"). */
  runningPlan: string | null;
}

const SEARCH_LIMIT = 8;

/**
 * The builder's "who pays" search: accounts first, then people who sent the class form and people added by hand, by any part of a
 * name, an email or a phone number. One row per email. Kids' accounts a parent manages, admins and banned accounts never show.
 */
export async function searchPlanLinkPeople(rawQuery: unknown): Promise<PlanLinkPerson[]> {
  const terms = planLinkSearchTerms(rawQuery);
  if (!terms) return [];
  const like = { contains: terms.text, mode: "insensitive" as const };
  const phone = terms.digits ? [{ phone: { contains: terms.digits } }, { phone: { contains: terms.text } }] : [];
  const [users, forms, contacts] = await Promise.all([
    prisma.user.findMany({
      where: { role: "STUDENT", bannedAt: null, NOT: { email: { endsWith: `@${MANAGED_CHILD_EMAIL_DOMAIN}` } }, OR: [{ name: like }, { email: like }, ...phone] },
      select: { id: true, name: true, email: true, phone: true, paymentPlans: { where: { status: "ACTIVE", installmentsPaid: { gt: 0 } }, select: { term: true }, take: 1 } },
      orderBy: { createdAt: "desc" },
      take: SEARCH_LIMIT,
    }),
    prisma.classRegistration.findMany({
      where: { status: { not: "REJECTED" }, OR: [{ fullName: like }, { email: like }, ...phone] },
      select: { id: true, fullName: true, email: true, phone: true },
      orderBy: { createdAt: "desc" },
      take: SEARCH_LIMIT,
    }),
    prisma.contact.findMany({
      where: { OR: [{ name: like }, { email: like }, ...phone] },
      select: { id: true, name: true, email: true, phone: true },
      orderBy: { createdAt: "desc" },
      take: SEARCH_LIMIT,
    }),
  ]);
  const out: PlanLinkPerson[] = users.map((u) => ({
    key: `account:${u.id}`,
    name: u.name ?? u.email,
    email: u.email.toLowerCase(),
    phone: u.phone,
    source: "ACCOUNT",
    runningPlan: u.paymentPlans[0] ? offerPlanName(u.paymentPlans[0].term) : null,
  }));
  // Someone who sent the form or was added by hand and has an account since is listed once, as the account.
  const others = [
    ...forms.map((f) => ({ key: `form:${f.id}`, name: f.fullName, email: f.email, phone: f.phone as string | null, source: "CLASS_FORM" as const })),
    ...contacts.map((c) => ({ key: `contact:${c.id}`, name: c.name, email: c.email, phone: c.phone, source: "ADDED" as const })),
  ].map((o) => ({ ...o, email: isOfferEmail(normalizeOfferEmail(o.email)) ? normalizeOfferEmail(o.email) : null }));
  const otherEmails = others.map((o) => o.email).filter((e): e is string => Boolean(e));
  const withAccount = otherEmails.length
    ? await prisma.user.findMany({ where: { email: { in: otherEmails, mode: "insensitive" } }, select: { email: true } })
    : [];
  const seen = new Set([...out.map((p) => p.email!), ...withAccount.map((u) => u.email.toLowerCase())]);
  for (const o of others) {
    if (o.email) {
      if (seen.has(o.email)) continue;
      seen.add(o.email);
    }
    out.push({ ...o, runningPlan: null });
  }
  return out.slice(0, SEARCH_LIMIT);
}

/** Checks every weekly time and first class a link names: offered, long enough, and a first class on that weekday that has not passed. */
async function checkSlots(details: PlanOfferDetails, now: Date, payer: { id: string; planIds: string[] } | null): Promise<void> {
  const slots: OfferSlot[] = details.kind === "PARENT" ? [...details.children, ...(details.self ? [details.self] : [])] : [details.self];
  const schedules = await prisma.classSchedule.findMany({ where: { id: { in: slots.map((s) => s.scheduleId) } } });
  for (const slot of slots) {
    const schedule = schedules.find((s) => s.id === slot.scheduleId);
    if (!schedule || !schedule.active) throw new PlanOfferError("One of the weekly times is no longer offered. Pick another.");
    const facts = weeklyTimeFacts(schedule, slot.chunkIndex, now);
    if (!facts || !facts.nextClass) throw new PlanOfferError("One of the weekly times has no class coming up. Pick another.");
    const checked = checkFirstClass({ firstClassYmd: slot.firstClassDate, dayOfWeek: schedule.dayOfWeek, nextClassYmd: facts.nextClass });
    if ("error" in checked) throw new PlanOfferError(checked.error);
    // Free for this plan: nobody else keeps the time, and nobody else has a class on it from the first class on (a solo plan books
    // nothing before its first class; a parent or group plan checks the coming weeks from today, as their own code does). The same
    // check runs again when the link is accepted.
    const from = details.kind === "SOLO" ? etWallTimeToUtc(...ymdParts(slot.firstClassDate), 0, 0) : now;
    try {
      await assertWeeklyTimeOpen(prisma, { scheduleId: slot.scheduleId, chunkIndex: slot.chunkIndex, from, memberIds: payer ? [payer.id] : [], ignorePlanIds: payer?.planIds ?? [], creditsPerWeek: PLAN_CADENCE_CREDITS_PER_WEEK[OFFERED_PLAN_CADENCE], canStartLater: details.kind === "SOLO" });
    } catch (err) {
      if (err instanceof PaymentPlanError) throw new PlanOfferError(`${facts.label}: ${err.message}`);
      throw err;
    }
  }
}

export interface CreatePlanOfferInput {
  email: unknown;
  term: unknown;
  details: unknown;
  note?: unknown;
  /** Email the link to them now as well. */
  sendEmail?: boolean;
}

export interface CreatedPlanOffer {
  id: string;
  url: string;
  quote: OfferQuote;
  emailed: boolean;
}

export async function createPlanOffer(adminId: string, input: CreatePlanOfferInput): Promise<CreatedPlanOffer> {
  const email = normalizeOfferEmail(input.email);
  if (!isOfferEmail(email)) throw new PlanOfferError("Write the email of the person who will pay.");
  const term = parseOfferTerm(input.term);
  if (!term) throw new PlanOfferError("Pick 1 Month, 3 Months or 6 Months.");
  const details = parsePlanOfferDetails(input.details, email);
  if ("error" in details) throw new PlanOfferError(details.error);
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 500) || null : null;
  const now = new Date();
  const payer = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true, role: true, bannedAt: true } });
  if (payer && (payer.role !== "STUDENT" || payer.bannedAt)) throw new PlanOfferError("That account cannot have a plan.");
  const payerPlans = payer ? await prisma.paymentPlan.findMany({ where: { userId: payer.id, status: { in: ["ACTIVE", "COMPLETED"] } }, select: { id: true } }) : [];
  await checkSlots(details, now, payer ? { id: payer.id, planIds: payerPlans.map((p) => p.id) } : null);
  if (details.kind === "GROUP") {
    // Everyone else in a group needs their own account now: each of them says yes to the group from it.
    const found = await prisma.user.findMany({ where: { email: { in: details.members.map((m) => m.email), mode: "insensitive" } }, select: { email: true } });
    const missing = details.members.filter((m) => !found.some((f) => f.email.toLowerCase() === m.email));
    if (missing.length > 0) throw new PlanOfferError(`${missing.map((m) => m.email).join(", ")} ${missing.length === 1 ? "has" : "have"} no account yet. Everyone else in a group signs up first.`);
  }

  const quote = quotePlanOffer(details, term, await getPricingConfig());
  const token = newToken();
  const offer = await prisma.planOffer.create({
    data: {
      tokenHash: hashToken(token),
      email,
      kind: details.kind,
      term,
      details: details as unknown as Prisma.InputJsonValue,
      quotedFirstPaymentCents: quote.perBillCents,
      note,
      expiresAt: new Date(now.getTime() + PLAN_OFFER_DAYS * DAY),
      createdById: adminId,
    },
  });
  await logAudit({ actorId: adminId, action: "plan-offer.create", targetType: "PlanOffer", targetId: offer.id, detail: `${details.kind} ${offerTermName(term)} for ${email}, ${usd(quote.perBillCents)} every 28 days` }).catch(() => undefined);
  const url = planOfferUrl(token);
  const emailed = input.sendEmail ? await emailOffer(offer, url, quote) : false;
  return { id: offer.id, url, quote, emailed };
}

async function emailOffer(offer: Pick<PlanOffer, "id" | "email" | "term" | "kind" | "note">, url: string, quote: OfferQuote): Promise<boolean> {
  const who = offer.kind === "PARENT" ? "your family" : offer.kind === "GROUP" ? "your group" : "you";
  const body = [
    `I set up a ${offerPlanName(offer.term)} for ${who}. It is ${usd(quote.perBillCents)} every 28 days, and each 28 days is 4 classes a week apart for each person.`,
    ...(offer.note ? [offer.note] : []),
    "Open the link to see the plan and the class times. If you do not have an account yet, it will ask you to make one with this email. Then agree to the terms and pay the first bill by Zelle, and the classes are booked.",
  ].join("\n\n");
  try {
    await sendPersonalEmail(offer.email, "Your Bass Note Piano plan is ready", body, { link: { label: "See your plan", url } });
    return true;
  } catch (err) {
    console.error("Plan link email failed:", err);
    return false;
  }
}

/** A fresh link for an open offer (the old one stops working), optionally emailed. */
export async function renewPlanOfferLink(adminId: string, offerId: string, options: { sendEmail?: boolean } = {}): Promise<{ url: string; emailed: boolean }> {
  const offer = await prisma.planOffer.findUnique({ where: { id: offerId } });
  if (!offer || offer.status !== "OPEN") throw new PlanOfferError("Only an open plan link can get a new link.");
  const details = parsePlanOfferDetails(offer.details, offer.email);
  if ("error" in details) throw new PlanOfferError(details.error);
  const token = newToken();
  const done = await prisma.planOffer.updateMany({ where: { id: offerId, status: "OPEN" }, data: { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + PLAN_OFFER_DAYS * DAY) } });
  if (done.count !== 1) throw new PlanOfferError("This plan link just changed. Refresh and try again.");
  await logAudit({ actorId: adminId, action: "plan-offer.renew", targetType: "PlanOffer", targetId: offerId, detail: `New link for ${offer.email}` }).catch(() => undefined);
  const url = planOfferUrl(token);
  const emailed = options.sendEmail ? await emailOffer(offer, url, quotePlanOffer(details, offer.term, await getPricingConfig())) : false;
  return { url, emailed };
}

export async function cancelPlanOffer(adminId: string, offerId: string): Promise<void> {
  const done = await prisma.planOffer.updateMany({ where: { id: offerId, status: "OPEN" }, data: { status: "CANCELED", canceledAt: new Date() } });
  if (done.count !== 1) throw new PlanOfferError("Only an open plan link can be canceled.");
  await logAudit({ actorId: adminId, action: "plan-offer.cancel", targetType: "PlanOffer", targetId: offerId }).catch(() => undefined);
}

export interface PlanOfferRow {
  id: string;
  email: string;
  kind: PlanOffer["kind"];
  termName: string;
  people: string[];
  perBillCents: number;
  status: "OPEN" | "ACCEPTED" | "CANCELED" | "EXPIRED";
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  /** Whether the first bill it opened has been paid. */
  paid: boolean | null;
  accountId: string | null;
}

function peopleNames(details: PlanOfferDetails): string[] {
  if (details.kind === "SOLO") return [];
  if (details.kind === "PARENT") return details.children.map((c) => c.name);
  return details.members.map((m) => m.name || m.email);
}

export async function listPlanOffers(limit = 40): Promise<PlanOfferRow[]> {
  const offers = await prisma.planOffer.findMany({ orderBy: { createdAt: "desc" }, take: limit });
  const payments = await prisma.zellePayment.findMany({ where: { id: { in: offers.map((o) => o.paymentId).filter((p): p is string => Boolean(p)) } }, select: { id: true, status: true } });
  const now = Date.now();
  return offers.map((o) => {
    const details = parsePlanOfferDetails(o.details, o.email);
    const payment = o.paymentId ? payments.find((p) => p.id === o.paymentId) : null;
    return {
      id: o.id,
      email: o.email,
      kind: o.kind,
      termName: offerTermName(o.term),
      people: "error" in details ? [] : peopleNames(details),
      perBillCents: o.quotedFirstPaymentCents,
      status: o.status === "OPEN" && o.expiresAt.getTime() <= now ? "EXPIRED" : o.status,
      createdAt: o.createdAt.toISOString(),
      expiresAt: o.expiresAt.toISOString(),
      acceptedAt: o.acceptedAt?.toISOString() ?? null,
      paid: payment ? payment.status === "VERIFIED" : o.status === "ACCEPTED" && !o.paymentId ? true : null,
      accountId: o.acceptedById,
    };
  });
}

// ---------------------------------------------------------------------------
// The customer's page
// ---------------------------------------------------------------------------

async function findByToken(token: unknown): Promise<PlanOffer | null> {
  if (!tokenLooksRight(token)) return null;
  return prisma.planOffer.findUnique({ where: { tokenHash: hashToken(token) } });
}

export interface OfferPersonView {
  name: string;
  /** "Saturday 1:00 PM to 1:45 PM" */
  time: string;
  /** "Saturday, December 26" */
  firstClass: string;
}

export interface PlanOfferView {
  access: OfferAccess;
  /** Shown only to the right account (and a hint of the address to a signed-out visitor). */
  email: string;
  emailHint: string;
  kind: PlanOffer["kind"];
  termName: string;
  /** "3 Month plan" */
  planName: string;
  note: string | null;
  people: OfferPersonView[];
  /** The group's other members, by name, who still have to say yes. */
  waitingFor: string[];
  quote: OfferQuote;
  /** Set when the account cannot accept this link as it stands (a running plan, for instance), in plain words. */
  blocked: string | null;
  /** After acceptance: the first bill to pay, when there is one. */
  payment: { id: string; amountCents: number; status: string; title: string } | null;
  hasAccount: boolean;
  /** For a signed-out visitor: the address the sign-up form is filled with (the link was sent to it). */
  prefillEmail: string;
}

/** "is••••@gmail.com": enough for someone to see which of their addresses the link is for, without reading it out to a stranger. */
export function emailHint(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "";
  return `${local.slice(0, 2)}${"•".repeat(Math.max(2, Math.min(6, local.length - 2)))}@${domain}`;
}

const longDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

/** The first class actually used: the one the owner picked, or the next class of that time if that one has passed by now. */
function firstClassNow(slot: OfferSlot, nextClass: string | null): string {
  return nextClass && nextClass > slot.firstClassDate ? nextClass : slot.firstClassDate;
}

async function describePeople(details: PlanOfferDetails, payerName: string, now: Date): Promise<OfferPersonView[]> {
  const entries: { name: string; slot: OfferSlot }[] =
    details.kind === "SOLO"
      ? [{ name: payerName, slot: details.self }]
      : details.kind === "PARENT"
        ? [...details.children.map((c) => ({ name: c.name, slot: c as OfferSlot })), ...(details.self ? [{ name: `${payerName} (you)`, slot: details.self }] : [])]
        : [{ name: `${payerName} (you)`, slot: details.self }, ...details.members.map((m) => ({ name: m.name || m.email, slot: details.self }))];
  const schedules = await prisma.classSchedule.findMany({ where: { id: { in: entries.map((e) => e.slot.scheduleId) } } });
  return entries.map(({ name, slot }) => {
    const schedule = schedules.find((s) => s.id === slot.scheduleId);
    const facts = schedule ? weeklyTimeFacts(schedule, slot.chunkIndex, now) : null;
    const groupOther = details.kind === "GROUP" && name !== `${payerName} (you)`;
    // People of one family on the same weekly time take one class together.
    const together = details.kind === "PARENT" ? entries.filter((e) => e.name !== name && e.slot.scheduleId === slot.scheduleId && e.slot.chunkIndex === slot.chunkIndex).map((e) => e.name) : [];
    const label = facts ? `${facts.label}${together.length ? `, together with ${together.join(" and ")}` : ""}` : "No longer offered";
    return {
      name,
      time: groupOther ? "Books their own class times with their credits" : label,
      firstClass: groupOther ? "" : longDate(firstClassNow(slot, facts?.nextClass ?? null)),
    };
  });
}

async function viewerAccount(userId: string | null) {
  if (!userId) return null;
  return prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true, role: true, bannedAt: true, paymentLockedAt: true, emailVerified: true } });
}

/** Why this account cannot accept now, in plain words, or null. */
function accountBlock(user: NonNullable<Awaited<ReturnType<typeof viewerAccount>>>): string | null {
  if (user.role !== "STUDENT") return "An admin account cannot take a plan.";
  if (user.bannedAt) return "This account cannot take a plan.";
  if (user.paymentLockedAt) return "This account is locked. Message the studio and they will sort it out.";
  if (!user.emailVerified) return "Confirm your email first, then open this link again.";
  return null;
}

/** A child account a parent manages takes plans only through that parent. */
async function managedByParent(userId: string): Promise<boolean> {
  return hasParentControl(userId);
}

async function groupWaiting(payerId: string, details: Extract<PlanOfferDetails, { kind: "GROUP" }>): Promise<{ email: string; name: string }[]> {
  const members = await prisma.user.findMany({ where: { email: { in: details.members.map((m) => m.email), mode: "insensitive" } }, select: { id: true, email: true, name: true } });
  const invites = await prisma.familyInvite.findMany({ where: { payerId, inviteeId: { in: members.map((m) => m.id) } }, select: { inviteeId: true, status: true, createdAt: true } });
  return details.members
    .filter((m) => {
      const user = members.find((u) => u.email.toLowerCase() === m.email);
      const invite = user ? invites.find((i) => i.inviteeId === user.id) : null;
      return !(invite && invite.status === "ACCEPTED" && inviteIsFresh(invite.createdAt));
    })
    .map((m) => ({ email: m.email, name: m.name || m.email }));
}

export async function getPlanOfferView(token: string, viewerId: string | null): Promise<PlanOfferView | null> {
  const offer = await findByToken(token);
  const user = await viewerAccount(viewerId);
  const now = new Date();
  const access = offerAccess(offer, user ? { id: user.id, email: user.email } : null, now);
  if (!offer) return null;
  const details = parsePlanOfferDetails(offer.details, offer.email);
  if ("error" in details) return null;
  const quote = quotePlanOffer(details, offer.term, await getPricingConfig());
  const hasAccount = Boolean(await prisma.user.findFirst({ where: { email: { equals: offer.email, mode: "insensitive" } }, select: { id: true } }));
  const base = { access, email: "", emailHint: emailHint(offer.email), kind: offer.kind, termName: offerTermName(offer.term), planName: offerPlanName(offer.term), hasAccount, prefillEmail: access.state === "signed-out" ? offer.email : "" };
  // Only the person the link is for sees who is on it and when. Someone holding the link before signing in (most likely that person,
  // who was sent it) sees what it is and what it costs, so they know what they are signing up for; names and times wait for sign-in.
  if (access.state === "signed-out") {
    return { ...base, note: null, people: [], waitingFor: [], quote, blocked: null, payment: null };
  }
  if (access.state !== "ready" && access.state !== "accepted") {
    return { ...base, note: null, people: [], waitingFor: [], quote: { ...quote, perPersonCents: 0, sharedPersonCents: 0, perBillCents: 0, totalCents: 0 }, blocked: null, payment: null };
  }
  const me = user!;
  const people = await describePeople(details, me.name ?? "You", now);
  let blocked = accountBlock(me) ?? ((await managedByParent(me.id)) ? "Your parent manages your account, so they set up your plan. Ask them, or message the studio." : null);
  let shownQuote = quote;
  if (!blocked && access.state === "ready" && details.kind === "SOLO") {
    // One person: the price their own account gets (a scholarship or a personal discount lowers it), from the Set up plan preview.
    try {
      const preview = await previewPlanSetup(soloInput(me.id, offer.term, details.self, now, await nextClassOf(details.self, now)));
      if (preview.mode === "running") blocked = "You already have a plan running. Message the studio and they will change it for you.";
      else {
        // Their own scholarship or personal discount is one more named line, so the lines still add up to what they pay.
        const own = quote.perBillCents - preview.priceCents;
        const ownLabel = preview.scholarshipPercent > 0 && offer.term === "TERM_6" ? `Your scholarship (${preview.scholarshipPercent}% off)` : "Your personal discount";
        const discounts = own > 0 ? [...quote.breakdown.discounts, { label: ownLabel, cents: own }] : quote.breakdown.discounts;
        shownQuote = { ...quote, perPersonCents: preview.priceCents, sharedPersonCents: preview.priceCents, perBillCents: preview.priceCents, totalCents: preview.priceCents * quote.bills, breakdown: own >= 0 ? { ...quote.breakdown, discounts } : { regularCents: preview.priceCents, discounts: [] } };
      }
    } catch (err) {
      blocked = err instanceof PaymentPlanError ? err.message : "This plan cannot start right now. Message the studio.";
    }
  }
  const waitingFor = details.kind === "GROUP" && access.state === "ready" ? (await groupWaiting(me.id, details)).map((w) => w.name) : [];
  let payment: PlanOfferView["payment"] = null;
  if (access.state === "accepted" && offer.paymentId) {
    const p = await prisma.zellePayment.findUnique({ where: { id: offer.paymentId }, select: { id: true, amountCents: true, status: true, userId: true } });
    if (p && p.userId === me.id) payment = { id: p.id, amountCents: p.amountCents, status: p.status, title: `${offerPlanName(offer.term)}, first payment` };
  }
  return { ...base, email: offer.email, note: offer.note, people, waitingFor, quote: shownQuote, blocked, payment };
}

async function nextClassOf(slot: OfferSlot, now: Date): Promise<string | null> {
  const schedule = await prisma.classSchedule.findUnique({ where: { id: slot.scheduleId } });
  return schedule ? (weeklyTimeFacts(schedule, slot.chunkIndex, now)?.nextClass ?? null) : null;
}

function soloInput(userId: string, term: PaymentPlanTerm, slot: OfferSlot, _now: Date, nextClass: string | null) {
  return { userId, scheduleId: slot.scheduleId, chunkIndex: slot.chunkIndex, firstClassDate: firstClassNow(slot, nextClass), scholarship: { kind: "keep" as const }, term };
}

// ---------------------------------------------------------------------------
// Accepting
// ---------------------------------------------------------------------------

export type AcceptPlanOfferResult =
  | { ok: true; paymentId: string | null }
  /** A group: the other members were asked (again) and the plan starts once they say yes. */
  | { ok: false; waitingFor: string[] }
  | { ok: false; error: string };

/** Marks the offer taken first, so a double tap or a second tab can never start two sets of plans. Put back if the work fails. */
async function claim(offerId: string, userId: string): Promise<void> {
  const done = await prisma.planOffer.updateMany({
    where: { id: offerId, status: "OPEN", expiresAt: { gt: new Date() } },
    data: { status: "ACCEPTED", acceptedAt: new Date(), acceptedById: userId },
  });
  if (done.count !== 1) throw new PlanOfferError("This plan link was already used or has expired.");
}

async function release(offerId: string): Promise<void> {
  await prisma.planOffer.updateMany({ where: { id: offerId, status: "ACCEPTED", paymentId: null, termsAcceptedAt: null }, data: { status: "OPEN", acceptedAt: null, acceptedById: null } });
}

async function setStartsAt(planIds: { id: string; userId: string }[], firstClassByUser: Map<string, string>): Promise<void> {
  const now = Date.now();
  for (const p of planIds) {
    const ymd = firstClassByUser.get(p.userId);
    if (!ymd) continue;
    const startsAt = etWallTimeToUtc(...ymdParts(ymd), 0, 0);
    // Only a later start matters: a plan books nothing before its first class (planMayBookAt), and an earlier one is the default.
    if (startsAt.getTime() > now) await prisma.paymentPlan.update({ where: { id: p.id }, data: { startsAt } });
  }
}

export async function acceptPlanOffer(token: string, userId: string, input: { agreed: boolean; expectedPerBillCents?: number }): Promise<AcceptPlanOfferResult> {
  if (input.agreed !== true) return { ok: false, error: "Tick the box to agree to the terms first." };
  const offer = await findByToken(token);
  const user = await viewerAccount(userId);
  if (!offer || !user) return { ok: false, error: "This plan link does not work any more. Ask the studio for a new one." };
  const access = offerAccess(offer, { id: user.id, email: user.email }, new Date());
  if (access.state === "wrong-account") return { ok: false, error: "This plan is for another email. Sign in with the email it was sent to." };
  if (access.state !== "ready") return { ok: false, error: "This plan link was already used, canceled or has expired. Ask the studio for a new one." };
  const block = accountBlock(user) ?? ((await managedByParent(user.id)) ? "Your parent manages your account, so they set up your plan. Ask them, or message the studio." : null);
  if (block) return { ok: false, error: block };
  const details = parsePlanOfferDetails(offer.details, offer.email);
  if ("error" in details) return { ok: false, error: "This plan link is not complete. Ask the studio for a new one." };

  try {
    if (details.kind === "SOLO") return await acceptSolo(offer, user.id, details, input.expectedPerBillCents);
    if (details.kind === "PARENT") return await acceptParent(offer, user, details, input.expectedPerBillCents);
    return await acceptGroup(offer, user.id, details, input.expectedPerBillCents);
  } catch (err) {
    if (err instanceof PlanOfferError || err instanceof PaymentPlanError || err instanceof FamilyInviteError) return { ok: false, error: err.message };
    throw err;
  }
}

/**
 * Someone who joined through a plan link has just told us everything the first-run wizard asks for that matters (who they are, the plan,
 * the times), so the wizard does not stand between them and the app after paying: the account is marked set up, with a free username
 * made from their name. They can change it and add an instrument in Settings any time.
 */
async function autoOnboard(userId: string): Promise<void> {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { onboardedAt: true, username: true, name: true, email: true } });
  if (!me || me.onboardedAt) return;
  let username = me.username;
  if (!username) {
    // From the name only: usernames are public, and a name-less fallback would show the start of their email address.
    const candidates = usernameCandidates(me.name, null);
    const taken = new Set((await prisma.user.findMany({ where: { username: { in: candidates } }, select: { username: true } })).map((u) => u.username));
    username = candidates.find((c) => !taken.has(c) && !usernameProblem(c)) ?? null;
  }
  await prisma.user.update({ where: { id: userId }, data: { onboardedAt: new Date(), ...(username && !me.username ? { username } : {}) } }).catch(() =>
    // A username taken a moment ago: set up without one rather than fail the plan (Settings asks for it).
    prisma.user.update({ where: { id: userId }, data: { onboardedAt: new Date() } }),
  );
}

async function finish(offer: PlanOffer, userId: string, paymentId: string | null, detail: string): Promise<void> {
  await prisma.planOffer.update({ where: { id: offer.id }, data: { paymentId, termsAcceptedAt: new Date() } });
  await autoOnboard(userId).catch((err) => console.error("Plan link: setting up the account failed (non-blocking):", err));
  await logAudit({ actorId: userId, action: "plan-offer.accept", targetType: "PlanOffer", targetId: offer.id, detail }).catch(() => undefined);
}

async function acceptSolo(offer: PlanOffer, userId: string, details: Extract<PlanOfferDetails, { kind: "SOLO" }>, expected?: number): Promise<AcceptPlanOfferResult> {
  const input = soloInput(userId, offer.term, details.self, new Date(), await nextClassOf(details.self, new Date()));
  const preview = await previewPlanSetup(input);
  if (preview.mode === "running") throw new PlanOfferError("You already have a plan running. Message the studio and they will change it for you.");
  if (expected !== undefined && expected !== preview.priceCents) throw new PlanOfferError(PRICE_CHANGED_MESSAGE);
  await claim(offer.id, userId);
  let planId: string;
  try {
    // The owner's own Set up plan, acting for the owner who made the link: the same price, weekly time and first class rules.
    planId = (await applyPlanSetup(offer.createdById, input)).planId;
  } catch (err) {
    await release(offer.id);
    throw err;
  }
  const bill = await prisma.zellePayment.findFirst({ where: { paymentPlanId: planId, status: { in: ["AWAITING_TRANSFER", "PENDING_REVIEW"] } }, orderBy: { createdAt: "desc" }, select: { id: true } });
  await finish(offer, userId, bill?.id ?? null, `Solo ${offerTermName(offer.term)}, plan ${planId}`);
  return { ok: true, paymentId: bill?.id ?? null };
}

async function acceptParent(
  offer: PlanOffer,
  payer: { id: string; email: string },
  details: Extract<PlanOfferDetails, { kind: "PARENT" }>,
  expected?: number,
): Promise<AcceptPlanOfferResult> {
  const now = new Date();
  // A child who already has an account says yes to this parent themselves, exactly like Parent mode: the ordinary request (bell and
  // email, Accept or Decline). A link they declined or ended is never switched back on here; the link waits for their answer.
  const existingKids = new Map<string, { id: string; email: string }>();
  const waiting: string[] = [];
  for (const child of details.children) {
    if (!child.email) continue;
    const existing = await prisma.user.findFirst({ where: { email: { equals: child.email, mode: "insensitive" } }, select: { id: true, email: true, role: true, bannedAt: true } });
    if (!existing) continue;
    if (existing.id === payer.id) throw new PlanOfferError(`${child.name} needs their own account.`);
    if (existing.role !== "STUDENT" || existing.bannedAt) throw new PlanOfferError(`${child.name}'s account cannot take a plan. Message the studio.`);
    existingKids.set(child.email, existing);
    const link = await prisma.parentLink.findUnique({ where: { parentId_childId: { parentId: payer.id, childId: existing.id } }, select: { status: true } });
    if (link?.status === "ACCEPTED") continue;
    try {
      const state = await sendParentLink(payer.id, existing.email);
      if (state === "DECLINED") throw new PlanOfferError(`${child.name} said no to linking recently. Message the studio.`);
    } catch (err) {
      if (err instanceof ParentLinkError) throw new PlanOfferError(err.message);
      throw err;
    }
    waiting.push(child.name);
  }
  if (waiting.length > 0) return { ok: false, waitingFor: waiting };

  // Every other child gets an account made now, linked to this parent, which the parent manages (no password; no email when the
  // owner had none for them). Everything made here is taken back if the plans cannot start.
  const madeUsers: string[] = [];
  const childEmails: string[] = [];
  const firstClassByUser = new Map<string, string>();
  await claim(offer.id, payer.id);
  let created: Awaited<ReturnType<typeof createParentPlans>>;
  try {
    for (const child of details.children) {
      let kid = child.email ? existingKids.get(child.email) : undefined;
      if (kid) {
        // Said yes above (or before); make sure it still stands at this moment.
        const link = await prisma.parentLink.findUnique({ where: { parentId_childId: { parentId: payer.id, childId: kid.id } }, select: { status: true } });
        if (link?.status !== "ACCEPTED") throw new PlanOfferError(`${child.name} has not said yes yet.`);
      } else {
        kid = await prisma.user.create({
          data: {
            email: child.email ?? managedChildEmail(randomBytes(8).toString("hex")),
            name: child.name,
            role: "STUDENT",
            // A managed child never signs in; marking them set up keeps the first-run wizard away if they ever do.
            onboardedAt: now,
            onboardingTourSeenAt: now,
            lastSeenPatchVersion: LATEST_ENTRY.version,
            ...(child.email ? {} : { emailVerified: now }),
            parentLinksAsChild: { create: { parentId: payer.id, status: "ACCEPTED", respondedAt: now } },
          },
          select: { id: true, email: true },
        });
        madeUsers.push(kid.id);
      }
      childEmails.push(kid.email);
      firstClassByUser.set(kid.id, firstClassNow(child, await nextClassOf(child, now)));
    }
    if (details.self) firstClassByUser.set(payer.id, firstClassNow(details.self, await nextClassOf(details.self, now)));

    created = await createParentPlans({
      payerId: payer.id,
      cadence: OFFERED_PLAN_CADENCE,
      term: offer.term,
      zelleHandle: zelleHandle(),
      children: details.children.map((c, i) => ({ email: childEmails[i], scheduleId: c.scheduleId, chunkIndex: c.chunkIndex })),
      includeSelf: Boolean(details.self),
      selfSlot: details.self ? { scheduleId: details.self.scheduleId, chunkIndex: details.self.chunkIndex } : null,
      expectedFirstPaymentCents: expected,
      // The owner built this link, so kids put on one time share one class there.
      allowSharedTime: true,
    });
  } catch (err) {
    // Nothing started: the accounts this made go (their links with them, by cascade), and the link is open again.
    await prisma.user.deleteMany({ where: { id: { in: madeUsers } } }).catch(() => undefined);
    await release(offer.id);
    throw err;
  }
  // The plans exist from here on: nothing is taken back and the link stays used, whatever the last steps do.
  return finishStarted(offer, payer.id, created, firstClassByUser, `Parent ${offerTermName(offer.term)} for ${details.children.length} child(ren)${madeUsers.length ? `, ${madeUsers.length} account(s) made` : ""}`);
}

/** After the plans were made: their first classes, the bill to pay, and the link marked used. A failure here is reported, never undone. */
async function finishStarted(
  offer: PlanOffer,
  payerId: string,
  created: { plans: { id: string; userId: string }[]; startPayment: { id: string } },
  firstClassByUser: Map<string, string>,
  detail: string,
): Promise<AcceptPlanOfferResult> {
  let paymentId: string | null = created.startPayment.id;
  try {
    await setStartsAt(created.plans, firstClassByUser);
    const paid = await prisma.zellePayment.findUnique({ where: { id: created.startPayment.id }, select: { status: true } });
    if (paid?.status === "VERIFIED") paymentId = null;
  } catch (err) {
    reportError(err, "plan link: after the plans started");
  }
  await finish(offer, payerId, paymentId, detail).catch((err) => reportError(err, "plan link: marking it used"));
  return { ok: true, paymentId };
}

async function acceptGroup(offer: PlanOffer, payerId: string, details: Extract<PlanOfferDetails, { kind: "GROUP" }>, expected?: number): Promise<AcceptPlanOfferResult> {
  // Nobody joins a group without saying yes: each of the others gets the ordinary invitation (bell and email, Accept or Decline)
  // from this payer, and the plan starts once all of them have accepted.
  const waiting = await groupWaiting(payerId, details);
  if (waiting.length > 0) {
    for (const w of waiting) {
      const state = await sendFamilyInvite(payerId, w.email, { term: offer.term });
      if (state === "DECLINED") throw new PlanOfferError(`${w.name} said no to the group recently. Message the studio.`);
    }
    return { ok: false, waitingFor: waiting.map((w) => w.name) };
  }
  await claim(offer.id, payerId);
  let created: Awaited<ReturnType<typeof createFamilyPlans>>;
  try {
    created = await createFamilyPlans({
      payerId,
      cadence: OFFERED_PLAN_CADENCE,
      term: offer.term,
      zelleHandle: zelleHandle(),
      reservedScheduleId: details.self.scheduleId,
      reservedChunkIndex: details.self.chunkIndex,
      memberEmails: details.members.map((m) => m.email),
      expectedFirstPaymentCents: expected,
    });
  } catch (err) {
    await release(offer.id);
    throw err;
  }
  const firstClass = new Map([[payerId, firstClassNow(details.self, await nextClassOf(details.self, new Date()).catch(() => null))]]);
  return finishStarted(offer, payerId, { plans: created.plans.filter((p) => p.userId === payerId), startPayment: created.startPayment }, firstClass, `Group ${offerTermName(offer.term)} with ${details.members.length} other(s)`);
}

/**
 * "Another time…" in the plan link builder: the typed day and start time becomes a real weekly time right away (a link names a time
 * the customer accepts later, so it has to exist), or is found if it already is one. Answers with the builder's refreshed choices and
 * the key of that time, so it is picked where the owner was. A time that runs into another class time is refused in plain words.
 */
export async function addPlanLinkTime(adminId: string, rawEmail: string, time: { dayOfWeek: unknown; startTime: unknown }): Promise<{ context: PlanLinkContext; key: string | null; created: boolean }> {
  const made = await prisma.$transaction((tx) => ensureWeeklyWindow(tx, { dayOfWeek: Number(time.dayOfWeek), startTime: String(time.startTime ?? "") }));
  if (made.created) await logAudit({ actorId: adminId, action: "schedule.add-time", targetType: "ClassSchedule", targetId: made.scheduleId, detail: "Added a weekly time while making a plan link" }).catch(() => undefined);
  const context = await getPlanLinkContext(rawEmail);
  const key = context.slots.find((s) => s.scheduleId === made.scheduleId && s.chunkIndex === made.chunkIndex)?.key ?? null;
  return { context, key, created: made.created };
}

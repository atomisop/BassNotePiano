import type { PaymentMethod, PaymentPlanTerm, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canonicalEmail, isGoogleMailDomain } from "@/lib/canonicalEmail";
import { cleanPersonName, hasFirstAndLastName, MAX_PERSON_NAME_LENGTH } from "@/lib/studentName";
import { isManagedChildEmail, isOfferEmail, normalizeOfferEmail, offerPlanName, parseOfferTerm } from "@/lib/planOfferRules";
import { isDisposableEmailDomain } from "@/lib/disposableEmail";
import { getBoolSetting } from "@/lib/siteSettings";
import { PLAN_CHOICES } from "@/lib/planCheckout";
import { getPricingConfig } from "@/lib/pricing";
import { getPersonalDiscount } from "@/lib/accountDiscounts";
import {
  calculatePaymentPlanRate, discountedPlanPriceCents, discountPercentForTerm, OFFERED_PLAN_CADENCE,
  PLAN_CADENCE_CREDITS_PER_WEEK, SCHOLARSHIP_TERM, type PricingConfig,
} from "@/lib/classCreditPricing";
import { livePaymentPlanConditions } from "@/lib/planLive";
import { isPausedNow } from "@/lib/planPause";
import { PaymentPlanError } from "@/lib/paymentPlans";
import { planSetupSlotsFor, planSetupTypedSlotFor, weeklyTimeFacts, type PlanSetupSlot } from "@/lib/planSetup";
import { checkFirstClass } from "@/lib/planSetupRules";
import { parseYmd } from "@/lib/planTimeline";
import { assertWeeklyTimeOpen, weeklyWindowFor } from "@/lib/weeklyTimeOptions";
import type { TypedWeeklyTime } from "@/lib/weeklyTimeRules";
import { chunksForSchedule, computeScheduledAt, createReservedBookingIfAbsent, etWallTimeToUtc } from "@/lib/classSchedule";
import { formatEtDateTime } from "@/lib/classScheduleLabels";
import { releaseHoldsFor } from "@/lib/contacts";
import { applyPlanInstallment } from "@/lib/payments";
import { sendPaymentReceipt } from "@/lib/paymentReceipt";
import { usd } from "@/lib/paymentReceiptRules";
import { rewardReferralForFirstPayment } from "@/lib/referrals";
import { createNotification } from "@/lib/notifications";
import { runAfterResponse } from "@/lib/afterResponse";
import { reportError } from "@/lib/reportError";

type Db = Prisma.TransactionClient;
const cadence = OFFERED_PLAN_CADENCE;
const creditsPerWeek = PLAN_CADENCE_CREDITS_PER_WEEK[cadence];
const etDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });

export interface EnrollmentContext {
  email: string;
  account: { id: string; name: string | null; verified: boolean } | null;
  waitingPlanId: string | null;
  paymentMethod: PaymentMethod;
  preferredSlotKey: string | null;
  firstClassDate: string | null;
  slots: PlanSetupSlot[];
  terms: { term: PaymentPlanTerm; label: string; cycles: number; priceCents: number; listAmountCents: number | null }[];
}

export interface EnrollmentInput {
  email: string;
  name: string;
  // Match the exact account and first bill the owner reviewed, even when one didn't exist.
  accountId: string | null;
  waitingPlanId: string | null;
  term: PaymentPlanTerm;
  expectedPriceCents: number;
  firstBill: "received" | "waived" | "scholarship";
  paymentMethod: PaymentMethod;
  scheduleId: string;
  chunkIndex: number;
  newTime: TypedWeeklyTime | null;
  firstClassDate: string;
}

export interface EnrollmentResult {
  userId: string;
  planId: string;
  createdAccount: boolean;
  firstClass: string;
  nextBill: string | null;
  warning: string | null;
}

function studentEmail(raw: unknown): string {
  const email = normalizeOfferEmail(raw);
  if (!isOfferEmail(email) || isManagedChildEmail(email)) throw new PaymentPlanError("Enter the student's own email address.");
  return email;
}

/** Only a new individual plan or that student's existing, unpaid first bill can be activated. */
async function enrollmentTarget(db: Db, email: string) {
  // Sign-up stores normalized addresses. Exact equality keeps underscores and percent signs literal.
  const user = await db.user.findUnique({
    where: { email },
    select: {
      id: true, name: true, role: true, bannedAt: true, paymentLockedAt: true, emailVerified: true,
      parentLinksAsChild: { where: { status: "ACCEPTED" }, select: { id: true }, take: 1 },
    },
  });
  if (!user) {
    if (isGoogleMailDomain(email) && await db.user.findFirst({ where: { emailCanonical: canonicalEmail(email) }, select: { id: true } })) {
      throw new PaymentPlanError("That Gmail inbox already has an account. Use the address listed in People.");
    }
    if (isDisposableEmailDomain(email) && await getBoolSetting("signup.blockDisposable")) {
      throw new PaymentPlanError("Use a permanent email address that the student can access.");
    }
    return { account: null, waiting: null };
  }
  if (user.role !== "STUDENT" || user.bannedAt || user.paymentLockedAt) throw new PaymentPlanError("Only a student in good standing can be enrolled. Check their account in People.");
  if (user.parentLinksAsChild.length) throw new PaymentPlanError("A parent manages this student. Use the parent plan tools instead.");
  const plans = await db.paymentPlan.findMany({
    where: { userId: user.id, OR: livePaymentPlanConditions() },
    include: { installmentPayments: {
      where: { status: { in: ["AWAITING_TRANSFER", "PENDING_REVIEW"] } },
      select: { id: true, status: true, method: true, submittedAt: true, bundleId: true, installmentNumber: true, userId: true, purpose: true, amountCents: true, lessonQuantity: true },
      take: 2,
    } },
  });
  const waiting = plans[0] ?? null;
  if (plans.length > 1 || (waiting && (waiting.status !== "ACTIVE" || waiting.installmentsPaid > 0))) {
    throw new PaymentPlanError("This student already has a plan in progress. Manage it in People.");
  }
  if (waiting) {
    if (waiting.familyGroupId || waiting.cadence !== cadence || waiting.creditsPerInstallment !== creditsPerWeek * 4 ||
        !parseOfferTerm(waiting.term) || isPausedNow(waiting, new Date())) {
      throw new PaymentPlanError("Use the student's existing plan tools for this plan.");
    }
    const bill = waiting.installmentPayments[0];
    if (waiting.installmentPayments.length > 1 || (bill && (bill.status !== "AWAITING_TRANSFER" || bill.submittedAt || bill.bundleId ||
      bill.installmentNumber !== 1 || bill.userId !== user.id || bill.purpose !== "PAYMENT_PLAN_INSTALLMENT" ||
      bill.amountCents !== waiting.installmentAmountCents || bill.lessonQuantity !== waiting.creditsPerInstallment))) {
      throw new PaymentPlanError("Review this student's first bill in Payments before activating the plan.");
    }
  }
  return { account: { id: user.id, name: user.name, verified: !!user.emailVerified }, waiting };
}

type Target = Awaited<ReturnType<typeof enrollmentTarget>>;

function slotOwner(email: string, { account, waiting }: Target) {
  return { email, userIds: account ? [account.id] : [], planIds: waiting ? [waiting.id] : [] };
}

async function enrollmentTerms(db: Db, { account, waiting }: Target, pricing: PricingConfig): Promise<EnrollmentContext["terms"]> {
  const discount = account ? await getPersonalDiscount(account.id, db) : { percent: 0, scholarshipPercent: 0 };
  return PLAN_CHOICES.filter(({ value }) => {
    if (waiting) return value === waiting.term;
    return parseOfferTerm(value) && (!discount.scholarshipPercent || value === SCHOLARSHIP_TERM);
  }).map(({ value: term, label }) => {
    const rate = calculatePaymentPlanRate(cadence, term, pricing);
    const priceCents = waiting?.installmentAmountCents ?? discountedPlanPriceCents(rate.installmentAmountCents, discountPercentForTerm(discount, term));
    const listAmountCents = waiting ? waiting.listAmountCents : priceCents === rate.installmentAmountCents ? null : rate.installmentAmountCents;
    return { term, label, cycles: waiting?.termMonths ?? rate.termMonths, priceCents, listAmountCents };
  });
}

export async function getEnrollmentContext(rawEmail: string): Promise<EnrollmentContext> {
  const email = studentEmail(rawEmail);
  const target = await enrollmentTarget(prisma, email);
  const [terms, slots] = await Promise.all([
    getPricingConfig().then((pricing) => enrollmentTerms(prisma, target, pricing)),
    planSetupSlotsFor(slotOwner(email, target)),
  ]);
  const { account, waiting } = target;
  const current = waiting?.reservedScheduleId ? `${waiting.reservedScheduleId}:${waiting.reservedChunkIndex}` : null;
  return {
    email, account, terms, slots, waitingPlanId: waiting?.id ?? null,
    paymentMethod: waiting?.installmentPayments[0]?.method ?? "ZELLE",
    preferredSlotKey: slots.find((s) => s.key === current)?.key ?? slots.find((s) => s.holds.some((hold) => hold.mine))?.key ?? null,
    firstClassDate: waiting?.startsAt ? etDate(waiting.startsAt) : null,
  };
}

export async function getEnrollmentSlot(rawEmail: string, time: TypedWeeklyTime): Promise<PlanSetupSlot> {
  const email = studentEmail(rawEmail);
  return planSetupTypedSlotFor(slotOwner(email, await enrollmentTarget(prisma, email)), time);
}

async function saveEnrollment(tx: Db, ownerId: string, input: EnrollmentInput, email: string, pricing: PricingConfig) {
  const target = await enrollmentTarget(tx, email);
  const { account, waiting } = target;
  if ((account?.id ?? null) !== input.accountId || (waiting?.id ?? null) !== input.waitingPlanId) {
    throw new PaymentPlanError("This account or its plan changed. Check the email again before activating.");
  }
  const quote = (await enrollmentTerms(tx, target, pricing)).find((t) => t.term === input.term);
  if (!quote || quote.priceCents !== input.expectedPriceCents) throw new PaymentPlanError("The plan or price has changed. Check the email again for the latest price.");
  if (quote.priceCents === 0 ? input.firstBill !== "scholarship" : input.firstBill !== "received" && input.firstBill !== "waived") {
    throw new PaymentPlanError("Choose how to settle the first bill.");
  }
  if (input.firstBill === "received" && input.paymentMethod !== "ZELLE" && input.paymentMethod !== "VENMO") {
    throw new PaymentPlanError("Choose how the student paid.");
  }

  const now = new Date();
  const name = typeof input.name === "string" ? cleanPersonName(input.name) : "";
  if (!account && (!hasFirstAndLastName(name) || name.length > MAX_PERSON_NAME_LENGTH)) {
    throw new PaymentPlanError("Enter the student's first and last name.");
  }
  const userId = account?.id ?? (await tx.user.create({
    data: { email, emailCanonical: canonicalEmail(email), name, role: "STUDENT", onboardedAt: now },
    select: { id: true },
  })).id;

  const { scheduleId, chunkIndex, created } = input.newTime
    ? await weeklyWindowFor(tx, input.newTime)
    : { scheduleId: input.scheduleId, chunkIndex: input.chunkIndex, created: false };
  const schedule = await tx.classSchedule.findUnique({ where: { id: scheduleId } });
  const facts = schedule && weeklyTimeFacts(schedule, chunkIndex, now);
  const first = parseYmd(input.firstClassDate);
  if (!schedule || !facts?.nextClass || !first) throw new PaymentPlanError("Choose a weekly time and first class.");
  const check = checkFirstClass({ firstClassYmd: input.firstClassDate, dayOfWeek: schedule.dayOfWeek, nextClassYmd: facts.nextClass });
  if ("error" in check) throw new PaymentPlanError(check.error);
  const startsAt = etWallTimeToUtc(first.getUTCFullYear(), first.getUTCMonth() + 1, first.getUTCDate(), 0, 0);
  await assertWeeklyTimeOpen(tx, {
    scheduleId, chunkIndex, from: startsAt, creditsPerWeek, canStartLater: true,
    memberIds: [userId], ignorePlanIds: waiting ? [waiting.id] : [],
  });
  await releaseHoldsFor(tx, email, scheduleId, chunkIndex);

  const timing = { reservedScheduleId: scheduleId, reservedChunkIndex: chunkIndex, startsAt, nextDueDate: now };
  const plan = waiting
    ? await tx.paymentPlan.update({ where: { id: waiting.id, status: "ACTIVE", installmentsPaid: 0, familyGroupId: null }, data: timing })
    : await tx.paymentPlan.create({
        data: {
          ...timing, userId, cadence, term: quote.term, termMonths: quote.cycles,
          installmentAmountCents: quote.priceCents, listAmountCents: quote.listAmountCents,
          creditsPerInstallment: calculatePaymentPlanRate(cadence, quote.term, pricing).creditsPerInstallment,
        },
      });

  const paid = input.firstBill === "received";
  const note = paid ? `Payment received via ${input.paymentMethod === "VENMO" ? "Venmo" : "Zelle"}` : input.firstBill === "waived" ? "Waived by the studio" : "Covered by scholarship";
  const settlement = {
    ...(paid ? { method: input.paymentMethod } : {}),
    status: "VERIFIED" as const, amountCents: paid ? quote.priceCents : 0, note, zelleHandle: paid ? "Recorded by owner" : note,
    submittedAt: now, reviewedAt: now, checkedAt: now, reviewedById: ownerId,
  };
  const open = waiting?.installmentPayments[0];
  const payment = open
    ? await tx.zellePayment.update({ where: { id: open.id, status: "AWAITING_TRANSFER", bundleId: null }, data: settlement })
    : await tx.zellePayment.create({
        data: { ...settlement, userId, paymentPlanId: plan.id, purpose: "PAYMENT_PLAN_INSTALLMENT", installmentNumber: 1, lessonQuantity: plan.creditsPerInstallment },
      });

  await applyPlanInstallment(tx, { userId, paymentPlanId: plan.id, lessonQuantity: plan.creditsPerInstallment, installmentNumber: 1 });
  // Book the whole first cycle now, even when it starts beyond the nightly job's rolling window.
  // A collision rolls back the account, the bill and the grant along with the bookings.
  const chunk = chunksForSchedule(schedule)[chunkIndex];
  for (let week = 0; week < 4; week++) {
    const occurrenceDate = new Date(first.getTime() + week * 7 * 86_400_000);
    const booked = await createReservedBookingIfAbsent({
      studentId: userId, scheduleId, occurrenceDate, scheduledAt: computeScheduledAt(schedule, occurrenceDate, chunk),
      creditsSpent: creditsPerWeek, planId: plan.id,
    }, tx);
    if (!booked) throw new PaymentPlanError(`Could not book ${occurrenceDate.toISOString().slice(0, 10)}. Check reservations and other classes or pick a different time.`);
  }

  // A previously sent individual link cannot start a second plan later. Never record student acceptance for this action.
  const closed = await tx.planOffer.updateMany({
    where: { email, kind: "SOLO", status: "OPEN", expiresAt: { gt: now } },
    data: { status: "CANCELED", canceledAt: now },
  });
  const firstClass = formatEtDateTime(computeScheduledAt(schedule, first, chunk));
  await tx.auditLog.create({
    data: {
      actorId: ownerId, action: "plan.enroll", targetType: "PaymentPlan", targetId: plan.id,
      detail: `${account ? "Enrolled" : "Created and enrolled"} ${email} on the ${offerPlanName(plan.term)}, ${firstClass}. ${note} (${usd(quote.priceCents)}). Bill ${payment.id}.${created ? " Added weekly time." : ""}${closed.count ? " Closed prior individual plan links." : ""}`,
    },
  });
  const nextBill = quote.cycles > 1 && quote.priceCents > 0
    ? etDate((await tx.paymentPlan.findUniqueOrThrow({ where: { id: plan.id }, select: { nextDueDate: true } })).nextDueDate)
    : null;
  return { userId, planId: plan.id, createdAccount: !account, verified: !!account?.verified, firstClass, nextBill, paymentId: payment.id, paid, quote };
}

/** Account, payment, access and bookings commit as one owner decision. Only notifications and the ordinary referral reward follow. */
export async function enrollStudent(ownerId: string, input: EnrollmentInput): Promise<EnrollmentResult> {
  const email = studentEmail(input?.email);
  if (!parseOfferTerm(input.term) || typeof input.firstClassDate !== "string" ||
      (input.newTime ? !Number.isInteger(input.newTime.dayOfWeek) || typeof input.newTime.startTime !== "string"
        : typeof input.scheduleId !== "string" || !input.scheduleId || !Number.isInteger(input.chunkIndex) || input.chunkIndex < 0)) {
    throw new PaymentPlanError("Choose a plan, a weekly time and a first class.");
  }
  const pricing = await getPricingConfig();
  const saved = await prisma.$transaction((tx) => saveEnrollment(tx, ownerId, input, email, pricing), {
    isolationLevel: "Serializable", timeout: 15_000,
  }).catch((err) => {
    if (["P2034", "P2002", "P2025"].includes(err?.code)) throw new PaymentPlanError("The student, bill or class time changed. Check the email again.");
    throw err;
  });
  const { userId, planId, createdAccount, firstClass, nextBill, paymentId, paid, quote } = saved;
  if (paid) await rewardReferralForFirstPayment(userId, planId);
  // A referral can change subsequent bills. A failed refresh cannot undo a committed enrollment.
  const nextAmount = paid && nextBill ? await prisma.paymentPlan.findUniqueOrThrow({
    where: { id: planId }, select: { installmentAmountCents: true },
  }).then((row) => row.installmentAmountCents).catch((err) => {
    reportError(err, "Checking enrollment discount");
    return null;
  }) : quote.priceCents;
  const warning = nextAmount === null ? "Check the plan for the next bill amount." :
    nextAmount !== quote.priceCents ? `The next bill is now ${usd(nextAmount)} after a discount.` : null;
  const firstPayment = paid ? `The studio recorded your first payment of ${usd(quote.priceCents)}.` :
    quote.priceCents === 0 ? "Your scholarship covers the plan." : "The studio covered your first 28 days.";
  const future = nextBill ? ` Your next bill${nextAmount === null ? "" : ` of ${usd(nextAmount)}`} is due on ${nextBill}. No automatic charge.` : "";
  await runAfterResponse("Owner enrollment notice", () => createNotification({
    userId, type: "RESERVED_SLOT_CHANGED", title: "Your lesson plan is active",
    body: `The studio enrolled you in the ${offerPlanName(quote.term)}. Your first weekly class is ${firstClass}. ${firstPayment}${future}`,
    emailCategory: "classes", href: "/lessons",
    cta: saved.verified ? { label: "See your classes", path: "/lessons" } : { label: "Access your lessons", path: `/verify-email?email=${encodeURIComponent(email)}&setup=1` },
  }));
  if (paid) await runAfterResponse("Owner enrollment receipt", () => sendPaymentReceipt(paymentId));
  return { userId, planId, createdAccount, firstClass, nextBill, warning };
}

import { zelleHandle as getZelleHandle } from "@/lib/zelleHandle";
import type { CSSProperties } from "react";
import { COVERED_BY_SCHOLARSHIP, NOTHING_TO_PAY, isCoveredPlan } from "@/lib/scholarshipWording";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/EmptyState";
import { CreditCard } from "@/components/ui/appIcons";
import { HeroBand } from "@/components/ui/HeroBand";
import { buttonVariants } from "@/components/ui/button";
import Link from "next/link";
import type { PaymentPlanCadence, PaymentPlanTerm } from "@prisma/client";
import { getServerAuthSession } from "@/lib/auth";
import { getUserPaymentHistory } from "@/lib/payments";
import { CREDITS_PER_CLASS, describePaymentPlan } from "@/lib/classCreditPricing";
import { PaymentWaitNotice } from "@/components/billing/PaymentWaitNotice";
import { PageBack } from "@/components/ui/BackLink";
import { ChevronRight } from "@/components/ui/appIcons";
import { prisma } from "@/lib/prisma";
import { payAgainPath } from "@/lib/inPlaceLinks";
import { Callout, Meta } from "@/components/ui/CardKit";
import { StatusDot } from "@/components/ui/StatusDot";
import { HistoryPayButton } from "./HistoryPayButton";
import { CancelOwnBillButton } from "./CancelOwnBillButton";

const STATUS_LABEL: Record<string, string> = {
  AWAITING_TRANSFER: "Waiting for your payment",
  PENDING_REVIEW: "We are checking it",
  VERIFIED: "Paid",
  REJECTED: "Could not match, try again",
  EXPIRED: "Expired",
};

// A paid payment is the healthy state, so it gets no dot; the rest say what is going on (DESIGN.md, Hierarchy 5).
const STATUS_TONE: Record<string, "warning" | "danger" | "neutral" | null> = {
  AWAITING_TRANSFER: "neutral",
  PENDING_REVIEW: "warning",
  VERIFIED: null,
  REJECTED: "danger",
  EXPIRED: "neutral",
};

const METHOD_LABEL: Record<string, string> = { ZELLE: "Zelle", VENMO: "Venmo" };

function formatUsd(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function describePayment(payment: {
  purpose: string;
  lessonQuantity: number | null;
  lessonType: string | null;
  installmentNumber: number | null;
  scaleGroup: { code: string; title: string } | null;
  paymentPlan: { cadence: PaymentPlanCadence; term: PaymentPlanTerm; termMonths: number; installmentAmountCents?: number } | null;
}): { eyebrow: string; title: string } {
  if (payment.purpose === "CURRICULUM") {
    return { eyebrow: "Curriculum", title: "Full platform unlock" };
  }
  if (payment.purpose === "FAMILY_PLAN_INSTALLMENT") {
    return { eyebrow: "Group plan", title: "Combined 28-day bill" };
  }
  if (payment.purpose === "FAMILY_PLAN_START") {
    return { eyebrow: "Group plan", title: "Combined first payment" };
  }
  if (payment.purpose === "PAYMENT_PLAN_INSTALLMENT" && payment.paymentPlan) {
    return {
      eyebrow: describePaymentPlan(payment.paymentPlan.cadence, payment.paymentPlan.term),
      // A plan a full scholarship covers has no bills to count, so its rows never read "N of M".
      title: isCoveredPlan(payment.paymentPlan.installmentAmountCents)
        ? "28 days of classes"
        : payment.paymentPlan.termMonths > 1 ? `Bill ${payment.installmentNumber ?? "?"} of ${payment.paymentPlan.termMonths}` : `Bill ${payment.installmentNumber ?? "?"}`,
    };
  }
  if (payment.purpose === "CLASS_CREDITS" && payment.lessonQuantity) {
    if (payment.lessonType) {
      const typeLabel = payment.lessonType === "ONLINE" ? "Online" : "In-Person";
      return {
        eyebrow: "Lesson credits (legacy)",
        title: `${payment.lessonQuantity} × ${typeLabel} lesson${payment.lessonQuantity === 1 ? "" : "s"}`,
      };
    }
    // Extra classes: the row stores internal credits, a class is CREDITS_PER_CLASS of them.
    const classes = Math.max(1, Math.round(payment.lessonQuantity / CREDITS_PER_CLASS));
    return {
      eyebrow: "Extra classes",
      title: `${classes} extra class${classes === 1 ? "" : "es"}`,
    };
  }
  // Legacy Pay-As-You-Go row from before per-scale purchase was retired.
  return { eyebrow: payment.scaleGroup?.code ?? "Scale unlock", title: payment.scaleGroup?.title ?? "Scale unlock" };
}

export const metadata = { title: "Billing history" };

export default async function BillingHistoryPage(props: { searchParams: Promise<{ pay?: string }> }) {
  const { pay } = await props.searchParams;
  const session = await getServerAuthSession();
  if (!session?.user) redirect(`/login?callbackUrl=${encodeURIComponent(pay ? payAgainPath(pay) : "/billing/history")}`);

  const payments = await getUserPaymentHistory(session.user.id);
  const zelleHandle = getZelleHandle();
  // Unpaid and rejected bills can be paid right here, except a group member's own bill: the group's payer pays that one
  // (the server refuses it from anyone else too).
  const openIds = payments.filter((p) => p.status === "AWAITING_TRANSFER" || p.status === "REJECTED").map((p) => p.id);
  const paidBySomeoneElse = new Set(
    openIds.length === 0
      ? []
      : (
          await prisma.zellePayment.findMany({
            where: { id: { in: openIds }, paymentPlan: { familyGroup: { payerId: { not: session.user.id } } } },
            select: { id: true },
          })
        ).map((p) => p.id),
  );

  type Payment = (typeof payments)[number];
  // A 28-day cycle that cost nothing (a full scholarship, or one the studio gave): it is a record, never an amount.
  const freeCycle = (p: Payment) => p.purpose === "PAYMENT_PLAN_INSTALLMENT" && p.status === "VERIFIED" && p.amountCents === 0;
  const freeWords = (p: Payment) => (p.note?.startsWith("Waived") ? "Waived by the studio" : COVERED_BY_SCHOLARSHIP);
  const amountOf = (p: Payment) => (freeCycle(p) ? freeWords(p) : formatUsd(p.amountCents));
  // An old unpaid or rejected bill on a plan the scholarship now covers in full is not owed any more: no Pay, no Resubmit.
  const noLongerOwed = (p: Payment) =>
    (p.status === "AWAITING_TRANSFER" || p.status === "REJECTED") && p.purpose === "PAYMENT_PLAN_INSTALLMENT" && isCoveredPlan(p.paymentPlan?.installmentAmountCents);
  // The date a person cares about (audit G18): a paid bill shows the day it was paid, the same day its receipt says; an open plan bill
  // shows when it is due ("Due Dec 5"), not the day it opened, which read as already late; anything else the day it was made.
  const day = (d: Date | string) => new Date(d).toLocaleDateString("en-US", { timeZone: "America/New_York", year: "numeric", month: "short", day: "numeric" });
  const dateOf = (payment: Payment) => {
    // A $0 covered cycle was never paid: it reads "Covered on <date>" (U39).
    if (freeCycle(payment)) return `Covered on ${day(payment.reviewedAt ?? payment.updatedAt)}`;
    if (payment.status === "VERIFIED") return day(payment.reviewedAt ?? payment.updatedAt);
    const open = payment.status === "AWAITING_TRANSFER" || payment.status === "REJECTED";
    if (open && payment.purpose === "PAYMENT_PLAN_INSTALLMENT" && payment.paymentPlan?.nextDueDate) return `Due ${day(payment.paymentPlan.nextDueDate)}`;
    return day(payment.createdAt);
  };

  // The screen's one fact, in this order: a bill this person can pay right now (Pay is then one tap, at the top), a payment
  // we are still checking, or else the last thing they paid, with its receipt.
  const toPay = payments.find((p) => (p.status === "AWAITING_TRANSFER" || p.status === "REJECTED") && !paidBySomeoneElse.has(p.id) && !noLongerOwed(p)) ?? null;
  const checking = toPay ? null : (payments.find((p) => p.status === "PENDING_REVIEW") ?? null);
  const lastPaid = toPay || checking ? null : (payments.find((p) => p.status === "VERIFIED") ?? null);
  const hero = toPay ?? checking ?? lastPaid;
  const heroText = hero ? describePayment(hero) : null;

  // A few rows shown, the rest folded (opened when a link asks for a payment that sits in the folded part).
  // The band at the top already tells the hero's payment in full, so the list leaves it out instead of repeating it word for word (U29).
  const listed = hero ? payments.filter((p) => p.id !== hero.id) : payments;
  const SHOWN = 5;
  const first = listed.slice(0, SHOWN);
  const rest = listed.slice(SHOWN);
  const restHoldsTarget = Boolean(pay && rest.some((p) => p.id === pay));

  const row = (payment: Payment, i: number) => {
    const { eyebrow, title } = describePayment(payment);
    const tone = STATUS_TONE[payment.status];
    const paid = payment.status === "VERIFIED";
    const date = dateOf(payment);
    const body = (
      <>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-body font-semibold tabular-nums ${payment.status === "EXPIRED" ? "text-slate-400" : "text-slate-50"}`}>{amountOf(payment)}</p>
            <p className="mt-0.5 truncate text-small text-slate-300">{title}</p>
            <Meta className="mt-0.5" items={[date, eyebrow, freeCycle(payment) ? null : (METHOD_LABEL[payment.method] ?? null), payment.referenceCode && <span className="font-mono">{payment.referenceCode}</span>]} />
          </div>
          {/* At most 45% of the row: on a 320px phone "Waiting for your payment" kept its one line and squeezed the date and plan into a
              column a word wide (audit, 2026-11-29); now the status wraps instead. */}
          <div className="flex max-w-[45%] items-center justify-end gap-1.5 pt-0.5 text-right">
            {freeCycle(payment) ? null : tone ? <StatusDot tone={tone}>{STATUS_LABEL[payment.status]}</StatusDot> : <span className="text-small text-slate-500">{STATUS_LABEL[payment.status]}</span>}
            {/* A visible word, not a hidden "Receipt:" label that read as empty (U39): the row says where it goes. */}
            {paid && (
              <span className="inline-flex items-center gap-0.5 text-small text-slate-400 group-hover:text-slate-200">
                Receipt
                <ChevronRight aria-hidden className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-slate-300" />
              </span>
            )}
          </div>
        </div>
        {payment.status === "REJECTED" && payment.rejectionReason && <p className="mt-1.5 text-small text-red-400">Reason: {payment.rejectionReason}</p>}
      </>
    );
    return (
      <li key={payment.id} style={{ "--i": i } as CSSProperties} className="stagger-item py-3.5">
        {/* A paid payment's whole row opens its receipt. */}
        {paid ? (
          <Link
            href={`/billing/receipt/${payment.id}`}
            className="group -mx-2 block rounded-control px-2 py-0.5 transition hover:bg-slate-50/4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {body}
          </Link>
        ) : (
          body
        )}
        {payment.status === "PENDING_REVIEW" && (
          <PaymentWaitNotice paymentId={payment.id} submittedAt={payment.submittedAt ? new Date(payment.submittedAt).toISOString() : null} compact />
        )}
        {/* An unpaid or rejected bill is paid right here: Pay (or Resubmit) is the row's one button. The bill on the band at the
            top already has its button there, so its row stays a plain record. */}
        {(payment.status === "AWAITING_TRANSFER" || payment.status === "REJECTED") &&
          payment.id !== toPay?.id &&
          (noLongerOwed(payment) ? (
            <p className="mt-1.5 text-small text-slate-500">Your scholarship covers this plan now. {NOTHING_TO_PAY}.</p>
          ) : paidBySomeoneElse.has(payment.id) ? (
            <p className="mt-1.5 text-small text-slate-500">The person who pays for your plan sends this one.</p>
          ) : (
            <div className="flex items-center justify-end gap-2">
              {payment.purpose === "CLASS_CREDITS" && payment.status === "AWAITING_TRANSFER" && !payment.submittedAt && <CancelOwnBillButton paymentId={payment.id} />}
              <HistoryPayButton
                paymentId={payment.id}
                rejected={payment.status === "REJECTED"}
                amountCents={payment.amountCents}
                title={title}
                eyebrow={eyebrow}
                zelleHandle={zelleHandle}
                autoOpen={pay === payment.id}
              />
            </div>
          ))}
      </li>
    );
  };

  return (
    <div className="mx-auto w-full max-w-wide">
      <div data-deck-header className="deck-header -mt-4 pt-4">
        <PageBack href="/account" />
        <p className="text-small font-medium uppercase tracking-caps text-slate-50/80">Billing</p>
        <h1 className="font-hero text-hero font-bold text-balance mt-1.5 text-slate-50">Payment history</h1>
      </div>

      {payments.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={<CreditCard />}
          title="No payments yet"
          description="Every payment you make for a plan or an extra class is listed here with its receipt."
          actionLabel="See the plans"
          actionHref="/billing/plans"
        />
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          {payments.some((p) => p.status === "VERIFIED" && p.amountCents > 0) && (
            <Link href="/billing/statement" className="tap -mb-2 inline-flex w-fit items-center gap-1 self-end text-small font-medium text-slate-300 underline-offset-4 hover:text-slate-50 hover:underline">
              Yearly statement
              <ChevronRight aria-hidden className="h-4 w-4" />
            </Link>
          )}
          {hero && heroText && (
            <HeroBand
              eyebrow={toPay ? (toPay.status === "REJECTED" ? "Payment problem" : "To pay") : checking ? "Checking your payment" : freeCycle(hero) ? "Last 28 days" : "Last payment"}
              title={freeCycle(hero) ? freeWords(hero) : heroText.title}
              figure={freeCycle(hero) ? undefined : formatUsd(hero.amountCents)}
              meta={<Meta items={freeCycle(hero) ? [NOTHING_TO_PAY, heroText.eyebrow, dateOf(hero)] : [heroText.eyebrow, dateOf(hero), !toPay && (METHOD_LABEL[hero.method] ?? null)]} />}
            >
              {toPay ? (
                <div key="pay" className="space-y-3 pb-1 pt-3">
                  {toPay.status === "REJECTED" && toPay.rejectionReason && <Callout tone="danger">Reason: {toPay.rejectionReason}</Callout>}
                  {toPay.purpose === "CLASS_CREDITS" && toPay.status === "AWAITING_TRANSFER" && !toPay.submittedAt && (
                    <div className="flex justify-end">
                      <CancelOwnBillButton paymentId={toPay.id} />
                    </div>
                  )}
                  <HistoryPayButton
                    hero
                    paymentId={toPay.id}
                    rejected={toPay.status === "REJECTED"}
                    amountCents={toPay.amountCents}
                    title={heroText.title}
                    eyebrow={heroText.eyebrow}
                    zelleHandle={zelleHandle}
                    autoOpen={pay === toPay.id}
                  />
                </div>
              ) : lastPaid ? (
                <div key="receipt" className="flex justify-end pb-1 pt-3">
                  <Link href={`/billing/receipt/${lastPaid.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                    View receipt
                  </Link>
                </div>
              ) : null}
            </HeroBand>
          )}


          {/* One list of rows, not a pile of boxes: the amount and its state first, what it was for and when quiet under it. */}
          {listed.length > 0 && (
          <section aria-label={hero ? "Earlier payments" : "All payments"}>
            <h2 className="px-1 text-caption font-medium uppercase tracking-caps text-slate-500">{hero ? "Earlier payments" : "All payments"}</h2>
            <ul className="mt-3 divide-y divide-slate-50/8 rounded-card bg-neu-base px-4 shadow-raised-low sm:px-5">
              {first.map(row)}
              {rest.length > 0 && (
                <li>
                  <details className="group/more" open={restHoldsTarget}>
                    <summary className="tap flex cursor-pointer list-none items-center py-3.5 text-small font-medium text-slate-400 hover:text-slate-200 group-open/more:hidden [&::-webkit-details-marker]:hidden">
                      Show {rest.length} more
                    </summary>
                    <ul className="divide-y divide-slate-50/8">{rest.map((payment, i) => row(payment, i + SHOWN))}</ul>
                  </details>
                </li>
              )}
            </ul>
          </section>
          )}
        </div>
      )}
    </div>
  );
}

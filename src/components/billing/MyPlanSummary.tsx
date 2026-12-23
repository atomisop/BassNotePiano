import Link from "next/link";
import type { ReactNode } from "react";
import { HeroBand } from "@/components/ui/HeroBand";
import { classesLeftInPaidMonth, getActivePaymentPlan } from "@/lib/paymentPlans";
import { describePaymentPlan } from "@/lib/classCreditPricing";
import { isIndefinitePause, isPausedNow } from "@/lib/planPause";
import { Fact, Facts, Meta } from "@/components/ui/CardKit";
import { StatusDot } from "@/components/ui/StatusDot";
import { ChevronRight } from "@/components/ui/appIcons";
import { COVERED_BY_SCHOLARSHIP, NOTHING_TO_PAY, isCoveredPlan } from "@/lib/scholarshipWording";
import { addBillingCycles } from "@/lib/billingCycle";

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const dateOnly = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" });

/**
 * "My plan" in plain words. On the plan page (`band`) it is the screen's hero: the next bill on the app's band (when it is due
 * small, the amount the biggest thing on the screen), with what to do about it on the sheet (`children`). `card` is the same fact
 * as a quiet card, for a screen whose main thing is something else (the form for a child's plan). On Lessons (`row`) it is one
 * quiet line that opens the plan page, because there the next class is the screen's hero. Renders nothing without an active plan.
 */
export async function MyPlanSummary({
  userId,
  variant = "card",
  dueCents,
  headline,
  children,
}: {
  userId: string;
  variant?: "band" | "card" | "row";
  /** Band only. The amount to show: the bill this person is about to pay (a group's combined bill is more than their own part). Null shows no amount (someone else pays). Left out, it is the plan's own price per bill. */
  dueCents?: number | null;
  /** Band only. Replaces the "Next bill" line while the plan has not started (waiting for its first payment). */
  headline?: string | null;
  /** Band only. The sheet under the band: the bill's one action. */
  children?: ReactNode;
}) {
  const plan = await getActivePaymentPlan(userId);
  if (!plan) return null;
  const left = await classesLeftInPaidMonth(plan);
  const due = plan.nextDueDate;
  const daysToDue = Math.ceil((due.getTime() - Date.now()) / 86_400_000);
  const overdue = daysToDue < 0;
  const paused = isPausedNow(plan, new Date());
  const pausedText = isIndefinitePause(plan) || !plan.pauseUntil ? "Until the studio resumes it" : `Until ${dateOnly(plan.pauseUntil)}`;
  const when = daysToDue === 0 ? "today" : daysToDue === 1 ? "tomorrow" : `in ${daysToDue} days`;
  // The classes this paid 28 days still cover, not the credit balance (U12). Before the first payment no class is covered yet, so no class count is shown anywhere (U-pay2).
  const started = plan.installmentsPaid > 0;
  const classesLeft = started ? `${left} ${left === 1 ? "class" : "classes"} left this cycle` : null;
  // The bills still to come on a fixed-length plan, every 28 days after the next one, so "every 28 days" has real dates.
  const billsAfterNext = plan.termMonths > 1 ? Math.max(0, plan.termMonths - plan.installmentsPaid - 1) : 0;
  const laterBills = paused || plan.installmentAmountCents === 0 ? [] : Array.from({ length: Math.min(billsAfterNext, 5) }, (_, i) => addBillingCycles(due, i + 1));
  // A full scholarship: there is no bill, so no amount, no "next bill" and no bill count anywhere on this summary.
  const covered = isCoveredPlan(plan.installmentAmountCents);
  const nextCycle = `Next 28 days start ${dateOnly(due)}`;

  if (variant === "band") {
    const amountCents = dueCents === undefined ? plan.installmentAmountCents : dueCents;
    const waiting = plan.installmentsPaid === 0;
    if (covered && !amountCents) {
      return (
        <HeroBand
          eyebrow={describePaymentPlan(plan.cadence, plan.term)}
          title={paused ? "Paused" : COVERED_BY_SCHOLARSHIP}
          meta={<Meta items={[paused && pausedText, classesLeft, !paused && daysToDue >= 0 && nextCycle]} />}
        >
          {children}
        </HeroBand>
      );
    }
    return (
      <HeroBand
        eyebrow={describePaymentPlan(plan.cadence, plan.term)}
        title={paused ? "Paused" : waiting ? (headline ?? "First payment") : overdue ? `Next bill was due ${dateOnly(due)}` : `Next bill ${dateOnly(due)}, ${when}`}
        figure={paused || amountCents === null ? undefined : usd(amountCents)}
        // Before the first payment nothing has started: no class count and no "0 of 6 bills paid" (U-pay2).
        meta={<Meta items={waiting ? [paused && pausedText] : [paused && pausedText, overdue && !paused && "Overdue", classesLeft, plan.termMonths > 1 ? `${plan.installmentsPaid} of ${plan.termMonths} bills paid` : `${plan.installmentsPaid} bills paid`]} />}
      >
        {children}
      </HeroBand>
    );
  }

  if (variant === "row") {
    return (
      <section aria-label="My plan" className="mx-auto mb-4 w-full max-w-wide">
      <Link
        href="/billing/plans"
        className="group flex w-full items-center justify-between gap-3 rounded-card bg-neu-base px-4 py-3 shadow-raised-low transition hover:shadow-raised-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="min-w-0">
          <span className="block text-small font-medium text-slate-100">{describePaymentPlan(plan.cadence, plan.term)}</span>
          <Meta
            className="mt-0.5 flex-wrap"
            items={[
              paused ? (
                <span className="text-yellow-300">Paused</span>
              ) : covered ? (
                COVERED_BY_SCHOLARSHIP
              ) : overdue ? (
                <span className="text-red-400">Bill was due {dateOnly(due)}</span>
              ) : (
                `Next bill ${usd(plan.installmentAmountCents)} ${dateOnly(due)}`
              ),
              classesLeft,
            ]}
          />
        </span>
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-slate-300" />
      </Link>
      </section>
    );
  }

  return (
    <section className="mb-4 rounded-card bg-neu-base p-5 shadow-raised-mid" aria-label="My plan">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-caption font-medium uppercase tracking-caps text-slate-500">{describePaymentPlan(plan.cadence, plan.term)}</p>
          {/* The one loud thing: what the next bill is, or that the plan is paused. */}
          {paused ? (
            <p className="mt-1 text-headline font-semibold text-slate-50">Paused</p>
          ) : covered ? (
            <p className="mt-1 text-headline font-semibold text-slate-50">{COVERED_BY_SCHOLARSHIP}</p>
          ) : (
            <p className={`mt-1 text-headline font-semibold tabular-nums ${overdue ? "text-red-300" : "text-slate-50"}`}>{usd(plan.installmentAmountCents)}</p>
          )}
          <p className={`mt-0.5 text-small ${overdue && !covered ? "font-medium text-red-300" : "text-slate-400"}`}>
            {paused ? pausedText : covered ? `${NOTHING_TO_PAY}. ${daysToDue >= 0 ? nextCycle : ""}`.trim() : overdue ? `Next bill was due ${dateOnly(due)}` : `Next bill ${dateOnly(due)}, ${when}`}
          </p>
        </div>
        {((overdue && !covered) || paused) && (
          <div className="shrink-0 pt-0.5">{overdue ? <StatusDot tone="danger">Overdue</StatusDot> : <StatusDot tone="warning">Paused</StatusDot>}</div>
        )}
      </div>
      {started && (
        <>
          <Facts columns={2} className="mt-4 border-t border-slate-50/8 pt-4">
            <Fact label="Left in these 28 days" value={classesLeft} tone={left > 0 ? "default" : "muted"} />
            {!covered && <Fact label="Bills paid" value={plan.termMonths > 1 ? `${plan.installmentsPaid} of ${plan.termMonths}` : `${plan.installmentsPaid}`} />}
          </Facts>
          {laterBills.length > 0 && (
            <p className="mt-3 text-small text-slate-400">
              After that: {laterBills.map((d) => dateOnly(d)).join(", ")}
              {billsAfterNext > laterBills.length ? `, and ${billsAfterNext - laterBills.length} more` : ""}.
            </p>
          )}
          <p className="mt-3 text-small text-slate-500">Classes left counts the weekly classes your plan still covers in this 28 days. The credit number at the top of the screen is what you can book with right now, extra classes included.</p>
        </>
      )}
    </section>
  );
}

"use client";

import { useState } from "react";
import type { PaymentPlanTerm } from "@prisma/client";
import { ArrowRight } from "@/components/ui/appIcons";
import { Tabs } from "@/components/ui/Tabs";
import { buttonVariants } from "@/components/ui/button";
import { checkoutTotals, PLAN_CHOICES } from "@/lib/planCheckout";
import { CLASS_MINUTES, DEFAULT_PRICING, MIN_FAMILY_MEMBERS, MAX_FAMILY_MEMBERS, OFFERED_PLAN_CADENCE, type PricingConfig } from "@/lib/classCreditPricing";
import { formatPolicyPrice as price } from "@/lib/publicPolicyRules";
import "./planComparison.css";

export interface TierGridSwitch {
  currentTerm: PaymentPlanTerm | null;
  pendingTerm: PaymentPlanTerm | null;
  onSwitch: (term: PaymentPlanTerm) => void;
}

type Audience = "solo" | "family";
const sizes = Array.from({ length: MAX_FAMILY_MEMBERS - MIN_FAMILY_MEMBERS + 1 }, (_, i) => i + MIN_FAMILY_MEMBERS);

export function PaymentPlanTierGrid({
  pricing = DEFAULT_PRICING, personalDiscountPercent = 0, scholarshipPercent = 0, switchTo, narrow = false, select,
}: {
  pricing?: PricingConfig;
  personalDiscountPercent?: number;
  scholarshipPercent?: number;
  switchTo?: TierGridSwitch;
  narrow?: boolean;
  select?: { term: PaymentPlanTerm; onSelect: (term: PaymentPlanTerm) => void; audience: Audience };
}) {
  const [audience, setAudience] = useState<Audience>("solo");
  const [count, setCount] = useState(MIN_FAMILY_MEMBERS);
  const group = !switchTo && (select?.audience ?? audience) === "family";
  const rates = PLAN_CHOICES.map(({ value, label }) => ({
    value, label,
    ...checkoutTotals({
      cadence: OFFERED_PLAN_CADENCE, term: value, pricing,
      audience: group ? "FAMILY" : "SOLO",
      memberRows: group ? Array.from({ length: count - 1 }, () => "") : [],
      personalDiscountPercent, scholarshipPercent,
    }),
  }));
  return (
    <div className="plan-comparison" data-narrow={narrow}>
      {!select && !switchTo && (
        <div className="plan-audience">
          <Tabs<Audience> label="Who is learning" items={[{ id: "solo", label: "Just me" }, { id: "family", label: "Group" }]}
            value={audience} onChange={setAudience} />
          {group && (
            <label className="plan-count">
              <span>Students</span>
              <select data-bare value={count} onChange={(e) => setCount(Number(e.currentTarget.value))}>
                {sizes.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      <p className="plan-includes" role="status">
        {group
          ? `One bill for ${count} students. Each gets ${rates[0].classesPerPayment} live classes every 28 days.`
          : `${rates[0].classesPerPayment} live classes every 28 days, ${CLASS_MINUTES} minutes each.`}
      </p>
      <ul className="plan-rates">
        {rates.map((item) => {
          const term = item.value;
          const current = switchTo?.currentTerm === term;
          const covered = item.firstPaymentCents === 0;
          const params = new URLSearchParams({ term, who: group ? "family" : "solo" });
          if (group) params.set("people", String(count));
          return (
            <li key={term} data-plan={term} data-current={current || select?.term === term}>
              <div className="plan-term">
                <h3>{item.label}</h3>
                <p>{item.payments * 4} weekly classes · {item.payments === 1 ? "one payment" : item.payments + " payments"}, {item.payments * 28} days</p>
              </div>
              <div className="plan-amount">
                <strong>{covered ? "Covered" : price(item.firstPaymentCents)}</strong>
                <p>{covered ? "By scholarship" : group ? price(item.perPaymentCents) + " each" : item.payments === 1 ? "For 28 days" : "Every 28 days"}</p>
              </div>
              <div className="plan-decision">
                {!switchTo && (
                  <p>{covered ? "Nothing to pay" : <>Total <strong>{price(item.allPeopleTermCents)}</strong></>}</p>
                )}
                {switchTo ? (
                  <button type="button" className={buttonVariants({ variant: "secondary", size: "sm" })}
                    disabled={current || switchTo.pendingTerm !== null} onClick={() => switchTo.onSwitch(term)}>
                    {current ? "Current plan" : switchTo.pendingTerm === term ? "Switching…" : "Switch to " + item.label}
                  </button>
                ) : select ? (
                  <button type="button" className={buttonVariants({ variant: select.term === term ? "primary" : "secondary", size: "sm" })}
                    aria-pressed={select.term === term} onClick={() => select.onSelect(term)}>
                    {select.term === term ? "Selected" : "Choose"}<span className="sr-only"> {item.label}</span>
                  </button>
                ) : (
                  <a className="plan-link" href={"/billing/plans?" + params.toString()} aria-label={"Choose " + item.label}>
                    Choose <ArrowRight aria-hidden size={16} />
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

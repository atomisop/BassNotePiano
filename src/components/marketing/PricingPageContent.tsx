"use client";

import { motion } from "framer-motion";
import { MarketingNav } from "@/components/marketing/MarketingNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { PaymentPlanTierGrid } from "@/components/marketing/PaymentPlanTierGrid";
import { SPRING } from "@/lib/motionTokens";
import { CLASS_MINUTES, DEFAULT_PRICING, type PricingConfig } from "@/lib/classCreditPricing";
import { DEFAULT_PUBLIC_POLICY, trialLengthAdjective, type PublicPolicy } from "@/lib/publicPolicyRules";

const container = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};

const item = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: SPRING.smooth },
};

export function PricingPageContent({ pricing, policy = DEFAULT_PUBLIC_POLICY }: { pricing?: PricingConfig; policy?: PublicPolicy }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <MarketingNav />

      {/* id + tabIndex: the skip link in (marketing)/layout.tsx targets
          #main-content, see terms/page.tsx for why this moved onto a real
          <main> instead of an empty placeholder div. */}
      <main id="main-content" tabIndex={-1} className="outline-none">
      <motion.section
        variants={container}
        initial="hidden"
        animate="visible"
        className="relative mx-auto max-w-3xl px-6 pb-8 pt-28 text-center"
      >
        <motion.h1
          variants={item}
          className="text-balance font-serif text-hero leading-[1.02] tracking-tight text-slate-50"
        >
          Live classes with your teacher, every week.
        </motion.h1>
        {/* One quiet line under the one headline, then straight to the plans: the cards are what this page is for. A second
            eyebrow and heading used to sit between them and said "live on Discord" again. */}
        <motion.p variants={item} className="mx-auto mt-3 max-w-xl text-pretty text-body text-slate-400">
          {CLASS_MINUTES} minutes a week, live on Discord, with the full curriculum included. Pick the plan that fits.
        </motion.p>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "0px 0px 20% 0px" }}
        transition={SPRING.smooth}
        id="plans"
        className="relative mx-auto max-w-5xl px-6 pb-32"
      >
        <h2 className="sr-only">Plans</h2>
        <PaymentPlanTierGrid pricing={pricing} />

        {/* The plan cards already show every price; the "Plan length" panel under them repeated the same plans and numbers with a large
            empty box (audit P5, 2026-11-28). The two facts it added are two short lines. */}
        <ul className="mx-auto mt-10 grid max-w-3xl gap-2 text-center text-small text-slate-400 sm:grid-cols-2">
          <li>One bill every 28 days pays for exactly 4 classes.</li>
          <li>Group plans: {Math.round((pricing ?? DEFAULT_PRICING).familyDiscountRate * 100)}% off each person.</li>
        </ul>
        {policy.trialEnabled && (
          <p className="mx-auto mt-4 max-w-3xl text-center text-small text-slate-400">
            Not ready to pick a plan? Every new account starts with a {trialLengthAdjective(policy.trialDays)} free trial of the first
            lessons, no payment needed.
          </p>
        )}
      </motion.section>
      </main>

      <SiteFooter />
    </div>
  );
}

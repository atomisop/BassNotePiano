import Link from "next/link";
import { MarketingNav } from "@/components/marketing/MarketingNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { PaymentPlanTierGrid } from "@/components/marketing/PaymentPlanTierGrid";
import { type PricingConfig } from "@/lib/classCreditPricing";
import { DEFAULT_PUBLIC_POLICY, trialLengthAdjective, type PublicPolicy } from "@/lib/publicPolicyRules";

export function PricingPageContent({ pricing, policy = DEFAULT_PUBLIC_POLICY }: { pricing?: PricingConfig; policy?: PublicPolicy }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <MarketingNav />
      <main id="main-content" tabIndex={-1} className="site-frame site-page price-page">
        <header className="site-intro">
          <h1>Weekly lessons</h1>
          <p>Meet your teacher on Discord. Every plan includes the scale lessons, worksheets and practice tools.</p>
        </header>
        <section id="plans" aria-labelledby="plans-heading">
          <h2 id="plans-heading" className="sr-only">Compare plans</h2>
          <PaymentPlanTierGrid pricing={pricing} />
        </section>
        <div className="plan-notes">
          <section>
            <h2>How payment works</h2>
            <p>Pick a weekly time and review the full cost before you start. You pay by Zelle every 28 days.</p>
            <Link className="site-link" href="/classes">Ask about a class</Link>
          </section>
          <section>
            <h2>{policy.trialEnabled ? "Try the first lessons" : "Play a sample lesson"}</h2>
            <p>{policy.trialEnabled
              ? `New accounts get a ${trialLengthAdjective(policy.trialDays)} free trial of the first lessons. No payment is required.`
              : "Learn the opening notes of a Tizita phrase on piano, guitar or bass."}</p>
            <Link className="site-link" href={policy.trialEnabled ? "/register" : "/#try-it"}>
              {policy.trialEnabled ? "Create an account" : "Play the phrase"}
            </Link>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

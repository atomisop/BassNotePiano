import type { Metadata } from "next";
import { pageMetadata } from "@/lib/site";
import { PricingPageContent } from "@/components/marketing/PricingPageContent";
import { getPricingForDisplay } from "@/lib/pricing";
import { getPublicPolicy } from "@/lib/publicPolicy";
import { calculatePaymentPlanRate, OFFERED_PLAN_CADENCE } from "@/lib/classCreditPricing";
import { formatPolicyPrice } from "@/lib/publicPolicyRules";

/** Every bill pays for exactly 4 classes (one a week for 28 days). */
const CLASSES_PER_BILL = 4;

// The per-class price in the description follows the owner's prices (Admin > Pricing), never a fixed number.
export async function generateMetadata(): Promise<Metadata> {
  const { config } = await getPricingForDisplay();
  const perClassCents = Math.round(calculatePaymentPlanRate(OFFERED_PLAN_CADENCE, "TERM_6", config).installmentAmountCents / CLASSES_PER_BILL);
  return pageMetadata({
    title: "Pricing",
    description: `Live classes with your teacher on Discord, 45 minutes a week. Plans from ${formatPolicyPrice(perClassCents)} a class on a 6 month plan.`,
    path: "/pricing",
  });
}

export default async function Page() {
  const [{ config, stale }, policy] = await Promise.all([getPricingForDisplay(), getPublicPolicy()]);
  return (
    <>
      {stale && (
        <p role="status" className="mx-auto max-w-2xl px-6 pt-24 text-center text-small text-yellow-300">
          We could not load our latest prices just now, so these may be out of date. You will always see the exact price before you pay.
        </p>
      )}
      <PricingPageContent pricing={config} policy={policy} />
    </>
  );
}

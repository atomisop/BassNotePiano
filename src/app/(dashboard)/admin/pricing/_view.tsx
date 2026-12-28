import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { getAllSettings } from "@/lib/siteSettings";
import { listAccountDiscounts } from "@/lib/accountDiscounts";
import { PricingManager, type PricingDiscountRow } from "@/components/admin/PricingManager";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getPricingConfig } from "@/lib/pricing";
import { calculatePaymentPlanRate, describePaymentPlan } from "@/lib/classCreditPricing";
import { clearAccountDiscountAction, savePricingAction, searchDiscountCandidatesAction, setAccountDiscountAction, type PricingFormValues } from "./actions";

export async function PricingView() {
  const session = await getServerAuthSession();
  if (!isOwnerEmail(session?.user.email)) {
    return (
      <div>
        <h1 data-page-title="" className="font-hero text-hero font-bold text-balance mt-1.5 text-slate-50">Pricing</h1>
        <p className="mt-3 text-small text-slate-400">Only the owner can change prices and discounts.</p>
      </div>
    );
  }

  const [settings, discounts, pricing, running] = await Promise.all([
    getAllSettings(),
    listAccountDiscounts(),
    getPricingConfig(),
    // Solo plans only: a group member's price is the group rate, set when the group started.
    prisma.paymentPlan.findMany({
      where: { status: "ACTIVE", familyGroupId: null },
      select: { id: true, cadence: true, term: true, installmentAmountCents: true, listAmountCents: true, user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  // A plan keeps the price it signed up at, so after a price change some people are still on the old one. Compared before any
  // personal discount or scholarship (listAmountCents), against today's price for the same length.
  const usd = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const olderPrice = running
    .map((p) => ({ p, theirs: p.listAmountCents ?? p.installmentAmountCents, today: calculatePaymentPlanRate(p.cadence, p.term, pricing).installmentAmountCents }))
    .filter((r) => r.theirs !== r.today && r.theirs > 0);
  const num = (key: string) => Number(settings.get(key));
  const initial: PricingFormValues = {
    "pricing.monthlyPlanDollars": num("pricing.monthlyPlanDollars"),
    "pricing.term3DiscountPercent": num("pricing.term3DiscountPercent"),
    "pricing.term6DiscountPercent": num("pricing.term6DiscountPercent"),
    "pricing.familyDiscountPercent": num("pricing.familyDiscountPercent"),
    "pricing.sharedClassDiscountPercent": num("pricing.sharedClassDiscountPercent"),
    "pricing.extraClassPriceDollars": num("pricing.extraClassPriceDollars"),
    "payments.fifthClassPriceDollars": num("payments.fifthClassPriceDollars"),
  };
  const rows: PricingDiscountRow[] = discounts.map((d) => ({
    userId: d.userId,
    name: d.name,
    email: d.email,
    percent: d.percent,
    note: d.note,
    updatedAt: d.updatedAt.toISOString(),
    plan: d.plan ? { monthlyCents: d.plan.monthlyCents, listCents: d.plan.listCents, cadence: d.plan.label.cadence, term: d.plan.label.term } : null,
  }));

  return (
    <div>
      <h1 className="sr-only">Pricing</h1>
      <div className="mt-6">
        <PricingManager
          initial={initial}
          discounts={rows}
          onSavePricing={savePricingAction}
          onSearch={searchDiscountCandidatesAction}
          onSetDiscount={setAccountDiscountAction}
          onClearDiscount={clearAccountDiscountAction}
        />
      </div>
      {olderPrice.length > 0 && (
        <section aria-labelledby="older-price" className="mt-8">
          <h2 id="older-price" className="text-title font-semibold text-slate-50">Still on an older price</h2>
          <p className="mt-1 text-small text-slate-400">A plan keeps the price it started at. These plans differ from today&apos;s price for their length (before any personal discount or scholarship).</p>
          <ul className="mt-3 space-y-2">
            {olderPrice.map(({ p, theirs, today }) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-neu-base px-4 py-3 text-small">
                <Link href={`/admin/users/${p.user.id}`} className="font-medium text-slate-50 underline underline-offset-2">{p.user.name ?? p.user.email}</Link>
                <span className="text-slate-400">{describePaymentPlan(p.cadence, p.term)}: <span className="tabular-nums text-slate-200">{usd(theirs)}</span> (today {usd(today)})</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

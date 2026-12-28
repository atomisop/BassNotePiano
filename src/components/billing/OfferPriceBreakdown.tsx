import type { OfferQuote } from "@/lib/planOfferRules";

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/**
 * How a plan link's price is reached, shown to the person who pays and to the owner building it: the regular price, every discount
 * by name with what it takes off, and what is left to pay every 28 days. No hooks, so a server page and the builder both draw it.
 */
export function OfferPriceBreakdown({ quote }: { quote: OfferQuote }) {
  const { regularCents, discounts } = quote.breakdown;
  if (discounts.length === 0) return null;
  const saved = regularCents - quote.perBillCents;
  return (
    <dl className="grid gap-1 text-small tabular-nums">
      <div className="flex items-baseline justify-between gap-3 text-slate-300">
        <dt>Regular price{quote.people > 1 ? ` for ${quote.people} people` : ""}</dt>
        <dd>{usd(regularCents)}</dd>
      </div>
      {discounts.map((d) => (
        <div key={d.label} className="flex items-baseline justify-between gap-3 text-emerald-400">
          <dt>{d.label}</dt>
          <dd>-{usd(d.cents)}</dd>
        </div>
      ))}
      <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-slate-50/10 pt-2 font-semibold text-slate-50">
        <dt>You pay every 28 days</dt>
        <dd>{usd(quote.perBillCents)}</dd>
      </div>
      {saved > 0 && <p className="text-slate-400">You save {usd(saved)} every 28 days.</p>}
    </dl>
  );
}

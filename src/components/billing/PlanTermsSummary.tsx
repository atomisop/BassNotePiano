/**
 * The few rules people most want before paying, in plain words, from the Terms (TermsContent.tsx "Payment plans" and
 * "Cancellations"). Keep it in step with those sections; the Terms stay the full text.
 */
export function PlanTermsSummary({ className = "" }: { className?: string }) {
  return (
    <ul className={`list-disc space-y-0.5 pl-5 text-small text-slate-400 ${className}`}>
      <li>Billed every 28 days. Each bill pays for 4 weekly classes.</li>
      <li>Cancel any time. You keep the 28 days you already paid for.</li>
      <li>Payments are not refunded. A class you cancel in time gives its credit back.</li>
    </ul>
  );
}

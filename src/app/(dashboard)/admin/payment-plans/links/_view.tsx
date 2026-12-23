import { PlanLinkBuilder } from "@/components/admin/PlanLinkBuilder";
import { PlanLinkList } from "@/components/admin/PlanLinkList";
import { listPlanOffers } from "@/lib/planOffers";

/** Billing > Plans > Plan links (owner only): build a plan for someone and send them one link to review, agree and pay. */
export async function PlanLinksView() {
  const rows = await listPlanOffers();
  return (
    <div className="grid gap-6">
      <h1 className="sr-only">Plan links</h1>
      <section aria-labelledby="new-plan-link" className="grid gap-2">
        <h2 id="new-plan-link" className="px-1 text-title font-semibold text-slate-50">
          Make a plan link
        </h2>
        <p className="px-1 text-small text-slate-400">Pick everything for them. They open the link, sign in or sign up with that email, agree to the terms and pay. No math on their side.</p>
        <PlanLinkBuilder />
      </section>
      <section aria-labelledby="sent-plan-links" className="grid gap-2">
        <h2 id="sent-plan-links" className="px-1 text-caption font-medium uppercase tracking-caps text-slate-500">
          Links made · {rows.length}
        </h2>
        <PlanLinkList rows={rows} />
      </section>
    </div>
  );
}

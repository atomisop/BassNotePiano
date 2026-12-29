import { AdminFilterTabs } from "@/components/admin/AdminFilterTabs";
import type { PaymentPlanStatus } from "@prisma/client";
import { getNumberSetting } from "@/lib/siteSettings";
import { getAdminPaymentPlans, getPlanCancellationFeedback } from "@/lib/paymentPlans";
import { PaymentPlanList } from "@/components/admin/PaymentPlanList";
import { PlanCancellationFeedbackList } from "@/components/admin/PlanCancellationFeedbackList";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { SectionPills } from "@/components/admin/SectionPills";
import { PricingView } from "../pricing/_view";
import { ScholarshipsView } from "../scholarships/_view";
import { PlanLinksView } from "./links/_view";
import { OwnerEnrollment } from "@/components/admin/OwnerEnrollment";
import { prisma } from "@/lib/prisma";
import { FigureLead } from "@/components/admin/AdminLead";
import { AlertCircle, Check, List, PlayCircle, X } from "@/components/ui/appIcons";
import { cancelPaymentPlanAction, recordPlanPaymentAction, resendBillAction } from "./actions";

// "Overdue" isn't a real PaymentPlanStatus, it's derived (ACTIVE && past its
// nextDueDate) in getAdminPaymentPlans, never stored. This filter just
// narrows the ACTIVE set down to the ones flagged isOverdue after the fact.
// The reasons students gave when they canceled are not a status (T-plans1): they sit under Canceled, below the canceled plans. An old
// ?status=FEEDBACK link opens Canceled.
type FilterValue = PaymentPlanStatus | "OVERDUE" | "ALL";

// Each status is an icon, the chosen one with its word (the same control as Payments), so all five fit across a phone.
const FILTERS: { label: string; value: FilterValue; icon: React.ReactNode }[] = [
  { label: "Active", value: "ACTIVE", icon: <PlayCircle /> },
  { label: "Overdue", value: "OVERDUE", icon: <AlertCircle /> },
  { label: "Completed", value: "COMPLETED", icon: <Check /> },
  { label: "Canceled", value: "CANCELED", icon: <X /> },
  { label: "All", value: "ALL", icon: <List /> },
];

const formatUsd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export const metadata = { title: "Admin: Payment plans" };

async function PlansView(props: { searchParams: Promise<{ status?: string }> }) {
  const searchParams = await props.searchParams;
  const requested = searchParams.status?.toUpperCase() === "FEEDBACK" ? "CANCELED" : searchParams.status?.toUpperCase();
  const activeFilter = FILTERS.find((f) => f.value === requested)?.value ?? "ACTIVE";
  const activeLabel = FILTERS.find((f) => f.value === activeFilter)!.label;

  const session = await getServerAuthSession();
  const isOwner = isOwnerEmail(session?.user?.email);
  const statusParam = activeFilter === "ALL" || activeFilter === "OVERDUE" ? undefined : activeFilter;
  const firstBillLapseDays = await getNumberSetting("payments.firstBillLapseDays");
  const [fetched, feedback] = await Promise.all([getAdminPaymentPlans(statusParam), activeFilter === "CANCELED" ? getPlanCancellationFeedback() : Promise.resolve(null)]);
  const plans = activeFilter === "OVERDUE" ? fetched.filter((plan) => plan.isOverdue) : fetched;
  // Plans that are running and have paid at least once: the same set the Overview counts as "every 28 days".
  const running = plans.filter((plan) => plan.status === "ACTIVE" && plan.installmentsPaid >= 1);
  const overdue = plans.filter((plan) => plan.isOverdue).length;

  return (
    <div>
      <h1 className="admin-page-title text-hero">Payment plans</h1>

      <div className="mt-3">
        <AdminFilterTabs
          label="Plan status"
          desktop="compact"
          items={FILTERS.map((filter) => ({
            label: filter.label,
            icon: filter.icon,
            href: filter.value === "ACTIVE" ? "/admin/payment-plans" : `/admin/payment-plans?status=${filter.value}`,
            active: activeFilter === filter.value,
          }))}
        />
      </div>
      {/* The screen's one fact on one line, figure first: how many plans, what they bring in every 28 days, and who is late. */}
      <FigureLead
        className="mt-4"
        figure={plans.length}
        tone={activeFilter === "OVERDUE" && plans.length > 0 ? "danger" : "default"}
        label={activeFilter === "ALL" ? `plan${plans.length === 1 ? "" : "s"}` : `${activeLabel.toLowerCase()} plan${plans.length === 1 ? "" : "s"}`}
        meta={
          running.length > 0 ? (
            <>
              {formatUsd(running.reduce((sum, plan) => sum + plan.installmentAmountCents, 0))} every 28 days
              {activeFilter !== "OVERDUE" && (overdue > 0 ? <span className="text-red-400"> · {overdue} overdue</span> : " · no one is late")}
            </>
          ) : undefined
        }
      />

      <div className="mt-4">
        <PaymentPlanList
          plans={plans}
          onCancel={cancelPaymentPlanAction}
          onRecordPayment={isOwner ? recordPlanPaymentAction : undefined}
          onResendBill={resendBillAction}
          firstPaymentHoldDays={firstBillLapseDays}
          emptyMessage={activeFilter === "ACTIVE" ? "No active plans." : `No ${activeLabel.toLowerCase()} plans.`}
        />
      </div>
      {feedback && feedback.length > 0 && (
        <section aria-labelledby="cancel-reasons" className="mt-8">
          <h2 id="cancel-reasons" className="px-1 text-caption font-medium uppercase tracking-caps text-slate-500">
            Why they canceled · {feedback.length}
          </h2>
          <PlanCancellationFeedbackList feedback={feedback} />
        </section>
      )}
    </div>
  );
}

type PlanParams = { status?: string; section?: string; student?: string; contact?: string; application?: string };

async function EnrollView({ student, contact, application }: PlanParams) {
  // Keep personal details out of the admin URL. A missing record must not silently enroll someone else.
  let person: { email: string | null; name: string | null } | null = null;
  if (typeof student === "string") {
    person = await prisma.user.findUnique({ where: { id: student }, select: { email: true, name: true } });
  } else if (typeof contact === "string") {
    person = await prisma.contact.findUnique({ where: { id: contact }, select: { email: true, name: true } });
  } else if (typeof application === "string") {
    const form = await prisma.classRegistration.findUnique({ where: { id: application }, select: { email: true, fullName: true } });
    if (form) person = { email: form.email, name: form.fullName };
  }
  return (
    <section className="mt-4 grid max-w-3xl gap-3">
      <div className="grid gap-1 px-1">
        <h1 className="text-title font-semibold text-slate-50">Enroll a student</h1>
        <p className="text-small text-slate-400">Use a new or existing account to start an individual plan without an approval link.</p>
      </div>
      <OwnerEnrollment key={person?.email} initialEmail={person?.email ?? ""} initialName={person?.name ?? ""} />
    </section>
  );
}

export default async function AdminPaymentPlansPage(props: { searchParams: Promise<PlanParams> }) {
  const sp = await props.searchParams;
  const session = await getServerAuthSession();
  const owner = session?.user.role === "ADMIN" && isOwnerEmail(session.user.email);
  const section = owner && sp.section && ["enroll", "prices", "scholarships", "links"].includes(sp.section) ? sp.section : null;
  return (
    <div>
      {owner && (
        <SectionPills
          base="/admin/payment-plans"
          label="Plan views"
          active={section}
          items={[{ label: "Running", value: null }, { label: "Enroll", value: "enroll" }, { label: "Prices", value: "prices" }, { label: "Plan links", value: "links" }, { label: "Scholarships", value: "scholarships" }]}
        />
      )}
      {section === "enroll" ? <EnrollView {...sp} /> : section === "prices" ? <PricingView /> : section === "scholarships" ? <ScholarshipsView /> : section === "links" ? <PlanLinksView /> : <PlansView searchParams={Promise.resolve(sp)} />}
    </div>
  );
}

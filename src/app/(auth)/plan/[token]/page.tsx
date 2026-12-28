import Link from "next/link";
import { getServerAuthSession } from "@/lib/auth";
import { getPlanOfferView, planOfferPath } from "@/lib/planOffers";
import { offerPeoplePriceLine } from "@/lib/planOfferRules";
import { zelleHandle } from "@/lib/zelleHandle";
import { Card } from "@/components/ui/Card";
import { buttonVariants } from "@/components/ui/button";
import { HistoryPayButton } from "@/app/(dashboard)/billing/history/HistoryPayButton";
import { WrongAccountActions } from "../../wrong-account/WrongAccountActions";
import { AcceptPlanForm } from "./AcceptPlanForm";
import { OfferPriceBreakdown } from "@/components/billing/OfferPriceBreakdown";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your plan", robots: { index: false, follow: false } };

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="mx-auto w-full max-w-md">
      <h1 className="text-title font-semibold text-slate-50">{title}</h1>
      <div className="mt-2 text-small text-slate-300">{children}</div>
      <a href="mailto:music@bassnotepiano.com?subject=My%20plan%20link" className={`${buttonVariants({ variant: "secondary" })} mt-4 w-full`}>
        Email the studio
      </a>
    </Card>
  );
}

/**
 * A plan the studio built for someone (Billing > Plans > Plan links). The person signs in or signs up with the email it was made
 * for, reads it, ticks the terms and accepts; the first payment's sheet opens right here. Only that account sees what is in it.
 */
export default async function PlanOfferPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const session = await getServerAuthSession();
  const view = await getPlanOfferView(token, session?.user?.id ?? null);
  const here = planOfferPath(token);

  if (!view || view.access.state === "gone") {
    return <Message title="This link does not work">It may have been mistyped, or the studio made a new one. Ask the studio to send it again.</Message>;
  }
  const { access } = view;
  if (access.state === "expired") return <Message title="This link has expired">Plan links work for 14 days. Ask the studio for a new one.</Message>;
  if (access.state === "canceled") return <Message title="This link was canceled">Ask the studio for a new one.</Message>;
  if (access.state === "accepted-by-other") return <Message title="This plan was already accepted">If that was not you, message the studio.</Message>;

  if (access.state === "signed-out") {
    const register = `/register?${new URLSearchParams({ email: view.prefillEmail, callbackUrl: here })}`;
    const login = `/login?${new URLSearchParams({ callbackUrl: here })}`;
    return (
      <Card className="mx-auto w-full max-w-md">
        <p className="text-caption font-medium uppercase tracking-caps text-slate-400">Bass Note Piano</p>
        <h1 className="mt-1 text-headline font-semibold text-slate-50">Your {view.planName} is ready</h1>
        <p className="mt-2 text-title font-semibold tabular-nums text-slate-50">
          {usd(view.quote.perBillCents)} <span className="text-small font-normal text-slate-400">every 28 days</span>
        </p>
        <p className="text-small text-slate-300">
          {view.quote.people > 1 ? `${view.quote.people} people, ` : ""}
          {view.quote.bills * 4} weekly classes{view.quote.people > 1 ? " each" : ""}, {view.quote.bills} {view.quote.bills === 1 ? "payment" : "payments"}.
        </p>
        <div className="mt-3 rounded-xl bg-slate-50/5 p-3 empty:hidden">
          <OfferPriceBreakdown quote={view.quote} />
        </div>
        <p className="mt-2 text-small text-slate-300">
          The studio set it up for <span className="font-medium text-slate-100">{view.emailHint}</span>.{" "}
          {view.hasAccount ? "Log in with that email to see it and accept." : "Create your account with that email to see it and accept. It takes a minute."}
        </p>
        <div className="mt-5 grid gap-2">
          {view.hasAccount ? (
            <>
              <Link href={login} className={buttonVariants({ size: "lg" })}>
                Log in
              </Link>
              <Link href={register} className={buttonVariants({ variant: "secondary" })}>
                I need to create an account
              </Link>
            </>
          ) : (
            <>
              <Link href={register} className={buttonVariants({ size: "lg" })}>
                Create my account
              </Link>
              <Link href={login} className={buttonVariants({ variant: "secondary" })}>
                I already have an account
              </Link>
            </>
          )}
        </div>
      </Card>
    );
  }

  if (access.state === "wrong-account") {
    return (
      <Card className="mx-auto w-full max-w-md">
        <h1 className="text-title font-semibold text-slate-50">This plan is for another email</h1>
        <p className="mt-2 text-small text-slate-300">
          It was made for <span className="font-medium text-slate-100">{view.emailHint}</span>. You are signed in as <span className="font-medium text-slate-100">{session?.user?.email}</span>.
        </p>
        <WrongAccountActions next={here} currentEmail={session?.user?.email ?? "this account"} />
      </Card>
    );
  }

  const { quote } = view;
  const summary = (
    <>
      <ul className="mt-4 grid gap-2">
        {view.people.map((p) => (
          <li key={p.name} className="rounded-xl bg-slate-50/5 p-3">
            <p className="text-body font-semibold text-slate-50">{p.name}</p>
            <p className="text-small text-slate-300">{p.time}</p>
            {p.firstClass && <p className="text-small text-slate-400">First class {p.firstClass}</p>}
          </li>
        ))}
      </ul>
      <div className="mt-4 grid gap-1 rounded-xl bg-slate-50/5 p-3">
        <p className="text-title font-semibold tabular-nums text-slate-50">
          {usd(quote.perBillCents)} <span className="text-small font-normal text-slate-400">every 28 days</span>
        </p>
        <p className="text-small text-slate-300">
          {quote.people > 1 ? `${offerPeoplePriceLine(quote)} ` : ""}
          Each 28 days is 4 classes, one a week{quote.people > 1 ? " for each person" : ""}. {quote.bills} {quote.bills === 1 ? "bill" : "bills"}, {usd(quote.totalCents)} in all.
        </p>
        <div className="mt-2 border-t border-slate-50/10 pt-3 empty:hidden">
          <OfferPriceBreakdown quote={quote} />
        </div>
      </div>
    </>
  );

  if (access.state === "accepted") {
    const p = view.payment;
    return (
      <Card className="mx-auto w-full max-w-md">
        <h1 className="text-headline font-semibold text-slate-50">{p && p.status !== "VERIFIED" ? "One step left: the first payment" : "You are all set"}</h1>
        {p && (p.status === "AWAITING_TRANSFER" || p.status === "REJECTED") ? (
          <>
            <p className="mt-2 text-small text-slate-300">Send {usd(p.amountCents)} by Zelle with the code shown on the payment sheet. Once it arrives, the classes are booked.</p>
            <div className="mt-4">
              <HistoryPayButton paymentId={p.id} rejected={p.status === "REJECTED"} amountCents={p.amountCents} title={p.title} eyebrow={view.termName} zelleHandle={zelleHandle()} autoOpen hero />
            </div>
          </>
        ) : p && p.status === "PENDING_REVIEW" ? (
          <p className="mt-2 text-small text-slate-300">We are confirming your payment. You will get a notice when it is in, and your classes are booked then.</p>
        ) : (
          <p className="mt-2 text-small text-slate-300">Your plan is running and the classes are booked.</p>
        )}
        {summary}
        <Link href="/dashboard" className={`${buttonVariants({ variant: "secondary" })} mt-4 w-full`}>
          Go to the app
        </Link>
      </Card>
    );
  }

  // Ready: the right account, the plan, the price, one box and one button.
  return (
    <Card className="mx-auto w-full max-w-md">
      <p className="text-caption font-medium uppercase tracking-caps text-slate-400">Your plan from Bass Note Piano</p>
      <h1 className="mt-1 text-headline font-semibold text-slate-50">{view.planName}</h1>
      {view.note && <p className="mt-2 whitespace-pre-line text-small text-slate-200">{view.note}</p>}
      {summary}
      <div className="mt-5">
        {view.blocked ? (
          <p role="alert" className="text-small text-red-400">
            {view.blocked}
          </p>
        ) : (
          <AcceptPlanForm token={token} perBillCents={quote.perBillCents} amountLabel={usd(quote.perBillCents)} waitingFor={view.waitingFor} />
        )}
      </div>
    </Card>
  );
}

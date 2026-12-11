import { AdminFilterTabs } from "@/components/admin/AdminFilterTabs";
import { countUpcomingClasses, getAdminPayments, locateAdminPayment } from "@/lib/payments";
import { adminPaymentsHref, readAdminPaymentsParams, type PaymentFilterValue } from "@/lib/adminPaymentLinks";
import { prisma } from "@/lib/prisma";
import { PaymentQueue } from "@/components/admin/PaymentQueue";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { MoneyCheckView } from "../money-check/_view";
import { searchUsersForCredits, getRecentCreditAdjustments } from "@/lib/creditAdjustments";
import { AdminCreditGrantPanel } from "@/components/admin/AdminCreditGrantPanel";
import { searchUsersForCreditsAction, adjustUserCreditsAction, getUserCreditHistoryAction } from "./credit-actions";
import { BulkConfirmButton } from "@/components/admin/BulkConfirmButton";
import Link from "next/link";
import { approvePaymentAction, attachReceiptToStudentAction, checkAllPaymentsAction, checkPaymentAction, deletePaymentAction, dismissReceiptAction, ignoreSenderAction, markBillPaidAction, matchReceiptAction, previewReceiptForStudentAction, suggestStudentsForReceiptAction, refundPaymentAction, rejectPaymentAction, undoRefundPaymentAction, cancelBillAction } from "./actions";
import { countUnmatchedReceipts, getPaymentPipelineHealth } from "@/lib/paymentPipelineStatus";
import { listUnmatchedReceipts } from "@/lib/paymentReceipts";
import { PaymentPipelineBanner } from "@/components/admin/PaymentPipelineBanner";
import { UnmatchedEmailList } from "@/components/admin/UnmatchedEmailList";
import { buttonVariants } from "@/components/ui/button";
import { FigureLead } from "@/components/admin/AdminLead";
import { Check, Clock, CreditCard, Eye, Hourglass, List, Mail, ShieldCheck, Ticket, Timer, Undo2, X } from "@/components/ui/appIcons";

// Each status is an icon (2026-11-10, the owner: icons, not page names); the chosen one also shows its word.
// The everyday four are the filter (T30: eight choices was too many); the rest are a quiet line of links under it ("secondary"), and a
// secondary status joins the filter only while it is the one shown.
const FILTERS: { label: string; value: PaymentFilterValue; icon: React.ReactNode; secondary?: boolean }[] = [
  { label: "Pending", value: "PENDING_REVIEW", icon: <Clock /> },
  { label: "Unchecked", value: "UNCHECKED", icon: <Eye /> },
  { label: "Verified", value: "VERIFIED", icon: <Check /> },
  { label: "Rejected", value: "REJECTED", icon: <X />, secondary: true },
  { label: "Refunded", value: "REFUNDED", icon: <Undo2 />, secondary: true },
  { label: "Awaiting", value: "AWAITING_TRANSFER", icon: <Hourglass />, secondary: true },
  { label: "Expired", value: "EXPIRED", icon: <Timer />, secondary: true },
  { label: "All", value: "ALL", icon: <List /> },
];

// One plain sentence per status, shown under the count so a new admin never has to guess what a pill means.
const STATUS_HELP: Record<PaymentFilterValue, string> = {
  PENDING_REVIEW: "The student says they paid and no bank email matched it yet. Approve it once you see the money, or reject it.",
  UNCHECKED: "Approved by the system from a bank email. Glance at them, then mark them checked.",
  VERIFIED: "Money received and approved.",
  REJECTED: "Payments that were turned down.",
  REFUNDED: "Money given back. Open one to undo the refund.",
  AWAITING_TRANSFER: "A bill is open but the student has not said they paid yet. Nothing for you to do.",
  EXPIRED: "Bills that were closed without being paid.",
  ALL: "Every payment, whatever its status.",
};

export const metadata = { title: "Admin: Payments" };

const formatUsd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

export default async function AdminPaymentsPage(
  props: { searchParams: Promise<{ status?: string; tab?: string; page?: string; user?: string; q?: string; id?: string }> }
) {
  const searchParams = await props.searchParams;
  if (searchParams.tab === "credits") return <CreditsTab />;
  if (searchParams.tab === "emails") return <EmailsTab />;
  if (searchParams.tab === "check") return <CheckTab />;
  // ?user= narrows the list to one person (every status), ?q= searches every page, ?id= opens the tab and page one payment is on.
  const view = readAdminPaymentsParams(searchParams);
  const filter = { userId: view.user ?? undefined, query: view.q ?? undefined };
  const located = view.id ? await locateAdminPayment(view.id, filter, view.statusGiven ? view.status : undefined) : null;
  const activeFilter: PaymentFilterValue = located && !view.statusGiven ? located.status : view.status;
  const [{ payments, total, page, pageCount }, health, unmatched, person] = await Promise.all([
    getAdminPayments(activeFilter === "ALL" ? undefined : activeFilter, located ? located.page : view.page, filter),
    getPaymentPipelineHealth(),
    countUnmatchedReceipts(),
    view.user ? prisma.user.findUnique({ where: { id: view.user }, select: { id: true, name: true, email: true } }) : null,
  ]);
  const session = await getServerAuthSession();
  const isOwner = isOwnerEmail(session?.user?.email);
  const activeLabel = FILTERS.find((f) => f.value === activeFilter)!.label;
  const upcoming = isOwner ? await countUpcomingClasses(payments.filter((p) => p.status === "VERIFIED").map((p) => p.user.id)) : {};
  const waitingView = activeFilter === "PENDING_REVIEW";
  const hrefFor = (status: PaymentFilterValue, toPage = 1) => adminPaymentsHref({ status, page: toPage, user: view.user, q: view.q });

  return (
    <div>
      <h1 className="sr-only">Payments</h1>
      <TopTabs active="payments" unmatched={unmatched} owner={isOwner} />
      <PaymentPipelineBanner health={health} />
      {(person || view.q) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {person && (
            <p className="inline-flex flex-wrap items-center gap-2 rounded-full bg-neu-base px-3 py-1 text-small text-slate-300 shadow-raised-low">
              Showing
              <Link href={`/admin/users/${person.id}`} className="font-medium text-slate-50 underline underline-offset-4">
                {person.name ?? person.email}
              </Link>
              <span aria-hidden>·</span>
              <Link href={adminPaymentsHref({ q: view.q })} className="tap inline-flex items-center font-medium text-signal-fg">
                Clear
              </Link>
            </p>
          )}
          {view.q && (
            <p className="inline-flex flex-wrap items-center gap-2 rounded-full bg-neu-base px-3 py-1 text-small text-slate-300 shadow-raised-low">
              Search: <span className="font-medium text-slate-50">&ldquo;{view.q}&rdquo;</span>
              <span aria-hidden>·</span>
              <Link href={adminPaymentsHref({ user: view.user })} className="tap inline-flex items-center font-medium text-signal-fg">
                Clear
              </Link>
            </p>
          )}
        </div>
      )}

      <div className="mt-3">
        <AdminFilterTabs
          label="Payment status"
          desktop="compact"
          items={FILTERS.filter((filter) => !filter.secondary || activeFilter === filter.value).map((filter) => ({
            label: filter.label,
            icon: filter.icon,
            href: hrefFor(filter.value),
            active: activeFilter === filter.value,
          }))}
        />
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-small text-slate-500">
          Also:
          {FILTERS.filter((filter) => filter.secondary && filter.value !== activeFilter).map((filter) => (
            <Link key={filter.value} href={hrefFor(filter.value)} className="tap inline-flex items-center underline underline-offset-4 hover:text-slate-200">
              {filter.label}
            </Link>
          ))}
        </p>
      </div>

      {/* The screen's one fact, figure first on one line (a band would push the payments down a phone): how many are waiting for the
          owner, or how many the chosen status holds. The export sits quietly at its right. */}
      <FigureLead
        className="mt-4"
        figure={total}
        label={waitingView ? (total === 0 ? "waiting, all clear" : "waiting for your approval") : `payment${total === 1 ? "" : "s"} · ${activeLabel.toLowerCase()}`}
        meta={
          [
            // Every waiting payment is on this page, so their sum is the whole amount waiting.
            waitingView && total > 0 && pageCount === 1 ? `${formatUsd(payments.reduce((sum, p) => sum + p.amountCents, 0))} in all` : null,
            pageCount > 1 ? `Page ${page} of ${pageCount}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || undefined
        }
      >
        {isOwner && (
          <a href="/api/admin/export?type=payments" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Export CSV
          </a>
        )}
      </FigureLead>

      {/* What the status means only while it holds something: an empty list explains nothing that is not there (T30). */}
      {total > 0 && <p className="mt-2 max-w-[70ch] px-1 text-small text-slate-500">{STATUS_HELP[activeFilter]}</p>}

      {activeFilter === "UNCHECKED" && total > 0 && (
        <div className="mt-4">
          <BulkConfirmButton
            label={`Mark all ${total} as checked`}
            question={`Mark all ${total} auto-approved payment${total === 1 ? "" : "s"} as checked? Do this after you have looked through them.`}
            confirmLabel="Yes, mark them all"
            onConfirm={checkAllPaymentsAction}
          />
        </div>
      )}

      <div className="mt-4">
        <PaymentQueue
          payments={payments}
          onApprove={approvePaymentAction}
          onReject={rejectPaymentAction}
          onCheck={checkPaymentAction}
          onDelete={isOwner ? deletePaymentAction : undefined}
          onRefund={isOwner ? refundPaymentAction : undefined}
          onUndoRefund={isOwner ? undoRefundPaymentAction : undefined}
          onCancelBill={isOwner ? cancelBillAction : undefined}
          onMarkPaid={isOwner ? markBillPaidAction : undefined}
          canFix={isOwner}
          upcomingClasses={upcoming}
          highlightId={located?.id ?? null}
          listView={{ status: activeFilter, user: view.user, morePages: pageCount > 1 }}
          emptyMessage={
            activeFilter === "PENDING_REVIEW" ? "Nothing pending review." : `No ${activeLabel.toLowerCase()} payments.`
          }
        />
      </div>

      {pageCount > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3 text-small">
          {page > 1 ? (
            <Link href={hrefFor(activeFilter, page - 1)} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-slate-500">
            Page {page} of {pageCount}
          </span>
          {page < pageCount ? (
            <Link href={hrefFor(activeFilter, page + 1)} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Older
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}

function TopTabs({ active, unmatched, owner }: { active: "payments" | "emails" | "credits" | "check"; unmatched: number; owner: boolean }) {
  return (
    <div className="md:mt-3">
      <AdminFilterTabs
        label="Payments section"
        iconOnly
        items={[
          { label: "To review", selectLabel: "Payments to review", icon: <CreditCard />, href: "/admin/payments", active: active === "payments" },
          { label: "Emails", selectLabel: "Unmatched emails", icon: <Mail />, badge: unmatched, href: "/admin/payments?tab=emails", active: active === "emails" },
          { label: "Credits", selectLabel: "Class credits", icon: <Ticket />, href: "/admin/payments?tab=credits", active: active === "credits" },
          // The owner's money check lives here too (2026-11-10): what does not add up, with a fix for each.
          ...(owner ? [{ label: "Check", icon: <ShieldCheck />, href: "/admin/payments?tab=check", active: active === "check" }] : []),
        ]}
      />
    </div>
  );
}

/** Bank emails that matched no payment: attach each to a payment for the same amount, or dismiss it. */
async function EmailsTab() {
  const [rows, health, session] = await Promise.all([listUnmatchedReceipts(), getPaymentPipelineHealth(), getServerAuthSession()]);
  const isOwner = isOwnerEmail(session?.user?.email);
  return (
    <div>
      <h1 className="sr-only">Payments</h1>
      <TopTabs active="emails" unmatched={rows.length} owner={isOwner} />
      <PaymentPipelineBanner health={health} />
      <FigureLead
        className="mt-5"
        figure={rows.length}
        tone={rows.length > 0 ? "warning" : "default"}
        label={rows.length === 0 ? "unmatched, all clear" : `bank email${rows.length === 1 ? "" : "s"} matched no one`}
      />
      <p className="mt-2 max-w-[70ch] px-1 text-small text-slate-500">These emails arrived but matched no student by name and amount, so no payment was approved from them. Attach one to an open payment for the same amount, find the student when their bill is not open yet, or dismiss it if it is not a studio payment.</p>
      <div className="mt-6">
        <UnmatchedEmailList
          rows={rows.map((r) => ({
            id: r.id,
            method: r.method,
            senderName: r.senderName,
            amountCents: r.amountCents,
            memo: r.memo,
            senderPhoneLast4: r.senderPhoneLast4,
            receivedAtMs: r.receivedAt.getTime(),
            candidates: r.candidates.map((c) => ({
              id: c.id,
              status: c.status,
              studentName: c.studentName,
              studentEmail: c.studentEmail,
              createdAtMs: c.createdAt.getTime(),
              phoneMatch: c.phoneMatch,
              score: c.score,
              reasons: c.reasons,
            })),
            confidence: r.confidence,
          }))}
          onMatch={matchReceiptAction}
          onDismiss={dismissReceiptAction}
          onIgnoreSender={isOwner ? ignoreSenderAction : undefined}
          onFindStudents={isOwner ? searchUsersForCreditsAction : undefined}
          onSuggestStudents={isOwner ? suggestStudentsForReceiptAction : undefined}
          onPreviewStudent={isOwner ? previewReceiptForStudentAction : undefined}
          onAttachToStudent={isOwner ? attachReceiptToStudentAction : undefined}
        />
      </div>
    </div>
  );
}

async function CreditsTab() {
  const [initialUsers, recentAdjustments] = await Promise.all([searchUsersForCredits(""), getRecentCreditAdjustments(25)]);

  return (
    <div>
      <h1 className="sr-only">Payments</h1>
      <TopTabs active="credits" unmatched={await countUnmatchedReceipts()} owner={isOwnerEmail((await getServerAuthSession())?.user?.email)} />

      <div className="mt-6">
        <AdminCreditGrantPanel
          initialUsers={initialUsers}
          recentAdjustments={recentAdjustments.map((a) => ({
            id: a.id,
            amount: a.amount,
            reasonNote: a.reasonNote,
            createdAtMs: a.createdAt.getTime(),
            userName: a.user.name,
            userEmail: a.user.email,
            adjustedByName: a.adjustedBy.name,
            adjustedByEmail: a.adjustedBy.email,
          }))}
          onSearch={searchUsersForCreditsAction}
          onAdjust={adjustUserCreditsAction}
          onGetHistory={getUserCreditHistoryAction}
        />
      </div>
    </div>
  );
}

/** The owner's money check, as a tab beside Zelle payments, Unmatched emails and Class credits. */
async function CheckTab() {
  const session = await getServerAuthSession();
  const owner = isOwnerEmail(session?.user?.email);
  return (
    <div>
      <h1 className="sr-only">Payments</h1>
      <TopTabs active="check" unmatched={await countUnmatchedReceipts()} owner={owner} />
      <div className="mt-6">
        <MoneyCheckView />
      </div>
    </div>
  );
}

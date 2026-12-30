import { notFound } from "next/navigation";
import { RememberPerson } from "@/components/admin/RecentPeople";
import Link from "next/link";
import { getCustomerProfile } from "@/lib/adminCustomer";
import { CustomerProfile } from "@/components/admin/CustomerProfile";
import { setCurriculumAccessAction, toggleScaleUnlockAction, clearAssistantHistoryAction, setUserRoleAction } from "../actions";
import { adjustUserCreditsAction } from "../../payments/credit-actions";
import { adminCancelBookingAction, adminMoveBookingAction, adminMoveBookingToTimeAction, adminBookClassAction, getOpenSlotsAction, markAttendanceAction, undoAttendanceAction, setClassInPersonAction } from "../../schedule/actions";
import { StudentScheduler } from "@/components/admin/StudentScheduler";
import { adminClearPhoneAction, adminForceSignOutAction, banUserAction, forgetPayerNameAction, liftPaymentLockAction, unbanUserAction } from "./actions";
import { BackLink, PageBack } from "@/components/ui/BackLink";
import { getNumberSetting } from "@/lib/siteSettings";
import { prisma } from "@/lib/prisma";
import { accountAuditWhere } from "@/lib/accountAudit";
import { Suspense, type ReactNode } from "react";
import { assignmentInbox } from "@/lib/assignmentCatalog";
import { StudentQuickActions } from "@/components/admin/StudentQuickActions";
import { Skeleton, SkeletonAvatar, SkeletonCard, SkeletonPill, SkeletonScreen } from "@/components/ui/Skeleton";
import { latestActivity } from "@/lib/lastActivity";
import { ActionMenu, ActionMenuGroup, ActionMenuLabel } from "@/components/ui/ActionMenu";
import { CalendarClock, ChevronRight, Coins, Wrench } from "@/components/ui/appIcons";
import { Fact, Facts, Meta } from "@/components/ui/CardKit";
import { auditLabel } from "@/lib/auditView";
import { AdminPausePlanButton } from "@/components/admin/AdminPausePlanButton";
import { AdminBillDateButton } from "@/components/admin/AdminBillDateButton";
import { AdminPlanProgressButton } from "@/components/admin/AdminPlanProgressButton";
import { AdminWeeklyTimeButton } from "@/components/admin/AdminWeeklyTimeButton";
import { AdminAccountTools } from "@/components/admin/AdminAccountTools";
import { AdminCreditExpiryButton } from "@/components/admin/AdminCreditExpiryButton";
import { AdminCancelAllButton } from "@/components/admin/AdminClassTools";
import { AdminGroupButton, AdminParentLinksButton } from "@/components/admin/AdminGroupTools";
import { AdminPlanSettingsButton, AdminRestartPlanButton } from "@/components/admin/AdminPlanSettingsButton";
import { etDayKey } from "@/lib/fingerPractice";
import { AdminPlanBuilderButton } from "@/components/admin/AdminPlanBuilderButton";
import { AdminPlanSetupButton } from "@/components/admin/AdminPlanSetupButton";
import { buttonVariants } from "@/components/ui/button";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { getServerAuthSession } from "@/lib/auth";
import { isIndefinitePause, isPausedNow } from "@/lib/planPause";
import { describePaymentPlan } from "@/lib/classCreditPricing";
import { creditSplitLabel, splitCredits } from "@/lib/creditSplit";
import { getNextApproval } from "@/lib/scaleApproval";
import { unlockWarning } from "@/lib/scaleUnlockWarning";
import { countUpcomingClasses, listUpcomingClasses, getPersonPayments } from "@/lib/payments";
import { PaymentQueue } from "@/components/admin/PaymentQueue";
import { approvePaymentAction, cancelBillAction, checkPaymentAction, markBillPaidAction, refundPaymentAction, rejectPaymentAction, undoRefundPaymentAction } from "../../payments/actions";
import { AdminCancelPlanButton, AdminRecordPaymentButton, AdminResendBillButton, AdminSettleLateButton } from "@/components/admin/AdminPlanMoneyTools";
import { RemindButton } from "@/components/admin/RemindButton";
import { OverdueBillLine } from "@/components/admin/OverdueBillLine";
import { getOverdueBill } from "@/lib/overdueBill";
import { overdueLabel } from "@/lib/overdueBillRules";

const when = (d: Date) => d.toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET";

export const metadata = { title: "Admin: Student" };

type FactTone = "default" | "muted" | "warning" | "danger";
const FACT_TONE: Record<FactTone, string> = { default: "text-slate-100", muted: "text-slate-400", warning: "text-slate-50", danger: "text-red-400" };

/**
 * A `Fact` (value over its label) with one more quiet line under the label that belongs to it. Badges and buttons under a fact are
 * part of its value, so they sit in a second dd (a bare element inside a dl group is invalid); the grid rows draw value, label, extra.
 */
function FactWithExtra({ label, value, tone, extra, className }: { label: string; value: ReactNode; tone: FactTone; extra: ReactNode; className?: string }) {
  return (
    <div className={`grid min-w-0 content-start ${className ?? ""}`}>
      <dt className="row-start-2 mt-0.5 text-caption text-slate-500">{label}</dt>
      <dd className={`row-start-1 truncate text-body font-medium tabular-nums ${FACT_TONE[tone]}`}>{value}</dd>
      <dd className="row-start-3 mt-1 min-w-0">{extra}</dd>
    </div>
  );
}

export default async function AdminCustomerPage(props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  // T12: the top of the page (name, the facts strip and the quick actions with the Plan menu) waits only for these small reads, all
  // at once; the sections below (classes, money, learning, support, change log) stream in under it from ProfileSections.
  const [account, viewer, plan, lastCanceled, discountRow, scholarship, openBill, paidGroups, scheduled, overdue, sharedClassPercent] = await Promise.all([
    prisma.user.findUnique({
      where: { id: params.userId },
      select: { name: true, email: true, role: true, classCredits: true, discordId: true, discordUsername: true, lastActivityDate: true, knownDevices: { select: { lastSeenAt: true }, orderBy: { lastSeenAt: "desc" }, take: 1 } },
    }),
    getServerAuthSession(),
    prisma.paymentPlan.findFirst({ where: { userId: params.userId, status: "ACTIVE" }, orderBy: { createdAt: "desc" }, select: { id: true, cadence: true, term: true, nextDueDate: true, familyGroupId: true, sharedClassListCents: true, pausedAt: true, pauseUntil: true, reservedScheduleId: true, installmentAmountCents: true, installmentsPaid: true, termMonths: true, startsAt: true } }),
    prisma.paymentPlan.findFirst({ where: { userId: params.userId, status: "CANCELED" }, orderBy: { canceledAt: "desc" }, select: { id: true, cadence: true, term: true } }),
    prisma.accountDiscount.findUnique({ where: { userId: params.userId }, select: { percent: true, note: true } }),
    prisma.scholarshipCode.aggregate({ where: { claimedById: params.userId, claimedAt: { not: null }, revokedAt: null }, _max: { percent: true } }),
    // The money jobs in the Plan menu and the Money section act here, so the person's page never sends anyone to Billing.
    prisma.zellePayment.findFirst({ where: { paymentPlan: { userId: params.userId, status: "ACTIVE" }, status: { in: ["AWAITING_TRANSFER", "PENDING_REVIEW"] } }, orderBy: { createdAt: "desc" }, select: { id: true, amountCents: true } }),
    prisma.familyPlanGroup.findMany({ where: { payerId: params.userId, plans: { some: { status: "ACTIVE" } } }, orderBy: { createdAt: "asc" }, select: { id: true, kind: true } }),
    // Booked classes only: the next one, how many are coming, and the credits they hold.
    prisma.classBooking.findMany({ where: { studentId: params.userId, status: "SCHEDULED" }, select: { scheduledAt: true, creditsSpent: true } }),
    getOverdueBill(params.userId),
    getNumberSetting("pricing.sharedClassDiscountPercent").catch(() => 0),
  ]);
  if (!account) notFound();
  const scholarshipPercent = scholarship._max.percent ?? 0;
  const now = Date.now();
  const upcoming = scheduled.filter((b) => b.scheduledAt.getTime() > now).sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
  const nextBooking = upcoming[0];
  const isOwner = isOwnerEmail(viewer?.user?.email);
  const planPaused = plan ? isPausedNow(plan, new Date()) : false;
  // One "Plan" menu replaces a row of seven buttons: the everyday jobs first, the owner's rare tools under "Advanced", and ending
  // the plan or canceling every class last, in red.
  // The buttons stay mounted inside the menu (it only hides), and each one's dialog opens in a portal, so tapping one never loses it.
  const upcomingCount = upcoming.length;
  // Every group or parent plan this person pays for, their own plan's group aside (a parent who pays but is not learning has no plan).
  const groupsTheyPay = paidGroups.filter((g) => g.id !== plan?.familyGroupId);
  const hasAdvanced = isOwner && (!!plan || !!lastCanceled || groupsTheyPay.length > 0);
  const firstName = (account.name ?? "student").split(" ")[0];
  const planLate = !!plan && (plan.nextDueDate.getTime() < now || !!openBill);
  const lastActivityAt = latestActivity(account.knownDevices[0]?.lastSeenAt, account.lastActivityDate);

  const planMenu =
    plan || isOwner || nextBooking ? (
      <ActionMenu key="plan-menu" label="Plan" openEvent="bnp-open-plan-menu" sheetOnPhone icon={<Wrench aria-hidden className="mr-1.5 h-4 w-4" />}>
        {/* The everyday way to put someone on a plan or move its start: weekly time, first class and scholarship in one step. */}
        {isOwner && account.role === "STUDENT" && (!plan || (!plan.familyGroupId && plan.installmentsPaid === 0)) && (
          <Link href={`/admin/payment-plans?section=enroll&student=${params.userId}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            {plan ? "Activate plan" : "Enroll student"}
          </Link>
        )}
        {isOwner && <AdminPlanSetupButton userId={params.userId} compact />}
        {/* Group and parent plans too: each person on one has their own plan, paused, moved and rebuilt on its own. */}
        {plan && <AdminPausePlanButton planId={plan.id} state={{ paused: planPaused, until: plan.pauseUntil && !isIndefinitePause(plan) ? plan.pauseUntil.toISOString() : null }} compact />}
        {plan && !planPaused && <AdminWeeklyTimeButton planId={plan.id} compact />}
        {plan && openBill && <AdminResendBillButton planId={plan.id} compact />}
        {hasAdvanced && <ActionMenuLabel>Advanced (owner)</ActionMenuLabel>}
        {/* Each person's bill has its own date, group and parent plans included, so the owner can move any running one. */}
        {/* One row per job (T15): the three date tools under "Change dates", the money recorders under "Record a payment". */}
        {isOwner && (
          <ActionMenuGroup label="Change dates" icon={<CalendarClock aria-hidden className="mr-1.5 h-3.5 w-3.5" />} question="Which date?">
            {plan && !planPaused && <AdminBillDateButton planId={plan.id} currentDay={etDayKey(plan.nextDueDate)} compact />}
            {plan && <AdminPlanProgressButton planId={plan.id} billsPaid={plan.installmentsPaid} termMonths={plan.termMonths} currentDay={etDayKey(plan.nextDueDate)} compact />}
            <AdminPlanBuilderButton userId={params.userId} />
          </ActionMenuGroup>
        )}
        {plan && isOwner && !planPaused && (
          <AdminPlanSettingsButton
            planId={plan.id}
            term={plan.term}
            priceCents={plan.installmentAmountCents}
            installmentsPaid={plan.installmentsPaid}
            hasDiscount={(discountRow?.percent ?? 0) > 0}
            userId={params.userId}
            discountPercent={discountRow?.percent ?? 0}
            discountNote={discountRow?.note ?? null}
            groupPlan={!!plan.familyGroupId}
            sharedClass={plan.sharedClassListCents !== null}
            sharedClassPercent={sharedClassPercent}
            compact
          />
        )}
        {plan && isOwner && (
          <ActionMenuGroup label="Record a payment" icon={<Coins aria-hidden className="mr-1.5 h-3.5 w-3.5" />} question="Which kind?">
            <AdminRecordPaymentButton planId={plan.id} amountCents={openBill?.amountCents ?? plan.installmentAmountCents} firstPayment={plan.installmentsPaid === 0} openBill={!!openBill} compact />
            {!planPaused && planLate && <AdminSettleLateButton planId={plan.id} compact />}
          </ActionMenuGroup>
        )}
        {plan?.familyGroupId && isOwner && <AdminGroupButton groupId={plan.familyGroupId} planId={plan.id} userId={params.userId} />}
        {isOwner &&
          groupsTheyPay.map((g) => (
            <AdminGroupButton key={g.id} groupId={g.id} planId={null} userId={params.userId} label={g.kind === "PARENT" ? "Parent plan they pay for" : "Group they pay for"} />
          ))}
        {!plan && isOwner && lastCanceled && <AdminRestartPlanButton planId={lastCanceled.id} label={describePaymentPlan(lastCanceled.cadence, lastCanceled.term)} compact />}
        {/* Destructive, so last and in red, under their own label (DESIGN.md, Hierarchy rule 6); each dialog still asks first. */}
        <ActionMenuLabel>Danger</ActionMenuLabel>
        {plan && isOwner && <AdminCancelPlanButton planId={plan.id} label={describePaymentPlan(plan.cadence, plan.term)} compact />}
        <AdminCancelAllButton userId={params.userId} firstName={firstName} upcoming={upcomingCount} />
      </ActionMenu>
    ) : null;
  // Value first, label under it (DESIGN.md, Hierarchy rule 3); a problem carries colour (a late bill red, no Discord yellow), an empty one is muted.
  // `extra` is a quiet line under a fact that belongs to it: the plan's scholarship, discount and later start, Discord's Remind.
  const billLate = !!plan && plan.nextDueDate.getTime() < now;
  const discountPercent = discountRow?.percent ?? 0;
  const startsLater = !!plan?.startsAt && plan.startsAt.getTime() > Date.now();
  const planExtras = plan
    ? [
        scholarshipPercent > 0 && plan.term === "TERM_6" ? `Scholarship ${scholarshipPercent}%` : null,
        discountPercent > 0 ? `Discount ${discountPercent}%` : null,
        // Not started yet is news, so it keeps the accent.
        startsLater && plan.startsAt ? <span className="text-slate-200">Starts {when(plan.startsAt).replace(/, \d+:\d+ [AP]M$/, "")}</span> : null,
      ]
    : [];
  // An empty fact is a quiet line, never a big "None" (student page audit, T-pp1).
  const quiet = (text: string) => <span className="text-small font-normal">{text}</span>;
  // Free is what the booking rules use; credits that booked classes already hold are shown beside it, as on the top bar (T3).
  const heldStored = scheduled.reduce((sum, b) => sum + b.creditsSpent, 0);
  const credits = splitCredits(account.classCredits, heldStored);
  // Only what no section card below already shows: Streak lives in Daily practice, the full credit form in Class credits.
  const facts: { label: string; value: ReactNode; tone: FactTone; wide?: boolean; extra?: ReactNode }[] = [
    {
      label: "Plan",
      value: plan ? describePaymentPlan(plan.cadence, plan.term) : quiet("No plan"),
      tone: plan ? "default" : "muted",
      wide: true,
      extra: planExtras.some(Boolean) ? <Meta items={planExtras} /> : undefined,
    },
    // An overdue bill reads one way across the admin (T7): "Overdue since <date> · $X", in red, with Remind and Mark paid under it.
    overdue
      ? {
          label: "Bill",
          value: overdueLabel(overdue),
          tone: "danger",
          wide: true,
          extra: <OverdueBillLine bill={overdue} userId={params.userId} name={firstName} canMarkPaid={isOwner} showLabel={false} />,
        }
      : {
          label: billLate ? "Bill was due" : "Next bill",
          value: plan && planPaused && isIndefinitePause(plan) ? "Paused" : plan ? when(plan.nextDueDate).replace(/, \d+:\d+ [AP]M$/, "") : "None",
          tone: billLate ? "danger" : plan ? "default" : "muted",
        },
    {
      label: "Credits",
      value: credits.free === 0 && credits.booked === 0 ? quiet("None") : creditSplitLabel(account.classCredits, heldStored),
      tone: credits.free > 0 ? "default" : "muted",
    },
    { label: "Next class", value: nextBooking ? when(nextBooking.scheduledAt) : quiet("Nothing booked"), tone: nextBooking ? "default" : "muted" },
    {
      label: "Discord",
      value: account.discordId ? (account.discordUsername ?? "Linked") : "Not linked",
      tone: account.discordId ? "default" : "warning",
      // The fixed "connect Discord to join your class" reminder, right where the gap shows (it needs a running plan).
      extra: !account.discordId && plan ? <RemindButton kind="discord" userId={params.userId} name={firstName} /> : undefined,
    },
    { label: "Last active", value: lastActivityAt ? when(lastActivityAt) : quiet("Not seen yet"), tone: lastActivityAt ? "default" : "muted" },
  ];

  return (
    <div>
      {/* Only the admin menu pins; a student's name and Back scroll with their page. */}
      <div>
        <PageBack href="/admin/users" />
        {account.role !== "ADMIN" && <RememberPerson id={params.userId} name={account.name ?? account.email} />}
        {/* The name is an ordinary heading in the page: the phone's top card holds the admin menu, so a title there is jammed under the logo. */}
        <h1 className="mt-3 px-1 text-headline font-semibold text-balance text-slate-50">{account.name ?? account.email}</h1>
      </div>

      <Facts className="mt-4 rounded-card bg-neu-base p-4 shadow-raised-low md:p-5">
        {facts.map((f) =>
          f.extra ? (
            <FactWithExtra key={f.label} label={f.label} value={f.value} tone={f.tone} extra={f.extra} className={f.wide ? "col-span-2" : undefined} />
          ) : (
            <Fact key={f.label} label={f.label} value={f.value} tone={f.tone} className={f.wide ? "col-span-2" : undefined} />
          ),
        )}
      </Facts>

      <div className="mt-6 space-y-5">
        <StudentQuickActions
          userId={params.userId}
          name={account.name ?? account.email}
          firstName={firstName}
          planMenu={planMenu}
          assignmentHref={account.role === "STUDENT" ? assignmentInbox + "&new=1&from=profile&student=" + encodeURIComponent(params.userId) : undefined}
        />
        <Suspense fallback={<ProfileSectionsSkeleton />}>
          <ProfileSections userId={params.userId} isOwner={isOwner} />
        </Suspense>
      </div>
    </div>
  );
}

/** The sections under the top: the slower reads (the whole profile, payments, the change log), streamed in after it (T12). */
async function ProfileSections({ userId, isOwner }: { userId: string; isOwner: boolean }) {
  const [profile, changes, personPayments, nextApproval, trial] = await Promise.all([
    getCustomerProfile(userId),
    // Their plans', payments' and classes' changes too: those are logged against the plan, payment or class, not the person.
    accountAuditWhere(userId).then((where) => prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 8 })),
    getPersonPayments(userId),
    getNextApproval(userId),
    prisma.user.findUnique({ where: { id: userId }, select: { trialEndsAt: true } }),
  ]);
  if (!profile) notFound();
  // Which drip rule a hand Unlock would skip, per locked scale, said under its button (T17).
  const unlockWarnings: Record<string, string> = {};
  for (const scale of profile.roadmap) {
    if (scale.status !== "LOCKED") continue;
    const line = unlockWarning(scale.scaleGroup.slug, nextApproval, Date.now());
    if (line) unlockWarnings[scale.scaleGroup.slug] = line;
  }
  const upcomingByUser = isOwner ? await countUpcomingClasses([userId, ...personPayments.map((p) => p.user.id)]) : {};
  const upcomingByUserDates = isOwner ? await listUpcomingClasses([userId, ...personPayments.map((p) => p.user.id)]) : {};
  return (
      <div>
        <CustomerProfile
          profile={profile}
          creditTools={isOwner ? <AdminCreditExpiryButton key="credit-tools" userId={userId} /> : null}
          canEditPayments={isOwner}
          paymentsPanel={
            <PaymentQueue
              key="payments"
              personView
              personId={userId}
              payments={personPayments}
              onApprove={approvePaymentAction}
              onReject={rejectPaymentAction}
              onCheck={checkPaymentAction}
              onRefund={isOwner ? refundPaymentAction : undefined}
              onUndoRefund={isOwner ? undoRefundPaymentAction : undefined}
              onCancelBill={isOwner ? cancelBillAction : undefined}
              onMarkPaid={isOwner ? markBillPaidAction : undefined}
              canFix={isOwner}
              upcomingClasses={upcomingByUser}
              upcomingClassDates={upcomingByUserDates}
              emptyMessage="No payments yet."
            />
          }
          accountTools={
            isOwner ? (
              [<AdminAccountTools key="account-tools" userId={userId} name={profile.user.name ?? ""} email={profile.user.email} phone={profile.user.phone ?? ""} trialEndsAt={trial?.trialEndsAt && trial.trialEndsAt > new Date() ? trial.trialEndsAt.toISOString() : null} />, <AdminParentLinksButton key="parent-links" userId={userId} />]
            ) : null
          }
          scheduler={
            <StudentScheduler
              key="scheduler"
              studentId={userId}
              studentName={profile.user.name ?? profile.user.email}
              bookings={profile.bookings.map((b) => ({ id: b.id, label: b.schedule.label, scheduledAt: b.scheduledAt.toISOString(), creditsSpent: b.creditsSpent, status: b.status, attendance: b.attendance, inPerson: b.inPerson }))}
              loadOpenSlots={getOpenSlotsAction}
              onMove={adminMoveBookingAction}
              onMoveToTime={adminMoveBookingToTimeAction}
              onCancel={adminCancelBookingAction}
              onBook={adminBookClassAction}
              onMark={markAttendanceAction}
              onUndo={undoAttendanceAction}
              onSetInPerson={setClassInPersonAction}
            />
          }
          changeLog={
            changes.length > 0 ? (
              <section key="change-log" className="glass-surface p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-caption font-medium uppercase tracking-caps text-slate-500">Changes made on this account</h2>
                  <Link href={`/admin/security?section=activity&user=${userId}&days=all`} className="tap inline-flex shrink-0 items-center gap-1 rounded-sm text-small font-medium text-slate-400 hover:text-slate-200">
                    See all
                    <ChevronRight aria-hidden className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <ul className="mt-3 divide-y divide-slate-50/6">
                  {changes.map((c) => (
                    <li key={c.id} className="py-2.5">
                      <p className="text-small font-medium text-slate-100">{auditLabel(c.action)}</p>
                      <Meta className="mt-0.5" items={[c.detail, c.actorEmail ?? "System", when(c.createdAt)]} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null
          }
          onSetCurriculumAccess={setCurriculumAccessAction}
          onToggleScale={toggleScaleUnlockAction}
          unlockWarnings={unlockWarnings}
          onClearAssistantHistory={clearAssistantHistoryAction}
          onSetRole={setUserRoleAction}
          onAdjustCredits={adjustUserCreditsAction}
          onForceSignOut={adminForceSignOutAction}
          onForgetPayerName={forgetPayerNameAction}
          onClearPhone={adminClearPhoneAction}
          onBan={banUserAction}
          onUnban={unbanUserAction}
          onLiftPaymentLock={liftPaymentLockAction}
        />
      </div>
  );
}

/** Stands in for the sections while they load: the index row and a few rows, as in loading.tsx. */
function ProfileSectionsSkeleton() {
  return (
    <SkeletonScreen label="Loading the rest of this account">
      <div className="flex w-fit max-w-full gap-1 rounded-full bg-neu-base p-1 shadow-pressed-low">
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonPill key={i} className="h-8 w-16 sm:w-20" />
        ))}
      </div>
      <div className="mt-5 space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} className="flex items-center gap-3 p-3">
            <SkeletonAvatar size={32} />
            <div className="min-w-0 flex-1">
              <Skeleton delay={i * 0.08} className="h-4 w-40 rounded-full" />
              <Skeleton delay={i * 0.08} className="mt-1.5 h-3 w-24 rounded-full" />
            </div>
          </SkeletonCard>
        ))}
      </div>
    </SkeletonScreen>
  );
}

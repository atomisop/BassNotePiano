"use client";

import { PersonLink } from "@/components/admin/PersonSheet";
import { NotifyToggle, useNotifyStudent } from "@/components/admin/NotifyToggle";
import Link from "next/link";
import { AdminListSearch, matchesQuery } from "@/components/admin/AdminListSearch";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminPaymentPlan } from "@/lib/paymentPlans";
import { describePaymentPlan } from "@/lib/classCreditPricing";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { buttonVariants } from "@/components/ui/button";
import { isIndefinitePause, isPausedNow } from "@/lib/planPause";
import { AdminEmptyState as EmptyState } from "@/components/admin/AdminEmptyState";
import { ChevronDown, CreditCard } from "@/components/ui/appIcons";
import { StatusDot } from "@/components/ui/StatusDot";
import { cn } from "@/lib/utils";
import { CardFoot, Callout, Meta } from "@/components/ui/CardKit";
import { toast } from "@/components/ui/Toaster";
import { ActionMenu, ActionMenuLabel } from "@/components/ui/ActionMenu";
import { RemindButton } from "@/components/admin/RemindButton";
import { PlanFixPanel } from "@/components/admin/PlanFixPanel";
import { newIdempotencyKey } from "@/lib/idempotencyClient";
import type { PlanFix } from "@/lib/planFixes";

export interface PaymentPlanListProps {
  plans: AdminPaymentPlan[];
  onCancel: (planId: string, note: string, notify?: boolean) => Promise<void>;
  /** Owner only: records money that was received but is not showing in revenue. */
  onRecordPayment?: (planId: string, notify?: boolean, key?: string) => Promise<{ ok: boolean; error: string | null; fix?: PlanFix | null }>;
  /** Sends the open bill to the student again. */
  onResendBill?: (planId: string) => Promise<{ ok: boolean; message: string }>;
  /** Days a plan's weekly time stays held while its first payment is missing (Settings > Payments). */
  firstPaymentHoldDays?: number;
  emptyMessage?: string;
}

const STUDIO_TIME_ZONE = "America/New_York";

/** "Nov 23", with the year only when it is not this year: a date speaks for itself, so it needs no "Date:" label. */
function shortDate(value: Date | string): string {
  const d = new Date(value);
  // Always the studio's Eastern day, the same day the person's own page shows, whatever zone the browser (or the server) is in.
  const year = (x: Date) => x.toLocaleDateString("en-US", { year: "numeric", timeZone: STUDIO_TIME_ZONE });
  const sameYear = year(d) === year(new Date());
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: STUDIO_TIME_ZONE, ...(sameYear ? {} : { year: "numeric" }) });
}

function formatUsd(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Active",
  COMPLETED: "Completed",
  CANCELED: "Canceled",
};

const STATUS_TONE: Record<string, "success" | "neutral"> = {
  ACTIVE: "success",
  COMPLETED: "neutral",
  CANCELED: "neutral",
};

/**
 * A plan is "Active" the moment it is set up (its weekly time is held), but nothing has been paid until the first
 * installment is approved. Say that plainly instead of showing a green Active dot on an unpaid plan.
 */
function planBadge(plan: AdminPaymentPlan): { label: string; tone: "success" | "neutral" | "warning" } {
  if (plan.status === "ACTIVE" && plan.installmentsPaid === 0) {
    const first = plan.installmentPayments.find((p) => p.status === "PENDING_REVIEW" || p.status === "AWAITING_TRANSFER" || p.status === "REJECTED");
    return { label: first?.status === "PENDING_REVIEW" ? "First payment to review" : "Waiting for first payment", tone: "warning" };
  }
  return { label: STATUS_LABEL[plan.status], tone: STATUS_TONE[plan.status] ?? "neutral" };
}

function receivedCents(plan: AdminPaymentPlan): number {
  return plan.installmentPayments.filter((p) => p.status === "VERIFIED").reduce((sum, p) => sum + p.amountCents, 0);
}

/** Active, but fewer verified payments than the installments it says were paid (or none at all). */
function needsPaymentRecord(plan: AdminPaymentPlan): boolean {
  const verified = plan.installmentPayments.filter((p) => p.status === "VERIFIED").length;
  return verified === 0 || verified < plan.installmentsPaid;
}

/** The bill open on this plan now (sent in or not): money that arrived another way can be recorded against it. */
/** The next bill falls within three days (and the plan is running and not yet late). */
function dueSoon(plan: AdminPaymentPlan): boolean {
  if (plan.status !== "ACTIVE" || plan.isOverdue) return false;
  const days = (new Date(plan.nextDueDate).getTime() - Date.now()) / 86_400_000;
  return days >= 0 && days <= 3;
}

function openBill(plan: AdminPaymentPlan) {
  return plan.installmentPayments.find((p) => p.status === "AWAITING_TRANSFER" || p.status === "PENDING_REVIEW") ?? null;
}

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Same small "HH:mm" -> "H:MM AM/PM" formatter AdminScheduleManager.tsx already has, duplicated on purpose rather than shared, same convention this codebase already uses for small per-boundary formatting helpers. */
function formatTimeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

/**
 * Admin-only visibility + the one manual action this app offers for a plan:
 * canceling it. Approving/rejecting an individual installment's actual
 * payment happens entirely through the existing /admin/payments queue,
 * unchanged, this list is read-mostly by design.
 */
export function PaymentPlanList({ plans, onCancel, onRecordPayment, onResendBill, firstPaymentHoldDays, emptyMessage = "No plans to show." }: PaymentPlanListProps) {
  const [query, setQuery] = useState("");
  const [notify, setNotify] = useNotifyStudent("student-changes");
  const shown = plans.filter((item) => matchesQuery(item, query));
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordFix, setRecordFix] = useState<{ planId: string; fix: PlanFix } | null>(null);
  const [recordKey, setRecordKey] = useState(() => newIdempotencyKey());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [limit, setLimit] = useState(20);
  const [billNote, setBillNote] = useState<{ id: string; text: string; ok: boolean } | null>(null);

  async function handleRecord(id: string) {
    if (!onRecordPayment) return;
    setBusyId(id);
    setRecordError(null);
    setRecordFix(null);
    try {
      const h = await toast.held("Recording the payment", () => onRecordPayment(id, notify, recordKey), { mail: notify });
      if (h.undone) return;
      const result = h.value;
      if (!result.ok) {
        setRecordError(result.error);
        if (result.fix) setRecordFix({ planId: id, fix: result.fix });
        return;
      }
      setRecordingId(null);
      setRecordKey(newIdempotencyKey());
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleResend(id: string) {
    if (!onResendBill) return;
    setBusyId(id);
    try {
      const h = await toast.held("Resending the bill", () => onResendBill(id), { mail: true });
      if (h.undone) return;
      const result = h.value;
      setBillNote({ id, text: result.message, ok: result.ok });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(id: string) {
    if (!note.trim()) return;
    setBusyId(id);
    try {
      const h = await toast.held("Canceling the plan", () => onCancel(id, note.trim(), notify), { mail: notify });
      if (h.undone) return;
      router.refresh();
      setCancelingId(null);
      setNote("");
    } finally {
      setBusyId(null);
    }
  }

  if (plans.length === 0) {
    return <EmptyState icon={<CreditCard />} title={emptyMessage.replace(/\.$/, "")} description="Plans appear here as students start them." />;
  }

  return (
    <div className="space-y-3">
      <AdminListSearch value={query} onChange={setQuery} placeholder="Search student, plan, status" shown={shown.length} total={plans.length} />
      <NotifyToggle on={notify} onChange={setNotify} label="Notify the student" />
      {shown.length === 0 && <p className="text-small text-slate-400">Nothing matches that search.</p>}
      {recordError && <p className="text-small text-red-400">{recordError}</p>}
      {shown.length > 0 && (
      <ul className="flex flex-col gap-2">
      {shown.slice(0, limit).map((plan) => {
        const name = plan.user.name ?? plan.user.email;
        const paused = plan.status === "ACTIVE" && isPausedNow(plan, new Date());
        const badge = planBadge(plan);
        // Status only when it is news: a healthy Active plan on the Active list needs no badge (DESIGN.md, Hierarchy rule 5).
        const status = plan.isOverdue ? (
          <StatusDot tone="danger">Overdue</StatusDot>
        ) : paused ? (
          <StatusDot tone="neutral">{isIndefinitePause(plan) ? "Paused" : `Paused to ${shortDate(plan.pauseUntil ?? plan.nextDueDate)}`}</StatusDot>
        ) : plan.status !== "ACTIVE" || badge.tone === "warning" ? (
          <StatusDot tone={badge.tone}>{badge.label}</StatusDot>
        ) : null;
        const slot = plan.reservedSchedule ? `${DAY_LABELS[plan.reservedSchedule.dayOfWeek]} ${formatTimeLabel(plan.reservedSchedule.startTime)}` : null;
        // Only a full scholarship makes a bill $0; a later first class is set by "Set up plan".
        const free = plan.installmentAmountCents === 0;
        const startsLater = plan.startsAt && new Date(plan.startsAt).getTime() > Date.now() ? new Date(plan.startsAt) : null;
        const bill = openBill(plan);
        const noRecord = needsPaymentRecord(plan);
        // Money that arrived another way can be recorded whenever a bill is open, not only when the plan shows nothing paid.
        const canRecord = !!onRecordPayment && plan.status === "ACTIVE" && (noRecord || !!bill);
        const open = expandedId === plan.id || recordingId === plan.id || cancelingId === plan.id;
        const panelId = `plan-${plan.id}`;
        const late = plan.isOverdue;
        const nextBill = paused && isIndefinitePause(plan) ? "On resume" : shortDate(plan.nextDueDate);
        // Everything but the first everyday action lives in More, Cancel plan last and in red (DESIGN.md Hierarchy rule 6, audit A4).
        const schedule = (
          <Link key="schedule" href={`/admin/users/${plan.user.id}#scheduler`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Schedule
          </Link>
        );
        const record =
          canRecord && !noRecord && recordingId !== plan.id ? (
            <button
              key="record"
              type="button"
              onClick={() => {
                setRecordError(null);
                setRecordFix(null);
                setRecordingId(plan.id);
              }}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Record payment
            </button>
          ) : null;
        const resend = onResendBill ? (
          <button
            key="resend"
            type="button"
            onClick={() => handleResend(plan.id)}
            disabled={busyId === plan.id}
            className={buttonVariants({ variant: late ? "ghost" : "secondary", size: "sm" })}
          >
            {busyId === plan.id && <MorphingSquare size={14} className="mr-1.5 shrink-0" />}
            {busyId === plan.id ? "Sending…" : "Resend bill"}
          </button>
        ) : null;
        // The fixed "your payment is overdue" notice, once a day at most, right from the row.
        const remind = late ? <RemindButton key="remind" kind="overdue" userId={plan.user.id} name={name.split(" ")[0]} /> : null;
        const lead = remind ?? resend;
        const rest = [schedule, record, remind ? resend : null].filter(Boolean);
        const cancel =
          plan.status === "ACTIVE" ? (
            <button key="cancel" type="button" onClick={() => setCancelingId(plan.id)} className={buttonVariants({ variant: "ghost", size: "sm", className: "text-red-300 hover:text-red-200" })}>
              Cancel plan
            </button>
          ) : null;
        return (
        <li key={plan.id} className={cn("overflow-hidden rounded-xl bg-neu-base", late && "bg-[linear-gradient(rgb(var(--c-rd-500)/0.08),rgb(var(--c-rd-500)/0.08))]")}>
          {/* The row: who, what and when at a glance; the rest one tap away. */}
          <div className="flex min-h-16 items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <PersonLink id={plan.user.id} className="tap inline-flex min-w-0 items-center truncate rounded-sm text-body font-semibold text-slate-50 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {name}
                </PersonLink>
                {status}
              </div>
              <p className="mt-0.5 truncate text-small text-slate-500">
                {[
                  describePaymentPlan(plan.cadence, plan.term).replace(/ plan,.*$/, ""),
                  slot,
                  plan.termMonths > 1 ? `${plan.installmentsPaid} of ${plan.termMonths} paid` : `${plan.installmentsPaid} paid`,
                  plan.familyGroup ? `Group of ${plan.familyGroup._count.plans}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className={cn("text-body font-semibold tabular-nums", late ? "text-red-400" : "text-slate-50")}>{nextBill}</p>
              <p className="text-caption tabular-nums text-slate-500">{free ? "Scholarship, free" : `${formatUsd(plan.installmentAmountCents)} · ${late ? "was due" : "next bill"}`}</p>
            </div>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? panelId : undefined}
              aria-label={`${open ? "Hide" : "Show"} ${name}'s plan details and actions`}
              onClick={() => {
                if (open) {
                  // Closing the row also drops a half-finished Record or Cancel, so the chevron always does what it says.
                  setExpandedId(null);
                  if (recordingId === plan.id) setRecordingId(null);
                  if (cancelingId === plan.id) {
                    setCancelingId(null);
                    setNote("");
                  }
                } else {
                  setExpandedId(plan.id);
                }
              }}
              className="tap -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-50/8 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
            </button>
          </div>

          {open && (
          <div id={panelId} className="px-4 pb-4">
          <Meta
            items={[
              startsLater ? `First class ${startsLater.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}` : null,
              `Started ${shortDate(plan.createdAt)}`,
              `Received ${formatUsd(receivedCents(plan))}`,
              plan.familyGroup ? `Paid by ${plan.familyGroup.payer.name ?? plan.familyGroup.payer.email}` : null,
              plan.status === "ACTIVE" && bill && !noRecord ? `Bill of ${formatUsd(bill.amountCents)} ${bill.status === "PENDING_REVIEW" ? "sent in for review" : "open, not paid yet"}` : null,
            ]}
          />

          {plan.status === "CANCELED" && plan.cancellationNote && (
            <Callout tone="neutral" className="mt-3">Canceled: {plan.cancellationNote}</Callout>
          )}
          {canRecord && (recordingId === plan.id || noRecord) && (
            <div className="mt-3">
              {recordingId === plan.id ? (
                <Callout tone="warning">
                  <p>
                    Record {formatUsd(bill?.amountCents ?? plan.installmentAmountCents)} as received from {name}? This counts it in revenue
                    {plan.installmentsPaid === 0 ? ", opens their access, grants their credits and books their weekly time" : ", adds this cycle's credits and moves the next bill on"}.
                  </p>
                  {recordFix?.planId === plan.id && (
                    <div className="mt-2">
                      <PlanFixPanel
                        fix={recordFix.fix}
                        notify={notify}
                        onDone={() => {
                          setRecordFix(null);
                          setRecordError(null);
                          setRecordingId(null);
                        }}
                      />
                    </div>
                  )}
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setRecordingId(null)}
                      disabled={busyId === plan.id}
                      className={buttonVariants({ variant: "secondary", size: "sm", className: "flex-1" })}
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRecord(plan.id)}
                      disabled={busyId === plan.id}
                      className={buttonVariants({ variant: "primary", size: "sm", className: "flex-1" })}
                    >
                      {busyId === plan.id && <MorphingSquare size={13} className="mr-1.5 shrink-0" />}
                      {busyId === plan.id ? "Recording…" : "Record payment"}
                    </button>
                  </div>
                </Callout>
              ) : (
                <Callout
                  tone="warning"
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setRecordError(null);
                        setRecordFix(null);
                        setRecordingId(plan.id);
                      }}
                      className={buttonVariants({ variant: "secondary", size: "sm" })}
                    >
                      Record payment
                    </button>
                  }
                >
                  No payment on record for this plan.
                </Callout>
              )}
            </div>
          )}

          {plan.status === "ACTIVE" &&
            (cancelingId === plan.id ? (
              <div className="mt-4 space-y-2 border-t border-slate-50/8 pt-3">
                <textarea
                  autoFocus
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Why is this plan being canceled?"
                  rows={2}
                  className="w-full resize-none glass-surface-subtle px-3 py-2 text-body text-slate-100 outline-none transition focus:border-red-400/60"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCancelingId(null);
                      setNote("");
                    }}
                    disabled={busyId === plan.id}
                    className={buttonVariants({ variant: "secondary", size: "sm", className: "flex-1" })}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCancel(plan.id)}
                    disabled={busyId === plan.id || !note.trim()}
                    className={buttonVariants({ variant: "danger", size: "sm", className: "flex-1" })}
                  >
                    {busyId === plan.id && <MorphingSquare size={13} className="mr-1.5 shrink-0" />}
                    {busyId === plan.id ? "Canceling…" : "Confirm cancel"}
                  </button>
                </div>
              </div>
            ) : (
              <>
              <CardFoot className="flex-wrap justify-end">
                {(rest.length > 0 || cancel) && (
                  <ActionMenu label="More" align="right">
                    {rest}
                    {cancel && <ActionMenuLabel>Danger</ActionMenuLabel>}
                    {cancel}
                  </ActionMenu>
                )}
                {lead}
              </CardFoot>
              {billNote?.id === plan.id && <p className={`mt-2 text-right text-small ${billNote.ok ? "text-slate-300" : "text-red-400"}`}>{billNote.text}</p>}
              </>
            ))}
          </div>
          )}
        </li>
        );
      })}
      </ul>
      )}
      {shown.length > limit && (
        <div className="flex justify-center">
          <button type="button" onClick={() => setLimit((n) => n + 20)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Show {Math.min(20, shown.length - limit)} more ({shown.length - limit} left)
          </button>
        </div>
      )}
    </div>
  );
}

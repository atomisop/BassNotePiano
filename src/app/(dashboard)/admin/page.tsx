import { Suspense } from "react";
import Link from "next/link";
import { StepSection } from "@/components/ui/StepSection";
import { getAttentionItems, getOverviewStats, getRevenueSummary, getSubscriptionStats, type AttentionItem } from "@/lib/admin";
import { NeedsYouList } from "@/components/admin/NeedsYouList";
import { FollowUpList } from "@/components/admin/FollowUpList";
import { OverviewMenus } from "@/components/admin/OverviewMenus";
import { dayTitle, todayHref } from "@/lib/teachingDayRules";
import { CLASS_MINUTES } from "@/lib/classCreditPricing";
import { getFollowUps, type FollowUp } from "@/lib/adminFollowUps";
import { buildNeedsYou } from "@/lib/needsYou";
import { getDueWeek } from "@/lib/adminDue";
import { getTeachingDay, getWeekSchedule } from "@/lib/teachingToday";
import { changeLabel } from "@/lib/revenueSummary";
import { ModuleHealthSection, ModuleHealthSkeleton } from "@/components/admin/ModuleHealthSection";
import { ActionTiles } from "@/components/ui/ActionTiles";
import { QUIET_ROWS } from "@/components/admin/AdminLead";
import { messageComposeHref } from "@/lib/commandRecents";
import { adminPaymentsHref } from "@/lib/adminPaymentLinks";
import { buttonVariants } from "@/components/ui/button";
import { ArrowRight, CalendarCheck, ChevronDown, ChevronRight, Inbox, Send, Users } from "@/components/ui/appIcons";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

function formatUsd(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Whole dollars, short: $1,240 or $12.4k. */
function formatUsdShort(cents: number) {
  const dollars = Math.round(cents / 100);
  return dollars >= 10_000 ? `$${(dollars / 1000).toFixed(1).replace(/\.0$/, "")}k` : `$${dollars.toLocaleString("en-US")}`;
}

const timeEt = (d: Date) => d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET";

/** A titled group of rows in one quiet card (DESIGN.md, "Band, sheet and tiles" rule 6): no outline, hairlines between the rows. */
// These panels hold links only (no menus), so clipping the rows' hover tint to the card's corners is safe.
const PANEL = `mt-3 overflow-hidden ${QUIET_ROWS}`;

const ROW = "group flex min-h-14 items-center gap-3 px-4 py-3 transition hover:bg-slate-50/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/**
 * A section's quiet heading: a small eyebrow and, at the right, a count or a link. The hero and the money figures are the loud things on
 * the Overview (DESIGN.md, Hierarchy rules 1 and 10), so the section names step back instead of all being the same title size.
 */
function SectionHead({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-1">
      <h2 className="text-body font-semibold text-slate-100">{title}</h2>
      {aside}
    </div>
  );
}

/** One row with its figure first (bright, tabular) and a quiet line under it saying what the figure is. The whole row opens its page. */
function FigureRow({ href, value, label }: { href: string; value: ReactNode; label: ReactNode }) {
  return (
    <Link href={href} className={ROW}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-semibold tabular-nums text-slate-50">{value}</span>
        <span className="block text-pretty text-small text-slate-500">{label}</span>
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-slate-400" />
    </Link>
  );
}

/** A small bar chart along the bottom of a money figure: one bar per period, the current one in full orange. */
function MiniBars({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values);
  const at = values.length - 1;
  return (
    <span role="img" aria-label={label} className="flex h-6 items-end gap-0.5">
      {values.map((v, i) => (
        <span
          key={i}
          // Square-ish bars (2px corners): with the larger radius the tallest past bar read as a selected knob (audit A5-14). The current
          // period is the bright one only once it has money; an empty one stays a faint stub like any other empty period.
          // The current period, empty, is an outlined stub, so "$0" over the bars reads as "this one, the last, is empty" (T-ov1).
          className={cn("block flex-1 rounded-[2px]", i === at ? (v > 0 ? "bg-slate-200" : "border border-dashed border-slate-50/40") : v > 0 ? "bg-slate-50/30" : "bg-slate-50/10")}
          style={{ height: `${Math.max(12, Math.round((v / max) * 100))}%` }}
        />
      ))}
    </span>
  );
}

/** A money figure: the amount is the point (big, tabular), the period a small muted word under it, then how it compares, then its bars. */
function MoneyFigure({ href, value, label, hint, bars }: { href: string; value: string; label: string; hint: string; bars: { values: number[]; label: string } }) {
  return (
    <li className="min-w-0">
      <Link
        href={href}
        data-no-lens
        className="press group flex h-full min-w-0 flex-col rounded-card bg-neu-base p-3 shadow-raised-low transition hover:shadow-raised-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4"
      >
        <span className="studio-amount text-headline font-bold leading-none tabular-nums text-slate-50">{value}</span>
        <span className="mt-1.5 truncate text-caption text-slate-500">{label}</span>
        {hint && <span className="mt-0.5 text-caption text-slate-400">{hint}</span>}
        {bars.values.some((amount) => amount > 0) && <span className="mt-auto block pt-3"><MiniBars {...bars} /></span>}
      </Link>
    </li>
  );
}

export const metadata = { title: "Admin: Overview" };

/**
 * The Overview (reworked 2026-10-30, owner: "what I really want to see is my schedule, how things are doing, and the money I get per
 * week and per month"): no greeting (the admin menu pins above it), the schedule (today in the hero, the next 7 days, today's classes), the money (this
 * week, this month, what comes in every 28 days, what is due) and a rough look at how students are doing. Everything else lives where
 * it belongs: automatic tasks and page views on Setup > Security, follow-ups on People > Accounts, payments to approve on Billing >
 * Payments, and what is waiting shows as dots on the admin menu and in the alerts button.
 */
export default async function AdminOverviewPage() {
  const now = new Date();
  const [stats, subs, dueWeek, revenue, today, week, attention, followUps] = await Promise.all([
    getOverviewStats(),
    getSubscriptionStats(),
    getDueWeek(),
    getRevenueSummary(),
    getTeachingDay(now),
    getWeekSchedule(now),
    // The same list as the alerts button: ready scales, stopped tasks, payments to check and unmatched bank emails show here too.
    getAttentionItems().catch(() => [] as AttentionItem[]),
    getFollowUps().catch(() => []),
  ]);
  const needsYou = buildNeedsYou(attention, followUps);
  const todayKey = today.dayKey;
  /** How many of one kind of job are waiting (the same counts as Needs you), for the tiles' badges. */
  const waiting = (kind: string) => needsYou.find((row) => row.id === kind)?.count ?? 0;

  const upcoming = today.slots.find((slot) => slot.startsAt.getTime() + CLASS_MINUTES * 60_000 > now.getTime());
  const nextDay = !upcoming ? week.slice(1).find((day) => day.firstClassAt) : undefined;
  const attendanceDue = today.slots.filter((slot) => slot.startsAt <= now && slot.students.some((student) => !student.attendance));
  const weekStudents = week.reduce((n, d) => n + d.students, 0);
  const weekChange = changeLabel(revenue.weekCents, revenue.prevWeekCents);
  // Like with like (T6): this month so far against the same days of last month, never against all of last month.
  const monthChange = changeLabel(revenue.monthCents, revenue.prevMonthToDateCents);

  const nextStart = upcoming?.startsAt ?? nextDay?.firstClassAt;
  const heroTitle = nextStart ? timeEt(nextStart) : today.slots.length ? "Classes finished" : "No classes today";
  const heroDetail = upcoming
    ? upcoming.students.map((student) => student.name).join(", ")
    : nextDay ? dayTitle(nextDay.dayKey, todayKey) : "";
  const step1Done = waiting("payments") === 0 && dueWeek.overdue.length === 0;
  const step2Done = attendanceDue.length === 0 && waiting("unmarked") === 0;
  const weekStrip = (
    <section aria-label="The next 7 days" className="studio-week">
      <SectionHead
        title="Next 7 days"
        aside={
          <span className="text-small tabular-nums text-slate-500">
            {weekStudents} {weekStudents === 1 ? "booking" : "bookings"}
          </span>
        }
      />
      <ul className="mt-3 grid grid-cols-7 gap-1.5 sm:gap-2">
        {week.map((d, i) => (
          <li key={d.dayKey}>
            <Link
              href={todayHref(d.dayKey, todayKey)}
              className={cn(
                "press flex flex-col items-center gap-1 rounded-control py-2.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                i === 0 ? "bg-slate-50/12" : "hover:bg-slate-50/6",
              )}
            >
              <span className={cn("text-caption font-medium", i === 0 ? "text-slate-100" : "text-slate-500")}>{d.weekday}</span>{" "}
              <span className={cn("text-body font-semibold tabular-nums", d.students > 0 || i === 0 ? "text-slate-50" : "text-slate-500")}>{d.day}</span>
              {/* Named by what it shows (label in name, WCAG 2.5.3); the count is read out after it. */}
              <span className="sr-only">{`: ${d.students} ${d.students === 1 ? "booking" : "bookings"}`}</span>
              <span aria-hidden className="flex h-1.5 items-center gap-0.5">
                {d.students === 0 ? (
                  <span className="h-1 w-1 rounded-full bg-slate-50/15" />
                ) : (
                  Array.from({ length: Math.min(d.students, 4) }, (_, k) => <span key={k} className="h-1.5 w-1.5 rounded-full bg-slate-300" />)
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="studio-overview">
      <div className="studio-heading">
        <div>
          <p className="text-small text-slate-400">
            {now.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric" })} · ET
          </p>
          <h1 className="text-hero mt-1.5">Studio overview</h1>
        </div>
        <Link href="/admin/schedule" className={buttonVariants({ variant: "secondary" })}>
          <CalendarCheck aria-hidden className="h-4 w-4" />
          Schedule
        </Link>
      </div>
      <OverviewMenus
        className="mb-6"
        needsCount={needsYou.reduce((n, row) => n + row.count, 0)}
        followCount={(followUps as FollowUp[]).reduce((n, f) => n + f.total, 0)}
        needs={<NeedsYouList rows={needsYou} />}
        follow={<FollowUpList followUps={followUps} />}
      />

      {/* Elevate pass 5 (order of operations, 2026-12-04): the page reads in the order the owner works: collect what's owed, clear today's
          list, check the numbers, then what can wait (folded). Every figure and link that was here is still here, in its step. */}
      <div className="studio-columns">
        <div className="studio-main grid min-w-0 grid-cols-1 gap-6">
          <div className="studio-agenda">
            {weekStrip}
            <div className="agenda-now">
              <div>
                {nextStart && <p className="session-kicker">{upcoming && upcoming.startsAt <= now ? "In class now" : "Next class"}</p>}
                <h2>{heroTitle}</h2>
                {heroDetail && <p className="mt-2 break-words text-small text-slate-300">{heroDetail}</p>}
              </div>
              {(nextStart || attendanceDue.length > 0) && (
                <Link
                  href={todayHref(nextDay?.dayKey ?? todayKey, todayKey)}
                  className={buttonVariants()}
                >
                  {upcoming ? "Open class" : nextDay ? "View day" : "Take attendance"}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
          {/* Payments to approve are listed once, in Needs you above (G18); this step keeps what is coming due and who is late, and a
              step with nothing left is one check line (T26). */}
          {step1Done ? (
            <StepSection step={1} title="Payments" done={`${dueWeek.totalCents > 0 ? `No one is late. ${formatUsd(dueWeek.totalCents)} due in 7 days.` : "Up to date."}${dueWeek.next28Count > 0 ? ` ${formatUsd(dueWeek.next28Cents)} expected in the next 28 days.` : ""}`} />
          ) : (
            <StepSection step={1} title="Payments" aside={waiting("payments") > 0 ? `${waiting("payments")} to approve` : undefined}>
              {dueWeek.totalCents > 0 || dueWeek.overdue.length > 0 ? (
                <ul className={PANEL}>
                  <li>
                    <FigureRow
                      href={dueWeek.overdue.length > 0 ? "/admin/payment-plans?status=OVERDUE" : "/admin/payment-plans"}
                      value={formatUsd(dueWeek.totalCents)}
                      label={
                        <>
                          Due in 7 days, {dueWeek.items.length} {dueWeek.items.length === 1 ? "bill" : "bills"}
                          {dueWeek.overdue.length > 0 ? (
                            <span className="text-red-400"> · {dueWeek.overdue.length} late ({formatUsd(dueWeek.overdueCents)})</span>
                          ) : (
                            " · no one is late"
                          )}
                        </>
                      }
                    />
                  </li>
                  {dueWeek.next28Count > 0 && (
                    <li>
                      <FigureRow
                        href="/admin/payment-plans"
                        value={formatUsd(dueWeek.next28Cents)}
                        label={`Expected in the next 28 days, ${dueWeek.next28Count} ${dueWeek.next28Count === 1 ? "bill" : "bills"}`}
                      />
                    </li>
                  )}
                </ul>
              ) : (
                <p className="text-small text-slate-400">No bills due in the next 7 days. Open Needs review above to check submitted payments.</p>
              )}
            </StepSection>
          )}

          {!step2Done && (
            <StepSection step={2} title="Attendance" aside={attendanceDue.length > 0 ? `${attendanceDue.length} ${attendanceDue.length === 1 ? "class" : "classes"}` : undefined}>
              {attendanceDue.length > 0 ? (
                <section aria-label="Classes to mark today" className="min-w-0">
                  <ul className={PANEL}>
                    {attendanceDue.map((slot) => {
                      const marked = slot.students.filter((s) => s.attendance).length;
                      return (
                        <li key={slot.startsAt.toISOString()}>
                          <Link href="/admin/schedule?view=TODAY" className={ROW}>
                            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                              <span className="text-small font-semibold tabular-nums text-slate-50">{timeEt(slot.startsAt)}</span>
                              <span className="text-small break-words text-slate-300">{slot.students.map((s) => s.name).join(", ")}</span>
                            </span>
                            <span className="shrink-0 text-small tabular-nums text-slate-400">
                              {marked}/{slot.students.length} marked
                            </span>
                            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-slate-400" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : (
                <Link className="text-small text-signal-fg" href="/admin/schedule?view=TODAY">Review unmarked classes</Link>
              )}
            </StepSection>
          )}
          <ActionTiles
            tone="quiet"
            title="Quick links"
            className="studio-shortcuts"
            items={[
              {
                href: "/admin/schedule?view=ATTENDANCE",
                label: "Attendance",
                detail: "View class rosters",
                icon: <CalendarCheck />,
              },
              { href: "/admin/support", label: "Inbox", detail: waiting("support") > 0 ? `${waiting("support")} waiting for a reply` : "No one is waiting", icon: <Inbox /> },
              { href: "/admin/users", label: "People", detail: "Students and staff", icon: <Users /> },
              { href: messageComposeHref([]), label: "New message", detail: "Write to a student", icon: <Send /> },
            ]}
          />
        </div>

        <div className="studio-reports grid min-w-0 grid-cols-1 gap-5">
          <StepSection step={3} title="Revenue">
            {/* The link to Payments sits in the section, not in its heading: a link inside a fold-out heading is a control inside a
                control (axe nested-interactive). */}
            <div className="-mt-1 flex justify-end">
              <Link href="/admin/payments" className="tap group inline-flex min-h-6 items-center gap-0.5 text-small text-slate-400 hover:text-slate-100">
                Payments
                <ChevronRight aria-hidden className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </Link>
            </div>
            <ul className="studio-periods mt-3 grid grid-cols-2 gap-2.5 sm:gap-3">
              <MoneyFigure
                href="/admin/payments"
                value={formatUsdShort(revenue.weekCents)}
                label="Last 7 days"
                hint={weekChange ? `${weekChange} vs last week` : revenue.weekCents === 0 && revenue.prevWeekCents > 0 ? `${formatUsdShort(revenue.prevWeekCents)} the week before` : ""}
                bars={{ values: revenue.weeks.map((w) => w.cents), label: `Money in, each of the last ${revenue.weeks.length} weeks: ${revenue.weeks.map((w) => formatUsdShort(w.cents)).join(", ")}` }}
              />
              <MoneyFigure
                href="/admin/payments"
                value={formatUsdShort(revenue.monthCents)}
                label="This month"
                hint={monthChange ? `${monthChange} vs ${revenue.prevMonthToDateLabel}` : revenue.monthCents === 0 && revenue.prevMonthToDateCents > 0 ? `So far · ${formatUsdShort(revenue.prevMonthToDateCents)} in ${revenue.prevMonthToDateLabel}` : ""}
                bars={{ values: revenue.months.map((m) => m.cents), label: `Money in, each of the last ${revenue.months.length} months: ${revenue.months.map((m) => `${m.label} ${formatUsdShort(m.cents)}`).join(", ")}` }}
              />
            </ul>
            <ul className={PANEL}>
              {subs.monthlyCents > 0 && (
                <li>
                  <FigureRow href="/admin/payment-plans" value={formatUsd(subs.monthlyCents)} label={`Every 28 days, from ${subs.active} paying ${subs.active === 1 ? "plan" : "plans"}`} />
                </li>
              )}
              <li>
                <FigureRow
                  href="/admin/payments"
                  value={formatUsd(stats.totalRevenueCents)}
                  label={
                    stats.pendingRevenueCents > 0 ? (
                      <>
                        Approved payments, all time · <span className="text-yellow-300">{formatUsd(stats.pendingRevenueCents)} waiting for review</span>
                      </>
                    ) : (
                      "All time, approved"
                    )
                  }
                />
              </li>
            </ul>
          </StepSection>

          {/* Folded: nothing here needs doing today. */}
          <StepSection step={4} title="Plans & progress">
            <ul className={PANEL}>
              <li>
                <FigureRow
                  href="/admin/payment-plans"
                  value={`${subs.active} on a plan`}
                  label={
                    <>
                      {stats.totalUsers.toLocaleString()} accounts
                      {subs.overdue > 0 ? <span className="text-red-400"> · {subs.overdue} overdue</span> : " · none overdue"}
                    </>
                  }
                />
              </li>
              <li>
                <FigureRow href="/admin/users" value={`${stats.curriculumUsers.toLocaleString()} with full lessons`} label="Can open their scales" />
              </li>
              <li>
                {/* Progress by scale is slow to work out, so it streams in, folded away: a rough look on request. */}
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 transition hover:bg-slate-50/5 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="block text-body font-semibold text-slate-50">Progress by scale</span>
                      <span className="block text-small text-slate-500">View progress across the curriculum</span>
                    </span>
                    <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-slate-500 transition group-open:rotate-180" />
                  </summary>
                  <div className="px-4 pb-4">
                    <Suspense fallback={<ModuleHealthSkeleton />}>
                      <ModuleHealthSection />
                    </Suspense>
                  </div>
                </details>
              </li>
            </ul>

          </StepSection>
        </div>
      </div>
    </div>
  );
}

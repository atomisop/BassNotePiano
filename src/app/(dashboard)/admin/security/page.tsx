import { Suspense } from "react";
import { CardListSkeleton } from "@/components/ui/PageSkeletons";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { prisma } from "@/lib/prisma";
import { isBrowserNoise } from "@/lib/csp";
import { CspClearButton } from "@/components/admin/CspClearButton";
import { clearCspViolationsAction } from "./actions";
import { getJobStatuses, isStopped } from "@/lib/jobRun";
import { AutomaticTasks } from "@/components/admin/AutomaticTasks";
import { PhoneAccordion } from "@/components/ui/PhoneAccordion";
import { CardFoot } from "@/components/ui/CardKit";
import { FigureLead } from "@/components/admin/AdminLead";

import { AdminFilterTabs } from "@/components/admin/AdminFilterTabs";
import { ActivityView } from "../activity/_view";
import { DataView, TABS as DATA_VIEWS, dataTabOf } from "../data/_view";

export const metadata = { title: "Admin: System" };

const DAY = 86_400_000;
const when = (d: Date) => d.toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function SystemView() {
  const session = await getServerAuthSession();
  if (!isOwnerEmail(session?.user.email)) {
    return (
      <div>
        <h1 data-page-title="" className="font-hero text-hero font-bold text-balance mt-1.5 text-slate-50">System</h1>
        <p className="mt-3 text-small text-slate-400">Only the owner can see this.</p>
      </div>
    );
  }

  const [rows, jobs, visits] = await Promise.all([
    prisma.cspViolation.findMany({ orderBy: { lastSeenAt: "desc" }, take: 200 }),
    getJobStatuses(),
    prisma.pageHit.groupBy({ by: ["path"], where: { day: { gte: new Date(Date.now() - 7 * DAY) } }, _sum: { count: true }, orderBy: { _sum: { count: "desc" } } }),
  ]);
  const stoppedJobs = jobs.filter((j) => isStopped(j.state)).length;
  const pausedJobs = jobs.filter((j) => j.state === "paused").length;
  // A task that has not had its first run is not "running" yet; the header says so instead of "all running" (T4).
  const notRunYet = jobs.filter((j) => j.state !== "paused" && !isStopped(j.state) && !j.lastRanAt).length;
  const jobsSummary = stoppedJobs > 0 ? `${stoppedJobs} stopped` : notRunYet > 0 ? `${notRunYet} not run yet` : pausedJobs > 0 ? `${pausedJobs} paused` : "All running";
  const viewsWeek = visits.reduce((n, v) => n + (v._sum.count ?? 0), 0);
  const classified = rows.map((r) => ({ ...r, noise: isBrowserNoise(r) }));
  const since = new Date(Date.now() - 3 * DAY);
  const realRecent = classified.filter((r) => !r.noise && r.lastSeenAt >= since);
  const noiseCount = classified.filter((r) => r.noise).length;
  const oldest = rows.reduce<Date | null>((min, r) => (!min || r.firstSeenAt < min ? r.firstSeenAt : min), null);
  const watchedDays = oldest ? Math.floor((Date.now() - oldest.getTime()) / DAY) : 0;

  return (
    <div>
      <h1 className="admin-page-title text-hero">System</h1>
      {/* The system's one fact, figure first: whether every automatic task is running. */}
      <FigureLead
        className="mt-4"
        figure={stoppedJobs > 0 ? stoppedJobs : jobs.length}
        tone={stoppedJobs > 0 ? "danger" : "default"}
        label={
          stoppedJobs > 0
            ? `automatic task${stoppedJobs === 1 ? "" : "s"} stopped`
            : notRunYet > 0
              ? `automatic tasks, ${notRunYet} not run yet`
              : "automatic tasks, all running"
        }
        meta={[pausedJobs > 0 ? `${pausedJobs} paused` : null, `${viewsWeek.toLocaleString()} page views in 7 days`].filter(Boolean).join(" · ")}
      />
      {/* The site's machinery (moved here from the Overview 2026-10-30): the scheduled jobs and the page views, then the content
          security policy reports. */}
      {/* Tasks first and open: the one thing on this page the owner acts on (T25). */}
      <div className="mt-4 grid grid-cols-1 items-start gap-4">
        <PhoneAccordion
          id="tasks"
          alwaysCollapsible
          defaultOpen
          title="Automatic tasks"
          summary={jobsSummary}
          warn={stoppedJobs > 0}
          className="glass-surface scroll-mt-20"
        >
          <AutomaticTasks
            jobs={jobs.map((j) => ({ name: j.name, state: j.state, lastRanAt: j.lastRanAt ? new Date(j.lastRanAt).toISOString() : null, note: j.note }))}
            checkedAt={new Date().toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", second: "2-digit" })}
            canPause
          />
        </PhoneAccordion>
        <PhoneAccordion alwaysCollapsible title="Page views, last 7 days" summary={`${viewsWeek.toLocaleString()} views`} className="glass-surface">
          {visits.length === 0 ? (
            <p className="text-small text-slate-500">No views yet.</p>
          ) : (
            <ul className="divide-y divide-slate-50/8">
              {visits.map((v) => (
                <li key={v.path} className="flex items-center justify-between gap-3 py-2.5 text-small">
                  <span className="min-w-0 truncate text-slate-200">{v.path}</span>
                  <span className="tabular-nums text-slate-400">{v._sum.count ?? 0}</span>
                </li>
              ))}
            </ul>
          )}
        </PhoneAccordion>
      </div>

      {/* The security report is folded to one line (T25): nothing in it is a job for today, so it no longer leads the page. */}
      <details id="security-reports" className="group/csp glass-surface mt-6 scroll-mt-20 p-4">
        <summary className="tap flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1 text-body text-slate-200">
            <span className="font-semibold text-slate-50">Security reports</span>
            <span className="text-slate-500"> · </span>
            {rows.length === 0 ? "none yet" : realRecent.length === 0 ? "looking good" : `${realRecent.length} real finding${realRecent.length === 1 ? "" : "s"} to look at`}
          </span>
          <span className="shrink-0 text-small font-semibold text-slate-300 group-open/csp:hidden">Show</span>
          <span className="hidden shrink-0 text-small font-semibold text-slate-300 group-open/csp:inline">Hide</span>
        </summary>
      <p className="mt-3 text-small text-slate-400">A stricter content security policy (it stops injected scripts) is running in report-only mode: nothing is blocked, but every browser tells us what it would have blocked.</p>

      <section className="glass-surface mt-6 p-5" aria-label="Is it safe to enforce?">
        {/* The answer is the card's focal point; the question is its quiet eyebrow and the reasons follow in muted text. */}
        <p className="text-caption font-medium uppercase tracking-caps text-slate-500">Is it safe to turn on?</p>
        {rows.length === 0 ? (
          <>
            <h2 className="mt-1 text-title font-semibold text-slate-50">No reports yet</h2>
            <p className="mt-1 text-small text-slate-400">Reports arrive as people use the site; check again after a few days of normal use.</p>
          </>
        ) : realRecent.length === 0 ? (
          <>
            <h2 className="mt-1 text-title font-semibold text-emerald-400">Looking good</h2>
            <p className="mt-1 text-small text-slate-400">
              No real findings in the last 3 days
              {watchedDays >= 3 ? ` (reports have been collected for ${watchedDays} days)` : `, but reports have only been collected for ${watchedDays} day${watchedDays === 1 ? "" : "s"}, so give it a few more`}. Tell me and I will turn enforcement on.
            </p>
          </>
        ) : (
          <>
            <h2 className="mt-1 text-title font-semibold tabular-nums text-slate-50">
              {realRecent.length} real finding{realRecent.length === 1 ? "" : "s"}
            </h2>
            <p className="mt-1 text-small text-slate-400">
              In the last 3 days (below). Turning enforcement on now would block {realRecent.length === 1 ? "it" : "them"} for visitors. Fix or allow {realRecent.length === 1 ? "it" : "them"} first.
            </p>
          </>
        )}
        <p className="mt-2 text-small text-slate-500">{noiseCount} report group{noiseCount === 1 ? "" : "s"} came from visitors&apos; own browser extensions or tools and can be ignored.</p>
        <CardFoot className="justify-start">
          <CspClearButton onClear={clearCspViolationsAction} />
        </CardFoot>
      </section>

      <section className="glass-surface mt-5 p-5" aria-label="Reports">
        <h2 className="flex items-baseline justify-between gap-3 text-title font-semibold text-slate-50">
          Reports
          {rows.length > 0 && <span className="text-small font-normal tabular-nums text-slate-500">{rows.length}</span>}
        </h2>
        {rows.length === 0 ? (
          <p className="mt-2 text-small text-slate-500">Nothing yet.</p>
        ) : (
          // The first few in full, the rest folded (audit G15: 42 rows made the page 3,095px). The table scrolls inside its frame, so
          // "Last seen" is never cut at the card's edge.
          <>
            <ReportsTable rows={classified.slice(0, REPORTS_SHOWN)} label="Reports table" />
            {classified.length > REPORTS_SHOWN && (
              <details className="group mt-2">
                <summary className="tap inline-flex cursor-pointer list-none items-center text-small font-semibold text-slate-300 hover:text-slate-50 [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">Show {classified.length - REPORTS_SHOWN} more</span>
                  <span className="hidden group-open:inline">Show fewer</span>
                </summary>
                <ReportsTable rows={classified.slice(REPORTS_SHOWN)} label="More reports" />
              </details>
            )}
          </>
        )}
      </section>
      </details>
    </div>
  );
}

const REPORTS_SHOWN = 8;

type ReportRow = { id: string; directive: string; blocked: string; page: string; count: number; lastSeenAt: Date; noise: boolean };

function ReportsTable({ rows, label }: { rows: ReportRow[]; label: string }) {
  return (
    <div className="mt-3 max-w-full overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      <table className="w-full min-w-[40rem] text-left text-small">
        <thead>
          <tr className="text-slate-500">
            <th scope="col" className="py-1 pr-3 font-medium">Rule</th>
            <th scope="col" className="py-1 pr-3 font-medium">What was blocked</th>
            <th scope="col" className="py-1 pr-3 font-medium">On page</th>
            <th scope="col" className="py-1 pr-3 font-medium">Times</th>
            <th scope="col" className="py-1 pr-3 font-medium">Last seen</th>
            <th scope="col" className="py-1 font-medium">Verdict</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50/10 text-slate-200">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="py-2 pr-3 font-mono">{r.directive}</td>
              <td className="max-w-[16rem] truncate py-2 pr-3" title={r.blocked}>{r.blocked}</td>
              <td className="max-w-[14rem] truncate py-2 pr-3" title={r.page}>{r.page}</td>
              <td className="py-2 pr-3 tabular-nums">{r.count}</td>
              <td className="py-2 pr-3 whitespace-nowrap">{when(r.lastSeenAt)}</td>
              <td className={`py-2 ${r.noise ? "text-slate-500" : "text-signal-fg"}`}>{r.noise ? "Browser extension, ignore" : "Look at this"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** System, Activity and Data are one page (2026-11-10): what the system is doing, what people changed in it, and the studio's numbers. */
export default async function AdminSecurityPage(props: { searchParams: Promise<{ section?: string; q?: string; kind?: string; days?: string; user?: string; page?: string; tab?: string }> }) {
  const sp = await props.searchParams;
  const section = sp.section === "activity" ? "activity" : sp.section === "data" ? "data" : null;
  // Data's four views are pills in this same row (owner decision log, 2026-12-11): Setup's tabs and this row are the only navigation.
  const items = [
    { label: "Tasks", active: !section, href: "/admin/security" },
    { label: "Activity", active: section === "activity", href: "/admin/security?section=activity" },
    ...DATA_VIEWS.map((tab) => ({
      label: tab.label,
      active: section === "data" && dataTabOf(sp.tab) === tab.value,
      href: `/admin/security?section=data&tab=${tab.value}`,
    })),
  ];
  const view = items.find((item) => item.active) ?? items[0];
  // These views share a route. Changing the report or its filters should update the
  // picker immediately, even while the new rows are still being read.
  const viewKey = JSON.stringify([view.href, sp.page, sp.q, sp.kind, sp.days, sp.user]);
  return (
    <div>
      <div className="md:mt-3">
        <AdminFilterTabs label="System views" items={items} />
      </div>
      <Suspense key={viewKey} fallback={<CardListSkeleton label={`Loading ${view.label}`} heading={false} cards={1} />}>
        {section === "activity" ? <ActivityView searchParams={props.searchParams} /> : section === "data" ? <DataView searchParams={props.searchParams} /> : <SystemView />}
      </Suspense>
    </div>
  );
}

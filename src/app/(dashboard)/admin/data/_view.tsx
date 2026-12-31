import Link from "next/link";
import { easternDay, hourGrid, hourLabel, monthsOfYear, topPayers } from "@/lib/incomeYear";
import { getStudioPaidRows } from "@/lib/incomeYearData";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { Card } from "@/components/ui/Card";
import { buttonVariants } from "@/components/ui/button";
import { StudentReport } from "@/components/admin/StudentReport";
import { ChevronLeft, ChevronRight, CreditCard, Download, Layers, Lightbulb, Music2, Search, Users } from "@/components/ui/appIcons";
import { classTimesHeld, getCollectedInventory, getInsightInputs, getPeoplePage, getScaleReport, type CellState, type PersonRow, type ScaleReportRow } from "@/lib/adminData";
import { buildInsights, MIN_SAMPLE, STALL_DAYS, type Insight } from "@/lib/adminInsightsRules";
import { Fact, Facts } from "@/components/ui/CardKit";
import { StatusDot } from "@/components/ui/StatusDot";
import { BulkConfirmButton } from "@/components/admin/BulkConfirmButton";
import { sendAllFollowUpRemindersAction } from "../followup-actions";

// The four views. They are pills in System's own row (`DATA_VIEWS`, admin/security/page.tsx), so the page has two rows of navigation, not three.
export const TABS = [
  { value: "scales", label: "Scales", icon: <Music2 /> },
  { value: "people", label: "Students", icon: <Users /> },
  { value: "collected", label: "Collected", icon: <Layers /> },
  { value: "insights", label: "Insights", icon: <Lightbulb /> },
  { value: "income", label: "Income", icon: <CreditCard /> },
] as const;
type Tab = (typeof TABS)[number]["value"];

const shortDate = (d: Date | null) => (d ? d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) : "Never");
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export type DataTab = Tab;
export function dataTabOf(raw: string | undefined): Tab {
  return TABS.some((t) => t.value === raw) ? (raw as Tab) : "scales";
}

export async function DataView(props: { searchParams: Promise<{ tab?: string; q?: string; page?: string; year?: string }> }) {
  const sp = await props.searchParams;
  const session = await getServerAuthSession();
  if (!isOwnerEmail(session?.user.email)) {
    return (
      <div>
        <h1 data-page-title="" className="font-hero text-hero font-bold text-balance mt-1.5 text-slate-50">Data</h1>
        <p className="mt-3 text-small text-slate-400">Only the owner can see this.</p>
      </div>
    );
  }
  const tab = dataTabOf(sp.tab);
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";

  return (
    <div>
      <h1 className="sr-only">Data</h1>

      <div className="mt-4">
        {tab === "scales" && <ScalesView />}
        {tab === "people" && <PeopleView q={q} pageParam={sp.page} />}
        {tab === "collected" && <CollectedView />}
        {tab === "insights" && <InsightsView />}
        {tab === "income" && <IncomeView yearParam={sp.year} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Scales: a funnel per scale, then who is where
// ---------------------------------------------------------------------------

async function ScalesView() {
  const report = await getScaleReport();
  const learning = report.grid.length;
  const unopened = report.scales.filter((s) => s.unlocked === 0);
  const finished = report.scales.reduce((n, s) => n + s.completed, 0);
  const stalled = report.scales.reduce((n, s) => n + s.stalled, 0);

  return (
    <div className="grid grid-cols-1 gap-6">
      {/* min-w-0: at 320px the three figures widened the whole page past the screen (audit, 2026-11-29); now a long label wraps instead. */}
      <dl className="grid grid-cols-3 gap-3 [&>*]:min-w-0">
        <Figure label="Students on a scale" value={learning} />
        <Figure label="Scales finished" value={finished} />
        <Figure label={`Stuck ${STALL_DAYS}+ days`} value={stalled} />
      </dl>

      {/* grid-cols-1 is minmax(0, 1fr): a scale title that never wraps made the column as wide as the whole title at 320px. */}
      <section aria-labelledby="by-scale" className="grid grid-cols-1 gap-3">
        <div>
          <h2 id="by-scale" className="text-title font-semibold text-slate-50">Progress by scale</h2>
        </div>
        {/* Only the scales someone has open get a card; the rest are one folded line, not eight cards of "None" (audit A7). */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {report.scales
            .filter((s) => s.unlocked > 0)
            .map((s) => (
              <ScaleCard key={s.id} scale={s} />
            ))}
        </div>
        {unopened.length > 0 && (
          <details className="group rounded-card bg-neu-base px-4 py-3 shadow-raised-low">
            <summary className="tap flex cursor-pointer list-none items-center gap-1.5 text-small font-medium text-slate-300 hover:text-slate-100 [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden className="h-4 w-4 transition-transform group-open:rotate-90" />
              Not started ({unopened.length})
            </summary>
            <ul className="mt-2 grid gap-1 text-small text-slate-400 sm:grid-cols-2">
              {unopened.map((s) => (
                <li key={s.id} className="truncate">
                  <span className="text-slate-500">{s.code}</span> {s.title}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="who-where" className="grid grid-cols-1 gap-3">
        <div>
          <h2 id="who-where" className="text-title font-semibold text-slate-50">Progress by student</h2>
        </div>
        <Legend />
        {report.grid.length === 0 ? (
          <Card className="text-small text-slate-500">No student has a scale open yet.</Card>
        ) : (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full min-w-max text-small">
              <thead>
                <tr className="text-slate-500">
                  <th scope="col" className="sticky left-0 z-10 bg-neu-base px-4 py-3 text-left font-medium">Student</th>
                  {report.scales.map((s) => (
                    <th key={s.id} scope="col" title={s.title} className="px-1 py-3 text-center font-medium tabular-nums">
                      {s.code.replace(/^Scale\s*/i, "")}
                    </th>
                  ))}
                  <th scope="col" className="px-4 py-3 text-right font-medium">Done</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--neu-edge)">
                {report.grid.map((row) => (
                  <tr key={row.userId}>
                    <th scope="row" className="sticky left-0 z-10 max-w-44 truncate bg-neu-base px-4 py-2 text-left font-medium">
                      <Link href={`/admin/users/${row.userId}`} className="text-slate-100 hover:underline">
                        {row.name}
                      </Link>
                    </th>
                    {row.cells.map((state, i) => (
                      <td key={i} className="px-1 py-2 text-center">
                        <Cell state={state} label={`${report.scales[i].code}: ${CELL_LABEL[state]}`} />
                      </td>
                    ))}
                    <td className="px-4 py-2 text-right tabular-nums text-slate-300">{row.finished}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </div>
  );
}

function ScaleCard({ scale: s }: { scale: ScaleReportRow }) {
  const steps = [
    { label: "Module read", value: s.moduleRead },
    { label: "Practice done", value: s.practiceDone },
    { label: "Finished", value: s.completed },
  ];
  return (
    <Card className="grid grid-cols-1 gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="text-caption text-slate-500">
            {s.code}
            {s.roadmap ? `, ${s.roadmap}` : ""}
          </p>
          <h3 className="truncate text-title font-semibold text-slate-50">{s.title}</h3>
        </div>
        {/* How many have it open is the figure the rest of the card is out of, so it is the one number that stands out. */}
        <p className="shrink-0 text-right">
          <span className="block text-title font-semibold tabular-nums text-slate-50">{s.unlocked}</span>
          <span className="block text-caption text-slate-500">open</span>
        </p>
      </div>

      {s.unlocked === 0 ? (
        <p className="text-small text-slate-500">Nobody has this scale open yet.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5" aria-label={`${s.code} checklist`}>
          {steps.map((step, i) => (
            <li key={step.label} className="grid grid-cols-[7rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-small">
              <span className="text-slate-400">{step.label}</span>
              <span className="h-2 overflow-hidden rounded-full bg-neu-lift" aria-hidden>
                <span className={`block h-full origin-left rounded-full ${i === steps.length - 1 ? "bg-slate-100" : "bg-slate-400"}`} style={{ transform: `scaleX(${s.unlocked ? step.value / s.unlocked : 0})` }} />
              </span>
              <span className="text-right tabular-nums text-slate-200">
                {step.value} <span className="text-slate-500">({pct(step.value, s.unlocked)}%)</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Value first, label small under it (DESIGN.md, Hierarchy rule 3); a value that is "none yet" is muted. */}
      <Facts className="border-t border-(--neu-edge) pt-3">
        <Fact label="Stuck" value={s.stalled ? `${s.stalled}` : "None"} tone={s.stalled > 0 ? "warning" : "muted"} />
        <Fact label="First-try pass" value={s.quizTakers ? `${s.quizFirstTryPassed} of ${s.quizTakers}` : "No quiz yet"} tone={s.quizTakers ? "default" : "muted"} />
        <Fact label="Average quiz" value={s.avgQuizScore === null ? "No quiz yet" : `${s.avgQuizScore}%`} tone={s.avgQuizScore === null ? "muted" : "default"} />
        <Fact label="Days to finish, median" value={s.medianDaysToFinish === null ? "None yet" : `${s.medianDaysToFinish}`} tone={s.medianDaysToFinish === null ? "muted" : "default"} />
      </Facts>

      {s.lessons.length > 0 && (
        <details className="group">
          <summary className="tap flex cursor-pointer list-none items-center gap-1.5 text-small font-medium text-slate-300 hover:text-slate-100 [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden className="h-4 w-4 transition-transform group-open:rotate-90" />
            Lessons finished ({s.lessons.length})
          </summary>
          <ol className="mt-2 grid gap-1.5">
            {s.lessons.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 text-small">
                <span className="min-w-0 truncate text-slate-300">{l.title}</span>
                <span className="shrink-0 tabular-nums text-slate-400">
                  {l.done} of {s.unlocked}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </Card>
  );
}

const CELL_LABEL: Record<CellState, string> = { done: "finished", working: "working on it", open: "open, not started", locked: "not open" };

function Cell({ state, label }: { state: CellState; label: string }) {
  const look: Record<CellState, string> = {
    done: "bg-slate-100",
    working: "bg-slate-50/40",
    open: "border border-slate-500",
    locked: "bg-neu-lift",
  };
  const box = `inline-block h-5 w-5 rounded-sm align-middle ${look[state]}`;
  // The legend draws the same boxes next to their words, so there they are decoration, not pictures that need a label.
  if (!label) return <span aria-hidden className={box} />;
  return <span role="img" aria-label={label} title={label} className={box} />;
}

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-small text-slate-400">
      {(["done", "working", "open", "locked"] as CellState[]).map((s) => (
        <li key={s} className="flex items-center gap-2">
          <Cell state={s} label="" />
          <span className="first-letter:uppercase">{CELL_LABEL[s]}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// People: every student's figures, grouped the same way on every row
// ---------------------------------------------------------------------------

const GROUPS: { title: string; cols: { label: string; value: (p: PersonRow) => string; num?: boolean }[] }[] = [
  {
    title: "Account",
    cols: [
      { label: "Joined", value: (p) => shortDate(p.joined) },
      { label: "Last seen", value: (p) => shortDate(p.lastSeen) },
      { label: "Phone", value: (p) => (p.phone ? (p.phoneVerified ? "Confirmed" : "Typed") : "None") },
      { label: "Discord", value: (p) => (p.discord ? "Linked" : "No") },
      { label: "Devices", value: (p) => String(p.devices), num: true },
    ],
  },
  {
    title: "Learning",
    cols: [
      { label: "On scale", value: (p) => p.currentScale ?? "None" },
      { label: "Finished", value: (p) => String(p.scalesDone), num: true },
      { label: "Practice days (last 7)", value: (p) => `${p.practiceDays7}/7`, num: true },
      { label: "Streak", value: (p) => String(p.streak), num: true },
    ],
  },
  {
    title: "Classes and billing",
    cols: [
      { label: "Plan", value: (p) => p.plan ?? (p.trial ? "Trial" : "None") },
      { label: "Credits", value: (p) => String(p.credits), num: true },
      { label: "Attended", value: (p) => String(p.classesAttended), num: true },
      { label: "No-shows", value: (p) => String(p.noShows), num: true },
    ],
  },
  {
    title: "Help",
    cols: [
      { label: "Atom messages", value: (p) => String(p.atomMessages), num: true },
      { label: "Support threads", value: (p) => String(p.supportThreads), num: true },
    ],
  },
];

async function PeopleView({ q, pageParam }: { q: string; pageParam?: string }) {
  const { rows, total, page, pageCount, offset } = await getPeoplePage(q, pageParam);
  const href = (n: number, query = q) => {
    const params = new URLSearchParams({ section: "data", tab: "people" });
    if (query) params.set("q", query);
    if (n > 1) params.set("page", String(n));
    return `/admin/security?${params}`;
  };
  const groups = GROUPS.map(({ title, cols }) => ({ title, cols: cols.map(({ label, num }) => ({ label, num })) }));
  const pager = buttonVariants({ variant: "secondary", size: "sm", className: "min-h-11 px-3" });

  return (
    <div className="grid grid-cols-1 gap-3">
      <form key={q} action="/admin/security" role="search" aria-label="Students" className="flex max-w-md items-center gap-2">
        <input type="hidden" name="section" value="data" />
        <input type="hidden" name="tab" value="people" />
        <input
          name="q"
          type="search"
          defaultValue={q}
          maxLength={80}
          enterKeyHint="search"
          placeholder="Name or email"
          autoComplete="off"
          spellCheck={false}
          aria-label="Search students"
          className="glass-surface-subtle h-11 min-w-0 flex-1 rounded-control px-4 text-body text-slate-100 outline-none placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button type="submit" className={buttonVariants({ variant: "secondary", size: "icon", className: "h-11 w-11" })} aria-label="Search">
          <Search aria-hidden className="h-5 w-5" />
        </button>
        <a href="/api/admin/students-export" download className={buttonVariants({ variant: "secondary", size: "icon", className: "h-11 w-11 shrink-0" })} aria-label="Download the student list" title="Download the student list">
          <Download aria-hidden className="h-5 w-5" />
        </a>
      </form>
      <div className="flex items-center justify-between gap-3 text-small text-slate-400">
        <p role="status">
          {pageCount > 1 ? `${offset + 1}–${offset + rows.length} of ` : ""}
          {total} {total === 1 ? "student" : "students"}
        </p>
        {q && <Link href={href(1, "")} className="tap inline-flex min-h-11 items-center font-medium text-signal-fg">Clear search</Link>}
      </div>
      {rows.length === 0 ? (
        <Card className="text-small text-slate-400">{q ? "No matching students." : "No students yet."}</Card>
      ) : (
        <StudentReport
          groups={groups}
          rows={rows.map((p) => ({
            id: p.id,
            name: p.name,
            email: p.email,
            values: Object.fromEntries(GROUPS.flatMap((g) => g.cols.map((c) => [c.label, c.value(p)]))),
          }))}
        />
      )}
      {pageCount > 1 && (
        <nav aria-label="Student report pages" className="flex flex-wrap items-center justify-between gap-2 text-small">
          {page > 1 ? (
            <Link href={href(page - 1)} prefetch={false} className={pager}>
              <ChevronLeft aria-hidden className="h-4 w-4" /> Previous
            </Link>
          ) : <span />}
          <span className="tabular-nums text-slate-400">{page} of {pageCount}</span>
          {page < pageCount ? (
            <Link href={href(page + 1)} prefetch={false} className={pager}>
              Next <ChevronRight aria-hidden className="h-4 w-4" />
            </Link>
          ) : <span />}
        </nav>
      )}
      <p className="text-small text-slate-500">Excludes admins and banned accounts.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Collected: what the app keeps, in five groups
// ---------------------------------------------------------------------------

async function CollectedView() {
  const groups = await getCollectedInventory();
  return (
    <div className="grid grid-cols-1 gap-6">
      <p className="max-w-2xl text-small text-slate-400">Records by category</p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.title} className="grid content-start gap-3">
            <h2 className="text-title font-semibold text-slate-50">{g.title}</h2>
            <ul className="divide-y divide-(--neu-edge)">
              {g.items.map((item) => (
                <li key={item.what} className="flex items-start justify-between gap-4 py-2.5">
                  <div className="min-w-0">
                    <p className="text-small font-medium text-slate-100">{item.what}</p>
                    <p className="text-small text-slate-500">{item.detail}</p>
                    {item.kept && <p className="mt-0.5 text-small text-slate-400">{item.kept}</p>}
                  </div>
                  <p className="shrink-0 text-body font-semibold tabular-nums text-slate-50">{item.rows.toLocaleString("en-US")}</p>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Insights: what could get better
// ---------------------------------------------------------------------------

const TONE: Record<Insight["tone"], { label: string; chip: string }> = {
  fix: { label: "To fix", chip: "bg-red-400/15 text-red-300" },
  watch: { label: "Worth a look", chip: "bg-yellow-300/15 text-yellow-300" },
  good: { label: "Going well", chip: "bg-emerald-400/15 text-emerald-400" },
};
const TONE_DOT: Record<Insight["tone"], "danger" | "warning" | "success"> = { fix: "danger", watch: "warning", good: "success" };

async function InsightsView() {
  const report = await getScaleReport();
  const insights = buildInsights(await getInsightInputs(report));
  const grid = hourGrid(await classTimesHeld());
  const groups = (["fix", "watch", "good"] as const).map((tone) => ({ tone, items: insights.filter((i) => i.tone === tone) })).filter((g) => g.items.length > 0);

  return (
    <div className="grid grid-cols-1 gap-6">
      <p className="max-w-2xl text-small text-slate-400">
        Each check uses at least {MIN_SAMPLE} records from your school.
      </p>

      {groups.length === 0 ? (
        <Card className="text-small text-slate-400">No findings to report.</Card>
      ) : (
        groups.map((g) => (
          <section key={g.tone} aria-labelledby={`insights-${g.tone}`} className="grid grid-cols-1 gap-3">
            {/* The group carries the tone once (a dot and its word, with the count), so each finding below can lead with its own title. */}
            <h2 id={`insights-${g.tone}`} className="flex items-center gap-2 text-title font-semibold text-slate-50">
              <StatusDot tone={TONE_DOT[g.tone]} className="text-title font-semibold text-slate-50">
                {TONE[g.tone].label}
              </StatusDot>
              <span className={`rounded-full px-2 py-0.5 text-small font-semibold tabular-nums ${TONE[g.tone].chip}`}>{g.items.length}</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {g.items.map((i) => (
                <Card key={i.id} className="grid content-start gap-2">
                  <h3 className="text-body font-semibold text-slate-50">{i.title}</h3>
                  <p className="text-small text-slate-400">{i.evidence}</p>
                  {i.tryThis && <p className="text-small text-slate-300">{i.tryThis}</p>}
                  {(i.remind || i.link) && (
                    <div className="mt-1 flex flex-wrap items-center gap-3">
                      {/* The reminder the finding suggests is sent from here, not from another page (T38). */}
                      {i.remind && (
                        <BulkConfirmButton
                          label={i.remind.kind === "atRisk" ? "Send practice reminder" : "Send payment reminder"}
                          question={`Send the “${i.remind.title}” reminder to everyone it applies to? Anyone already reminded today is skipped.`}
                          confirmLabel="Yes, remind them"
                          onConfirm={sendAllFollowUpRemindersAction.bind(null, i.remind.kind)}
                        />
                      )}
                      {i.link && (
                        <Link href={i.link.href} className="tap inline-flex w-fit items-center gap-1 text-small font-medium text-slate-300 hover:text-slate-50">
                          {i.link.label}
                          <ChevronRight aria-hidden className="h-4 w-4" />
                        </Link>
                      )}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          </section>
        ))
      )}

      {/* When classes happen: every cell carries its number, the tint only repeats it. */}
      {grid.total >= 8 && (
        <section aria-labelledby="busy-hours" className="grid max-w-2xl grid-cols-1 gap-3">
          <h2 id="busy-hours" className="text-title font-semibold text-slate-50">When your classes happen</h2>
          <Card className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-small tabular-nums">
              <caption className="pb-2 text-left text-small text-slate-400">{grid.total} classes attended in the last 8 weeks, by day and starting hour (Eastern time).</caption>
              <thead>
                <tr>
                  <td />
                  {grid.hours.map((h) => (
                    <th key={h} scope="col" className="px-1 pb-1 text-center font-medium text-slate-400">{hourLabel(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.days.map((d) => (
                  <tr key={d.label}>
                    <th scope="row" className="pr-2 text-left font-medium text-slate-400">{d.label}</th>
                    {d.counts.map((n, i) => (
                      <td key={grid.hours[i]} className="h-9 min-w-10 rounded-md text-center text-slate-50" style={{ backgroundColor: n > 0 ? `rgb(var(--signal) / ${(0.12 + (n / grid.top) * 0.48).toFixed(2)})` : undefined }}>
                        {n > 0 ? n : <span className="text-slate-600">0</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>
      )}

      <details className="group max-w-2xl">
        <summary className="tap flex cursor-pointer list-none items-center gap-1.5 text-small font-medium text-slate-300 hover:text-slate-100 [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden className="h-4 w-4 transition-transform group-open:rotate-90" />
          What gets checked
        </summary>
        <ul className="mt-2 grid list-disc gap-1 pl-6 text-small text-slate-400">
          <li>The scale where the most students are stuck ({STALL_DAYS}+ days open, not finished)</li>
          <li>The quiz the fewest people pass on their first try</li>
          <li>A lesson finished far less often than the others in its scale</li>
          <li>Students who met their daily practice goal in the last 7 days and the previous 7 days</li>
          <li>No-shows, unmarked attendance and canceled classes in the last 30 days</li>
          <li>Thumbs up and down on Atom&apos;s answers in the last 30 days</li>
          <li>Plans started near or after a trial’s end, for trials still open or ended in the last 90 days</li>
          <li>Running plans with an overdue bill</li>
        </ul>
      </details>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Income: a year of approved payments by month, and the file for the accountant
// ---------------------------------------------------------------------------

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

async function IncomeView({ yearParam }: { yearParam?: string }) {
  const thisYear = Number(easternDay(new Date()).slice(0, 4));
  const asked = Number(yearParam);
  const year = Number.isInteger(asked) && asked >= 2020 && asked <= thisYear ? asked : thisYear;
  const [rows, before] = await Promise.all([getStudioPaidRows(year), getStudioPaidRows(year - 1)]);
  const months = monthsOfYear(rows, year);
  const lastYear = monthsOfYear(before, year - 1).reduce((n, m) => n + m.cents, 0);
  const payers = topPayers(rows, year);
  const total = months.reduce((n, m) => n + m.cents, 0);
  const count = months.reduce((n, m) => n + m.count, 0);
  const top = Math.max(1, ...months.map((m) => m.cents));
  const best = months.reduce((a, b) => (b.cents > a.cents ? b : a), months[0]);

  return (
    <div className="grid max-w-3xl grid-cols-1 gap-6">
      <nav aria-label="Year" className="flex gap-2">
        {[thisYear, thisYear - 1, thisYear - 2].map((y) => (
          <Link
            key={y}
            href={`/admin/security?section=data&tab=income&year=${y}`}
            aria-current={y === year ? "page" : undefined}
            className={`tap inline-flex items-center rounded-full px-3.5 py-1.5 text-small font-medium ${y === year ? "bg-slate-50/12 text-slate-50" : "text-slate-400 hover:text-slate-200"}`}
          >
            {y}
          </Link>
        ))}
      </nav>

      <Card>
        <p className="text-figure font-semibold tabular-nums leading-none text-slate-50">{usd(total)}</p>
        <p className="mt-2 text-small text-slate-400">
          Approved payments in {year}
          {count > 0 ? `: ${count} ${count === 1 ? "payment" : "payments"}, best month ${best.label} (${usd(best.cents)})` : ""}
          {lastYear > 0 ? `. All of ${year - 1}: ${usd(lastYear)}` : ""}
        </p>

        {/* The same twelve figures as a table, so the bars are not the only way to read them. */}
        <table className="mt-6 w-full text-small">
          <caption className="sr-only">Income by month in {year}</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Share of the best month</th>
              <th scope="col">Income</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.label}>
                <th scope="row" className="w-10 py-1.5 text-left font-medium text-slate-400">{m.label}</th>
                <td className="py-1.5 pr-3">
                  <span aria-hidden className="block h-2 rounded-full bg-slate-50/8">
                    <span className="block h-2 rounded-full bg-signal" style={{ width: `${m.cents > 0 ? Math.max(2, Math.round((m.cents / top) * 100)) : 0}%` }} />
                  </span>
                  <span className="sr-only">{Math.round((m.cents / top) * 100)}%</span>
                </td>
                <td className="w-24 py-1.5 text-right tabular-nums text-slate-50">{m.cents > 0 ? usd(m.cents) : <span className="text-slate-500">$0</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-6 flex flex-wrap gap-2">
          {count > 0 && (
            <a href={`/api/admin/income-export?year=${year}`} download className={buttonVariants({ variant: "secondary" })}>
              <Download aria-hidden className="mr-1.5 h-4 w-4" />
              Download {year} for your accountant
            </a>
          )}
          <a href={`/api/admin/classes-export?year=${year}`} download className={buttonVariants({ variant: "ghost" })}>
            <Download aria-hidden className="mr-1.5 h-4 w-4" />
            {year} classes
          </a>
        </div>
      </Card>

      {payers.length > 1 && (
        <Card>
          <h2 className="text-small font-semibold uppercase tracking-caps text-slate-400">Who paid the most in {year}</h2>
          <ol className="mt-2">
            {payers.map((p) => (
              <li key={p.who + p.cents} className="flex items-baseline justify-between gap-3 border-t border-slate-50/8 py-2 first:border-t-0">
                <span className="min-w-0 truncate text-body text-slate-50">{p.who}</span>
                <span className="shrink-0 text-small tabular-nums text-slate-300">
                  {usd(p.cents)} <span className="text-slate-500">in {p.count}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}
      <p className="text-small text-slate-400">Each payment counts on the day it was approved, Eastern time. Refunded payments are left out.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------

/** A headline figure: the number first and big, its label small and muted under it (the `dt` stays first in the markup). */
function Figure({ label, value }: { label: string; value: number }) {
  return (
    <Card className="flex min-w-0 flex-col-reverse gap-1 !p-4">
      <dt className="text-caption text-slate-500">{label}</dt>
      <dd className="text-headline font-semibold tabular-nums text-slate-50">{value}</dd>
    </Card>
  );
}

import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { PageBack } from "@/components/ui/BackLink";
import { PrintReceiptButton } from "@/components/billing/PrintReceiptButton";
import { ChevronLeft, ChevronRight } from "@/components/ui/appIcons";
import { easternDay } from "@/lib/incomeYear";
import { reportMonth } from "@/lib/progressReport";
import { getProgressReport, reportViewer } from "@/lib/progressReportData";

export const metadata = { title: "Progress report" };

const when = (d: Date) => d.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const day = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

/**
 * A student's month on one page, to read or print (2026-12-31): the student's own, a linked parent's view of their kid
 * (`?user=`), or the studio's view of anyone. Anyone else gets a 404.
 */
export default async function ProgressPage(props: { searchParams: Promise<{ month?: string; user?: string }> }) {
  const sp = await props.searchParams;
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/progress");
  const studentId = typeof sp.user === "string" && sp.user ? sp.user.slice(0, 64) : session.user.id;
  const viewer = await reportViewer({ id: session.user.id, role: session.user.role }, studentId);
  if (!viewer) notFound();
  const month = reportMonth(sp.month, easternDay(new Date()));
  const report = await getProgressReport(studentId, month, viewer);
  if (!report) notFound();

  const who = viewer === "self" ? "" : `&user=${encodeURIComponent(studentId)}`;
  const back = viewer === "parent" ? `/parent/${studentId}` : viewer === "studio" ? `/admin/users/${studentId}` : "/profile";
  const step = "tap inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-300 hover:bg-slate-50/8 hover:text-slate-50";
  const heading = "mt-7 text-small font-medium text-slate-400";

  return (
    <div className="mx-auto max-w-xl">
      <PageBack href={back} className="mb-4" />

      <nav aria-label="Month" className="mb-4 flex items-center gap-1 print:hidden">
        <Link href={`/progress?month=${month.prev}${who}`} aria-label="The month before" className={step}>
          <ChevronLeft aria-hidden className="h-5 w-5" />
        </Link>
        <span className="min-w-36 text-center text-body font-medium text-slate-50">{month.label}</span>
        {month.next ? (
          <Link href={`/progress?month=${month.next}${who}`} aria-label="The month after" className={step}>
            <ChevronRight aria-hidden className="h-5 w-5" />
          </Link>
        ) : (
          <span className="h-9 w-9" />
        )}
      </nav>

      <article aria-labelledby="report-title" className="print-only-receipt rounded-card bg-neu-base p-6 sm:p-8">
        <header className="flex items-center gap-3">
          <Image src="/logo-mark.png" alt="" width={40} height={40} className="rounded-xl" />
          <p className="text-body font-semibold text-slate-50">Bass Note Piano</p>
        </header>

        <p className="mt-8 text-small font-medium text-slate-400">Progress report, {month.label}</p>
        <h1 id="report-title" className="mt-1 text-headline font-semibold text-slate-50">
          {report.name}
        </h1>
        {report.summary && <p className="mt-2 text-body text-slate-300">{report.summary}</p>}

        <h2 className={heading}>Classes</h2>
        {report.classes.length === 0 ? (
          <p className="mt-1 text-body text-slate-400">No classes this month.</p>
        ) : (
          <ul className="mt-1">
            {report.classes.map((c) => (
              <li key={c.id} className="flex items-baseline justify-between gap-3 border-t border-slate-50/8 py-2 first:border-t-0">
                <span className="tabular-nums text-slate-50">{when(c.at)} ET</span>
                <span className={c.outcome === "Absent" ? "text-red-300" : c.outcome === "Came" ? "text-slate-50" : "text-slate-400"}>{c.outcome}</span>
              </li>
            ))}
          </ul>
        )}

        <h2 className={heading}>Practice</h2>
        <p className="mt-1 text-body text-slate-50">
          {report.practice.days === 0 && report.practice.minutes === 0
            ? "No practice recorded this month."
            : `${report.practice.days} full practice ${report.practice.days === 1 ? "day" : "days"}, ${report.practice.minutes} ${report.practice.minutes === 1 ? "minute" : "minutes"} in all.`}
        </p>

        <h2 className={heading}>Scales</h2>
        <ul className="mt-1 text-body text-slate-50">
          {report.finished.map((s) => (
            <li key={s}>Finished {s}</li>
          ))}
          {report.current ? <li>Working on {report.current}</li> : report.finished.length === 0 && <li className="text-slate-400">No scale open yet.</li>}
        </ul>

        <h2 className={heading}>Songs learned</h2>
        {report.songs.length === 0 ? (
          <p className="mt-1 text-body text-slate-400">{report.songsTotal > 0 ? `None this month. ${report.songsTotal} so far.` : "None yet."}</p>
        ) : (
          <>
            <ul className="mt-1 text-body text-slate-50">
              {report.songs.map((s) => (
                <li key={s.id}>{s.title}</li>
              ))}
            </ul>
            <p className="mt-1 text-small text-slate-400">{report.songsTotal} so far.</p>
          </>
        )}

        {report.notes && report.notes.length > 0 && (
          <>
            <h2 className={heading}>From the teacher</h2>
            <ul className="mt-1 grid gap-3">
              {report.notes.map((n) => (
                <li key={n.id}>
                  <p className="whitespace-pre-line text-body text-slate-50">{n.body}</p>
                  <p className="text-small text-slate-500">{day(n.at)}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </article>

      <div className="mt-5 print:hidden">
        <PrintReceiptButton />
      </div>
    </div>
  );
}

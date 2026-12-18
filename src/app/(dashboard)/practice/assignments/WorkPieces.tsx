import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ChevronRight } from "@/components/ui/appIcons";
import { type StudentWork, WORK_PER_PAGE } from "@/lib/assignments";
import { instrumentLabels, practiceChoice, studentInbox } from "@/lib/assignmentCatalog";
import "./assignments.css";

const date = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium", timeZone: "America/New_York",
});
const clock = new Intl.DateTimeFormat("en-US", {
  hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short",
});

export function workTitle(item: StudentWork) {
  const choice = practiceChoice(item.exerciseId);
  return choice ? instrumentLabels[choice.instrument] + " · " + choice.title : "Practice assignment";
}

export function resultLine(result: NonNullable<StudentWork["attempt"]>) {
  const accuracy = Math.round(100 * result.correct / Math.max(1, result.attempts));
  return `${accuracy}% · ${result.correct} of ${result.attempts} notes · ${result.mode === "memory" ? "From memory" : "Guided"} · ${date.format(result.createdAt)}, ${clock.format(result.createdAt)}`;
}

export function PageLinks({ page, count, url }: { page: number; count: number; url: string }) {
  if (!page && count <= WORK_PER_PAGE) return null;
  const href = (p: number) => url + (url.includes("?") ? "&" : "?") + "page=" + (p + 1);
  return (
    <nav className="work-pager" aria-label="Assignment pages">
      {page > 0 && <Link className="work-link" href={href(page - 1)}><ArrowLeft aria-hidden /> Previous</Link>}
      <span>Page {page + 1}</span>
      {count > WORK_PER_PAGE && <Link className="work-link" href={href(page + 1)}>Next <ArrowRight aria-hidden /></Link>}
    </nav>
  );
}

export function pageIndex(input?: string) {
  return typeof input === "string" && /^[1-9]\d{0,4}$/.test(input) ? Number(input) - 1 : 0;
}

export function WorkStatus({ item, teacher = false, confirmed = false }: {
  item: StudentWork;
  teacher?: boolean;
  confirmed?: boolean;
}) {
  const phase = item.reviewedAt ? "reviewed" : item.submittedAt ? "sent" : "open";
  const label = teacher ? { reviewed: "Reviewed", sent: "To review", open: "Assigned" } : { reviewed: "Feedback", sent: "With teacher", open: "To do" };
  const at = item.reviewedAt ?? item.submittedAt ?? item.createdAt;
  return (
    <div className="work-status" role={confirmed ? "status" : undefined}>
      <span data-action={teacher ? phase === "sent" : phase === "open"}>
        {confirmed && <Check size={16} aria-hidden />}
        {label[phase]}
        {confirmed && <span className="sr-only"> {workTitle(item)}</span>}
      </span>
      <time dateTime={at.toISOString()}>{date.format(at)}</time>
    </div>
  );
}

export function AssignmentRow({ item }: { item: StudentWork }) {
  return (
    <Link href={studentInbox + "?id=" + encodeURIComponent(item.id)} className="work-row">
      <div>
        <WorkStatus item={item} />
        <h2>{workTitle(item)}</h2>
        <p>{item.feedback ?? item.instruction}</p>
      </div>
      <ChevronRight aria-hidden size={19} />
    </Link>
  );
}

export function Discussion({ item, teacher = false }: { item: StudentWork; teacher?: boolean }) {
  return (
    <div className="work-discussion">
      <p>{item.instruction}</p>
      {item.submittedAt && (
        <section>
          <h3>{teacher ? "Student’s work" : "Your work"} <time dateTime={item.submittedAt.toISOString()}>{date.format(item.submittedAt)}</time></h3>
          {item.response && <p>{item.response}</p>}
          {item.attempt && <p className="work-result">{resultLine(item.attempt)}</p>}
        </section>
      )}
      {item.reviewedAt && (
        <section>
          <h3>{teacher ? "Your feedback" : "Teacher feedback"} <time dateTime={item.reviewedAt.toISOString()}>{date.format(item.reviewedAt)}</time></h3>
          <p>{item.feedback}</p>
        </section>
      )}
    </div>
  );
}

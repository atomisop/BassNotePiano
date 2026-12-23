import { shownEmail } from "@/lib/planOfferRules";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Plus } from "@/components/ui/appIcons";
import { buttonVariants } from "@/components/ui/button";
import { getServerAuthSession } from "@/lib/auth";
import { getTeacherWork, WORK_PER_PAGE, type WorkState } from "@/lib/assignments";
import { assignmentInbox } from "@/lib/assignmentCatalog";
import { prisma } from "@/lib/prisma";
import { NewAssignment } from "./NewAssignment";
import { WorkForm, WithdrawButton } from "../../practice/assignments/WorkForm";
import { Discussion, PageLinks, WorkStatus, pageIndex, workTitle } from "../../practice/assignments/WorkPieces";

export type WorkFilters = { student?: string; assigned?: string; state?: string; page?: string; new?: string; from?: string; q?: string };

const filters: { value?: WorkState; label: string }[] = [
  { label: "All" },
  { value: "submitted", label: "To review" },
  { value: "open", label: "Assigned" },
  { value: "reviewed", label: "Reviewed" },
];

export async function AssignmentsView({ params }: { params: WorkFilters }) {
  const session = await getServerAuthSession();
  if (session?.user?.role !== "ADMIN") redirect("/dashboard");
  const teacher = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true } });
  if (teacher?.role !== "ADMIN") redirect("/dashboard");

  const state = filters.find((f) => f.value === params.state)?.value;
  const page = pageIndex(params.page);
  const { student: studentId } = params;
  if (studentId !== undefined && (typeof studentId !== "string" || !studentId || studentId.length > 128)) notFound();
  const student = studentId ? await prisma.user.findFirst({
    where: { id: studentId, role: "STUDENT" }, select: { id: true, name: true, email: true },
  }) : null;
  if (studentId && !student) notFound();
  if (params.new === "1") return (
    <div className="work-space work-teacher">
      <h1 className="text-hero">New assignment</h1>
      <NewAssignment
        key={student?.id ?? "choose"}
        initial={student}
        fromProfile={params.from === "profile"}
      />
    </div>
  );
  const query = !studentId && typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const work = await getTeacherWork(session.user.id, { studentId, page, state, query });
  const person = studentId ? "&student=" + encodeURIComponent(studentId) : "";
  const url = (filter?: WorkState, clear = false) => assignmentInbox + (filter ? "&state=" + filter : "") +
    (clear ? "" : person + (query ? "&q=" + encodeURIComponent(query) : ""));

  return (
    <div className="work-space work-teacher">
      <header className="work-heading">
        <h1 className="admin-page-title text-hero">Assignments</h1>
        <Link className={buttonVariants({ variant: "primary", size: "sm" })} href={assignmentInbox + "&new=1" + person}>
          <Plus aria-hidden size={16} /> New assignment
        </Link>
      </header>
      {student ? (
        <div className="work-person">
          <Link className="work-player" href={"/admin/users/" + encodeURIComponent(student.id)}>
            {student.name && <strong>{student.name}</strong>}<small>{shownEmail(student.email)}</small>
          </Link>
          <Link className="work-link" href={url(state, true)}>All students</Link>
        </div>
      ) : (
        <form action="/admin/lessons" method="get" role="search" aria-label="Find assignments" className="work-search">
          <input type="hidden" name="section" value="assignments" />
          {state && <input type="hidden" name="state" value={state} />}
          <input data-bare type="search" name="q" key={query} defaultValue={query} maxLength={100} placeholder="Student name or email" aria-label="Student name or email" />
          <button className="work-link" type="submit">Search</button>
          {query && <Link className="work-link" href={url(state, true)}>Clear</Link>}
        </form>
      )}
      <nav className="work-tabs" aria-label="Assignment status">
        {filters.map(({ value, label }) => (
          <Link key={label} href={url(value)} aria-current={state === value ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
      {work.length === 0 && (
        <div className="work-empty">
          <h2>{query ? "No matching assignments" : state === "submitted" ? "Nothing to review" : state === "reviewed" ? "No reviewed assignments" : page ? "No more assignments" : state === "open" ? "No open assignments" : "No assignments yet"}</h2>
          {(query || state || student) && <Link className="work-link" href={assignmentInbox}>Show all assignments</Link>}
        </div>
      )}
      <ul className="work-reviews">
        {work.slice(0, WORK_PER_PAGE).map((item) => (
          <li key={item.id}>
            <article className="work-sheet">
              {student ? (
                <WorkStatus item={item} teacher confirmed={state === "open" && params.assigned === item.id} />
              ) : (
                <div className="work-person">
                  <Link className="work-player" href={assignmentInbox + "&student=" + encodeURIComponent(item.student.id)}>
                    {item.student.name && <strong>{item.student.name}</strong>}
                    <small>{shownEmail(item.student.email)}</small>
                  </Link>
                  <WorkStatus item={item} teacher />
                </div>
              )}
              <h2>{workTitle(item)}</h2>
              <Discussion item={item} teacher />
              {!item.submittedAt ? <WithdrawButton id={item.id} /> : !item.reviewedAt && <WorkForm teacher id={item.id} />}
            </article>
          </li>
        ))}
      </ul>
      <PageLinks page={page} count={work.length} url={url(state)} />
    </div>
  );
}

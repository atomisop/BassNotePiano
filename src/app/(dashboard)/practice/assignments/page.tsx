import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { WideLayout } from "@/components/layout/PageLayouts";
import { ArrowLeft } from "@/components/ui/appIcons";
import { buttonVariants } from "@/components/ui/button";
import { getServerAuthSession } from "@/lib/auth";
import { currentAssignment, getStudentWork, latestShareableResult, WORK_PER_PAGE } from "@/lib/assignments";
import { practiceChoice, practiceLink, studentInbox } from "@/lib/assignmentCatalog";
import { PracticeHeader } from "../PracticeHeader";
import { WorkForm } from "./WorkForm";
import { AssignmentRow, Discussion, PageLinks, WorkStatus, pageIndex, resultLine, workTitle } from "./WorkPieces";

export const metadata = { title: "Assignments" };

export default async function AssignmentPage({ searchParams }: { searchParams: Promise<{ id?: string; page?: string }> }) {
  const session = await getServerAuthSession();
  if (!session?.user?.id) redirect("/login?callbackUrl=/practice/assignments");
  const { id, page: pageParam } = await searchParams;
  const student = session.user.id;
  const page = pageIndex(pageParam);
  if (id !== undefined && (typeof id !== "string" || !id || id.length > 128)) notFound();
  const item = id ? await currentAssignment(student, id) : null;
  if (id && !item) notFound();
  const items = !item ? await getStudentWork(student, page) : [];
  const result = item && !item.submittedAt && practiceChoice(item.exerciseId)?.scored
    ? await latestShareableResult(student, item.id) : null;
  return (
    <WideLayout>
      <div className="practice-space">
        <PracticeHeader assignments />
        <div className="work-space work-student">
          {item ? (
            <>
              <Link className="work-link work-back" href={studentInbox}><ArrowLeft aria-hidden /> All assignments</Link>
              <article className="work-sheet">
                <WorkStatus item={item} />
                <h2>{workTitle(item)}</h2>
                <Discussion item={item} />
                {practiceChoice(item.exerciseId) && (
                  <Link className={buttonVariants({ variant: item.submittedAt || result ? "secondary" : "primary" })} href={practiceLink(item)}>
                    {item.submittedAt || result ? "Practice again" : "Start practice"}
                  </Link>
                )}
                {!item.submittedAt && <WorkForm key={item.id} id={item.id} result={result && { id: result.id, label: resultLine(result) }} />}
              </article>
            </>
          ) : (
            <>
              {items.length ? (
                <ul className="work-list">
                  {items.slice(0, WORK_PER_PAGE).map((entry) => <li key={entry.id}><AssignmentRow item={entry} /></li>)}
                </ul>
              ) : (
                <div className="work-empty">
                  <h2>{page ? "No more assignments" : "No assignments yet"}</h2>
                  <p>Exercises from your teacher and feedback on your playing will appear here.</p>
                  <Link className="work-link" href="/practice">Go to finger exercises</Link>
                </div>
              )}
              <PageLinks page={page} count={items.length} url={studentInbox} />
            </>
          )}
        </div>
      </div>
    </WideLayout>
  );
}

import Link from "next/link";
import { ClipboardList, Music2, Timer } from "@/components/ui/appIcons";
import "./practice.css";

export function PracticeHeader({ piano = false, assignments = false }: { piano?: boolean; assignments?: boolean }) {
  return (
    <div className="practice-head">
      <h1 className="text-hero">{assignments ? "Assignments" : piano ? "Piano practice" : "Practice"}</h1>
      <nav aria-label="Practice tools">
        <Link href="/practice" aria-label="Finger exercises" aria-current={!piano && !assignments ? "page" : undefined}>
          <Timer aria-hidden /><span><span className="practice-extra">Finger </span>Exercises</span>
        </Link>
        <Link href="/practice/piano" aria-label="Virtual piano" aria-current={piano ? "page" : undefined}>
          <Music2 aria-hidden /><span><span className="practice-extra">Virtual </span>Piano</span>
        </Link>
        <Link href="/practice/assignments" aria-current={assignments ? "page" : undefined}>
          <ClipboardList aria-hidden /> Assignments
        </Link>
      </nav>
    </div>
  );
}

export type PlayerTask = { id: string; instruction: string; exerciseId: string; submitted: boolean };

export function assignmentDetail(id: string) {
  return "/practice/assignments?id=" + encodeURIComponent(id);
}

export function TeacherCue({ task }: { task: PlayerTask }) {
  return (
    <div className="practice-cue">
      <details>
        <summary>Teacher’s instructions</summary>
        <p>{task.instruction}</p>
      </details>
      <Link prefetch={false} href={assignmentDetail(task.id)}>{task.submitted ? "View work" : "Send work"}</Link>
    </div>
  );
}

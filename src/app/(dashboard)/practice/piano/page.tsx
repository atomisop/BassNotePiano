import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { WideLayout } from "@/components/layout/PageLayouts";
import { getPianoBests } from "@/lib/piano/attempts";
import { WARM_UP, pianoExercise } from "@/lib/piano/exercises";
import { assignedExercise } from "../assignedExercise";
import { PianoLesson } from "./PianoLesson";

export const metadata = { title: "Piano practice" };

export default async function PianoPracticePage({ searchParams }: { searchParams: Promise<{ study?: string; mode?: string; assignment?: string }> }) {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/practice/piano");
  const params = await searchParams;
  const task = await assignedExercise(session.user.id, params.assignment, true);
  const exercise = pianoExercise(task?.exerciseId ?? params.study) ?? WARM_UP;
  const mode = !task && params.mode === "memory" && params.study === exercise.id ? "memory" : "guided";
  return (
    <WideLayout>
      <PianoLesson key={task?.id ?? exercise.id + ":" + mode} initialMode={mode} task={task} studyId={exercise.id} initialBest={await getPianoBests(session.user.id, exercise.id)} />
    </WideLayout>
  );
}

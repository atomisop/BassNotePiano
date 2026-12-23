import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getFingerPracticeStatus } from "@/lib/fingerPractice";
import { getRoadmap } from "@/lib/access";
import { resolveNextStep } from "@/lib/next-step";
import { WideLayout } from "@/components/layout/PageLayouts";
import { safePracticeNext } from "@/lib/fingerPracticeConstants";
import { assignedExercise } from "./assignedExercise";
import { DuetLesson } from "./DuetLesson";
import { PracticeClient } from "./PracticeClient";
import { practiceBeatAction } from "./actions";

export const metadata = { title: "Finger practice" };

export default async function PracticePage(props: { searchParams: Promise<{ next?: string; assignment?: string; duet?: string }> }) {
  const searchParams = await props.searchParams;
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/practice");

  const [status, task, user] = await Promise.all([
    getFingerPracticeStatus(session.user.id),
    assignedExercise(session.user.id, searchParams.assignment, false),
    prisma.user.findUnique({ where: { id: session.user.id }, select: { primaryInstrument: true } }),
  ]);

  // Most ways in (practice reminders, the banner, the dock) carry no ?next. Then the lesson to go on to is the student's own
  // current one, so the button after the 10 minutes says "Continue to your lesson" and opens it, wherever they came from.
  const duet = searchParams.duet;
  if (task?.duetRoot || (!task && (duet === "PIANO" || duet === "BASS" || duet === "GUITAR"))) {
    const instrument = task?.instrument ?? (duet === "GUITAR" || duet === "BASS" ? duet : "PIANO");
    return (
      <WideLayout>
        <DuetLesson key={task?.id ?? instrument} task={task} initialInstrument={instrument} initialRoot={task?.duetRoot ?? "C"} />
      </WideLayout>
    );
  }
  const nextHref = safePracticeNext(searchParams.next) ?? safePracticeNext(resolveNextStep(await getRoadmap(session.user.id)).href);

  return (
    <WideLayout>
      <PracticeClient
        key={task?.id ?? "independent"}
        task={task}
        initialStatus={status}
        defaultInstrument={task?.instrument ?? (user?.primaryInstrument === "GUITAR" || user?.primaryInstrument === "BASS" ? user.primaryInstrument : "PIANO")}
        onBeat={practiceBeatAction}
        nextHref={nextHref}
      />
      {/* The metronome on its own, without opening a scale. */}
      <p className="mt-6 text-small text-slate-400">
        Need only a beat?{" "}
        <Link href="/practice/metronome" className="font-medium text-slate-50 underline underline-offset-2">
          Open the metronome
        </Link>
      </p>
    </WideLayout>
  );
}

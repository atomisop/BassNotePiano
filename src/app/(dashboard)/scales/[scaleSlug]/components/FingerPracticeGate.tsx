import Link from "next/link";
import { Card, Eyebrow } from "@/components/ui/Card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { minutesLeft, practiceHref } from "@/lib/fingerPracticeConstants";
import { PageBack } from "@/components/ui/BackLink";

/** Shown in place of a lesson until today's 10 minutes of finger exercises are done. */
export function FingerPracticeGate({
  todaySeconds,
  goalSeconds,
  streak,
  returnTo,
  scaleLabel,
}: {
  todaySeconds: number;
  goalSeconds: number;
  streak: number;
  /** This lesson's own path, so the practice screen can bring the student straight back. */
  returnTo: string;
  /** The scale the student opened, named above the gate so they know where they are (audit S5-16). */
  scaleLabel: string;
}) {
  const left = minutesLeft(todaySeconds, goalSeconds);
  const started = todaySeconds > 0;
  return (
    <div className="mx-auto max-w-xl py-6">
      <PageBack href="/roadmap" />
      <p className="mt-2 text-small font-medium text-slate-400">{scaleLabel}</p>
      <Card className="mt-4">
        <Eyebrow>Daily finger exercises</Eyebrow>
        <h1 className="mt-2 text-title font-semibold text-slate-50">
          {started ? `${left} minute${left === 1 ? "" : "s"} left` : "Warm up before your lesson"}
        </h1>
        <p className="mt-3 text-small text-slate-300">
          {started ? "Finish your warm-up to open this lesson." : `Practice for ${left} minutes to open today’s lessons.`}
        </p>
        <progress className="mt-4 block h-1.5 w-full accent-signal" value={todaySeconds} max={goalSeconds} aria-label="Today's finger practice" />
        {streak > 0 && <p className="mt-1 text-small text-slate-500">{streak}-day streak</p>}
        <Link href={practiceHref(returnTo)} className={cn(buttonVariants(), "mt-5")}>
          {started ? "Continue practice" : "Start practice"}
        </Link>
        <p className="mt-3 flex items-center gap-1 text-small text-slate-500">
          The timer pauses when you leave the practice screen.
        </p>
      </Card>
    </div>
  );
}

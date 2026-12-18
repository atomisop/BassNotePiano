import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getServerAuthSession } from "@/lib/auth";
import { getRoadmap } from "@/lib/access";
import { SCALE_VIEW_COOKIE, parseScaleView } from "@/lib/scaleView";
import { roadmapsForViewer } from "@/lib/roadmaps";
import { FIRST_ROADMAP_ID, summarizeRoadmaps } from "@/lib/roadmapRules";
import { ScaleRoadmap } from "@/components/progression/ScaleRoadmap";
import { ScaleTrace } from "@/components/progression/ScaleTrace";
import { WideLayout } from "@/components/layout/PageLayouts";
import { RoadmapPicker } from "@/components/home/RoadmapPicker";
import { HeroBand } from "@/components/ui/HeroBand";
import { buttonVariants } from "@/components/ui/button";
import { ArrowRight } from "@/components/ui/appIcons";
import { ctaLabel } from "@/lib/ctaLabel";
import { summariseProgress } from "@/lib/next-step";

/**
 * The Roadmap screen: the course itself and nothing else. A plain header (the roadmap's name), the band carrying the scale you are
 * on with its button on the sheet, the strip of roadmaps when there is more than one, and the chosen roadmap's scales. The greeting and the day's cards (next step, practice, next
 * class, progress, getting started, teacher notes) live on Home.
 */
export default async function RoadmapView({ roadmapSlug }: { roadmapSlug?: string } = {}) {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/roadmap");

  const [allScales, roadmapList] = await Promise.all([getRoadmap(session.user.id), roadmapsForViewer(session.user.role === "ADMIN")]);

  // The roadmap on screen: the one asked for (?roadmap=slug), else the one the student is on now.
  const { byId: roadmapSummaries, currentId } = summarizeRoadmaps(
    roadmapList,
    allScales.map((s) => ({ roadmapId: s.scaleGroup.roadmapId, status: s.status, canAccess: s.canAccess })),
  );
  const selected = roadmapList.find((r) => r.slug === roadmapSlug) ?? roadmapList.find((r) => r.id === currentId) ?? roadmapList[0] ?? null;
  const roadmap = selected ? allScales.filter((s) => (s.scaleGroup.roadmapId ?? FIRST_ROADMAP_ID) === selected.id) : allScales;
  const selectedIndex = selected ? roadmapList.indexOf(selected) : -1;
  const selectedLocked = selected ? !roadmapSummaries.get(selected.id)?.open : false;

  // The one fact of this screen: the scale you are on (the same one the scale cards light up), and how far along the roadmap you are.
  const current = roadmap.find((s) => s.canAccess && s.status !== "COMPLETED") ?? null;
  const upNext = current ?? roadmap.find((s) => s.status !== "COMPLETED") ?? null;
  // The same figure Home shows (checklist steps done), so "Scales 22%" on Home and here never disagree (audit G18).
  const { percent, itemsDone, itemsTotal, completedScales } = summariseProgress(roadmap);
  const stepCount = `${itemsDone} of ${itemsTotal} steps`;
  const waitsForPrevious = selectedLocked && selectedIndex > 0;

  return (
    <WideLayout className="course-map">
      <div className="grid grid-cols-1 gap-y-5">
        <div className="course-heading">
          <h1 className="text-hero">Roadmap</h1>
          {roadmap.length > 0 && (
            <div className="course-progress">
              <div className="flex items-center justify-between gap-3 text-small text-slate-300">
                <span>{stepCount}</span>
                <strong className="tabular-nums">{percent}%</strong>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-50/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={stepCount} aria-label="Roadmap progress">
                <div className="h-full rounded-full bg-signal" style={{ width: `${percent}%` }} />
              </div>
            </div>
          )}
        </div>
        {roadmap.length === 0 ? (
          <HeroBand eyebrow={selected?.name ?? "Roadmap"} title="No scales yet" artwork={selected?.artwork} />
        ) : waitsForPrevious && !current ? (
          <HeroBand
            eyebrow="Locked for now"
            title={`Opens after you finish ${roadmapList[selectedIndex - 1].name}`}
            meta="Your teacher opens its first scale then."
            artwork={selected?.artwork}
          />
        ) : upNext ? (
          <section className="course-step">
            <div>
              <p className="session-kicker">
                {current ? "Up next" : "Locked"} · {upNext.scaleGroup.code}
              </p>
              <h2>{upNext.scaleGroup.title}</h2>
              {current ? (
                <ol aria-label="Steps" className="scale-steps">
                  {["Lessons", "Practice", "Quiz"].map((name, i) => {
                    const done = [current.moduleRead, current.practiceCompleted, current.quizPassed];
                    return (
                      <li key={name} aria-current={done.indexOf(false) === i ? "step" : undefined} data-done={done[i]}>
                        {done[i] && <span className="sr-only">Finished </span>}{name}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="mt-2 text-sm text-slate-300">
                  {upNext.lockedBecause === "not-yet-approved" ? "Your teacher opens the next scale. You can review your earlier lessons anytime." : "Open this scale to see how to get access."}
                </p>
              )}
              <Link href={`/scales/${upNext.scaleGroup.slug}`} className={buttonVariants({ variant: current ? "primary" : "secondary", className: "mt-5 w-full sm:w-auto" })}>
                {current ? (ctaLabel(current) === "Start" ? "Start scale" : ctaLabel(current)) : "View scale"}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </div>
            <ScaleTrace formula={upNext.scaleGroup.formula} />
          </section>
        ) : (
          <HeroBand eyebrow="Roadmap complete" title={`${completedScales} ${completedScales === 1 ? "scale" : "scales"} finished`} artwork={selected?.artwork} />
        )}

        {roadmapList.length > 1 && selected && (
          <RoadmapPicker
            selectedId={selected.id}
            roadmaps={roadmapList.map((r) => ({ id: r.id, slug: r.slug, name: r.name, artwork: r.artwork, visible: r.visible, summary: roadmapSummaries.get(r.id)! }))}
          />
        )}

        <div>
          <h2 className="mb-2 text-title">{selected?.name ?? "Scales"}</h2>
          <ScaleRoadmap
            roadmap={roadmap}
            artBase={process.env.R2_PUBLIC_URL ? `${process.env.R2_PUBLIC_URL.replace(/\/$/, "")}/scale-art` : null}
            initialView={parseScaleView((await cookies()).get(SCALE_VIEW_COOKIE)?.value) ?? "grid"}
          />
        </div>
      </div>
    </WideLayout>
  );
}

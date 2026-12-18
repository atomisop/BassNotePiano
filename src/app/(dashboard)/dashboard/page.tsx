import "./home.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { ArrowRight, CalendarCheck, Check, Clock, Flame, Lightbulb, Map, Music2, Trophy, Users, Video } from "@/components/ui/appIcons";
import { getServerAuthSession } from "@/lib/auth";
import { getHomeData, type HomeChild } from "@/lib/homeData";
import { getWeeklyLeaderboard } from "@/lib/leaderboard";
import { DAILY_GOAL_SECONDS, etDayKey } from "@/lib/fingerPractice";
import { ClassRefresh } from "@/components/lessons/ClassRefresh";
import { WEEKLY_GOAL_MINUTES, joinReadiness, weekStartKey } from "@/lib/homeRules";
import { formatEtDateTime, formatEtShort } from "@/lib/classScheduleLabels";
import { formatCredits } from "@/lib/classCreditPricing";
import { currentAssignment } from "@/lib/assignments";
import { AssignmentRow } from "../practice/assignments/WorkPieces";
import { TeacherNotesCard } from "@/components/dashboard/TeacherNotesCard";
import { DISCORD_INVITE_URL, discordChannelUrl } from "@/lib/discord";
import { cn } from "@/lib/utils";
import { WideLayout } from "@/components/layout/PageLayouts";
import { TodayGreeting } from "@/components/dashboard/TodayGreeting";
import { buttonVariants } from "@/components/ui/button";
import { JoinClassButton } from "@/components/lessons/JoinClassButton";
import { CelebrationCard } from "@/components/home/CelebrationCard";
import { BadgesSheetButton } from "@/components/home/BadgesSheetButton";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeRow, HomeRows } from "@/components/home/HomeRow";
import { homePreview } from "@/lib/homePreview";
import { PathCard } from "@/components/home/ShelfCards";
import { Shelf, ShelfItem } from "@/components/ui/Shelf";
import { BADGES } from "@/lib/badges";
import { ParentRequestCard } from "@/components/home/ParentRequestCard";

export const metadata = { title: "Home" };

/** "in 3 days", "tomorrow", "in 2 hours", "starting now". */
async function HomeAssignment({ studentId }: { studentId: string }) {
  const work = await currentAssignment(studentId);
  if (!work) return null;
  const recent = Date.now() - 7 * 86_400_000;
  if (work.submittedAt && (work.reviewedAt ?? work.submittedAt).getTime() < recent) return null;
  return (
    <section className="work-home" aria-label="Practice assignment">
      <AssignmentRow item={work} />
    </section>
  );
}

/**
 * Home: a welcome and the one thing to do today, as one hero and quiet rows (2026-10-30, the owner picked "one hero, then rows"). A new account (no plan, no trial) gets the free trial class and how the studio
 * works; a parent who only manages children gets Parent mode and their
 * children instead of a trial pitch; a student gets today's step, their roadmap, the next class, practice, a tip and their friends, plus
 * their children when they are a parent too. A parent asking to link shows on top with Accept and Decline. The course itself lives on
 * the Roadmap screen (/roadmap). Design: docs/superpowers/specs/2026-10-29-new-home-and-roadmaps-design.md.
 */
export default async function HomePage() {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/dashboard");
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const data = await getHomeData({ id: session.user.id, role: session.user.role, email: session.user.email ?? null });

  // The greeting stays put while the page scrolls under it (every page's heading does), so it sits above both columns.
  const greeting = (
    <div data-deck-header className="deck-header -mt-4 pt-8 md:pt-10 lg:pb-6">
      <TodayGreeting name={data.name} />
    </div>
  );

  if (data.isNew) {
    const parentOnly = data.children.length > 0;
    return (
      <WideLayout className="learner-home">
        {greeting}
        {/* One column for a new student (the hero, then the three things the studio is, one tap each); a parent who only manages
            children gets them beside it on a computer. */}
        <div className={cn("grid grid-cols-1 gap-8", parentOnly ? "home-columns" : "max-w-4xl")}>
          <div className="grid min-w-0 grid-cols-1 gap-6">
            {data.parentRequests.length > 0 && <ParentRequestCard requests={data.parentRequests} />}
            <HomeHero
              instrument={data.instrument}
              eyebrow={data.hasActivePlan ? "Weekly lessons" : parentOnly ? "Your family" : data.trialEnded ? "Free trial" : "Start here"}
              title={data.nextStep.action}
              detail={data.nextStep.detail}
              actions={
                <>
                  <Link href={data.nextStep.href} className={buttonVariants({ size: "lg" })}>
                    {data.nextStep.cta}
                    <ArrowRight aria-hidden className="h-4 w-4" />
                  </Link>
                  {data.nextStep.secondary && (
                    <Link href={data.nextStep.secondary.href} className={buttonVariants({ variant: "secondary", size: "lg" })}>
                      {data.nextStep.secondary.cta}
                    </Link>
                  )}
                </>
              }
            />
            {/* No "How it works" cards here: a signed-in person is past the pitch, and the hero already names the one way on (G17, U35). */}
            {!parentOnly && <TipLine tip={data.tip} />}
          </div>
          {parentOnly && (
            <div className="grid min-w-0 grid-cols-1 gap-8">
              {/* The hero's button already opens Parent mode, so the rows do not offer it a second time (U35). */}
              <ChildrenRows kids={data.children} parentModeLink={false} />
              <TipLine tip={data.tip} />
            </div>
          )}
        </div>
      </WideLayout>
    );
  }

  const { practice, nextClass } = data;
  const board = await getWeeklyLeaderboard(session.user.id);
  const myRow = board.rows.find((r) => r.userId === session.user.id) ?? null;
  const leader = board.rows[0] ?? null;
  const now = new Date();
  const nextWeek = nextClass && weekStartKey(etDayKey(nextClass.scheduledAt)) !== weekStartKey(etDayKey(now));
  const readiness = nextClass && joinReadiness({ scheduledAt: nextClass.scheduledAt, inPerson: nextClass.inPerson, now });
  const joinNow = !!readiness?.ready;
  const minutesLeft = Math.max(0, Math.ceil((DAILY_GOAL_SECONDS - practice.todaySeconds) / 60));
  const preview = joinNow ? undefined : homePreview(data.nextStep, data.instrument);
  const warmup = preview?.exercise;
  const roadmap = data.roadmap.name === "Scales" ? "Roadmap" : data.roadmap.name;
  const credits = `${formatCredits(data.credits)} ${data.credits === 1 ? "credit" : "credits"}`;

  /**
   * Home, one hero then rows: the roadmap picture carries today's one thing, and everything else is a quiet line on the page
   * (tiles and hairline rows on quiet cards), so the next step is the only loud thing here. On a computer the hero sits on the left and the rows on the right.
   */
  return (
    <WideLayout className="learner-home">
      {nextClass && <ClassRefresh start={nextClass.scheduledAt.getTime()} ready={joinNow} inPerson={nextClass.inPerson} />}
      {greeting}
      <div className="grid grid-cols-1 gap-8 home-columns">
        <div className="grid min-w-0 grid-cols-1 gap-6">
          {data.parentRequests.length > 0 && <ParentRequestCard requests={data.parentRequests} />}
          {data.celebration && <CelebrationCard win={data.celebration} nonce={nonce} />}
          <HomeHero
            instrument={data.instrument}
            preview={preview}
            eyebrow={joinNow ? "Live lesson" : warmup ? "Daily warm-up" : data.currentScale?.code ?? "Up next"}
            title={joinNow ? "Your class is ready" : warmup ?? data.nextStep.action}
            detail={joinNow && nextClass
              ? `${formatEtDateTime(nextClass.scheduledAt)} · Discord`
              : warmup ? `${minutesLeft} min of practice left` : data.nextStep.detail}
            actions={
              joinNow && nextClass ? (
                <JoinClassButton
                  href={nextClass.discordChannelId ? discordChannelUrl(nextClass.discordChannelId) : DISCORD_INVITE_URL}
                  label="Join your class"
                  className={buttonVariants({ size: "lg" })}
                />
              ) : (
                // The hero's one main action is the ordinary solid button (the clean "See it work" look: no glass over art).
                <Link href={data.nextStep.href} className={buttonVariants({ size: "lg" })}>
                  {data.nextStep.cta}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              )
            }
          />
          {session.user.role === "STUDENT" && <HomeAssignment studentId={session.user.id} />}
          <HomeRows
            title={nextWeek ? "My lessons" : "This week"}
            aside={
              <Link href="/lessons" className="week-credits">
                {credits}
                <span className="sr-only"> available for lessons</span>
              </Link>
            }
          >
            <li>
              <HomeRow
                href="/lessons"
                icon={nextClass ? <LessonDate when={nextClass.scheduledAt} /> : <CalendarCheck />}
                title={nextClass ? <LessonTime when={nextClass.scheduledAt} /> : "No class booked"}
                detail={nextClass ? readiness?.text : data.credits > 0 ? "Choose a class time" : "View class options"}
              />
            </li>
            <li>
              <HomeRow
                href="/practice"
                icon={<Clock />}
                title="Practice"
                detail={`${data.weekMinutes} of ${WEEKLY_GOAL_MINUTES} min this week`}
              />
            </li>
            <li>
              <HomeRow
                href="/roadmap"
                icon={<Map />}
                title={roadmap}
                detail={data.currentScale ? `${data.currentScale.code} · ${data.currentScale.title}` : `${data.progress.completedScales} of ${data.progress.totalScales} scales`}
                trailing={<span className="text-small tabular-nums">{data.progress.percent}%</span>}
              />
            </li>
          </HomeRows>
          {data.path.length > 0 && (
            <Shelf title={data.roadmap.name === "Scales" ? "Scales" : "Course outline"} aside={`${data.progress.completedScales} of ${data.progress.totalScales} done`}>
              {data.path.map((p) => (
                <ShelfItem key={p.slug} className="w-44 sm:w-48">
                  <PathCard {...p} />
                </ShelfItem>
              ))}
            </Shelf>
          )}
          {data.gettingStarted.length > 0 && <GettingStarted items={data.gettingStarted} />}
          <TeacherNotesCard studentId={session.user.id} />
          <TipLine tip={data.tip} className="hidden lg:flex" />
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-8">
          {/* The announcement and the bill notice land here on a computer, above this column (NoticesSlot.tsx). */}
          <div data-notices-slot className="contents" />
          <HomeRows title="Practice history">
            <li>
              <HomeRow
                href="/streak"
                icon={<Flame />}
                title={practice.streak ? `${practice.streak}-day streak` : "Daily practice"}
                detail={practice.completedToday ? "Done today" : `${minutesLeft} min left today`}
              />
            </li>
          </HomeRows>

          {data.children.length > 0 && <ChildrenRows kids={data.children} />}

          {/* The studio around you as rows, not tiles: Leaderboard and Friends only open pages the sidebar already reaches, and tiles
              are for actions (the owner, 2026-11-28, DESIGN.md "Band, sheet and tiles" 3). The badges open in a sheet. */}
          <HomeRows title="Community">
            <li>
              <HomeRow
                href="/leaderboard"
                icon={<Trophy />}
                title="Leaderboard"
                detail={myRow ? `You're ${ordinal(myRow.place)} this week` : leader ? `${leader.name} leads with ${leader.minutes} min` : "Nobody has practiced yet"}
              />
            </li>
            <li>
              <HomeRow
                href="/friends"
                icon={<Users />}
                title={data.friendCount > 0 ? `${data.friendCount} friend${data.friendCount === 1 ? "" : "s"}` : "Friends"}
                detail={
                  data.friendsPracticing.length > 0
                    ? `${data.friendsPracticing.slice(0, 2).join(", ")} ${data.friendsPracticing.length === 1 ? "is" : "are"} practicing`
                    : data.friendCount > 0
                      ? "Nobody is practicing right now"
                      : "Search by username or send an invite"
                }
              />
            </li>
            <li>
              <BadgesSheetButton earnedCodes={data.earnedBadgeCodes} total={BADGES.length} />
            </li>
          </HomeRows>

          <TipLine tip={data.tip} className="lg:hidden" />
        </div>
      </div>
    </WideLayout>
  );
}

/** 1st, 2nd, 3rd, 4th. */
function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}

/** A parent's children as Home rows: each one's next class and this week's practice, and one tap into their page in Parent mode. */
function ChildrenRows({ kids, parentModeLink = true }: { kids: HomeChild[]; parentModeLink?: boolean }) {
  return (
    <HomeRows
      title={kids.length === 1 ? "Your child" : "Your children"}
      aside={
        parentModeLink ? (
          <Link href="/parent" className="tap inline-flex items-center text-small text-slate-300 underline underline-offset-4 hover:text-slate-50">
            Parent mode
          </Link>
        ) : undefined
      }
    >
      {kids.map((k) => (
        <li key={k.id}>
          <HomeRow
            href={`/parent/${k.id}`}
            icon={<Users />}
            title={k.name}
            detail={`${k.nextClass ? `Next class ${formatEtShort(k.nextClass)}` : "No class booked"} · ${k.weekMinutes} min practice this week`}
          />
        </li>
      ))}
    </HomeRows>
  );
}

/** The tip of the day as a quiet line on the page, not a card. */
function TipLine({ tip, className }: { tip: { title: string; body: string }; className?: string }) {
  return (
    <aside className={cn("flex items-start gap-3 text-small text-slate-400", className)}>
      {/* Quiet, not red: red is for the next thing to do (G13). */}
      <Lightbulb aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
      <p>
        <span className="font-semibold text-slate-200">{tip.title}.</span> {tip.body}
      </p>
    </aside>
  );
}

/** First-week checklist, as rows: each ticks itself when the real thing happens, and the list is gone once all are done. */
function GettingStarted({ items }: { items: { done: boolean; label: string; detail: string; href: string; external: boolean }[] }) {
  return (
    <HomeRows title="Get started" aside={`${items.filter((g) => g.done).length} of ${items.length}`}>
      {items.map((g) =>
        g.done ? (
          <li key={g.label} className="flex min-h-14 items-center gap-3.5 px-4 py-2">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-slate-50/8 text-slate-400">
              <Check className="h-4 w-4" strokeWidth={3} />
            </span>
            <span className="text-body text-slate-500 line-through">
              {g.label}
              <span className="sr-only"> (done)</span>
            </span>
          </li>
        ) : (
          <li key={g.label}>
            <HomeRow href={g.href} external={g.external} icon={g.external ? <Video /> : g.href === "/lessons" ? <CalendarCheck /> : <Music2 />} title={g.label} detail={g.detail} />
          </li>
        ),
      )}
    </HomeRows>
  );
}

function LessonDate({ when }: { when: Date }) {
  const timeZone = "America/New_York";
  return (
    <span className="week-date">
      <span>{when.toLocaleDateString("en-US", { timeZone, month: "short" })}</span>
      {when.toLocaleDateString("en-US", { timeZone, day: "numeric" })}
    </span>
  );
}

function LessonTime({ when }: { when: Date }) {
  const timeZone = "America/New_York";
  const day = when.toLocaleDateString("en-US", { timeZone, weekday: "long" });
  const time = when.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
  return (
    <time dateTime={when.toISOString()}>
      <span aria-hidden>{day}, <span className="whitespace-nowrap">{time} ET</span></span>
      <span className="sr-only">Next lesson, {formatEtDateTime(when)}</span>
    </time>
  );
}

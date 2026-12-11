import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { ArrowRight, CalendarCheck, Check, Clock, Flame, Lightbulb, Sparkles, Ticket, Trophy, Users } from "@/components/ui/appIcons";
import { getServerAuthSession } from "@/lib/auth";
import { getHomeData, type HomeChild } from "@/lib/homeData";
import { getWeeklyLeaderboard } from "@/lib/leaderboard";
import { DAILY_GOAL_SECONDS } from "@/lib/fingerPractice";
import { WEEKLY_GOAL_MINUTES, joinReadiness } from "@/lib/homeRules";
import { formatEtDateTime, formatEtShort } from "@/lib/classScheduleLabels";
import { formatCredits } from "@/lib/classCreditPricing";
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
import { GlanceTiles } from "@/components/home/GlanceTiles";
import { litFromAmounts } from "@/components/ui/KeysProgress";
import { streakKeys } from "@/lib/keysProgressRules";
import { GlassButton } from "@/components/ui/Glass";
import { HoverWin } from "@/components/ui/HoverWin";
import { PathCard } from "@/components/home/ShelfCards";
import { Shelf, ShelfItem } from "@/components/ui/Shelf";
import { BADGES } from "@/lib/badges";
import { ParentRequestCard } from "@/components/home/ParentRequestCard";

export const metadata = { title: "Home" };

/** "in 3 days", "tomorrow", "in 2 hours", "starting now". */
function untilLabel(when: Date): string {
  const minutes = Math.round((when.getTime() - Date.now()) / 60_000);
  if (minutes <= 0) return "starting now";
  if (minutes < 60) return `in ${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in ${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  return days === 1 ? "tomorrow" : `in ${days} days`;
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
      <WideLayout>
        {greeting}
        {/* One column for a new student (the hero, then the three things the studio is, one tap each); a parent who only manages
            children gets them beside it on a computer. */}
        <div className={cn("grid grid-cols-1 gap-8", parentOnly ? "lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-10" : "max-w-4xl")}>
          <div className="grid min-w-0 grid-cols-1 gap-6">
            {data.parentRequests.length > 0 && <ParentRequestCard requests={data.parentRequests} />}
            <HomeHero
              artwork={data.roadmap.artwork}
              eyebrow={parentOnly ? "Your family" : data.trialEnded ? "Free trial" : "Start here"}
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
  const joinNow = nextClass !== null && !nextClass.inPerson && (nextClass.scheduledAt.getTime() - Date.now()) / 60_000 <= 30;
  const minutesLeft = Math.max(0, Math.ceil((DAILY_GOAL_SECONDS - practice.todaySeconds) / 60));

  /**
   * Home, one hero then rows: the roadmap picture carries today's one thing, and everything else is a quiet line on the page
   * (tiles and hairline rows on quiet cards), so the next step is the only loud thing here. On a computer the hero sits on the left and the rows on the right.
   */
  return (
    <WideLayout>
      {greeting}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-10">
        <div className="grid min-w-0 grid-cols-1 gap-6">
          {data.parentRequests.length > 0 && <ParentRequestCard requests={data.parentRequests} />}
          {data.celebration && <CelebrationCard win={data.celebration} nonce={nonce} />}
          <HomeHero
            artwork={data.roadmap.artwork}
            eyebrow="Today"
            title={data.nextStep.action}
            detail={data.nextStep.detail}
            actions={
              joinNow && nextClass ? (
                <JoinClassButton
                  href={nextClass.discordChannelId ? discordChannelUrl(nextClass.discordChannelId) : DISCORD_INVITE_URL}
                  label="Join your class"
                  className={buttonVariants({ size: "lg" })}
                />
              ) : (
                // The one main action on the hero is glass resting on the artwork (Stage: glass only on what floats over art).
                <GlassButton asChild onArt className="win-host" style={{ padding: "0.8rem 1.5rem", fontSize: "1rem" }}>
                  <Link href={data.nextStep.href}>
                    {/* Elevate pass 3: on hover the button says what today's step wins. */}
                    <HoverWin
                      icon={<ArrowRight className="h-4 w-4" />}
                      win={
                        data.nextStep.href.startsWith("/practice")
                          ? practice.streak > 0
                            ? "Keep your streak going"
                            : "Start your streak today"
                          : data.nextStep.href.startsWith("/billing")
                            ? "Keep your weekly time"
                            : "Pick up where you left off"
                      }
                    >
                      {data.nextStep.cta}
                    </HoverWin>
                  </Link>
                </GlassButton>
              )
            }
            progress={{
              name: data.roadmap.name,
              current: data.currentScale ? `${data.currentScale.code} · ${data.currentScale.title}` : null,
              percent: data.progress.percent,
            }}
          />
          <GlanceTiles
            items={[
              {
                // The tile says Streak, so it opens the Streak page; the Week tile (minutes practiced) opens Practice (U10).
                href: "/streak",
                label: "Streak",
                icon: <Flame />,
                value: String(practice.streak),
                unit: practice.streak === 1 ? "day" : "days",
                hint: practice.completedToday ? "Done today" : `${minutesLeft} min left today`,
                // The same keys as the Week tile beside it: the last seven days, lit for each day the streak covers (G12).
                keys: streakKeys(practice.streak, practice.completedToday),
              },
              {
                href: "/practice",
                label: "Week",
                icon: <Clock />,
                value: String(data.weekMinutes),
                unit: "min",
                hint: `Goal ${WEEKLY_GOAL_MINUTES} min`,
                // One octave is one week: a key lights for every day practiced (the app's progress language, KeysProgress).
                keys: {
                  lit: litFromAmounts(data.weekDays),
                  current: data.todayIndex,
                  label: `Practiced ${data.weekDays.filter((m) => m > 0).length} of ${data.weekDays.length} days this week`,
                },
              },
              {
                href: "/lessons",
                label: "Credits",
                icon: <Ticket />,
                value: formatCredits(data.credits),
                // The same figure and the same word as the top bar badge: credits free to book with (U12).
                unit: data.credits === 1 ? "credit" : "credits",
                // The next class is the This week card's job; this tile is about credits (audit S4).
                hint: data.credits > 0 ? "Free to book, 1 credit is 1 class" : "None free to book",
                alert: data.credits === 0,
              },
            ]}
          />
          {data.path.length > 0 && (
            <Shelf title="Your path" aside={`${data.progress.completedScales} of ${data.progress.totalScales} done`}>
              {data.path.map((p, i) => (
                <ShelfItem key={p.slug} className="w-36 sm:w-40">
                  <PathCard step={i + 1} {...p} />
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
          <HomeRows title="This week">
            <li>
              <HomeRow
                href="/lessons"
                icon={<CalendarCheck />}
                title={nextClass ? <DateWithTime label={formatEtDateTime(nextClass.scheduledAt)} /> : "No class booked"}
                detail={nextClass ? joinReadiness({ scheduledAt: nextClass.scheduledAt, inPerson: nextClass.inPerson, now: new Date() }).text : "Book your weekly class"}
                // One trailing figure: how soon it is (the row's title already says when).
                trailing={nextClass ? <span className="text-small font-medium tabular-nums text-slate-400">{untilLabel(nextClass.scheduledAt)}</span> : undefined}
              />
            </li>
          </HomeRows>

          {data.children.length > 0 && <ChildrenRows kids={data.children} />}

          {/* The studio around you as rows, not tiles: Leaderboard and Friends only open pages the sidebar already reaches, and tiles
              are for actions (the owner, 2026-11-28, DESIGN.md "Band, sheet and tiles" 3). The badges open in a sheet. */}
          <HomeRows title="Studio">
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
                      : "Practice is more fun with friends"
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
            <HomeRow href={g.href} external={g.external} icon={<Sparkles />} title={g.label} detail={g.detail} />
          </li>
        ),
      )}
    </HomeRows>
  );
}

/** "Monday, Nov 30, 5:00 PM ET" with the time kept on one line, so it never breaks as "5:00 / PM ET" (audit S5-11). */
function DateWithTime({ label }: { label: string }) {
  const cut = label.lastIndexOf(", ");
  if (cut < 0) return <>{label}</>;
  return (
    <>
      {label.slice(0, cut)}, <span className="whitespace-nowrap">{label.slice(cut + 2)}</span>
    </>
  );
}

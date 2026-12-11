import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarCheck, Check, Clock, Flame, Lightbulb, Map, Sparkles, Ticket, Trophy, Users, Video } from "@/components/ui/appIcons";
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
import { GlassButton } from "@/components/ui/Glass";
import { HoverWin } from "@/components/ui/HoverWin";
import { PathCard } from "@/components/home/ShelfCards";
import { ActionTiles } from "@/components/ui/ActionTiles";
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
              eyebrow={parentOnly ? "Parent mode" : "Start here"}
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
            <ActionTiles
              title="How it works"
              items={[
                { href: "/lessons", label: "Live classes", detail: "A real teacher every week, at a time you pick.", icon: <Video /> },
                { href: "/roadmap", label: "Your roadmap", detail: "Scales one at a time, opened by your teacher.", icon: <Map /> },
                { href: "/practice", label: "Daily practice", detail: "10 minutes a day builds your streak and your hands.", icon: <Flame /> },
              ]}
            />
            {!parentOnly && <TipLine tip={data.tip} />}
          </div>
          {parentOnly && (
            <div className="grid min-w-0 grid-cols-1 gap-8">
              <ChildrenRows kids={data.children} />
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
          {data.celebration && <CelebrationCard win={data.celebration} />}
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
                            ? `Keep your ${practice.streak}-day streak`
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
                href: "/practice",
                label: "Streak",
                icon: <Flame />,
                value: String(practice.streak),
                unit: practice.streak === 1 ? "day" : "days",
                hint: practice.completedToday ? "Done today" : `${minutesLeft} min left`,
                meter: { value: Math.min(practice.todaySeconds, DAILY_GOAL_SECONDS), max: DAILY_GOAL_SECONDS, label: practice.completedToday ? "Today's practice is done" : `${minutesLeft} minutes of practice left today` },
              },
              {
                href: "/streak",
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
                unit: data.credits === 1 ? "class" : "classes",
                // The next class is the This week card's job; this tile is about credits (audit S4).
                hint: data.credits > 0 ? "Ready to use" : "None left",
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

          {/* The studio around you: two tiles, one tap each, and the badges (which open in a sheet) as a row under them. */}
          <div className="grid min-w-0 gap-3">
            <ActionTiles
              title="Studio"
              items={[
                {
                  href: "/leaderboard",
                  label: "Leaderboard",
                  detail: myRow ? `You're ${ordinal(myRow.place)} this week` : leader ? `${leader.name} leads with ${leader.minutes} min` : "Nobody has practiced yet",
                  icon: <Trophy />,
                },
                {
                  href: "/friends",
                  label: data.friendCount > 0 ? `${data.friendCount} friend${data.friendCount === 1 ? "" : "s"}` : "Friends",
                  detail:
                    data.friendsPracticing.length > 0
                      ? `${data.friendsPracticing.slice(0, 2).join(", ")} ${data.friendsPracticing.length === 1 ? "is" : "are"} practicing`
                      : data.friendCount > 0
                        ? "Nobody is practicing right now"
                        : "Practice is more fun with friends",
                  icon: <Users />,
                },
              ]}
            />
            <HomeRows label="Badges">
              <li>
                <BadgesSheetButton earnedCodes={data.earnedBadgeCodes} total={BADGES.length} />
              </li>
            </HomeRows>
          </div>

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
function ChildrenRows({ kids }: { kids: HomeChild[] }) {
  return (
    <HomeRows
      title={kids.length === 1 ? "Your child" : "Your children"}
      aside={
        <Link href="/parent" className="tap inline-flex items-center text-small text-slate-300 underline underline-offset-4 hover:text-slate-50">
          Parent mode
        </Link>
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
      <Lightbulb aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-signal-fg" />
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

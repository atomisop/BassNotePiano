import { redirect } from "next/navigation";
import { listRepertoire } from "@/lib/repertoire";
import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { INSTRUMENT_LABEL, SKILL_LABEL } from "@/lib/classRegistrationLabels";
import { isObjectStorageConfigured } from "@/lib/storage";
import { BadgeGrid } from "@/components/gamification/BadgeGrid";
import { StreakDots } from "@/components/gamification/StreakDots";
import { BADGES } from "@/lib/badges";
import { getFingerPracticeStatus } from "@/lib/fingerPractice";
import { ProfileEditButton } from "./ProfileEditButton";
import { WideLayout } from "@/components/layout/PageLayouts";
import { PageBack } from "@/components/ui/BackLink";
import Link from "next/link";
import { ChevronRight } from "@/components/ui/appIcons";
import { HeroBand } from "@/components/ui/HeroBand";
import { Meta } from "@/components/ui/CardKit";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/profile");

  const [user, badgeRows, practice, songs] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        name: true,
        image: true,
        username: true,
        primaryInstrument: true,
        skillLevel: true,
        genres: true,
        learningGoal: true,
      },
    }),
    prisma.userBadge.findMany({ where: { userId: session.user.id }, select: { code: true } }),
    getFingerPracticeStatus(session.user.id),
    listRepertoire(session.user.id),
  ]);
  if (!user) redirect("/login");

  const earnedCodes = badgeRows.map((b) => b.code);

  const displayName = user.name ?? "Student";
  const bestStreak = practice.longest ?? 0;

  return (
    <WideLayout className="space-y-6">
      <PageBack href="/dashboard" />
      <h1 data-page-title="" className="sr-only">{displayName}</h1>

      {/* The person is the hero: picture and name on the band, the streak as its quiet line, this week's days and Edit on the sheet. */}
      <HeroBand
        eyebrow={user.username ? `@${user.username}` : "My profile"}
        title={
          <span className="flex items-center gap-4">
            <span className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-slate-50/10">
              {user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.image} alt="" className="h-full w-full object-cover" />
              ) : (
                <span aria-hidden className="flex h-full w-full items-center justify-center text-title font-semibold text-slate-50">
                  {(user.name ?? user.username ?? "?").charAt(0).toUpperCase()}
                </span>
              )}
            </span>
            <span aria-hidden className="min-w-0 break-words">
              {displayName}
            </span>
          </span>
        }
        meta={
          <Meta
            items={[
              user.primaryInstrument && INSTRUMENT_LABEL[user.primaryInstrument],
              user.skillLevel && SKILL_LABEL[user.skillLevel],
              practice.streak > 0 && `${practice.streak}-day streak`,
              bestStreak > 0 && `Best streak of ${bestStreak} ${bestStreak === 1 ? "day" : "days"}`,
            ]}
          />
        }
      >
        <div className="flex flex-col items-start gap-3 pt-1 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
          {/* The same practice streak as Home and the Streak page (one number everywhere, 2026-10-30). */}
          <div className="w-full min-w-0 max-w-sm sm:flex-1">
            {/* The seven letters had no words of their own; this says what they are (audit S12). */}
            <p className="text-caption text-slate-500">Practice this week</p>
            <StreakDots currentStreak={practice.streak} />
          </div>
          <ProfileEditButton
            initialName={user.name}
            initialImage={user.image}
            initialUsername={user.username}
            storageConfigured={isObjectStorageConfigured()}
            initialMusicProfile={{
              primaryInstrument: user.primaryInstrument,
              skillLevel: user.skillLevel,
              genres: user.genres,
              learningGoal: user.learningGoal,
            }}
          />
        </div>
      </HeroBand>

      <Link href="/progress" className="tap inline-flex w-fit items-center gap-1 text-small font-medium text-slate-300 underline-offset-4 hover:text-slate-50 hover:underline">
        This month&apos;s progress report
        <ChevronRight aria-hidden className="h-4 w-4" />
      </Link>

      {songs.length > 0 && (
        <section aria-label="Songs you have learned" className="rounded-card bg-neu-base p-5 shadow-raised-low sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-small font-semibold uppercase tracking-caps text-slate-400">Songs you have learned</h2>
            <p className="text-small tabular-nums text-slate-500">{songs.length}</p>
          </div>
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {songs.slice(0, 12).map((s) => (
              <li key={s.id} className="truncate text-body text-slate-50">
                {s.title}
              </li>
            ))}
          </ul>
          {songs.length > 12 && <p className="mt-2 text-small text-slate-400">And {songs.length - 12} more.</p>}
        </section>
      )}

      <section aria-label="Badges" className="rounded-card bg-neu-base p-5 shadow-raised-low sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-small font-semibold uppercase tracking-caps text-slate-400">Badges</h2>
          <p className="text-small tabular-nums text-slate-500">
            {earnedCodes.length} of {BADGES.length} earned
          </p>
        </div>
        <div className="mt-4">
          <BadgeGrid earnedCodes={new Set(earnedCodes)} />
        </div>
      </section>
    </WideLayout>
  );
}

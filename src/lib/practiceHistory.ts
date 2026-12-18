import { isPlayedKey, keyPracticeLink } from "@/lib/keyPracticeRules";
import { pianoExercise } from "@/lib/piano/exercises";
import { accuracyOf } from "@/lib/piano/attempts";
import { prisma } from "@/lib/prisma";

export type RecentPractice = {
  title: string;
  href: string;
  detail: string;
  when: Date;
  accuracy?: number;
  previous?: number;
};

const instrumentNames = { PIANO_KEYBOARD: "Piano", GUITAR: "Guitar", BASS: "Bass" } as const;
const showKey = (key: string) => key.replace("b", "♭").replace("#", "♯");

// Only the signed-in student's page calls this. Assignment sharing stays explicit
// and separate. Keep the history read bounded even for students with years of runs.
export async function recentPractice(userId: string): Promise<RecentPractice[]> {
  const [runs, played] = await Promise.all([
    prisma.pianoPracticeAttempt.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { exerciseId: true, mode: true, createdAt: true, attempts: true, correct: true },
      take: 60,
    }),
    prisma.scaleKeyPractice.findMany({
      where: { userId },
      orderBy: [{ practicedAt: "desc" }, { key: "asc" }],
      select: {
        key: true, instrument: true, practicedAt: true,
        scaleGroup: { select: { slug: true, title: true, kinitName: true } },
      },
      take: 6,
    }),
  ]);
  const items = new Map<string, RecentPractice>();
  for (const run of runs) {
    const exercise = pianoExercise(run.exerciseId);
    if (!exercise || !["guided", "memory"].includes(run.mode)) continue;
    const id = exercise.id + "/" + run.mode;
    const last = items.get(id);
    if (last) {
      last.previous ??= accuracyOf(run);
      continue;
    }
    const params = new URLSearchParams({ study: exercise.id, mode: run.mode });
    items.set(id, {
      title: exercise.title + " in " + showKey(exercise.root),
      detail: run.mode === "guided" ? "Guided piano" : "Piano from memory",
      when: run.createdAt,
      href: "/practice/piano?" + params.toString(),
      accuracy: accuracyOf(run),
    });
  }
  const rows = [...items.values()];
  for (const row of played) {
    if (!isPlayedKey(row)) continue;
    rows.push({
      title: (row.scaleGroup.kinitName ?? row.scaleGroup.title) + " in " + showKey(row.key),
      detail: instrumentNames[row.instrument],
      when: row.practicedAt,
      href: keyPracticeLink(row.scaleGroup.slug, row),
    });
  }
  return rows.sort((a,b) => b.when.getTime() - a.when.getTime()).slice(0,6);
}

import { canAccessScale } from "@/lib/access";
import { hasCompletedFingerPracticeToday } from "@/lib/fingerPractice";
import { isPlayedKey, playerPosition, type PlayedKey } from "@/lib/keyPracticeRules";
import { lessonOpen } from "@/lib/lessonPlayerRules";
import { prisma } from "@/lib/prisma";
import { getNumberSetting } from "@/lib/siteSettings";

export class LessonPracticeError extends Error {}

async function openScale(userId: string, slug: string) {
  if (typeof slug !== "string" || !slug || slug.length > 160) throw new LessonPracticeError("Choose a scale.");
  const access = await canAccessScale(userId, slug);
  if (!access?.canAccess) throw new LessonPracticeError("This scale is locked.");
  if (access.reason !== "curriculum-access" && !(await hasCompletedFingerPracticeToday(userId))) {
    throw new LessonPracticeError("Finish today’s finger exercises to continue.");
  }
  return access;
}

export async function getPlayedKeys(userId: string, scaleGroupId: string) {
  const rows = await prisma.scaleKeyPractice.findMany({
    where: { userId, scaleGroupId },
    orderBy: [{ practicedAt: "asc" }, { key: "asc" }],
    select: { instrument: true, key: true },
  });
  return rows.filter(isPlayedKey);
}

export async function updatePlayedKey(userId: string, slug: string, entry: PlayedKey, played: boolean) {
  if (!entry || !isPlayedKey(entry) || typeof played !== "boolean") throw new LessonPracticeError("Choose an instrument and key.");
  const access = await openScale(userId, slug);
  if (access.reason === "trial") throw new LessonPracticeError("Scale practice is included with a class plan.");
  const data = { userId, scaleGroupId: access.scaleGroup.id, instrument: entry.instrument, key: entry.key };
  if (played) {
    await prisma.scaleKeyPractice.createMany({ data: [data], skipDuplicates: true });
  } else {
    await prisma.scaleKeyPractice.deleteMany({ where: data });
  }
  return getPlayedKeys(userId, access.scaleGroup.id);
}

// A page turn or a video pause can never grant credit or advance a student.
export async function bookmarkLesson(userId: string, slug: string, lessonId: string, position: number) {
  const access = await openScale(userId, slug);
  const lessons = await prisma.lesson.findMany({
    where: { scaleGroupId: access.scaleGroup.id },
    orderBy: { order: "asc" },
    select: { id: true, order: true, type: true, progress: { where: { userId }, select: { completedAt: true } } },
  });
  const index = lessons.findIndex((item) => item.id === lessonId);
  const lesson = lessons[index];
  const lessonsDone = lessons.map((item) => item.progress.some((row) => !!row.completedAt));
  if (!lesson || !lessonOpen({ lessonsDone, scaleCompleted: access.status === "COMPLETED" }, index)
    || (access.reason === "trial" && lesson.order >= await getNumberSetting("trial.lessonCount"))) {
    throw new LessonPracticeError("This lesson is locked.");
  }
  if (!playerPosition(lesson.type, position)) throw new LessonPracticeError("That position is outside the lesson.");
  const data = { position, positionAt: new Date() };
  await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    update: data, create: { userId, lessonId, ...data },
  });
}

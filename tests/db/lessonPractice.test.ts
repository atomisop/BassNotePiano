import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, authOptions: {} }));
import { recentPractice } from "@/lib/practiceHistory";
import { etDayKey } from "@/lib/fingerPractice";
import { updateChapters, getLessonCompletionSummary, getLessonsWithProgress, markLessonComplete } from "@/lib/courseContent";
import { bookmarkLesson, getPlayedKeys, LessonPracticeError, updatePlayedKey } from "@/lib/lessonPractice";
import { ROOT_KEYS } from "@/lib/music-theory";
import { day, makeUser, newTag, prisma } from "./helpers";

const tag = newTag("keypractice");
const slug = tag;
const keys = { key: "Db", instrument: "BASS" } as const;
const ids: string[] = [];
let student = "", teacher = "", trial = "", first = "", scaleId = "", pdf = "", video = "";

beforeAll(async () => {
  student = (await makeUser(tag, "student", { hasCurriculumAccess: true })).id;
  teacher = (await makeUser(tag, "teacher", { role: "ADMIN" })).id;
  trial = (await makeUser(tag, "visitor", { trialEndsAt: new Date(Date.now() + day) })).id;
  ids.push(student, teacher, trial);
  first = (await prisma.scaleGroup.findUniqueOrThrow({ where: { slug: "major-scale" } })).id;
  const group = await prisma.scaleGroup.create({ data: {
    code: tag, slug, title: "Key test", order: 1000000 + Math.floor(Math.random() * 1000000), formula: "1-3-5",
  } });
  scaleId = group.id;
  const data = { scaleGroupId: scaleId, title: "Test", uploadedById: teacher };
  pdf = (await prisma.lesson.create({ data: { ...data, type: "PDF", order: 0, fileName: "a.pdf", fileUrl: "private:lessons/a.pdf" } })).id;
  video = (await prisma.lesson.create({ data: { ...data, type: "VIDEO", order: 1, fileName: "b.mp4", fileUrl: "private:lessons/b.mp4" } })).id;
});

afterAll(async () => {
  if (scaleId) await prisma.lesson.deleteMany({ where: { scaleGroupId: scaleId } });
  if (scaleId) await prisma.scaleGroup.deleteMany({ where: { id: scaleId } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

describe("Scale practice records", () => {
  it("checks access, the daily warm-up, the trial boundary and a teacher's release", async () => {
    await expect(updatePlayedKey(student, "major-scale", keys, true)).rejects.toThrow("finger exercises");
    await prisma.fingerPracticeDay.createMany({ data: [student, trial].map((userId) => ({
      userId, day: etDayKey(), seconds: 600, completedAt: new Date(),
    })) });
    await expect(updatePlayedKey(student, slug, keys, true)).rejects.toThrow("locked");
    await expect(updatePlayedKey(trial, "major-scale", keys, true)).rejects.toThrow("class plan");
    await expect(updatePlayedKey(student, "major-scale", { ...keys, key: "G##" } as never, true)).rejects.toThrow("instrument and key");
    await expect(updatePlayedKey(student, "major-scale", { ...keys, instrument: "OTHER" } as never, true)).rejects.toThrow("instrument and key");
  });

  it("tracks each instrument independently without auto-completing a scale, even with duplicate taps", async () => {
    await Promise.all([true, true].map((played) => updatePlayedKey(student, "major-scale", keys, played)));
    expect(await getPlayedKeys(student, first)).toEqual([keys]);
    expect((await recentPractice(student))[0].href).toBe("/scales/major-scale?step=practice&instrument=BASS&key=Db");
    expect(await recentPractice(trial)).toEqual([]);
    for (const key of ROOT_KEYS) await updatePlayedKey(student, "major-scale", { key, instrument: "PIANO_KEYBOARD" }, true);
    expect(await getPlayedKeys(student, first)).toHaveLength(13);
    expect(await getPlayedKeys(trial, first)).toEqual([]);
    await updatePlayedKey(student, "major-scale", keys, false);
    const result = await getPlayedKeys(student, first);
    expect(result).toHaveLength(12);
    expect(result.every((row) => row.instrument === "PIANO_KEYBOARD")).toBe(true);
    expect(await prisma.scaleProgress.count({ where: { userId: student, practiceCompleted: true } })).toBe(0);
  });

  it("only bookmarks an available lesson, checks the media type and preserves explicit completion", async () => {
    await expect(bookmarkLesson(student, slug, pdf, 2)).rejects.toBeInstanceOf(LessonPracticeError);
    await expect(bookmarkLesson(teacher, "major-scale", pdf, 1)).rejects.toBeInstanceOf(LessonPracticeError);
    await expect(bookmarkLesson(teacher, slug, video, 65)).rejects.toThrow("locked");
    for (const invalid of [0, -1, 2.5, NaN, Infinity, 3e9]) {
      await expect(bookmarkLesson(teacher, slug, pdf, invalid)).rejects.toThrow("position");
    }
    await bookmarkLesson(teacher, slug, pdf, 3);
    expect((await getLessonsWithProgress(slug, teacher))[0]).toMatchObject({ completed: false, position: 3 });
    expect((await getLessonsWithProgress(slug, student))[0].position).toBeNull();
    expect((await getLessonCompletionSummary(teacher, slug)).completedCount).toBe(0);
    await markLessonComplete(teacher, pdf);
    await bookmarkLesson(teacher, slug, pdf, 5);
    await bookmarkLesson(teacher, slug, video, 65);
    const lessons = await getLessonsWithProgress(slug, teacher);
    expect(lessons[0]).toMatchObject({ completed: true, position: 5 });
    expect(lessons[1]).toMatchObject({ completed: false, position: 65 });
    await bookmarkLesson(teacher, slug, video, 0);
    expect((await getLessonsWithProgress(slug, teacher))[1].position).toBe(0);
    expect(await getLessonCompletionSummary(teacher, slug)).toMatchObject({ allComplete: false, completedCount: 1 });
  });
});

describe("Lesson outlines", () => {
  it("keeps page and time markers separate from progress, scopes edits and rejects stale tabs", async () => {
    const before = await getLessonsWithProgress(slug, student);
    const onPage = [{ at: 2, title: "First inversion" }];
    const atTime = [{ at: 0, title: "Start slowly" }, { at: 32, title: "Together" }];
    expect(await updateChapters(pdf, slug, onPage, [])).toEqual(onPage);
    expect(await updateChapters(video, slug, atTime, [])).toEqual(atTime);
    await expect(updateChapters(pdf, "major-scale", [], onPage)).rejects.toThrow("scale");
    await expect(updateChapters(pdf, slug, [], [])).rejects.toThrow("Another edit");
    const after = await getLessonsWithProgress(slug, student);
    expect(after.find(item => item.id === pdf)?.chapters).toEqual(onPage);
    expect(after.find(item => item.id === video)?.chapters).toEqual(atTime);
    expect(after.map(row => [row.completed, row.position])).toEqual(before.map(row => [row.completed, row.position]));
    expect(await updateChapters(pdf, slug, [], onPage)).toEqual([]);
  });
});

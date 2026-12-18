import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, authOptions: {} }));

import { recentPractice } from "@/lib/practiceHistory";
import { makeUser, newTag, prisma } from "./helpers";
import {
  assignExercise, submitAssignment, reviewAssignment, withdrawAssignment, getStudentWork, getTeacherWork, AssignmentError,
} from "@/lib/assignments";

const tag = newTag("asgmt");
let teacher = "", owner = "", peer = "";
const study = "piano:first-call";
const exercise = "finger:bass-open";

beforeAll(async () => {
  teacher = (await makeUser(tag, "teacher", { role: "ADMIN" })).id;
  owner = (await makeUser(tag, "player")).id;
  peer = (await makeUser(tag, "peer")).id;
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [teacher, owner, peer].filter(Boolean) } } });
});

function run(userId: string, exerciseId: string, clientKey: string, createdAt?: Date) {
  return prisma.pianoPracticeAttempt.create({ data: { userId, exerciseId, clientKey, attempts: 6, correct: 5, mode: "guided", createdAt } });
}

describe("From a teacher assignment to review", () => {
  it("restricts authoring and the review queue to teachers and validates the exercise and recipient", async () => {
    await expect(assignExercise(peer, owner, study, "Play the opening.")).rejects.toBeInstanceOf(AssignmentError);
    await expect(assignExercise(teacher, teacher, study, "Play once.")).rejects.toBeInstanceOf(AssignmentError);
    await expect(assignExercise(teacher, owner, "piano:constructor", "Play once.")).rejects.toBeInstanceOf(AssignmentError);
    await expect(assignExercise(teacher, owner, exercise, "   ")).rejects.toBeInstanceOf(AssignmentError);
    await expect(assignExercise(teacher, owner, exercise, "x".repeat(801))).rejects.toBeInstanceOf(AssignmentError);
    await expect(getTeacherWork(peer, {})).rejects.toBeInstanceOf(AssignmentError);
  });

  it("links only a run the student explicitly selects, from this exercise and after assignment", async () => {
    const task = await assignExercise(teacher, owner, study, "  Keep the notes even.  ");
    const id = task.id;
    const mine = await getStudentWork(owner);
    expect(mine.find((t) => t.id === id)?.instruction).toBe("Keep the notes even.");
    expect((await getStudentWork(peer)).some((t) => t.id === id)).toBe(false);
    await expect(assignExercise(teacher, owner, study, "Duplicate")).rejects.toBeInstanceOf(AssignmentError);
    await expect(submitAssignment(peer, id, "Done", null)).rejects.toBeInstanceOf(AssignmentError);
    await expect(reviewAssignment(teacher, id, "Too soon")).rejects.toBeInstanceOf(AssignmentError);
    const foreign = await run(peer, "first-call", "peer-result");
    const old = await run(owner, "first-call", "earlier-result", new Date(0));
    const other = await run(owner, "first-answer", "other-result");
    for (const invalid of [foreign, old, other]) {
      await expect(submitAssignment(owner, id, "Listen", invalid.id)).rejects.toBeInstanceOf(AssignmentError);
    }
    const attempt = await run(owner, "first-call", "right-result");
    const teacherBefore = await getTeacherWork(teacher, { studentId: owner });
    expect(teacherBefore.find((t) => t.id === id)?.attempt).toBeNull();
    await submitAssignment(owner, id, "The fourth note is tricky.", attempt.id);
    await expect(submitAssignment(owner, id, "Replay", null)).rejects.toBeInstanceOf(AssignmentError);
    await expect(withdrawAssignment(teacher, id)).rejects.toBeInstanceOf(AssignmentError);
    await expect(reviewAssignment(peer, id, "Impersonating teacher")).rejects.toBeInstanceOf(AssignmentError);
    const submitted = await getTeacherWork(teacher, { studentId: owner, state: "submitted" });
    const sent = submitted.find((t) => t.id === id);
    expect(sent?.attempt).toMatchObject({ correct: 5, attempts: 6, mode: "guided" });
    expect(sent?.response).toBe("The fourth note is tricky.");
    await reviewAssignment(teacher, id, "Try the fourth note a little slower.");
    const reviewed = (await getStudentWork(owner)).find((t) => t.id === id);
    expect(reviewed?.feedback).toBe("Try the fourth note a little slower.");
    await expect(reviewAssignment(teacher, id, "Double tap")).rejects.toBeInstanceOf(AssignmentError);
  });

  it("accepts a written check-in without treating it as a scored performance", async () => {
    const { id } = await assignExercise(teacher, owner, exercise, "Play each open string four times.");
    await expect(submitAssignment(owner, id, " ", null)).rejects.toBeInstanceOf(AssignmentError);
    await submitAssignment(owner, id, "I tried 60 BPM and need help on the A string.", null);
    const row = (await getTeacherWork(teacher, { studentId: owner })).find((t) => t.id === id);
    expect(row?.attempt).toBeNull();
    expect(row?.response).toContain("60 BPM");
  });

  it("accepts a duet in the assigned key without borrowing a score from piano practice", async () => {
    const choice = "duet:GUITAR:F#";
    const { id } = await assignExercise(teacher, owner, choice, "Join on the fourth click.");
    await expect(assignExercise(teacher, owner, choice, "Same part")).rejects.toBeInstanceOf(AssignmentError);
    await expect(submitAssignment(owner, id, "Take one", "other-take")).rejects.toBeInstanceOf(AssignmentError);
    await submitAssignment(owner, id, "The second line was harder.", null);
    await reviewAssignment(teacher, id, "Try the answer at 72 BPM.");
    const row = (await getStudentWork(owner)).find((t) => t.id === id);
    expect(row).toMatchObject({ exerciseId: choice, attempt: null, feedback: "Try the answer at 72 BPM." });
  });

  it("withdraws unsubmitted work, prevents submissions and removes work on account deletion", async () => {
    const student = await makeUser(tag, "remove");
    try {
      const { id } = await assignExercise(teacher, student.id, exercise, "Play open strings.");
      await expect(withdrawAssignment(peer, id)).rejects.toBeInstanceOf(AssignmentError);
      await withdrawAssignment(teacher, id);
      expect(await getStudentWork(student.id)).toEqual([]);
      await expect(submitAssignment(student.id, id, "Late", null)).rejects.toBeInstanceOf(AssignmentError);
      await assignExercise(teacher, student.id, exercise, "Start again at 72.");
    } finally {
      await prisma.user.deleteMany({ where: { id: student.id } });
    }
    expect(await prisma.practiceAssignment.count({ where: { studentId: student.id } })).toBe(0);
  });
});

describe("Private practice history", () => {
  it("compares only the same student, exercise, mode and key", async () => {
    const when = Date.now() + 60000;
    const rows = [
      { userId: owner, exerciseId: "first-return-Db", mode: "guided", attempts: 6 },
      { userId: owner, exerciseId: "first-return-Db", mode: "memory", attempts: 10 },
      { userId: owner, exerciseId: "first-return", mode: "guided", attempts: 8 },
      { userId: peer, exerciseId: "first-return-Db", mode: "guided", attempts: 7 },
      { userId: owner, exerciseId: "first-return-Db", mode: "guided", attempts: 5 },
    ];
    await prisma.pianoPracticeAttempt.createMany({ data: rows.map((row, i) => ({
      ...row, correct: 5, clientKey: "history-test-" + i, createdAt: new Date(when + i),
    })) });
    const mine = await recentPractice(owner);
    expect(mine[0]).toMatchObject({ accuracy: 100, previous: 83, href: "/practice/piano?study=first-return-Db&mode=guided" });
    expect(mine[1]).toMatchObject({ accuracy: 63, href: "/practice/piano?study=first-return&mode=guided" });
    expect(mine[2]).toMatchObject({ accuracy: 50, href: "/practice/piano?study=first-return-Db&mode=memory" });
    expect(mine[2].previous).toBeUndefined();
    expect((await recentPractice(peer))[0].accuracy).toBe(71);
    expect(await recentPractice(teacher)).toEqual([]);
  });
});

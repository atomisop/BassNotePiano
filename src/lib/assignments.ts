import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ASSIGNMENT_TEXT_LIMIT, practiceChoice } from "@/lib/assignmentCatalog";

export class AssignmentError extends Error {}

const sharedFields = {
  id: true, exerciseId: true, instruction: true, createdAt: true,
  submittedAt: true, response: true, reviewedAt: true, feedback: true,
  attempt: { select: { mode: true, attempts: true, correct: true, createdAt: true } },
} satisfies Prisma.PracticeAssignmentSelect;

const teacherFields = {
  ...sharedFields,
  student: { select: { id: true, name: true, email: true } },
} satisfies Prisma.PracticeAssignmentSelect;

export type StudentWork = Prisma.PracticeAssignmentGetPayload<{ select: typeof sharedFields }>;
export type TeacherWork = Prisma.PracticeAssignmentGetPayload<{ select: typeof teacherFields }>;
export type WorkState = "open" | "submitted" | "reviewed";
export const WORK_PER_PAGE = 20;

function checkId(id: string) {
  if (typeof id !== "string" || !id || id.length > 128) throw new AssignmentError("Invalid assignment or account.");
  return id;
}

function clean(text: string, required = true) {
  if (typeof text !== "string" || (required && !text.trim())) throw new AssignmentError("Write a short note first.");
  if (text.trim().length > ASSIGNMENT_TEXT_LIMIT) throw new AssignmentError(`Use up to ${ASSIGNMENT_TEXT_LIMIT} characters.`);
  return text.trim();
}

async function requireTeacher(teacherId: string) {
  const teacher = await prisma.user.findUnique({ where: { id: checkId(teacherId) }, select: { role: true } });
  if (teacher?.role !== "ADMIN") throw new AssignmentError("Only a teacher can do that.");
}

export function getStudentWork(studentId: string, page = 0) {
  return prisma.practiceAssignment.findMany({
    where: { studentId: checkId(studentId), withdrawnAt: null },
    orderBy: [{ submittedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }, { id: "desc" }],
    select: sharedFields,
    skip: Math.max(0, page) * WORK_PER_PAGE,
    take: WORK_PER_PAGE + 1,
  });
}

export async function currentAssignment(studentId: string, taskId?: string) {
  const where = { studentId: checkId(studentId), withdrawnAt: null };
  if (taskId !== undefined) {
    if (typeof taskId !== "string" || !taskId || taskId.length > 128) return null;
    return prisma.practiceAssignment.findFirst({ where: { ...where, id: checkId(taskId) }, select: sharedFields });
  }
  // Always surface unfinished work before feedback on an earlier exercise.
  const open = await prisma.practiceAssignment.findFirst({
    where: { ...where, submittedAt: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: sharedFields,
  });
  if (open) return open;
  return prisma.practiceAssignment.findFirst({
    where: { ...where, submittedAt: { not: null } },
    orderBy: [{ reviewedAt: { sort: "desc", nulls: "last" } }, { submittedAt: "desc" }],
    select: sharedFields,
  });
}

export async function latestShareableResult(studentId: string, id: string) {
  const task = await currentAssignment(studentId, id);
  const choice = task && practiceChoice(task.exerciseId);
  if (!task || task.submittedAt || !choice?.scored) return null;
  return prisma.pianoPracticeAttempt.findFirst({
    where: { userId: studentId, exerciseId: choice.exerciseId, createdAt: { gte: task.createdAt } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, mode: true, correct: true, attempts: true, createdAt: true },
  });
}

export async function getTeacherWork(teacherId: string, options: {
  studentId?: string; state?: WorkState; page?: number; query?: string;
}) {
  await requireTeacher(teacherId);
  const { studentId, state, page, query } = options;
  const term = query?.trim().slice(0, 100);
  return prisma.practiceAssignment.findMany({
    where: {
      withdrawnAt: null,
      ...(studentId ? { studentId: checkId(studentId) } : {}),
      ...(term ? { student: { OR: [{ name: { contains: term, mode: "insensitive" } }, { email: { contains: term, mode: "insensitive" } }] } } : {}),
      ...(state === "submitted" ? { submittedAt: { not: null }, reviewedAt: null } :
          state === "open" ? { submittedAt: null } : state === "reviewed" ? { reviewedAt: { not: null } } : {}),
    },
    select: teacherFields,
    orderBy: state === "submitted" ? [{ submittedAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
    skip: Math.max(0, page ?? 0) * WORK_PER_PAGE, take: WORK_PER_PAGE + 1,
  });
}

export async function assignExercise(teacherId: string, studentId: string, exerciseId: string, instruction: string) {
  await requireTeacher(teacherId);
  const choice = practiceChoice(exerciseId);
  if (!choice) throw new AssignmentError("Choose an exercise from the list.");
  const body = clean(instruction);
  try {
    return await prisma.$transaction(async (tx) => {
      const student = await tx.user.findUnique({ where: { id: checkId(studentId) }, select: { role: true } });
      if (student?.role !== "STUDENT") throw new AssignmentError("Choose a student.");
      const other = await tx.practiceAssignment.findFirst({
        where: { studentId, exerciseId: choice.id, submittedAt: null, withdrawnAt: null }, select: { id: true },
      });
      if (other) throw new AssignmentError("This student already has this exercise to do.");
      return tx.practiceAssignment.create({ data: { teacherId, studentId, exerciseId: choice.id, instruction: body }, select: { id: true } });
    }, { isolationLevel: "Serializable" });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2034") throw new AssignmentError("The assignment list changed. Check it and try again.");
    throw err;
  }
}

export async function submitAssignment(studentId: string, id: string, response: string, attemptId: string | null) {
  const body = clean(response, !attemptId);
  const where = { studentId: checkId(studentId), id: checkId(id), withdrawnAt: null, submittedAt: null };
  return prisma.$transaction(async (tx) => {
    const task = await tx.practiceAssignment.findFirst({ where, select: { exerciseId: true, createdAt: true } });
    if (!task) throw new AssignmentError("This assignment is no longer open.");
    if (attemptId !== null) {
      const choice = practiceChoice(task.exerciseId);
      const attempt = choice?.scored && await tx.pianoPracticeAttempt.findFirst({
        where: { id: checkId(attemptId), userId: studentId, exerciseId: choice.exerciseId, createdAt: { gte: task.createdAt } },
        select: { id: true },
      });
      if (!attempt) throw new AssignmentError("Choose a new result from this exercise or send a note on its own.");
    }
    const result = await tx.practiceAssignment.updateMany({
      where, data: { submittedAt: new Date(), response: body || null, attemptId },
    });
    if (!result.count) throw new AssignmentError("This assignment is no longer open.");
  });
}

export async function withdrawAssignment(teacherId: string, id: string) {
  await requireTeacher(teacherId);
  const { count } = await prisma.practiceAssignment.updateMany({
    where: { id: checkId(id), withdrawnAt: null, submittedAt: null }, data: { withdrawnAt: new Date() },
  });
  if (!count) throw new AssignmentError("Only an open assignment can be withdrawn.");
}

export async function reviewAssignment(teacherId: string, id: string, feedback: string) {
  await requireTeacher(teacherId);
  const { count } = await prisma.practiceAssignment.updateMany({
    where: { id: checkId(id), withdrawnAt: null, submittedAt: { not: null }, reviewedAt: null },
    data: { feedback: clean(feedback), reviewedAt: new Date() },
  });
  if (!count) throw new AssignmentError("This work is no longer waiting for review.");
}

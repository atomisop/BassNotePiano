"use server";

import { revalidatePath } from "next/cache";
import { knownOrReported } from "@/lib/actionErrors";
import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assignExercise, AssignmentError, reviewAssignment, submitAssignment, withdrawAssignment } from "@/lib/assignments";
import { studentInbox } from "@/lib/assignmentCatalog";

async function actor(role: "ADMIN" | "STUDENT") {
  const session = await getServerAuthSession();
  if (!session?.user?.id || session.user.role !== role) throw new AssignmentError("Sign in to the right account to continue.");
  return session.user.id;
}

function failed(error: unknown, where: string) {
  return { ok: false as const, error: knownOrReported(error, error instanceof AssignmentError, "assignments." + where) };
}

async function apply<T extends void | { id: string }>(role: "ADMIN" | "STUDENT", where: string, write: (userId: string) => Promise<T>) {
  try {
    const value = await write(await actor(role));
    for (const path of ["/dashboard", "/practice", "/practice/piano", studentInbox, "/admin", "/admin/lessons"]) revalidatePath(path);
    return { ok: true as const, value };
  } catch (error) {
    return failed(error, where);
  }
}

export async function searchPlayersAction(term: string) {
  try {
    const teacherId = await actor("ADMIN");
    const teacher = await prisma.user.findUnique({ where: { id: teacherId }, select: { role: true } });
    if (teacher?.role !== "ADMIN") throw new AssignmentError("Only a teacher can look up students.");
    const query = typeof term === "string" ? term.trim().slice(0, 100) : "";
    const rows = !query ? [] : await prisma.user.findMany({
      where: { role: "STUDENT", OR: [
        { name: { contains: query, mode: "insensitive" } }, { email: { contains: query, mode: "insensitive" } },
      ] },
      select: { id: true, name: true, email: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 8,
    });
    return { ok: true as const, rows };
  } catch (error) {
    return failed(error, "search");
  }
}

export async function assignAction(studentId: string, exerciseId: string, instruction: string) {
  return apply("ADMIN", "create", (actorId) => assignExercise(actorId, studentId, exerciseId, instruction));
}

export async function submitAction(id: string, response: string, attemptId: string | null) {
  return apply("STUDENT", "submit", (actorId) => submitAssignment(actorId, id, response, attemptId));
}

export async function reviewAction(id: string, feedback: string) {
  return apply("ADMIN", "review", (actorId) => reviewAssignment(actorId, id, feedback));
}

export async function withdrawAction(id: string) {
  return apply("ADMIN", "withdraw", (actorId) => withdrawAssignment(actorId, id));
}

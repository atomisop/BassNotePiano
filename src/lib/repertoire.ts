import { prisma } from "@/lib/prisma";
import { cleanSongTitle } from "@/lib/progressReport";

/** A student keeps at most this many songs, so the list stays a list. */
export const MAX_SONGS = 300;

export class RepertoireError extends Error {}

export interface SongRow {
  id: string;
  title: string;
  /** ISO */
  learnedOn: string;
}

/** The songs a student has learned, newest first. */
export async function listRepertoire(studentId: string): Promise<SongRow[]> {
  const rows = await prisma.repertoireItem.findMany({ where: { studentId }, orderBy: [{ learnedOn: "desc" }, { createdAt: "desc" }], select: { id: true, title: true, learnedOn: true } });
  return rows.map((r) => ({ id: r.id, title: r.title, learnedOn: r.learnedOn.toISOString() }));
}

/** The teacher adds a song a student has learned. The same title twice (any letter case) is refused. */
export async function addRepertoireItem(adminId: string, studentId: string, rawTitle: string): Promise<SongRow> {
  const title = cleanSongTitle(rawTitle);
  if (!title) throw new RepertoireError("Type the song's name.");
  const student = await prisma.user.findUnique({ where: { id: studentId }, select: { role: true } });
  if (!student || student.role === "ADMIN") throw new RepertoireError("That student was not found.");
  const [count, same] = await Promise.all([
    prisma.repertoireItem.count({ where: { studentId } }),
    prisma.repertoireItem.findFirst({ where: { studentId, title: { equals: title, mode: "insensitive" } }, select: { id: true } }),
  ]);
  if (same) throw new RepertoireError("That song is already on their list.");
  if (count >= MAX_SONGS) throw new RepertoireError(`A list holds ${MAX_SONGS} songs at most. Remove one first.`);
  const row = await prisma.repertoireItem.create({ data: { studentId, title, addedById: adminId }, select: { id: true, title: true, learnedOn: true } });
  return { id: row.id, title: row.title, learnedOn: row.learnedOn.toISOString() };
}

export async function removeRepertoireItem(itemId: string): Promise<void> {
  await prisma.repertoireItem.deleteMany({ where: { id: itemId } });
}

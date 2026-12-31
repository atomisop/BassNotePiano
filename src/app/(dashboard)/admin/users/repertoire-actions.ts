"use server";

import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { reportError } from "@/lib/reportError";
import { RepertoireError, addRepertoireItem, listRepertoire, removeRepertoireItem, type SongRow } from "@/lib/repertoire";

async function requireAdminId(): Promise<string> {
  const session = await getServerAuthSession();
  if (!session?.user || session.user.role !== "ADMIN") throw new RepertoireError("Not allowed.");
  return session.user.id;
}

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

function fail(err: unknown): { ok: false; error: string } {
  if (err instanceof RepertoireError) return { ok: false, error: err.message };
  reportError(err, "Repertoire");
  return { ok: false, error: "That didn't go through. Try again in a moment." };
}

/** The songs a student has learned. Admin only. */
export async function listSongsAction(studentId: string): Promise<Result<{ songs: SongRow[] }>> {
  try {
    await requireAdminId();
    return { ok: true, songs: await listRepertoire(String(studentId).slice(0, 64)) };
  } catch (err) {
    return fail(err);
  }
}

export async function addSongAction(studentId: string, title: string): Promise<Result<{ song: SongRow }>> {
  try {
    const adminId = await requireAdminId();
    const song = await addRepertoireItem(adminId, String(studentId).slice(0, 64), String(title ?? ""));
    await prisma.auditLog.create({ data: { actorId: adminId, action: "repertoire.add", targetType: "User", targetId: String(studentId).slice(0, 64), detail: song.title } }).catch(() => undefined);
    return { ok: true, song };
  } catch (err) {
    return fail(err);
  }
}

export async function removeSongAction(songId: string): Promise<Result<object>> {
  try {
    await requireAdminId();
    await removeRepertoireItem(String(songId).slice(0, 64));
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

"use server";

import { knownOrReported } from "@/lib/actionErrors";
import { revalidatePath } from "next/cache";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { createScholarshipCode, findScholarshipAccount, regenerateScholarshipCode, revokeScholarshipCode, ScholarshipError, updateScholarshipCode } from "@/lib/scholarships";
import { formatScholarshipCode } from "@/lib/scholarshipRules";
import { withStudentNotice } from "@/lib/notifyScope";

async function requireOwner() {
  const session = await getServerAuthSession();
  if (!session?.user || session.user.role !== "ADMIN" || !isOwnerEmail(session.user.email)) throw new ScholarshipError("Only the owner can manage scholarships.");
  return { id: session.user.id, email: session.user.email ?? null };
}

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (err: unknown) => ({ ok: false as const, error: knownOrReported(err, err instanceof ScholarshipError, "action", "That didn't go through. Try again in a moment.") });

export async function createScholarshipAction(input: { email: string; percent: number; code: string; note: string; expiresOn: string }, notify = false): Promise<Result<{ code: string }>> {
  try {
    const actor = await requireOwner();
    const expiresAt = input.expiresOn ? new Date(`${input.expiresOn}T23:59:59-05:00`) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) throw new ScholarshipError("Enter a valid last claim day.");
    const row = await withStudentNotice(notify, () => createScholarshipCode({ email: input.email, percent: Number(input.percent), code: input.code, note: input.note, expiresAt, actor }));
    revalidatePath("/admin/scholarships");
    return { ok: true, code: formatScholarshipCode(row.code) };
  } catch (err) {
    if (!(err instanceof ScholarshipError)) console.error(err);
    return fail(err);
  }
}

export async function revokeScholarshipAction(id: string): Promise<Result> {
  try {
    const actor = await requireOwner();
    await revokeScholarshipCode(id, actor);
    revalidatePath("/admin/scholarships");
    return { ok: true };
  } catch (err) {
    if (!(err instanceof ScholarshipError)) console.error(err);
    return fail(err);
  }
}

const toExpiry = (expiresOn: string) => {
  if (!expiresOn) return null;
  const d = new Date(`${expiresOn}T23:59:59-05:00`);
  if (Number.isNaN(d.getTime())) throw new ScholarshipError("Enter a valid last claim day.");
  return d;
};

export async function updateScholarshipAction(id: string, input: { percent: number; note: string; expiresOn: string }): Promise<Result> {
  try {
    const actor = await requireOwner();
    await updateScholarshipCode(id, { percent: Number(input.percent), note: input.note, expiresAt: toExpiry(input.expiresOn) }, actor);
    revalidatePath("/admin/scholarships");
    return { ok: true };
  } catch (err) {
    if (!(err instanceof ScholarshipError)) console.error(err);
    return fail(err);
  }
}

export async function regenerateScholarshipAction(id: string): Promise<Result<{ code: string }>> {
  try {
    const actor = await requireOwner();
    const code = await regenerateScholarshipCode(id, actor);
    revalidatePath("/admin/scholarships");
    return { ok: true, code: formatScholarshipCode(code) };
  } catch (err) {
    if (!(err instanceof ScholarshipError)) console.error(err);
    return fail(err);
  }
}

/** Live check behind the email box: is there a student account with this email? */
export async function lookupScholarshipAccountAction(email: string): Promise<Result<{ name: string | null; email: string; verified: boolean } | { found: false }>> {
  try {
    await requireOwner();
    const a = await findScholarshipAccount(email);
    return a ? { ok: true, name: a.name, email: a.email, verified: a.verified } : { ok: true, found: false };
  } catch (err) {
    return fail(err);
  }
}

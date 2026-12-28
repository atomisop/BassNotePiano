"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { knownOrReported } from "@/lib/actionErrors";
import { cancelCoParentInvite, CoParentError, getCoParentState, inviteCoParent, removeCoParent, respondToCoParentInvite, type CoParentState } from "@/lib/coParents";

type Result = { ok: true; message: string } | { ok: false; error: string };

async function requireUser() {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/parent");
  return session.user;
}

const fail = (err: unknown): Result => ({ ok: false, error: knownOrReported(err, err instanceof CoParentError, "second parent") });

export async function coParentStateAction(): Promise<CoParentState> {
  return getCoParentState((await requireUser()).id);
}

export async function inviteCoParentAction(email: string): Promise<Result> {
  const user = await requireUser();
  try {
    await inviteCoParent(user.id, String(email));
    return { ok: true, message: "Request sent. They are added once they accept." };
  } catch (err) {
    return fail(err);
  }
}

export async function cancelCoParentInviteAction(inviteId: string): Promise<Result> {
  const user = await requireUser();
  await cancelCoParentInvite(user.id, String(inviteId));
  return { ok: true, message: "Request withdrawn" };
}

export async function respondToCoParentInviteAction(inviteId: string, accept: boolean): Promise<Result> {
  const user = await requireUser();
  try {
    const { linked } = await respondToCoParentInvite(user.id, String(inviteId), accept === true);
    revalidatePath("/", "layout");
    return { ok: true, message: accept ? `You are now a parent of ${linked} ${linked === 1 ? "kid" : "kids"}` : "Declined" };
  } catch (err) {
    return fail(err);
  }
}

export async function removeCoParentAction(otherParentId: string): Promise<Result> {
  const user = await requireUser();
  try {
    await removeCoParent(user.id, String(otherParentId));
    revalidatePath("/", "layout");
    return { ok: true, message: "Removed" };
  } catch (err) {
    return fail(err);
  }
}

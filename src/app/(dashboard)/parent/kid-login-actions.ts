"use server";

import { revalidatePath } from "next/cache";
import { getServerAuthSession } from "@/lib/auth";
import { knownOrReported } from "@/lib/actionErrors";
import { addKidByName, finishKidLogin, KidLoginError, startKidLogin } from "@/lib/kidLogin";
import { ParentLinkError } from "@/lib/parentLinks";

type Result = { ok: true } | { ok: false; error: string };
const known = (err: unknown) => err instanceof KidLoginError || err instanceof ParentLinkError;

/** Sends a code to the email the parent typed for their kid. Only the kid's own parent, read from the session. */
export async function startKidLoginAction(childId: string, email: string): Promise<Result> {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return { ok: false, error: "Sign in first." };
  try {
    await startKidLogin(session.user.id, String(childId), String(email));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: knownOrReported(err, known(err), "kid login start") };
  }
}

export async function finishKidLoginAction(childId: string, email: string, code: string): Promise<Result> {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return { ok: false, error: "Sign in first." };
  try {
    await finishKidLogin(session.user.id, String(childId), String(email), String(code));
    revalidatePath(`/parent/${childId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: knownOrReported(err, known(err), "kid login finish") };
  }
}

/** Parent mode: adds a kid by name (no email needed). The parent is read from the session. */
export async function addKidByNameAction(name: string): Promise<Result> {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return { ok: false, error: "Sign in first." };
  try {
    await addKidByName(session.user.id, String(name));
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: knownOrReported(err, known(err), "kid add") };
  }
}

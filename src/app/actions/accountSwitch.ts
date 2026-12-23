"use server";

import { getServerAuthSession } from "@/lib/auth";
import { forgetAccount, rememberAccount, switchMenuFor, type SwitchMenu } from "@/lib/accountSwitch";

/**
 * The profile menu's account list (accountSwitch.ts). Each action works only on the account signed in now, read from the session on
 * the server; the browser never names whose entry to add.
 */

/** Remembers the signed-in account on this device, so it can be switched back to later. */
export async function rememberThisAccountAction(): Promise<void> {
  const session = await getServerAuthSession();
  if (session?.user?.id) await rememberAccount(session.user.id, session.user.sid, session.user.via);
}

export async function switchMenuAction(): Promise<SwitchMenu | null> {
  const session = await getServerAuthSession();
  return session?.user?.id ? switchMenuFor(session.user.id) : null;
}

/** Logging out takes the account off this device's list too. */
export async function forgetThisAccountAction(): Promise<void> {
  const session = await getServerAuthSession();
  if (session?.user?.id) await forgetAccount(session.user.id);
}

/** Takes another remembered account off this device's list (its own sessions elsewhere are untouched). */
export async function forgetOtherAccountAction(userId: string): Promise<void> {
  const session = await getServerAuthSession();
  if (session?.user?.id && typeof userId === "string") await forgetAccount(userId);
}

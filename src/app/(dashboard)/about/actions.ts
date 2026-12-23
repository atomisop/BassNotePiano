"use server";

import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { LATEST_ENTRY } from "@/lib/changelog";

/** Remembers, on the account, that this What's new version has been shown. */
export async function markPatchNotesSeenAction(): Promise<void> {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return;
  await prisma.user.update({ where: { id: session.user.id }, data: { lastSeenPatchVersion: LATEST_ENTRY.version } });
  revalidatePath("/", "layout"); // the top banners wait for this popup to be done
}

/** Called on skip/finish, whether the tour opened automatically or was replayed manually from Settings, idempotent either way. */
export async function markOnboardingTourSeenAction(): Promise<void> {
  const session = await getServerAuthSession();
  if (!session?.user?.id) return;
  // The first tour done: "What's new" would only list changes to an app they have just met, so it is marked read with it (a first
  // visit gets one popup, not two in a row). A tour replayed later from Settings does not touch it.
  const me = await prisma.user.findUnique({ where: { id: session.user.id }, select: { onboardingTourSeenAt: true } });
  await prisma.user.update({
    where: { id: session.user.id },
    data: { onboardingTourSeenAt: new Date(), ...(me?.onboardingTourSeenAt ? {} : { lastSeenPatchVersion: LATEST_ENTRY.version }) },
  });
  revalidatePath("/", "layout"); // the top banners wait for the tour to be done
}

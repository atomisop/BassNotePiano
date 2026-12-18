"use server";

import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import type { PracticePhase } from "@/lib/fingerPracticeConstants";
import { recordPracticeBeat, type FingerPracticeStatus } from "@/lib/fingerPractice";

/** One heartbeat of the practice timer. The server decides how much time it counts. */
export async function practiceBeatAction(phase: PracticePhase): Promise<FingerPracticeStatus & { justCompleted: boolean }> {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/practice");
  if (phase !== "start" && phase !== "tick" && phase !== "pause") throw new Error("Unknown practice phase");
  return recordPracticeBeat(session.user.id, phase);
}

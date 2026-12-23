"use server";

import { withStudentNotice } from "@/lib/notifyScope";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { getServerAuthSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { creditsToStored } from "@/lib/classCreditPricing";
import {
  searchUsersForCredits,
  adjustUserCredits,
  getUserCreditHistory,
  CreditAdjustmentError,
} from "@/lib/creditAdjustments";

// Same pattern as every other admin actions.ts this session, the admin
// layout's redirect only protects rendering, not these Server Actions,
// so this re-check is the actual authorization boundary.
async function requireAdmin() {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/admin/payments?tab=credits");
  if (session.user.role !== "ADMIN") redirect("/dashboard");
  return session.user;
}

export async function searchUsersForCreditsAction(query: string) {
  await requireAdmin();
  return searchUsersForCredits(query);
}

export async function getUserCreditHistoryAction(userId: string) {
  await requireAdmin();
  return getUserCreditHistory(userId);
}

export async function adjustUserCreditsAction(targetUserId: string, amount: number, reasonNote: string, notify = true) {
  return withStudentNotice(notify, async () => {
    const admin = await requireAdmin();
    // Taking credits back is fine for staff; adding them is giving away value, which only the owner does.
    if (amount > 0 && !isOwnerEmail(admin.email)) return { ok: false as const, error: "Only the owner can add credits." };
    try {
      const result = await adjustUserCredits(admin.id, targetUserId, amount, reasonNote, { respectHeld: true });
      await logAudit({ actorId: admin.id, actorEmail: admin.email, action: amount > 0 ? "credits.grant" : "credits.revoke", targetType: "User", targetId: targetUserId, detail: `${amount > 0 ? "+" : ""}${amount}. ${reasonNote}` });
      revalidatePath("/", "layout");
      return { ok: true as const, balance: result.balance };
    } catch (err) {
      if (err instanceof CreditAdjustmentError) {
        return { ok: false as const, error: err.message };
      }
      throw err;
    }
  });
}


/** People > Select > "Give a makeup class": 1 class credit (never expires) for one person, owner only, through the same path as Add credits. */
export async function giveMakeupClassAction(targetUserId: string, notify = false) {
  // Checked here as well as inside the credit action: giving credits away is the owner's alone.
  const admin = await requireAdmin();
  if (!isOwnerEmail(admin.email)) return { ok: false as const, error: "Only the owner can add credits." };
  return adjustUserCreditsAction(targetUserId, creditsToStored(1), "Makeup class", notify);
}

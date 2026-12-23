"use server";

import { revalidatePath } from "next/cache";
import { getServerAuthSession } from "@/lib/auth";
import { acceptPlanOffer, type AcceptPlanOfferResult } from "@/lib/planOffers";
import { runOnce } from "@/lib/idempotency";
import { reportError } from "@/lib/reportError";

/** The person accepts the plan the studio built for them: agreed to the terms, signed in with the email the link was made for. */
export async function acceptPlanOfferAction(token: string, input: { agreed: boolean; expectedPerBillCents?: number; idempotencyKey?: string }): Promise<AcceptPlanOfferResult> {
  const session = await getServerAuthSession();
  if (!session?.user) return { ok: false, error: "Sign in first, then accept." };
  const userId = session.user.id;
  try {
    const result = await runOnce(userId, "plan-offer-accept", input.idempotencyKey, () => acceptPlanOffer(String(token), userId, { agreed: input.agreed === true, expectedPerBillCents: typeof input.expectedPerBillCents === "number" ? input.expectedPerBillCents : undefined }), {
      isSuccess: (r) => r.ok,
      whileRunning: { ok: false, error: "Still working on it. One moment." },
    });
    revalidatePath(`/plan/${token}`);
    revalidatePath("/", "layout");
    return result;
  } catch (err) {
    reportError(err, "plan offer accept");
    return { ok: false, error: "That didn't go through. Try again in a moment, and if it keeps happening, message us." };
  }
}

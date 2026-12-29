"use server";

import { revalidatePath } from "next/cache";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { knownOrReported } from "@/lib/actionErrors";
import { isValidIdempotencyKey, runOnce } from "@/lib/idempotency";
import { withStudentNotice } from "@/lib/notifyScope";
import { PaymentPlanError } from "@/lib/paymentPlans";
import { enrollStudent, getEnrollmentContext, getEnrollmentSlot, type EnrollmentContext, type EnrollmentInput, type EnrollmentResult } from "@/lib/ownerEnrollment";
import type { PlanSetupSlot } from "@/lib/planSetup";
import type { TypedWeeklyTime } from "@/lib/weeklyTimeRules";

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

async function ownerOnly<T extends object>(work: (ownerId: string) => Promise<Result<T>>): Promise<Result<T>> {
  const owner = (await getServerAuthSession())?.user;
  if (owner?.role !== "ADMIN" || !isOwnerEmail(owner.email)) return { ok: false, error: "Only the studio owner can enroll students." };
  try {
    return await work(owner.id);
  } catch (err) {
    return { ok: false, error: knownOrReported(err, err instanceof PaymentPlanError, "owner enrollment", "Something went wrong. Check the student's plan before trying again.") };
  }
}

export async function enrollmentContextAction(email: string): Promise<Result<{ context: EnrollmentContext }>> {
  return ownerOnly(async () => ({ ok: true, context: await getEnrollmentContext(email) }));
}

export async function enrollmentSlotAction(email: string, time: TypedWeeklyTime): Promise<Result<{ slot: PlanSetupSlot }>> {
  return ownerOnly(async () => ({ ok: true, slot: await getEnrollmentSlot(email, time) }));
}

export async function enrollStudentAction(input: EnrollmentInput, key: string, notify: boolean): Promise<Result<{ result: EnrollmentResult }>> {
  return ownerOnly(async (ownerId) => {
    if (!isValidIdempotencyKey(key)) return { ok: false, error: "Refresh the page and try again." };
    const response = await runOnce<Result<{ result: EnrollmentResult }>>(
      ownerId, "plan.enroll", key,
      () => withStudentNotice(notify === true, async () => ({ ok: true as const, result: await enrollStudent(ownerId, input) })),
      { isSuccess: (r) => r.ok, whileRunning: { ok: false, error: "Enrollment is already in progress." } },
    );
    if (response.ok) revalidatePath("/", "layout");
    return response;
  });
}

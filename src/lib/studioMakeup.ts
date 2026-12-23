import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * When the STUDIO cancels a class (one class, all upcoming, or a closed day), the student's credit for it must not quietly run out at the
 * end of their 28-day cycle, as it did before: they did nothing wrong. A canceled class never took its credit (the charge waits for the
 * attendance mark), so the credit is still in the student's balance, inside an expiring plan grant. This moves that many credits out of
 * the soonest-expiring grants into a new grant that never expires. The balance itself does not change. A class the student skipped or
 * canceled themselves keeps the ordinary rules.
 *
 * Returns the stored credits it made permanent (it can be fewer than asked when the student's expiring grants hold fewer).
 */
export async function keepCreditsForStudioCancellation(studentId: string, storedCredits: number, scheduledAt?: Date): Promise<number> {
  if (!Number.isInteger(storedCredits) || storedCredits <= 0) return 0;
  // A class whose time has passed is not made up this way (a past class the studio cancels is a correction, not a lost lesson).
  if (scheduledAt && scheduledAt.getTime() < Date.now()) return 0;
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "User" WHERE id = ${studentId} FOR UPDATE`;
    const grants = await tx.creditGrant.findMany({
      where: { userId: studentId, expiredAt: null, creditsRemaining: { gt: 0 }, expiresAt: { not: null, gt: new Date() } },
      orderBy: { expiresAt: "asc" },
      select: { id: true, creditsRemaining: true },
    });
    let left = storedCredits;
    for (const g of grants) {
      if (left <= 0) break;
      const take = Math.min(g.creditsRemaining, left);
      await tx.creditGrant.update({ where: { id: g.id }, data: { creditsRemaining: { decrement: take } } });
      left -= take;
    }
    const moved = storedCredits - left;
    if (moved > 0) {
      await tx.creditGrant.create({ data: { userId: studentId, source: "STUDIO_MAKEUP", creditsGranted: moved, creditsRemaining: moved, expiresAt: null } });
    }
    return moved;
  });
}

/** The sentence a studio-cancellation notice ends with: the credit stays, and how to use it. */
export const MAKEUP_SENTENCE = "Your credit for it does not expire, so book a makeup class whenever it suits you.";

/** For many canceled classes at once: the credits each student's classes held, kept for each student. */
export async function keepCreditsForBookings(bookings: { studentId: string; creditsSpent: number; scheduledAt: Date }[]): Promise<void> {
  const perStudent = new Map<string, number>();
  for (const b of bookings) {
    if (b.scheduledAt.getTime() < Date.now()) continue;
    perStudent.set(b.studentId, (perStudent.get(b.studentId) ?? 0) + b.creditsSpent);
  }
  for (const [studentId, credits] of perStudent) {
    await keepCreditsForStudioCancellation(studentId, credits).catch((err) => console.error("Keeping a studio-canceled credit failed (non-blocking):", err));
  }
}

/** How many makeup classes a student's kept studio-cancellation credits pay for right now. */
export async function makeupClassesAvailable(db: Prisma.TransactionClient | typeof prisma, studentId: string, creditsPerClass: number): Promise<number> {
  const kept = await db.creditGrant.aggregate({ where: { userId: studentId, source: "STUDIO_MAKEUP", expiredAt: null, creditsRemaining: { gt: 0 } }, _sum: { creditsRemaining: true } });
  return Math.floor((kept._sum.creditsRemaining ?? 0) / creditsPerClass);
}

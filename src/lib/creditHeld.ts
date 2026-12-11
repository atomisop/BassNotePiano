import { prisma } from "@/lib/prisma";

/** STORED credits each person's booked (SCHEDULED) classes hold, the same sum the booking rules and the top bar subtract. */
export async function heldCreditsByUser(userIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Map();
  const rows = await prisma.classBooking.groupBy({ by: ["studentId"], where: { studentId: { in: ids }, status: "SCHEDULED" }, _sum: { creditsSpent: true } });
  return new Map(rows.map((r) => [r.studentId, r._sum.creditsSpent ?? 0]));
}

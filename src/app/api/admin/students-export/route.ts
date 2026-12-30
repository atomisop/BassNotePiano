import { NextResponse } from "next/server";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { prisma } from "@/lib/prisma";
import { storedToCredits } from "@/lib/classCreditPricing";
import { isPausedNow } from "@/lib/planPause";
import { easternDay, studentsCsv } from "@/lib/incomeYear";

export const dynamic = "force-dynamic";

/** The owner's own student list as a file (name, contact, plan, credits). Owner only; anyone else gets a 404. Audited. */
export async function GET() {
  const session = await getServerAuthSession();
  if (!session?.user || session.user.role !== "ADMIN" || !isOwnerEmail(session.user.email)) return new NextResponse("Not found", { status: 404 });
  const now = new Date();
  const users = await prisma.user.findMany({
    where: { role: { not: "ADMIN" }, bannedAt: null },
    select: {
      name: true,
      email: true,
      phone: true,
      createdAt: true,
      classCredits: true,
      paymentPlans: { where: { status: "ACTIVE" }, orderBy: { createdAt: "desc" }, take: 1, select: { nextDueDate: true, pausedAt: true, pauseUntil: true, installmentsPaid: true } },
      _count: { select: { classBookings: { where: { attendance: "PRESENT" } } } },
    },
  });
  const csv = studentsCsv(
    users.map((u) => {
      const plan = u.paymentPlans[0];
      const paused = plan ? isPausedNow(plan, now) : false;
      return {
        name: u.name ?? "",
        // A managed kid's placeholder address is not an email anyone can use.
        email: u.email.endsWith(".invalid") ? "" : u.email,
        phone: u.phone ?? "",
        joined: u.createdAt,
        plan: !plan ? "None" : paused ? "Paused" : plan.installmentsPaid > 0 ? "Active" : "Waiting for first payment",
        nextBill: plan && !paused && plan.installmentsPaid > 0 ? plan.nextDueDate : null,
        credits: storedToCredits(u.classCredits),
        classesTaken: u._count.classBookings,
      };
    }),
  );
  await prisma.auditLog.create({ data: { actorId: session.user.id, actorEmail: session.user.email, action: "data.export-students", detail: `${users.length} students` } }).catch(() => undefined);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bass-note-piano-students-${easternDay(now)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

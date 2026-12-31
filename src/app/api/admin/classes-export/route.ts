import { NextResponse } from "next/server";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { prisma } from "@/lib/prisma";
import { CALLED_OUT_REASON } from "@/lib/callOuts";
import { classesCsv } from "@/lib/incomeYear";

export const dynamic = "force-dynamic";

/** A year of classes as a file: who, when, and how each one ended. Owner only; anyone else gets a 404. Audited. */
export async function GET(request: Request) {
  const session = await getServerAuthSession();
  if (!session?.user || session.user.role !== "ADMIN" || !isOwnerEmail(session.user.email)) return new NextResponse("Not found", { status: 404 });
  const now = new Date();
  const asked = Number(new URL(request.url).searchParams.get("year"));
  const year = Number.isInteger(asked) && asked >= 2020 && asked <= now.getFullYear() + 1 ? asked : now.getFullYear();
  const rows = await prisma.classBooking.findMany({
    where: { scheduledAt: { gte: new Date(Date.UTC(year, 0, 1) - 86_400_000), lte: new Date(Date.UTC(year + 1, 0, 1) + 86_400_000) } },
    select: { scheduledAt: true, status: true, attendance: true, canceledReason: true, student: { select: { name: true, email: true } } },
  });
  const csv = classesCsv(
    rows.map((r) => ({
      at: r.scheduledAt,
      student: r.student.name ?? (r.student.email.endsWith(".invalid") ? "" : r.student.email),
      outcome:
        r.status === "CANCELED"
          ? r.canceledReason?.startsWith(CALLED_OUT_REASON)
            ? "Called out"
            : "Canceled"
          : r.attendance === "PRESENT"
            ? "Came"
            : r.attendance === "NO_SHOW"
              ? "Absent"
              : r.scheduledAt > now
                ? "Booked"
                : "Not marked",
    })),
    year,
  );
  await prisma.auditLog.create({ data: { actorId: session.user.id, actorEmail: session.user.email, action: "data.export-classes", detail: String(year) } }).catch(() => undefined);
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="bass-note-piano-classes-${year}.csv"`, "Cache-Control": "no-store" },
  });
}

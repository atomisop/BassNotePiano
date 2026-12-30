import { NextResponse } from "next/server";
import { getServerAuthSession } from "@/lib/auth";
import { isOwnerEmail } from "@/lib/adminNotifications";
import { incomeCsv } from "@/lib/incomeYear";
import { prisma } from "@/lib/prisma";
import { getStudioPaidRows } from "@/lib/incomeYearData";

export const dynamic = "force-dynamic";

/** The accountant's file: every approved payment of one year. Owner only; anyone else gets a 404. */
export async function GET(request: Request) {
  const session = await getServerAuthSession();
  if (!session?.user || session.user.role !== "ADMIN" || !isOwnerEmail(session.user.email)) return new NextResponse("Not found", { status: 404 });
  const now = new Date().getFullYear();
  const asked = Number(new URL(request.url).searchParams.get("year"));
  const year = Number.isInteger(asked) && asked >= 2020 && asked <= now + 1 ? asked : now;
  const csv = incomeCsv(await getStudioPaidRows(year), year);
  await prisma.auditLog.create({ data: { actorId: session.user.id, actorEmail: session.user.email, action: "data.export-income", detail: String(year) } }).catch(() => undefined);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bass-note-piano-income-${year}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

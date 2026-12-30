import { prisma } from "@/lib/prisma";
import { paymentReferenceCode } from "@/lib/paymentReference";
import { paymentWhat, type PaidRow } from "@/lib/incomeYear";

const METHOD: Record<string, string> = { ZELLE: "Zelle", VENMO: "Venmo" };

/** A day of slack on each side, so a payment near midnight UTC is read and then placed by its Eastern day (rowsOfYear). */
function span(year: number) {
  return { gte: new Date(Date.UTC(year, 0, 1) - 86_400_000), lte: new Date(Date.UTC(year + 1, 0, 1) + 86_400_000) };
}

type Row = { id: string; purpose: string; method: string | null; amountCents: number; reviewedAt: Date | null; updatedAt: Date; user: { name: string | null; email: string } };

function toPaid(rows: Row[]): PaidRow[] {
  return rows.map((r) => ({
    at: r.reviewedAt ?? r.updatedAt,
    amountCents: r.amountCents,
    who: r.user.name ?? r.user.email,
    // A managed kid's placeholder address is not an email anyone can use.
    email: r.user.email.endsWith(".invalid") ? "" : r.user.email,
    what: paymentWhat(r.purpose),
    method: METHOD[r.method ?? ""] ?? "",
    code: paymentReferenceCode(r.id),
  }));
}

const SELECT = { id: true, purpose: true, method: true, amountCents: true, reviewedAt: true, updatedAt: true, user: { select: { name: true, email: true } } } as const;

/**
 * Every approved payment with money in it around `year`, for the owner. A group's combined bill is left out, as in every revenue
 * sum: its money is counted once, on each member's own bill.
 */
export async function getStudioPaidRows(year: number): Promise<PaidRow[]> {
  const when = span(year);
  const rows = await prisma.zellePayment.findMany({
    where: { purpose: { not: "FAMILY_PLAN_INSTALLMENT" }, status: "VERIFIED", amountCents: { gt: 0 }, OR: [{ reviewedAt: when }, { reviewedAt: null, updatedAt: when }] },
    select: SELECT,
  });
  return toPaid(rows);
}

/** What one account paid around `year`: the bills it paid itself, a group's combined bill as the one payment it was. */
export async function getPayerPaidRows(userId: string, year: number): Promise<PaidRow[]> {
  const when = span(year);
  const rows = await prisma.zellePayment.findMany({
    where: { userId, bundleId: null, status: "VERIFIED", amountCents: { gt: 0 }, OR: [{ reviewedAt: when }, { reviewedAt: null, updatedAt: when }] },
    select: SELECT,
  });
  return toPaid(rows);
}

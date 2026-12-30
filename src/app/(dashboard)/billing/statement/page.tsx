import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageBack } from "@/components/ui/BackLink";
import { PrintReceiptButton } from "@/components/billing/PrintReceiptButton";
import { easternDay, rowsOfYear } from "@/lib/incomeYear";
import { getPayerPaidRows } from "@/lib/incomeYearData";

export const metadata = { title: "Yearly statement" };

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const day = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

/**
 * Everything one account paid in a year, on one page to keep or print (2026-12-30). The person who paid sees their own; an admin
 * can open anyone's with `?user=`. Anyone else asking for another account gets a 404.
 */
export default async function StatementPage(props: { searchParams: Promise<{ year?: string; user?: string }> }) {
  const sp = await props.searchParams;
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/billing/statement");

  const thisYear = Number(easternDay(new Date()).slice(0, 4));
  const asked = Number(sp.year);
  const year = Number.isInteger(asked) && asked >= 2020 && asked <= thisYear ? asked : thisYear;
  const userId = typeof sp.user === "string" && sp.user !== session.user.id ? sp.user : session.user.id;
  if (userId !== session.user.id && session.user.role !== "ADMIN") notFound();

  const person = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
  if (!person) notFound();
  const rows = rowsOfYear(await getPayerPaidRows(userId, year), year);
  const total = rows.reduce((n, r) => n + r.amountCents, 0);
  const other = userId === session.user.id ? "" : `&user=${encodeURIComponent(userId)}`;
  const years = [thisYear, thisYear - 1, thisYear - 2];

  return (
    <div className="mx-auto max-w-xl">
      <PageBack href="/billing/history" className="mb-4" />

      <nav aria-label="Year" className="mb-4 flex gap-2 print:hidden">
        {years.map((y) => (
          <Link
            key={y}
            href={`/billing/statement?year=${y}${other}`}
            aria-current={y === year ? "page" : undefined}
            className={`tap inline-flex items-center rounded-full px-3.5 py-1.5 text-small font-medium ${y === year ? "bg-slate-50/12 text-slate-50" : "text-slate-400 hover:text-slate-200"}`}
          >
            {y}
          </Link>
        ))}
      </nav>

      <article aria-labelledby="statement-title" className="print-only-receipt rounded-card bg-neu-base p-6 sm:p-8">
        <header className="flex items-center gap-3">
          <Image src="/logo-mark.png" alt="" width={40} height={40} className="rounded-xl" />
          <p className="text-body font-semibold text-slate-50">Bass Note Piano</p>
        </header>

        <h1 id="statement-title" className="mt-8 text-small font-medium text-slate-400">
          Payments in {year}
        </h1>
        <p className="mt-1 text-figure font-semibold tabular-nums leading-none text-slate-50">{usd(total)}</p>
        <p className="mt-2 text-body text-slate-300">
          Paid by {person.name ?? person.email}
          {rows.length > 0 ? `, ${rows.length} ${rows.length === 1 ? "payment" : "payments"}` : ""}
        </p>

        {rows.length === 0 ? (
          <p className="mt-8 text-body text-slate-400">No payments in {year}.</p>
        ) : (
          <table className="mt-8 w-full text-body">
            <thead>
              <tr className="text-left text-small text-slate-400">
                <th scope="col" className="pb-2 font-medium">Date</th>
                <th scope="col" className="pb-2 font-medium">For</th>
                <th scope="col" className="pb-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} className="border-t border-slate-50/8 align-top">
                  <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-slate-300">{day(r.at)}</td>
                  <td className="py-2.5 pr-3 text-slate-50">
                    {r.what}
                    <span className="block text-small tabular-nums text-slate-500">{r.code}</span>
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-slate-50">{usd(r.amountCents)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-50/16">
                <th scope="row" colSpan={2} className="py-3 text-left font-semibold text-slate-50">Total</th>
                <td className="py-3 text-right font-semibold tabular-nums text-slate-50">{usd(total)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </article>

      {rows.length > 0 && (
        <div className="mt-5 print:hidden">
          <PrintReceiptButton />
        </div>
      )}
    </div>
  );
}

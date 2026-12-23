"use client";

import { shownEmail } from "@/lib/planOfferRules";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { ChevronRight } from "@/components/ui/appIcons";

type ReportGroup = { title: string; cols: { label: string; num?: boolean }[] };
type ReportRow = { id: string; name: string; email: string; values: Record<string, string> };

/** Send only the formatted report once. Both layouts read the same figures. */
export function StudentReport({ groups, rows }: { groups: ReportGroup[]; rows: ReportRow[] }) {
  return (
    <>
      <Card padded={false} className="hidden overflow-x-auto md:block">
        <table aria-label="Student details" className="w-full min-w-max text-small">
          <thead>
            <tr className="text-slate-400">
              <th rowSpan={2} scope="col" className="sticky left-0 z-10 bg-neu-base px-4 pb-2 pt-3 text-left align-bottom font-medium">
                Student
              </th>
              {groups.map((g) => (
                <th key={g.title} colSpan={g.cols.length} scope="colgroup" className="border-l border-(--neu-edge) px-3 pt-3 text-left font-semibold text-slate-200">
                  {g.title}
                </th>
              ))}
            </tr>
            <tr className="border-b border-(--neu-edge) text-slate-500">
              {groups.flatMap((g) =>
                g.cols.map((c, i) => (
                  <th key={`${g.title}:${c.label}`} scope="col" className={`whitespace-nowrap px-3 pb-2 pt-1 font-medium ${c.num ? "text-right" : "text-left"} ${i === 0 ? "border-l border-(--neu-edge)" : ""}`}>
                    {c.label}
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-(--neu-edge)">
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-neu-lift/60">
                <th scope="row" className="sticky left-0 z-10 bg-neu-base px-4 py-2.5 text-left font-normal">
                  <Link href={`/admin/users/${p.id}`} prefetch={false} className="tap block max-w-52 truncate font-medium text-slate-100 hover:underline">
                    {p.name}
                  </Link>
                  <span className="block max-w-52 truncate text-slate-500">{shownEmail(p.email)}</span>
                </th>
                {groups.flatMap((g) =>
                  g.cols.map((c, i) => (
                    <td key={`${g.title}:${c.label}`} className={`whitespace-nowrap px-3 py-2.5 text-slate-300 ${c.num ? "text-right tabular-nums" : ""} ${i === 0 ? "border-l border-(--neu-edge)" : ""}`}>
                      {p.values[c.label]}
                    </td>
                  )),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card padded={false} className="px-4 md:hidden">
        <ul aria-label="Students" className="divide-y divide-(--neu-edge)">
          {rows.map((p) => (
            <li key={p.id}>
              <details className="group/student">
                <summary className="tap flex cursor-pointer list-none items-center gap-3 rounded-control py-3 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold text-slate-50 group-open/student:whitespace-normal group-open/student:wrap-anywhere">{p.name}</span>
                    <span className="block truncate text-small text-slate-400 group-open/student:whitespace-normal group-open/student:wrap-anywhere">{shownEmail(p.email)}</span>
                  </span>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400 group-open/student:rotate-90" />
                </summary>
                <div className="grid grid-cols-1 gap-4 border-t border-(--neu-edge) py-3">
                  {groups.map((g) => (
                    <div key={g.title}>
                      <h2 className="mb-1 text-small font-semibold text-slate-100">{g.title}</h2>
                      <dl className="grid grid-cols-1 gap-x-5 gap-y-1 text-small min-[520px]:grid-cols-2">
                        {g.cols.map((c) => (
                          <div key={c.label} className="flex justify-between gap-3">
                            <dt className="text-slate-400">{c.label}</dt>
                            <dd className="wrap-anywhere text-right font-medium tabular-nums text-slate-100">{p.values[c.label]}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                  <Link href={`/admin/users/${p.id}`} prefetch={false} className="tap flex min-h-11 items-center justify-between gap-2 border-t border-(--neu-edge) text-body font-semibold text-signal-fg">
                    View student <ChevronRight aria-hidden className="h-4 w-4" />
                  </Link>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

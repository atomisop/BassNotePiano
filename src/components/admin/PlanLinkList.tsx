"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/Toaster";
import { cancelPlanLinkAction, renewPlanLinkAction } from "@/app/(dashboard)/admin/payment-plans/plan-link-actions";
import type { PlanOfferRow } from "@/lib/planOffers";

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
const KIND: Record<PlanOfferRow["kind"], string> = { SOLO: "Just them", PARENT: "Parent and kids", GROUP: "Group" };

function statusLine(row: PlanOfferRow): { text: string; tone: string } {
  if (row.status === "ACCEPTED") return row.paid ? { text: `Accepted ${day(row.acceptedAt!)} · paid`, tone: "text-emerald-400" } : { text: `Accepted ${day(row.acceptedAt!)} · first payment not in yet`, tone: "text-slate-300" };
  if (row.status === "CANCELED") return { text: "Canceled", tone: "text-slate-500" };
  if (row.status === "EXPIRED") return { text: `Expired ${day(row.expiresAt)}`, tone: "text-slate-500" };
  return { text: `Waiting · open until ${day(row.expiresAt)}`, tone: "text-slate-300" };
}

/** The links already made, newest first: who, what, and where each stands. An open one can get a new link or be canceled. */
export function PlanLinkList({ rows }: { rows: PlanOfferRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ id: string; url: string } | null>(null);

  async function renew(id: string) {
    setBusy(id);
    const res = await renewPlanLinkAction(id, false);
    setBusy(null);
    if (!res.ok) return toast.error(res.error);
    setFresh({ id, url: res.url });
    try {
      await navigator.clipboard.writeText(res.url);
      toast.success("New link copied. The old one no longer works.");
    } catch {
      toast.success("New link made. The old one no longer works.");
    }
    router.refresh();
  }

  async function cancel(id: string) {
    setBusy(id);
    const res = await cancelPlanLinkAction(id);
    setBusy(null);
    if (!res.ok) return toast.error(res.error);
    toast.success("Link canceled");
    router.refresh();
  }

  if (rows.length === 0) return <p className="px-1 text-small text-slate-400">No plan links yet.</p>;
  return (
    <ul className="grid gap-2">
      {rows.map((row) => {
        const s = statusLine(row);
        return (
          <li key={row.id} className="grid gap-1 rounded-xl bg-neu-base p-3 shadow-raised-low">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="min-w-0 break-all text-body font-semibold text-slate-50">{row.email}</span>
              <span className="text-small tabular-nums text-slate-300">{usd(row.perBillCents)} every 28 days</span>
            </div>
            <p className="text-small text-slate-400">
              {KIND[row.kind]} · {row.termName}
              {row.people.length > 0 ? ` · ${row.people.join(", ")}` : ""} · made {day(row.createdAt)}
            </p>
            <p className={`text-small ${s.tone}`}>{s.text}</p>
            {fresh?.id === row.id && <input readOnly value={fresh.url} onFocus={(e) => e.currentTarget.select()} aria-label="New plan link" className="min-h-10 w-full rounded-lg bg-slate-50/5 px-3 font-mono text-caption text-slate-200" />}
            <div className="flex flex-wrap gap-2 pt-1">
              {row.status === "ACCEPTED" && row.accountId && (
                <Link href={`/admin/users/${row.accountId}`} className="tap inline-flex items-center text-small text-slate-300 underline">
                  Open their page
                </Link>
              )}
              {(row.status === "OPEN" || row.status === "EXPIRED") && (
                <>
                  <Button type="button" size="sm" variant="secondary" loading={busy === row.id} onClick={() => void renew(row.id)}>
                    New link
                  </Button>
                  <Button type="button" size="sm" variant="ghost" disabled={busy === row.id} onClick={() => void cancel(row.id)}>
                    Cancel
                  </Button>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

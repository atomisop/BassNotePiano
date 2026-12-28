"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/Toaster";
import { cancelCoParentInviteAction, coParentStateAction, inviteCoParentAction, removeCoParentAction, respondToCoParentInviteAction } from "@/app/(dashboard)/parent/co-parent-actions";
import type { CoParentState } from "@/lib/coParents";

const field =
  "h-11 w-full min-w-0 rounded-control bg-neu-base px-4 sm:flex-1 text-body text-slate-100 shadow-pressed-low outline-none placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-ring";
const list = (names: string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/**
 * A second parent (Parent mode): a parent who manages kids asks another grown-up, by email, to be a parent of those kids too. That
 * person accepts from their own account. Shows requests waiting for this account, the other parent, and the requests sent.
 * Draws nothing for someone with no kids and no request.
 */
export function SecondParentPanel() {
  const router = useRouter();
  const [state, setState] = useState<CoParentState | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);

  const load = useCallback(async () => {
    const next = await coParentStateAction().catch(() => null);
    if (next) setState(next);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(key: string, work: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>, after?: () => void) {
    setBusy(key);
    const res = await work().catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment." }));
    setBusy(null);
    if (!res.ok) return void toast.warning(res.error);
    toast.success(res.message);
    after?.();
    await load();
    router.refresh();
  }

  if (!state || (!state.canInvite && state.others.length === 0 && state.sent.length === 0 && state.requests.length === 0)) return null;

  return (
    <section className="mt-8 rounded-card bg-neu-base p-5 shadow-raised-low" aria-label="Second parent">
      <h2 className="text-title font-semibold text-slate-50">Second parent</h2>

      {state.requests.map((r) => (
        <div key={r.inviteId} className="mt-4 grid gap-3 rounded-xl bg-slate-50/5 p-3">
          <p className="text-small text-slate-200">
            {r.fromName} asked you to be a parent too{r.kids.length > 0 ? `, for ${list(r.kids)}` : ""}. You would see their progress, practice and classes, and could book or move their classes. {r.fromName.split(" ")[0]} keeps paying the bills.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" loading={busy === `yes:${r.inviteId}`} disabled={!!busy} onClick={() => void run(`yes:${r.inviteId}`, () => respondToCoParentInviteAction(r.inviteId, true))}>
              Accept
            </Button>
            <Button type="button" size="sm" variant="secondary" disabled={!!busy} onClick={() => void run(`no:${r.inviteId}`, () => respondToCoParentInviteAction(r.inviteId, false))}>
              Decline
            </Button>
          </div>
        </div>
      ))}

      {state.others.length > 0 && (
        <ul className="mt-4 grid gap-2">
          {state.others.map((o) => (
            <li key={o.parentId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50/5 px-3.5 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-body font-medium text-slate-50">{o.name}</span>
                <span className="block truncate text-small text-slate-400">Also a parent of {list(o.kids)}</span>
              </span>
              <Button
                type="button"
                size="sm"
                variant={sure === o.parentId ? "danger" : "ghost"}
                disabled={!!busy}
                loading={busy === `rm:${o.parentId}`}
                onClick={() => (sure === o.parentId ? void run(`rm:${o.parentId}`, () => removeCoParentAction(o.parentId), () => setSure(null)) : setSure(o.parentId))}
              >
                {sure === o.parentId ? (o.removable ? `Yes, remove ${o.name.split(" ")[0]}` : "Yes, stop being a parent here") : o.removable ? "Remove" : "Leave"}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {state.sent.map((s) => (
        <div key={s.inviteId} className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50/5 px-3.5 py-2.5">
          <span className="min-w-0">
            <span className="block truncate text-body font-medium text-slate-50">{s.email}</span>
            <span className="block text-small text-slate-400">Waiting for them to accept</span>
          </span>
          <Button type="button" size="sm" variant="ghost" disabled={!!busy} onClick={() => void run(`cancel:${s.inviteId}`, () => cancelCoParentInviteAction(s.inviteId))}>
            Withdraw
          </Button>
        </div>
      ))}

      {state.canInvite && (
        <form
          className="mt-4 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run("invite", () => inviteCoParentAction(email), () => setEmail(""));
          }}
        >
          <label className="grid gap-1.5">
            <span className="text-small font-medium text-slate-200">Their email</span>
            <span className="flex flex-col gap-2 sm:flex-row">
              <input type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className={field} />
              <Button type="submit" loading={busy === "invite"} disabled={!!busy || !email.trim()}>
                Add second parent
              </Button>
            </span>
          </label>
          <p className="text-small text-slate-400">They accept from their own account, then see and manage all your kids with you. You keep paying the bills, and you can remove them here.</p>
        </form>
      )}
    </section>
  );
}

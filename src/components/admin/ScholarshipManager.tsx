"use client";

import { SendSignUpLink } from "@/components/admin/SendSignUpLink";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/Toaster";
import {
  createScholarshipAction,
  lookupScholarshipAccountAction,
  regenerateScholarshipAction,
  revokeScholarshipAction,
  updateScholarshipAction,
} from "@/app/(dashboard)/admin/scholarships/actions";
import { Meta } from "@/components/ui/CardKit";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { InlineConfirm } from "@/components/admin/InlineConfirm";
import { NotifyToggle, useNotifyStudent } from "@/components/admin/NotifyToggle";
import { TAB_TRACK, tabItem } from "@/components/ui/tabStyles";

export interface ScholarshipRow {
  id: string;
  code: string;
  email: string;
  percent: number;
  note: string | null;
  status: "available" | "claimed" | "ended" | "expired" | "revoked";
  expiresAt: string | null;
  claimedAt: string | null;
  claimedBy: string | null;
  createdAt: string;
}

type Filter = "all" | ScholarshipRow["status"];
const STATUS_LABEL = { available: "Unclaimed", claimed: "Used", ended: "Ended", expired: "Expired", revoked: "Revoked" } as const;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "available", label: "Unclaimed" },
  { id: "claimed", label: "Used" },
  { id: "ended", label: "Ended" },
  { id: "expired", label: "Expired" },
  { id: "revoked", label: "Revoked" },
];
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
const dateInput = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) : "");
const field = "h-11 w-full rounded-lg bg-neu-base px-3 text-body text-slate-50 shadow-pressed-low outline-none focus-visible:ring-2 focus-visible:ring-ring";
const digitsOnly = (v: string) => v.replace(/\D/g, "").slice(0, 16);
const groups = (d: string) => d.replace(/(\d{4})(?=\d)/g, "$1 ");

type Lookup = { state: "idle" } | { state: "checking" } | { state: "found"; name: string | null; email: string; verified: boolean } | { state: "missing" };

export function ScholarshipManager({ rows }: { rows: ScholarshipRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [email, setEmail] = useState("");
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
  const [percent, setPercent] = useState("25");
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [fresh, setFresh] = useState<{ code: string; email: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [edit, setEdit] = useState({ percent: "", note: "", expiresOn: "" });
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  // Looks the typed email up after a short pause, so the owner sees at once whether that student has an account.
  useEffect(() => {
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setLookup({ state: "idle" });
      return;
    }
    setLookup({ state: "checking" });
    let alive = true;
    const t = setTimeout(async () => {
      const res = await lookupScholarshipAccountAction(value);
      if (!alive) return;
      if (!res.ok) return setLookup({ state: "idle" });
      setLookup("found" in res && res.found === false ? { state: "missing" } : { state: "found", name: (res as { name: string | null }).name, email: (res as { email: string }).email, verified: (res as { verified: boolean }).verified });
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [email]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: rows.length, available: 0, claimed: 0, ended: 0, expired: 0, revoked: 0 };
    for (const r of rows) c[r.status]++;
    return c;
  }, [rows]);
  const visible = rows.filter((r) => {
    if (filter !== "all" && r.status !== filter) return false;
    const q = query.trim().toLowerCase();
    return !q || r.email.toLowerCase().includes(q) || r.code.replace(/\s/g, "").includes(q.replace(/\s/g, "")) || (r.claimedBy ?? "").toLowerCase().includes(q);
  });

  // Off by default like every studio switch: on, the student gets the code in their bell (and by email if their switch allows).
  const [notify, setNotify] = useNotifyStudent("scholarship-code");

  function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createScholarshipAction({ email, percent: Number(percent), code, note, expiresOn }, notify);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFresh({ code: res.code, email });
      setEmail("");
      setCode("");
      setNote("");
      router.refresh();
    });
  }

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "That didn't go through. Try again in a moment.");
      else {
        after?.();
        router.refresh();
      }
    });
  }

  function startEdit(r: ScholarshipRow) {
    setEditing(r.id);
    setEdit({ percent: String(r.percent), note: r.note ?? "", expiresOn: dateInput(r.expiresAt) });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="glass-surface space-y-4 p-4 md:p-6">
        <h2 className="text-title font-semibold text-slate-50">New scholarship code</h2>
        <p className="mt-1 text-small text-slate-400">For a student who already has an account. It takes a percent off the 6 Month plan only, works once, and only while they are signed in with that email.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="block text-small text-slate-300" htmlFor="sch-email">Student email</label>
            <input id="sch-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={`${field} mt-1`} autoComplete="off" />
            <p className="mt-1 min-h-5 text-small" aria-live="polite">
              {lookup.state === "checking" && <span className="text-slate-400">Checking…</span>}
              {lookup.state === "found" && (
                <span className="inline-flex items-center gap-2 text-slate-50">
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden className="shrink-0">
                    <circle cx="12" cy="12" r="11" className="scholarship-pop fill-emerald-500" />
                    <path d="M7 12.5l3.2 3.2L17 8.8" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" pathLength="1" className="scholarship-draw stroke-white" />
                  </svg>
                  <span>Account found: {lookup.name ?? lookup.email}{lookup.verified ? "" : " (email not verified yet, they must verify before claiming)"}</span>
                </span>
              )}
              {lookup.state === "missing" && (
                <span className="inline-flex flex-wrap items-center gap-2">
                  <span className="text-red-400">No student account has this email yet.</span>
                  <SendSignUpLink email={email} />
                </span>
              )}
            </p>
          </div>
          <div>
            <label className="block text-small text-slate-300" htmlFor="sch-percent">Discount on the 6 Months plan (1 to 100%, 100 = free)</label>
            <input id="sch-percent" type="number" required min={1} max={100} step={1} value={percent} onChange={(e) => setPercent(e.target.value)} className={`${field} mt-1`} />
          </div>
          <div>
            <label className="block text-small text-slate-300" htmlFor="sch-code">16 digit code</label>
            {/* Left blank, the code is made at random, so a separate Generate button between the fields was one more thing to read (T-set2). */}
            <input id="sch-code" inputMode="numeric" placeholder="Leave blank for a random code" value={groups(code)} onChange={(e) => setCode(digitsOnly(e.target.value))} className={`${field} mt-1 font-mono tracking-wider`} autoComplete="off" />
          </div>
          <div>
            <label className="block text-small text-slate-300" htmlFor="sch-expiry">Last day to claim (optional)</label>
            <input id="sch-expiry" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} className={`${field} mt-1`} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-small text-slate-300" htmlFor="sch-note">Note (only you see it)</label>
            <input id="sch-note" type="text" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} mt-1`} />
          </div>
        </div>
        {error && <p role="alert" className="text-small text-red-400">{error}</p>}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-50/8 pt-4">
          <NotifyToggle on={notify} onChange={setNotify} label="Send the code to the student" />
          <button type="submit" disabled={pending || lookup.state === "missing"} className={buttonVariants({ variant: "primary" })}>{pending ? "Making…" : "Make code"}</button>
        </div>
        {fresh && (
          <div className="rounded-xl bg-signal/16 p-4">
            <p className="text-small text-slate-300">Code for {fresh.email}. Send it to them; it is also in the list below.</p>
            <p className="mt-1 font-mono text-title tracking-wider text-slate-50">{fresh.code}</p>
            <button type="button" onClick={() => navigator.clipboard.writeText(fresh.code.replace(/\s/g, "")).then(() => toast.success("Copied"))} className={buttonVariants({ variant: "ghost", size: "sm", className: "mt-2" })}>Copy</button>
          </div>
        )}
      </form>

      <div className="glass-surface p-4 md:p-6">
        <h2 className="text-title font-semibold text-slate-50">All codes</h2>
        {/* Filters and search only once there is a code to filter (T-set2): six "0" pills over an empty list said nothing. */}
        {rows.length > 0 && (
        <>
        <div className={`mt-3 ${TAB_TRACK}`} role="group" aria-label="Show codes">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className={tabItem(filter === f.id)}>
              {f.label}
              <span className="tabular-nums text-slate-500">{counts[f.id]}</span>
            </button>
          ))}
        </div>
        <label htmlFor="sch-search" className="sr-only">Search codes</label>
        <input id="sch-search" type="search" placeholder="Search email, code or name" value={query} onChange={(e) => setQuery(e.target.value)} className={`${field} mt-3`} />
        </>
        )}
        {visible.length === 0 ? (
          <p className="mt-3 text-small text-slate-400">{rows.length === 0 ? "No codes yet." : "Nothing matches."}</p>
        ) : (
          // Each code is a row: who it is for (bright), the code and its story quiet, the discount the one figure on the right.
          <ul className="mt-3 divide-y divide-slate-50/6">
            {visible.map((r) => {
              const done = r.status !== "available" && r.status !== "claimed";
              return (
              <li key={r.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`truncate text-body font-semibold ${done ? "text-slate-400" : "text-slate-50"}`}>{r.email}</p>
                    <p className="font-mono text-small tracking-wider text-slate-400">{r.code}</p>
                    <Meta
                      className="mt-0.5"
                      items={[
                        filter === "all" || r.status === "claimed"
                          ? `${STATUS_LABEL[r.status]}${r.status === "claimed" && r.claimedAt ? ` ${day(r.claimedAt)}${r.claimedBy ? ` by ${r.claimedBy}` : ""}` : ""}`
                          : null,
                        r.status === "available" && r.expiresAt ? `claim by ${day(r.expiresAt)}` : null,
                        r.status !== "claimed" ? `made ${day(r.createdAt)}` : null,
                        r.note,
                      ]}
                    />
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-title font-semibold tabular-nums ${done ? "text-slate-400" : "text-slate-50"}`}>{r.percent}%</p>
                    <p className="text-caption text-slate-500">off 6 Month</p>
                  </div>
                </div>
                {r.status === "claimed" && confirmRevoke !== r.id && (
                  <div className="mt-1 flex justify-start">
                    <button type="button" onClick={() => setConfirmRevoke(r.id)} className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2 text-red-300 hover:text-red-200" })}>
                      End discount
                    </button>
                  </div>
                )}
                {r.status === "available" && confirmRevoke !== r.id && (
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <button type="button" onClick={() => (editing === r.id ? setEditing(null) : startEdit(r))} aria-expanded={editing === r.id} className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2" })}>
                      Edit
                    </button>
                    <ActionMenu label="More">
                      <button type="button" disabled={pending} onClick={() => run(async () => { const res = await regenerateScholarshipAction(r.id); if (res.ok) toast.success(`New code ${res.code}`); return res; })} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                        New digits
                      </button>
                      <button type="button" onClick={() => setConfirmRevoke(r.id)} className={buttonVariants({ variant: "ghost", size: "sm", className: "text-red-300 hover:text-red-200" })}>
                        Revoke
                      </button>
                    </ActionMenu>
                  </div>
                )}
                {confirmRevoke === r.id && (r.status === "claimed" || r.status === "available") && (
                  <InlineConfirm
                    className="mt-3"
                    danger
                    question={r.status === "claimed" ? `End ${r.percent}% off for ${r.claimedBy ?? r.email}?` : "Revoke this code?"}
                    confirmLabel={r.status === "claimed" ? "End discount" : "Revoke"}
                    busyLabel="Saving…"
                    busy={pending}
                    onCancel={() => setConfirmRevoke(null)}
                    onConfirm={() => run(() => revokeScholarshipAction(r.id), () => setConfirmRevoke(null))}
                  />
                )}
                {editing === r.id && r.status === "available" && (
                  <div className="mt-3 grid gap-3 rounded-control bg-slate-50/5 p-4 ring-1 ring-inset ring-slate-50/10 md:grid-cols-3">
                    <label className="block text-small text-slate-300">Discount %
                      <input type="number" min={1} max={100} step={1} value={edit.percent} onChange={(e) => setEdit({ ...edit, percent: e.target.value })} className={`${field} mt-1`} />
                    </label>
                    <label className="block text-small text-slate-300">Last day to claim
                      <input type="date" value={edit.expiresOn} onChange={(e) => setEdit({ ...edit, expiresOn: e.target.value })} className={`${field} mt-1`} />
                    </label>
                    <label className="block text-small text-slate-300">Note
                      <input type="text" maxLength={200} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} className={`${field} mt-1`} />
                    </label>
                    <div className="flex justify-end gap-2 md:col-span-3">
                      <button type="button" onClick={() => setEditing(null)} className={buttonVariants({ variant: "secondary", size: "sm" })}>Cancel</button>
                      <button type="button" disabled={pending} onClick={() => run(() => updateScholarshipAction(r.id, { percent: Number(edit.percent), note: edit.note, expiresOn: edit.expiresOn }), () => setEditing(null))} className={buttonVariants({ variant: "primary", size: "sm" })}>Save</button>
                    </div>
                  </div>
                )}
              </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

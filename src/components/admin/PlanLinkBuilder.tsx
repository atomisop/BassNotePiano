"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/Toaster";
import { TAB_TRACK, tabItem } from "@/components/ui/tabStyles";
import { createPlanLinkAction, planLinkContextAction, planLinkQuoteAction } from "@/app/(dashboard)/admin/payment-plans/plan-link-actions";
import type { PlanLinkContext } from "@/lib/planOffers";
import type { PlanSetupSlot } from "@/lib/planSetup";
import type { OfferQuote } from "@/lib/planOfferRules";

/**
 * The owner's plan link builder (Billing > Plans > Plan links): one email, who the plan is for, the length, each person's weekly
 * time and first class, the price as it adds up, then one link. The person only reviews, agrees and pays.
 */

type Kind = "SOLO" | "PARENT" | "GROUP";
type Term = "MONTHLY" | "TERM_3" | "TERM_6";

interface SlotPick {
  key: string;
  firstClassDate: string;
}
interface ChildRow extends SlotPick {
  name: string;
  email: string;
}
interface MemberRow {
  name: string;
  email: string;
}

const KINDS: { value: Kind; label: string }[] = [
  { value: "SOLO", label: "Just them" },
  { value: "PARENT", label: "Parent and kids" },
  { value: "GROUP", label: "Group" },
];
const TERMS: { value: Term; label: string }[] = [
  { value: "MONTHLY", label: "1 Month" },
  { value: "TERM_3", label: "3 Months" },
  { value: "TERM_6", label: "6 Months" },
];

const field = "min-h-11 w-full min-w-0 rounded-xl bg-neu-base px-3.5 py-2 text-body text-slate-100 shadow-pressed-low";
const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const shortDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const emptyPick: SlotPick = { key: "", firstClassDate: "" };

function toSlot(pick: SlotPick, slots: PlanSetupSlot[]) {
  const slot = slots.find((s) => s.key === pick.key);
  if (!slot) return null;
  return { scheduleId: slot.scheduleId, chunkIndex: slot.chunkIndex, firstClassDate: pick.firstClassDate || slot.dates[0] };
}

function TimePicker({ label, slots, value, onChange, taken }: { label: string; slots: PlanSetupSlot[]; value: SlotPick; onChange: (v: SlotPick) => void; taken: string[] }) {
  const slot = slots.find((s) => s.key === value.key);
  const byDay = useMemo(() => {
    const groups = new Map<number, PlanSetupSlot[]>();
    for (const s of slots) groups.set(s.dayOfWeek, [...(groups.get(s.dayOfWeek) ?? []), s]);
    return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([day, items]) => ({ day: DAYS[day], items }));
  }, [slots]);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1 block text-small font-medium text-slate-200">{label}</span>
        <select value={value.key} onChange={(e) => onChange({ key: e.target.value, firstClassDate: slots.find((s) => s.key === e.target.value)?.dates[0] ?? "" })} className={field}>
          <option value="">Pick a weekly time</option>
          {byDay.map((g) => (
            <optgroup key={g.day} label={g.day}>
              {g.items.map((s) => (
                <option key={s.key} value={s.key} disabled={taken.includes(s.key) && s.key !== value.key}>
                  {s.label}
                  {s.clashes.length > 0 ? ` · ${s.clashes.length} class${s.clashes.length === 1 ? "" : "es"} booked by others` : ""}
                  {s.holds.some((h) => !h.mine) ? ` · held for ${s.holds.find((h) => !h.mine)!.contactName}` : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-small font-medium text-slate-200">First class</span>
        <select value={value.firstClassDate} disabled={!slot} onChange={(e) => onChange({ ...value, firstClassDate: e.target.value })} className={field}>
          {!slot && <option value="">Pick a time first</option>}
          {slot?.dates.map((d, i) => (
            <option key={d} value={d}>
              {shortDate(d)}
              {i === 0 ? " (next one)" : ""}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function PlanLinkBuilder() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [ctx, setCtx] = useState<PlanLinkContext | null>(null);
  const [looking, setLooking] = useState(false);
  const [kind, setKind] = useState<Kind>("SOLO");
  const [term, setTerm] = useState<Term>("TERM_3");
  const [self, setSelf] = useState<SlotPick>(emptyPick);
  const [parentLearns, setParentLearns] = useState(false);
  const [children, setChildren] = useState<ChildRow[]>([{ name: "", email: "", ...emptyPick }]);
  const [members, setMembers] = useState<MemberRow[]>([{ name: "", email: "" }]);
  const [note, setNote] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [quote, setQuote] = useState<OfferQuote | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ url: string; emailed: boolean } | null>(null);

  const slots = useMemo(() => ctx?.slots ?? [], [ctx]);

  async function lookUp(value = email) {
    const typed = value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed) || typed.toLowerCase() === ctx?.email) return;
    setLooking(true);
    const res = await planLinkContextAction(typed);
    setLooking(false);
    if (!res.ok) return toast.error(res.error);
    setCtx(res.context);
  }

  const details = useMemo(() => {
    if (kind === "SOLO") return { kind, self: toSlot(self, slots) };
    if (kind === "PARENT")
      return {
        kind,
        children: children.map((c) => ({ name: c.name, email: c.email.trim() || null, ...(toSlot(c, slots) ?? {}) })),
        self: parentLearns ? toSlot(self, slots) : null,
      };
    return { kind, members, self: toSlot(self, slots) };
  }, [kind, self, children, members, parentLearns, slots]);

  // The price and the first thing still missing, as the owner types.
  useEffect(() => {
    if (!ctx) return;
    let live = true;
    const t = setTimeout(async () => {
      const res = await planLinkQuoteAction({ email: ctx.email, term, details });
      if (!live) return;
      if (res.ok) {
        setQuote(res.quote);
        setProblem(null);
      } else {
        setQuote(null);
        setProblem(res.error);
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [ctx, term, details]);

  const takenKeys = (except: number | "self") => [
    ...children.filter((_, i) => i !== except).map((c) => c.key),
    ...(except !== "self" && parentLearns ? [self.key] : []),
  ].filter(Boolean);

  async function make() {
    if (!ctx) return;
    setBusy(true);
    const res = await createPlanLinkAction({ email: ctx.email, term, details, note, sendEmail });
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    setMade({ url: res.created.url, emailed: res.created.emailed });
    router.refresh();
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy. Select the link and copy it.");
    }
  }

  function startOver() {
    setMade(null);
    setCtx(null);
    setEmail("");
    setSelf(emptyPick);
    setChildren([{ name: "", email: "", ...emptyPick }]);
    setMembers([{ name: "", email: "" }]);
    setParentLearns(false);
    setNote("");
    setQuote(null);
  }

  if (made) {
    return (
      <div className="grid gap-3 rounded-2xl bg-neu-base p-4 shadow-raised-low">
        <p className="text-title font-semibold text-slate-50">The link is ready</p>
        <p className="text-small text-slate-400">{made.emailed ? `It was emailed to ${ctx?.email}. You can also send it yourself.` : "Send it to them by text or email."} It works for 14 days, only for that email, and only once.</p>
        <input readOnly value={made.url} onFocus={(e) => e.currentTarget.select()} aria-label="Plan link" className={`${field} font-mono text-small`} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void copy(made.url)}>
            Copy link
          </Button>
          <Button type="button" variant="secondary" onClick={startOver}>
            Make another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5 rounded-2xl bg-neu-base p-4 shadow-raised-low">
      <label className="block">
        <span className="mb-1 block text-small font-medium text-slate-200">Email of the person who pays</span>
        <input
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => void lookUp()}
          onKeyDown={(e) => e.key === "Enter" && void lookUp()}
          placeholder="name@example.com"
          className={field}
        />
        <span className="mt-1 block text-caption text-slate-500" aria-live="polite">
          {looking
            ? "Looking it up…"
            : ctx
              ? ctx.account
                ? `Has an account: ${ctx.account.name ?? ctx.email}. They sign in and accept.${ctx.account.runningPlan ? ` They have a ${ctx.account.runningPlan.toLowerCase()}, so a link cannot replace it: use Set up plan on their page.` : ""}`
                : "No account yet. The link asks them to make one with this email."
              : "Type it, then press Enter or tab out to see the times."}
        </span>
      </label>

      {ctx && (
        <>
          <div className="grid gap-2">
            <span className="text-small font-medium text-slate-200">Who is it for</span>
            <div role="tablist" aria-label="Who is it for" className={TAB_TRACK}>
              {KINDS.map((k) => (
                <button key={k.value} type="button" role="tab" aria-selected={kind === k.value} onClick={() => setKind(k.value)} className={tabItem(kind === k.value)}>
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-2">
            <span className="text-small font-medium text-slate-200">Plan</span>
            <div role="tablist" aria-label="Plan length" className={TAB_TRACK}>
              {TERMS.map((t) => (
                <button key={t.value} type="button" role="tab" aria-selected={term === t.value} onClick={() => setTerm(t.value)} className={tabItem(term === t.value)}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {kind === "SOLO" && <TimePicker label="Weekly time" slots={slots} value={self} onChange={setSelf} taken={[]} />}

          {kind === "PARENT" && (
            <div className="grid gap-3">
              {children.map((c, i) => (
                <fieldset key={i} className="grid gap-2 rounded-xl bg-slate-50/5 p-3">
                  <legend className="sr-only">Child {i + 1}</legend>
                  <div className="flex items-center justify-between">
                    <span className="text-small font-semibold text-slate-100">Child {i + 1}</span>
                    {children.length > 1 && (
                      <button type="button" onClick={() => setChildren(children.filter((_, j) => j !== i))} className="tap text-small text-slate-400 underline">
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input value={c.name} onChange={(e) => setChildren(children.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="First and last name" aria-label={`Child ${i + 1} name`} className={field} />
                    <input type="email" value={c.email} onChange={(e) => setChildren(children.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} placeholder="Their email (optional)" aria-label={`Child ${i + 1} email, optional`} className={field} />
                  </div>
                  <TimePicker label="Weekly time" slots={slots} value={c} onChange={(v) => setChildren(children.map((x, j) => (j === i ? { ...x, ...v } : x)))} taken={takenKeys(i)} />
                </fieldset>
              ))}
              <p className="text-caption text-slate-500">No email for a child? Leave it empty: they get an account their parent manages, and the parent gets everything meant for them.</p>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="secondary" size="sm" onClick={() => setChildren([...children, { name: "", email: "", ...emptyPick }])}>
                  Add a child
                </Button>
                <label className="flex items-center gap-2 text-small text-slate-200">
                  <input type="checkbox" checked={parentLearns} onChange={(e) => setParentLearns(e.target.checked)} className="h-4 w-4 accent-signal" />
                  The parent is learning too
                </label>
              </div>
              {parentLearns && <TimePicker label="Parent's weekly time" slots={slots} value={self} onChange={setSelf} taken={takenKeys("self")} />}
            </div>
          )}

          {kind === "GROUP" && (
            <div className="grid gap-3">
              <TimePicker label="Their weekly time" slots={slots} value={self} onChange={setSelf} taken={[]} />
              <p className="text-caption text-slate-500">Everyone else needs their own account. Each of them gets an invitation to say yes, and the plan starts once they all have.</p>
              {members.map((m, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <input value={m.name} onChange={(e) => setMembers(members.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Name" aria-label={`Person ${i + 2} name`} className={field} />
                  <input type="email" value={m.email} onChange={(e) => setMembers(members.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} placeholder="Their account email" aria-label={`Person ${i + 2} email`} className={field} />
                  {members.length > 1 && (
                    <button type="button" onClick={() => setMembers(members.filter((_, j) => j !== i))} className="tap text-small text-slate-400 underline">
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <div>
                <Button type="button" variant="secondary" size="sm" onClick={() => setMembers([...members, { name: "", email: "" }])}>
                  Add a person
                </Button>
              </div>
            </div>
          )}

          <label className="block">
            <span className="mb-1 block text-small font-medium text-slate-200">A note for them (optional)</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="Like we talked about, here is the plan for both kids." className={`${field} resize-y`} />
          </label>

          <div className="grid gap-1 rounded-xl bg-slate-50/5 p-3" aria-live="polite">
            {quote ? (
              <>
                <p className="text-title font-semibold tabular-nums text-slate-50">
                  {usd(quote.perBillCents)} <span className="text-small font-normal text-slate-400">every 28 days</span>
                </p>
                <p className="text-small text-slate-400">
                  {quote.people > 1 ? `${quote.people} people at ${usd(quote.perPersonCents)} each. ` : ""}
                  {quote.bills} {quote.bills === 1 ? "bill" : "bills"}, {usd(quote.totalCents)} in all. Each bill is 4 weekly classes per person. A scholarship or personal discount lowers it for them.
                </p>
              </>
            ) : (
              <p className="text-small text-slate-400">{problem ?? "The price shows here once everything is picked."}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" loading={busy} disabled={!quote || busy} onClick={() => void make()}>
              Make the link
            </Button>
            <label className="flex items-center gap-2 text-small text-slate-200">
              <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} className="h-4 w-4 accent-signal" />
              Also email it to {ctx.email}
            </label>
          </div>
        </>
      )}
    </div>
  );
}

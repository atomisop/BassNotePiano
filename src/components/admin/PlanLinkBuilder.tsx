"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { personActionHref } from "@/lib/commandRecents";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/Toaster";
import { TAB_TRACK, tabItem } from "@/components/ui/tabStyles";
import { createPlanLinkAction, planLinkAddTimeAction, planLinkContextAction, planLinkQuoteAction, planLinkSearchAction } from "@/app/(dashboard)/admin/payment-plans/plan-link-actions";
import type { PlanLinkContext, PlanLinkPerson } from "@/lib/planOffers";
import { OfferPriceBreakdown } from "@/components/billing/OfferPriceBreakdown";
import type { PlanSetupSlot } from "@/lib/planSetup";
import { ANOTHER_TIME, AnotherTimeFields } from "@/components/admin/WeeklyTimeParts";
import type { TypedWeeklyTime } from "@/lib/weeklyTimeRules";
import { offerPeoplePriceLine, type OfferQuote } from "@/lib/planOfferRules";

/**
 * The owner's plan link builder (Billing > Plans > Plan links): find who pays by name, email or phone, who the plan is for, the length, each person's weekly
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
  /** The email box is tucked away: a kid needs none. */
  askEmail: boolean;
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
const emptyChild: ChildRow = { name: "", email: "", askEmail: false, ...emptyPick };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SOURCE: Record<PlanLinkPerson["source"], string> = { ACCOUNT: "Has an account", CLASS_FORM: "Sent the class form", ADDED: "Added by you" };

function toSlot(pick: SlotPick, slots: PlanSetupSlot[]) {
  const slot = slots.find((s) => s.key === pick.key);
  if (!slot) return null;
  return { scheduleId: slot.scheduleId, chunkIndex: slot.chunkIndex, firstClassDate: pick.firstClassDate || slot.dates[0] };
}

function TimePicker({ label, slots, value, onChange, onAddTime }: { label: string; slots: PlanSetupSlot[]; value: SlotPick; onChange: (v: SlotPick) => void; onAddTime: (time: TypedWeeklyTime) => Promise<SlotPick | null> }) {
  const slot = slots.find((s) => s.key === value.key);
  // "Another time…": a day and start time that is not on the schedule yet, made right here.
  const [typing, setTyping] = useState(false);
  const [adding, setAdding] = useState(false);
  const byDay = useMemo(() => {
    const groups = new Map<number, PlanSetupSlot[]>();
    for (const s of slots) groups.set(s.dayOfWeek, [...(groups.get(s.dayOfWeek) ?? []), s]);
    return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([day, items]) => ({ day: DAYS[day], items }));
  }, [slots]);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div>
        <label className="block">
        <span className="mb-1 block text-small font-medium text-slate-200">{label}</span>
        <select
          value={typing ? ANOTHER_TIME : value.key}
          onChange={(e) => {
            if (e.target.value === ANOTHER_TIME) return setTyping(true);
            setTyping(false);
            onChange({ key: e.target.value, firstClassDate: slots.find((s) => s.key === e.target.value)?.dates[0] ?? "" });
          }}
          className={field}
        >
          <option value="">Pick a weekly time</option>
          {byDay.map((g) => (
            <optgroup key={g.day} label={g.day}>
              {g.items.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                  {s.clashes.length > 0 ? ` · ${s.clashes.length} class${s.clashes.length === 1 ? "" : "es"} booked by others` : ""}
                  {s.holds.some((h) => !h.mine) ? ` · held for ${s.holds.find((h) => !h.mine)!.contactName}` : ""}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={ANOTHER_TIME}>Another time…</option>
        </select>
        </label>
        {/* Outside the label above: a field inside another field's label would steal its taps. */}
        {typing && (
          <AnotherTimeFields
            busy={adding}
            hint="A new 45 minute weekly time is added to your schedule now, unless that time is already a class."
            onUse={async (time) => {
              setAdding(true);
              const made = await onAddTime(time);
              setAdding(false);
              if (!made) return;
              // The new time is picked for this person at once, with its next class as the first one.
              setTyping(false);
              onChange(made);
            }}
          />
        )}
      </div>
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
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<PlanLinkPerson[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [ctx, setCtx] = useState<PlanLinkContext | null>(null);
  const [looking, setLooking] = useState(false);
  const [kind, setKind] = useState<Kind>("SOLO");
  const [term, setTerm] = useState<Term>("TERM_3");
  const [self, setSelf] = useState<SlotPick>(emptyPick);
  const [parentLearns, setParentLearns] = useState(false);
  const [children, setChildren] = useState<ChildRow[]>([emptyChild]);
  const [members, setMembers] = useState<MemberRow[]>([{ name: "", email: "" }]);
  const [note, setNote] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [quote, setQuote] = useState<OfferQuote | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ url: string; emailed: boolean } | null>(null);

  const slots = useMemo(() => ctx?.slots ?? [], [ctx]);

  // "Another time…" in any of the pickers: the time is made on the schedule now and the choices reload with it.
  async function addTime(time: TypedWeeklyTime): Promise<SlotPick | null> {
    if (!ctx) return null;
    const res = await planLinkAddTimeAction(ctx.email, time);
    if (!res.ok) {
      toast.error(res.error);
      return null;
    }
    setCtx(res.context);
    if (!res.key) {
      toast.error("That time is on your schedule, but someone else keeps it. Pick another.");
      return null;
    }
    toast.success(res.created ? "Time added to your schedule and picked." : "That time is already on your schedule. Picked it.");
    return { key: res.key, firstClassDate: res.context.slots.find((x) => x.key === res.key)?.dates[0] ?? "" };
  }

  const typed = query.trim();
  const typedEmail = EMAIL.test(typed) ? typed.toLowerCase() : null;

  // The people who match what is typed (a name, an email or a phone number), listed right under the box.
  useEffect(() => {
    if (ctx || typed.length < 2) {
      setFound(null);
      setSearching(false);
      return;
    }
    let live = true;
    setSearching(true);
    const t = setTimeout(async () => {
      const rows = await planLinkSearchAction(typed).catch(() => []);
      if (!live) return;
      setFound(rows);
      setSearching(false);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [typed, ctx]);

  async function pick(email: string) {
    if (looking) return;
    setLooking(true);
    const res = await planLinkContextAction(email);
    setLooking(false);
    if (!res.ok) return toast.error(res.error);
    setCtx(res.context);
  }

  function changePerson() {
    setCtx(null);
    setQuote(null);
    setProblem(null);
  }

  const details = useMemo(() => {
    if (kind === "SOLO") return { kind, self: toSlot(self, slots) };
    if (kind === "PARENT")
      return {
        kind,
        children: children.map((c) => ({ name: c.name, email: (c.askEmail && c.email.trim()) || null, ...(toSlot(c, slots) ?? {}) })),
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

  // People put on the same weekly time share one class there. Said in words, so a time picked twice is never a silent mistake.
  const sharing = useMemo(() => {
    const byTime = new Map<string, string[]>();
    children.forEach((c, i) => c.key && byTime.set(c.key, [...(byTime.get(c.key) ?? []), c.name.trim() || `Child ${i + 1}`]));
    if (parentLearns && self.key) byTime.set(self.key, [...(byTime.get(self.key) ?? []), "the parent"]);
    return [...byTime.entries()]
      .filter(([, names]) => names.length > 1)
      .map(([key, names]) => `${names.slice(0, -1).join(", ")} and ${names.at(-1)} share ${slots.find((x) => x.key === key)?.label ?? "one time"}: one class together, each on their own plan.`);
  }, [children, parentLearns, self, slots]);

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
    setQuery("");
    setSelf(emptyPick);
    setChildren([emptyChild]);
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
      {ctx ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50/5 p-3">
          <div className="min-w-0">
            <p className="truncate text-body font-semibold text-slate-50">{ctx.account?.name ?? ctx.email}</p>
            <p className="text-small text-slate-400">
              {ctx.account ? `${ctx.email} · has an account, so they sign in and accept.` : `${ctx.email} · no account yet. The link asks them to make one with this email.`}
              {ctx.account?.runningPlan ? ` They have a ${ctx.account.runningPlan.toLowerCase()}, so a link cannot replace it.` : ""}
              {ctx.account?.runningPlan ? (
                <>
                  {" "}
                  <Link href={personActionHref(ctx.account.id, "setup")} className="underline">
                    Open Set up plan for them
                  </Link>
                </>
              ) : null}
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={changePerson}>
            Change person
          </Button>
        </div>
      ) : (
        <div className="grid gap-2">
          <label className="block">
            <span className="mb-1 block text-small font-medium text-slate-200">Who pays</span>
            <input
              type="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const only = found?.filter((p) => p.email) ?? [];
                if (typedEmail) void pick(typedEmail);
                else if (only.length === 1) void pick(only[0].email!);
              }}
              placeholder="Name, email or phone"
              className={field}
            />
          </label>
          <p className="px-1 text-caption text-slate-500" aria-live="polite">
            {looking
              ? "Opening their times…"
              : typed.length < 2
                ? "Type a name, an email or a phone number. For someone new, type their email."
                : searching && !found
                  ? "Searching…"
                  : found && found.length === 0 && !typedEmail
                    ? "Nobody found. For someone new, type their full email."
                    : found
                      ? `${found.length} ${found.length === 1 ? "person" : "people"} found. Pick who pays.`
                      : ""}
          </p>
          {(found?.length || typedEmail) && typed.length >= 2 ? (
            <ul className="grid gap-2" aria-label="People found">
              {found?.map((p) => (
                <li key={p.key}>
                  <button
                    type="button"
                    disabled={!p.email || looking}
                    onClick={() => p.email && void pick(p.email)}
                    className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-slate-50/5 px-3.5 py-2.5 text-left hover:bg-slate-50/10 disabled:opacity-60 disabled:hover:bg-slate-50/5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-body font-medium text-slate-50">{p.name}</span>
                      <span className="block truncate text-small text-slate-400">{[p.email ?? "No email on file, and a link needs one", p.phone].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="text-caption text-slate-400">
                      {SOURCE[p.source]}
                      {p.runningPlan ? ` · ${p.runningPlan} running` : ""}
                    </span>
                  </button>
                </li>
              ))}
              {typedEmail && !found?.some((p) => p.email === typedEmail) && (
                <li>
                  <button type="button" disabled={looking} onClick={() => void pick(typedEmail)} className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-slate-50/5 px-3.5 py-2.5 text-left hover:bg-slate-50/10">
                    <span className="min-w-0 truncate text-body font-medium text-slate-50">Use {typedEmail}</span>
                    <span className="text-caption text-slate-400">{searching ? "Checking…" : "Someone new"}</span>
                  </button>
                </li>
              )}
            </ul>
          ) : null}
        </div>
      )}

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

          {kind === "SOLO" && <TimePicker label="Weekly time" slots={slots} onAddTime={addTime} value={self} onChange={setSelf} />}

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
                    <input value={c.name} onChange={(e) => setChildren(children.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Name (a first name is enough)" aria-label={`Child ${i + 1} name`} className={field} />
                    {c.askEmail ? (
                      <input type="email" value={c.email} onChange={(e) => setChildren(children.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} placeholder="Their own account's email" aria-label={`Child ${i + 1} email, optional`} className={field} />
                    ) : (
                      <button type="button" onClick={() => setChildren(children.map((x, j) => (j === i ? { ...x, askEmail: true } : x)))} className="tap inline-flex items-center justify-self-start text-small text-slate-400 underline">
                        They already have their own account
                      </button>
                    )}
                  </div>
                  <TimePicker label="Weekly time" slots={slots} onAddTime={addTime} value={c} onChange={(v) => setChildren(children.map((x, j) => (j === i ? { ...x, ...v } : x)))} />
                </fieldset>
              ))}
              <p className="text-caption text-slate-500">
                A kid needs no email and no last name: they get an account their parent manages, and the parent gets everything meant for them. Give each kid their own weekly time, or pick the same time for kids who take one class together.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="secondary" size="sm" onClick={() => setChildren([...children, emptyChild])}>
                  Add a child
                </Button>
                <label className="flex items-center gap-2 text-small text-slate-200">
                  <input type="checkbox" checked={parentLearns} onChange={(e) => setParentLearns(e.target.checked)} className="h-4 w-4 accent-signal" />
                  The parent is learning too
                </label>
              </div>
              {parentLearns && <TimePicker label="Parent's weekly time" slots={slots} onAddTime={addTime} value={self} onChange={setSelf} />}
            </div>
          )}

          {kind === "PARENT" &&
            sharing.map((line) => (
              <p key={line} className="rounded-xl bg-slate-50/5 px-3.5 py-2.5 text-small text-slate-200" role="status">
                {line}
              </p>
            ))}

          {kind === "GROUP" && (
            <div className="grid gap-3">
              <TimePicker label="Their weekly time" slots={slots} onAddTime={addTime} value={self} onChange={setSelf} />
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
                  {quote.people > 1 ? `${offerPeoplePriceLine(quote)} ` : ""}
                  {quote.bills} {quote.bills === 1 ? "bill" : "bills"}, {usd(quote.totalCents)} in all. Each bill is 4 weekly classes per person. A scholarship or personal discount lowers it for them.
                </p>
                <div className="mt-2 border-t border-slate-50/10 pt-3 empty:hidden">
                  <p className="mb-1 text-caption text-slate-500">What they see on their page</p>
                  <OfferPriceBreakdown quote={quote} />
                </div>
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

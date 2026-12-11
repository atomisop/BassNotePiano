"use client";

import { ChevronLeft } from "@/components/ui/appIcons";
import { useMemo, useState } from "react";
import { Switch as UiSwitch } from "@/components/ui/switch";
import type { SettingDef, SettingValue } from "@/lib/siteSettingsDefs";
import { buttonVariants } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/StatusDot";

type SaveResult = { ok: true; value: SettingValue } | { ok: false; error: string };

interface Props {
  defs: SettingDef[];
  categories: { id: string; label: string; blurb: string }[];
  initial: Record<string, SettingValue>;
  onSave: (key: string, value: SettingValue) => Promise<SaveResult>;
  onReset: (key: string) => Promise<SaveResult>;
}

function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return <UiSwitch checked={checked} onCheckedChange={onChange} aria-label={label} disabled={disabled} />;
}

function Row({ def, value, onSave, onReset }: { def: SettingDef; value: SettingValue; onSave: Props["onSave"]; onReset: Props["onReset"] }) {
  const [current, setCurrent] = useState<SettingValue>(value);
  const [draft, setDraft] = useState<string>(String(value));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const changed = current !== def.default;
  const dirty = def.type !== "toggle" && draft !== String(current);

  async function run(action: Promise<SaveResult>) {
    setBusy(true);
    setError(null);
    setSaved(false);
    const r = await action;
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setCurrent(r.value);
    setDraft(String(r.value));
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  const inputClass =
    "rounded-lg bg-neu-base px-3 py-2 text-body text-slate-100 shadow-pressed-low outline-none placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 sm:max-w-[34rem]">
        {/* The setting's name is the line to read; "Changed" is a quiet word beside it, not an orange flag on every touched row. */}
        <p className="text-body font-semibold text-slate-50">
          {def.label}
          {changed && <StatusDot tone="neutral" className="ml-2 text-caption text-slate-400">Changed</StatusDot>}
        </p>
        <p className="mt-0.5 text-small text-slate-500">{def.help}</p>
        {error && <p className="mt-1 text-small text-red-400">{error}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {def.type === "toggle" && <Switch checked={current === true} disabled={busy} label={def.label} onChange={(next) => run(onSave(def.key, next))} />}
        {def.type === "number" && (
          <>
            <input
              type="number"
              inputMode="numeric"
              min={def.min}
              max={def.max}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-label={def.label}
              className={`${inputClass} w-24`}
            />
            {def.unit && <span className="text-small text-slate-500">{def.unit}</span>}
          </>
        )}
        {def.type === "text" && (
          // A sentence gets a full-width box that wraps, so the owner can read all of it (audit A5-18: "Please ch" in a 288px field).
          (def.maxLength ?? 0) > 60 ? (
            <textarea value={draft} maxLength={def.maxLength} rows={2} onChange={(e) => setDraft(e.target.value)} aria-label={def.label} className={`${inputClass} h-auto min-h-[4.5rem] w-full py-2`} />
          ) : (
            <input type="text" value={draft} maxLength={def.maxLength} onChange={(e) => setDraft(e.target.value)} aria-label={def.label} className={`${inputClass} w-full sm:w-72`} />
          )
        )}
        {dirty && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(onSave(def.key, def.type === "number" ? Number(draft) : draft))}
            className={buttonVariants({ variant: "primary", size: "sm" })}
          >
            Save
          </button>
        )}
        {saved && <span className="text-small text-emerald-400">Saved</span>}
        {changed && !dirty && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(onReset(def.key))}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            title={`Back to ${String(def.default)}`}
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

export function SettingsPanel({ defs, categories, initial, onSave, onReset }: Props) {
  const [query, setQuery] = useState("");
  const [onlyChanged, setOnlyChanged] = useState(false);
  // Phones: one group at a time instead of one very long page. Null = the list of groups.
  const [active, setActive] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  // Searching or filtering to "what I changed" shows every match at once, on any screen size.
  const browsing = !q && !onlyChanged;

  // "Changed" means different from the built-in default, so you can see everything you have ever touched in one list.
  const shown = useMemo(
    () =>
      defs.filter(
        (d) => (!q || `${d.label} ${d.help} ${d.key}`.toLowerCase().includes(q)) && (!onlyChanged || (initial[d.key] ?? d.default) !== d.default),
      ),
    [defs, q, onlyChanged, initial],
  );
  const changedCount = defs.filter((d) => (initial[d.key] ?? d.default) !== d.default).length;
  const withRows = categories.filter((c) => defs.some((d) => d.category === c.id));
  // From md up one area shows at a time beside a list of areas, instead of 73 controls on one 7,000px page (audit A6).
  const current = active ?? withRows[0]?.id ?? null;

  return (
    <div className="space-y-6">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search settings"
        aria-label="Search settings"
        className="w-full rounded-xl bg-neu-base px-4 py-2.5 text-body text-slate-100 shadow-pressed-low outline-none placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={onlyChanged}
          onClick={() => setOnlyChanged((v) => !v)}
          className={`tap rounded-full px-3 py-1 text-small font-medium ${onlyChanged ? "bg-neu-lift text-signal-fg shadow-pressed-low" : "bg-neu-base text-slate-300 shadow-raised-low"}`}
        >
          Only what I changed ({changedCount})
        </button>
      </div>
      {browsing && active === null && (
        <div className="grid grid-cols-2 gap-3 md:hidden">
          {categories.map((c) => {
            const count = defs.filter((d) => d.category === c.id).length;
            if (count === 0) return null;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setActive(c.id)}
                className="tap flex min-h-[4.5rem] flex-col items-start justify-between rounded-2xl bg-neu-base p-3.5 text-left shadow-raised-low active:shadow-pressed-low"
              >
                <span className="text-small font-semibold text-slate-50">{c.label}</span>
                <span className="text-small text-slate-500">{count} {count === 1 ? "setting" : "settings"}</span>
              </button>
            );
          })}
        </div>
      )}
      {browsing && active !== null && (
        <button
          type="button"
          onClick={() => setActive(null)}
          className="tap sticky top-0 z-10 -mb-2 inline-flex items-center gap-1.5 rounded-full bg-neu-lift px-3.5 py-1.5 text-small font-medium text-slate-100 shadow-raised-low md:hidden"
        >
          <ChevronLeft aria-hidden className="h-4 w-4" />
          All settings
        </button>
      )}
      <div className={browsing ? "md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:items-start md:gap-6" : ""}>
      {browsing && (
        <nav aria-label="Settings areas" className="sticky top-0 hidden md:block">
          <ul className="grid gap-0.5">
            {withRows.map((c) => {
              const count = defs.filter((d) => d.category === c.id).length;
              const here = current === c.id;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-current={here ? "page" : undefined}
                    onClick={() => setActive(c.id)}
                    className={`tap flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-small font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${here ? "bg-slate-50/10 text-slate-50" : "text-slate-400 hover:bg-slate-50/6 hover:text-slate-100"}`}
                  >
                    <span className="truncate">{c.label}</span>
                    <span className="shrink-0 tabular-nums text-slate-500">{count}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      <div className="space-y-6">
      {categories.map((c) => {
        const rows = shown.filter((d) => d.category === c.id);
        if (rows.length === 0) return null;
        const visibility = browsing ? `${active === c.id ? "" : "hidden"} ${current === c.id ? "md:block" : "md:hidden"}` : "";
        return (
          <section key={c.id} id={`settings-${c.id}`} className={`glass-surface p-5 ${visibility}`}>
            <h2 className="text-title font-semibold text-slate-50">{c.label}</h2>
            <p className="text-small text-slate-500">{c.blurb}</p>
            <div className="mt-2 divide-y divide-slate-50/8">
              {rows.map((d) => (
                <Row key={d.key} def={d} value={initial[d.key] ?? d.default} onSave={onSave} onReset={onReset} />
              ))}
            </div>
          </section>
        );
      })}
      {shown.length === 0 && <p className="text-small text-slate-500">No settings match that search.</p>}
      </div>
      </div>
    </div>
  );
}

"use client";

import { useId, type FormEvent } from "react";
import { ChevronDown, ChevronRight, Info, RotateCcw } from "@/components/ui/appIcons";
import { Switch } from "@/components/ui/switch";
import { displaySetting, needsReview } from "@/lib/settingGroups";
import type { SettingDef, SettingValue } from "@/lib/siteSettingsDefs";
import type { SettingsState } from "./useSettings";

type Props = { def: SettingDef; state: SettingsState };

function Editor({ def, state }: Props) {
  const { key } = def;
  const id = useId();
  const current = state.saved[key] ?? def.default;
  const text = state.drafts[key] ?? String(current);
  const dirty = text !== String(current);
  const isToggle = def.type === "toggle";
  const review = isToggle && needsReview(key);
  const next: SettingValue = isToggle ? (review ? !current : text === "true") : def.type === "number" ? Number(text) : text.trim();
  const error = state.notice?.key === key && state.notice.failed;
  const pending = state.busy === key;
  const field = {
    id,
    value: text,
    disabled: pending,
    "aria-label": def.label,
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? id + "-info " + id + "-error" : id + "-info",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => state.edit(def, e.target.value),
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((!dirty && !review) || state.busy) return;
    void state.apply(def, next);
  }

  return (
    <form
      id={`edit-${key}`} className="setting-editor" method="post" onSubmit={submit}
      aria-label={`Edit ${def.label}`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !pending) {
          event.preventDefault();
          state.close(key);
        }
      }}
    >
      <p id={id + "-info"}>{def.help}</p>
      {def.type === "number" && (
        <div className="setting-number">
          <input {...field} type="number" inputMode="numeric" min={def.min} max={def.max} step={1} required />
          <label htmlFor={id}>{def.unit}</label>
        </div>
      )}
      {def.type === "text" && (def.multiline || def.maxLength > 60
        ? <textarea {...field} rows={3} maxLength={def.maxLength} required={!def.allowEmpty} />
        : <input {...field} type="text" maxLength={def.maxLength} required={!def.allowEmpty} />)}
      {error && <p id={id + "-error"} className="setting-inline-error" role="alert">{state.notice?.message}</p>}
      <div className="setting-editor-actions">
        {current !== def.default && next !== def.default && (
          <button type="button" disabled={pending} className="setting-default" onClick={() => state.edit(def, String(def.default))}>
            <RotateCcw aria-hidden size={16} />
            {def.type === "number" ? `Use default (${displaySetting(def, def.default)})` : "Use default"}
          </button>
        )}
        <div className="setting-actions-end">
          <button type="button" disabled={pending} onClick={() => state.close(key)}>
            {isToggle && !dirty && !review ? "Done" : "Cancel"}
          </button>
          {(!isToggle || dirty || review) && (
            <button className="bnp-primary" type="submit" disabled={!!state.busy || (!dirty && !review)}>
              {pending ? "Saving…" : isToggle ? next ? "Turn on" : "Turn off" : "Save"}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

/** The help text's first sentence. */
function gist(help: string): string {
  const m = help.match(/^.*?[.!?](\s|$)/);
  return (m ? m[0] : help).trim();
}

function Control({ def, state, paired = false }: Props & { paired?: boolean }) {
  const { key, label } = def;
  const active = state.open === key;
  const changed = state.drafts[key] !== undefined;
  const value = state.saved[key] ?? def.default;
  const direct = def.type === "toggle" && !needsReview(key);
  const Caret = active ? ChevronDown : direct ? Info : ChevronRight;
  const visibleValue = displaySetting(def, value);

  return (
    <div className={paired ? "setting-tile" : "setting-line"} data-open={active} aria-busy={state.busy === key}>
      <button
        type="button" className="setting-row-button" data-setting={key}
        aria-label={direct ? "About " + label : undefined}
        aria-expanded={active} aria-controls={active ? `edit-${key}` : undefined}
        onClick={(e) => state.reveal(def, e.currentTarget)}
      >
        <span className="setting-label">
          {label}{changed && <small>Unsaved</small>}
          {/* The first sentence of the help, always in sight, so switches with similar names read differently (friction #98). */}
          {!active && <span className="setting-gist">{gist(def.help)}</span>}
        </span>
        {!direct && <span className="setting-value" title={visibleValue}>{visibleValue}</span>}
        <Caret size={16} aria-hidden className="setting-caret" />
      </button>
      {direct && (
        <Switch
          checked={value === true} aria-label={label} disabled={!!state.busy}
          data-setting={key} aria-describedby={active ? `edit-${key}` : undefined}
          onCheckedChange={(next) => void state.apply(def, next)}
        />
      )}
    </div>
  );
}

function Detail({ def, state }: Props) {
  if (state.open !== def.key) return null;
  return <Editor def={def} state={state} />;
}

export function SettingPair({ defs, state }: { defs: SettingDef[]; state: SettingsState }) {
  const selected = defs.find((d) => d.key === state.open);
  return (
    <div className="setting-pair">
      <div>{defs.map((def) => <Control key={def.key} def={def} state={state} paired />)}</div>
      {selected && <Detail key={selected.key} def={selected} state={state} />}
    </div>
  );
}

export function SettingRow({ def, state }: Props) {
  return (
    <div className="setting-row">
      <Control def={def} state={state} />
      <Detail def={def} state={state} />
    </div>
  );
}

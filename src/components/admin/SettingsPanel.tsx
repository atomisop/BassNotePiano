"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import {
  Bell, CalendarCheck, CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight, CreditCard,
  Headset, Music2, Phone, Search, ShieldCheck, UserPlus, Video, X,
} from "@/components/ui/appIcons";
import { teacherProfile } from "@/lib/teacherProfile";
import type { SettingCategory, SettingDef } from "@/lib/siteSettingsDefs";
import { matchesSetting, settingSummary, SETTING_NAV, SETTING_SECTIONS } from "@/lib/settingGroups";
import { useSettings, type SettingActions, type SettingsState } from "./useSettings";
import { SettingPair, SettingRow } from "./SettingRow";

interface Area { id: SettingCategory; label: string; blurb: string }

const icons = {
  teacher: UserPlus, booking: CalendarCheck, cancellation: CalendarClock, discord: Video, trial: Music2,
  signup: UserPlus, phone: Phone, security: ShieldCheck, reminders: Bell, payments: CreditCard, atom: Headset,
} satisfies Record<SettingCategory, typeof CalendarCheck>;

function SettingGroup({ area, defs, state, filtering }: {
  area: Area; defs: SettingDef[]; state: SettingsState; filtering: boolean;
}) {
  const blocks = SETTING_SECTIONS[area.id];
  const byKey = new Map(defs.map((def) => [def.key, def]));
  const rows = (items: SettingDef[]) => items.map((def) => <SettingRow key={def.key} def={def} state={state} />);
  if (filtering) return <div className="setting-block">{rows(defs)}</div>;

  return blocks.map((section) => {
    const items = section.keys.flatMap((key) => byKey.get(key) ?? []);
    const edited = items.some((item) => state.drafts[item.key] !== undefined);
    if (!items.length) return null;
    if (section.folded) return (
      <details className="setting-block setting-fold" key={section.title}>
        <summary>
          {section.title}
          {edited && <small>Unsaved</small>}
          <ChevronDown aria-hidden size={17} />
        </summary>
        {rows(items)}
      </details>
    );
    return (
      <section key={section.title} className="setting-section">
        <h3>{section.title}</h3>
        <div className="setting-block">
          {section.pair && <SettingPair defs={items.slice(0, 2)} state={state} />}
          {rows(items.slice(section.pair ? 2 : 0))}
        </div>
      </section>
    );
  });
}

function TeacherPreview({ saved }: { saved: SettingsState["saved"] }) {
  const profile = teacherProfile(saved, true);
  const visible = !!profile && saved["teacher.visible"] === true;
  return (
    <section className="setting-section teacher-preview">
      <h3>{visible ? "On the website" : "Private preview"}</h3>
      {profile ? (
        <div className="setting-block">
          <strong>{profile.name}</strong>
          <p>{profile.introduction}</p>
          {profile.performance && <a href={profile.performance} target="_blank" rel="noreferrer">Watch on YouTube</a>}
        </div>
      ) : <p>Save a display name and introduction to preview your profile.</p>}
    </section>
  );
}

export function SettingsPanel({ defs, categories, ...actions }: SettingActions & {
  defs: SettingDef[]; categories: Area[];
}) {
  const state = useSettings(actions);
  const params = useSearchParams();
  const selected = categories.find((area) => area.id === params.get("area"));
  const current = selected ?? categories[0];
  const [query, setQuery] = useState("");
  const [changed, setChanged] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const term = query.trim();
  const filtering = changed || Boolean(term);
  const custom = defs.filter((d) => state.drafts[d.key] !== undefined || (state.saved[d.key] ?? d.default) !== d.default);
  const matches = (changed ? custom : defs).filter((def) => {
    if (!filtering) return def.category === current?.id;
    const label = categories.find((area) => area.id === def.category)?.label ?? "";
    return !term || matchesSetting(def, label, term);
  });

  function clear() {
    setQuery("");
    setChanged(false);
  }

  // Restore the same row after both the in-app arrow and browser Back.
  // The URL can change before React has mounted the new panel.
  const areaId = selected?.id;
  const lastArea = useRef(areaId);
  const listTop = useRef(0);
  useLayoutEffect(() => {
    const from = lastArea.current;
    if (from === areaId) return;
    lastArea.current = areaId;
    const scroll = document.getElementById("app-scroll");
    if (areaId) {
      scroll?.scrollTo({ top: 0, behavior: "instant" });
      const title = panel.current?.querySelector<HTMLElement>(".setting-pane-title");
      const mobile = panel.current?.querySelector<HTMLElement>(".setting-mobile-title");
      (mobile?.offsetWidth ? mobile : title)?.focus({ preventScroll: true });
    } else if (from) {
      scroll?.scrollTo({ top: listTop.current, behavior: "instant" });
      const row = panel.current?.querySelector<HTMLElement>(`[data-setting-area="${from}"]`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [areaId]);

  function navigate(id?: SettingCategory) {
    clear();
    state.setNotice(undefined);
    state.setOpen(undefined);
    const url = new URL(window.location.href);
    if (id) {
      if (!selected) listTop.current = document.getElementById("app-scroll")?.scrollTop ?? 0;
      url.searchParams.set("area", id);
      if (url.href !== window.location.href) {
        window.history.pushState({ settingsList: !selected }, "", url);
      }
    } else if (selected) {
      if (window.history.state?.settingsList) {
        window.history.back();
      } else {
        url.searchParams.delete("area");
        window.history.replaceState(null, "", url);
      }
    } else {
      search.current?.focus();
    }
  }

  return (
    <div ref={panel} className="studio-settings" data-detail={Boolean(selected || filtering)}>
      <header className="settings-heading">
        <div className="setting-title">
          {(selected || filtering) && (
            <button type="button" className="settings-back" onClick={() => navigate()} aria-label="All settings">
              <ChevronLeft aria-hidden size={22} />
            </button>
          )}
          <h1 className="text-hero" tabIndex={-1}>Studio settings</h1>
          {selected && !filtering && (
            <h2 className="text-hero setting-mobile-title" tabIndex={-1}>{selected.label}</h2>
          )}
        </div>
        <div className="setting-tools">
          <div className="setting-find">
            <Search aria-hidden size={19} />
            <input
              type="search" value={query} ref={search} aria-label="Search settings" placeholder="Search settings"
              autoComplete="off" spellCheck={false} data-bare
              onKeyDown={(event) => { if (event.key === "Escape") setQuery(""); }}
              onChange={(event) => { setQuery(event.target.value); state.setNotice(undefined); }}
            />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); search.current?.focus(); }}>
                <X aria-hidden size={16} />
              </button>
            )}
          </div>
          <button className="changed-filter" type="button" title="Only show edits and settings that differ from the defaults" aria-pressed={changed} onClick={() => setChanged(!changed)}>
            {changed && <Check aria-hidden size={16} />}
            Changed{custom.length > 0 && <span>{custom.length}</span>}
          </button>
        </div>
      </header>

      <div className="settings-layout">
        <nav className="setting-areas" aria-label="Settings areas">
          {SETTING_NAV.map((group) => (
            <section key={group.name}>
              <h2>{group.name}</h2>
              <div>
                {group.areas.map((id) => {
                  const area = categories.find((a) => a.id === id);
                  if (!area) return null;
                  const Icon = icons[id];
                  const summary = settingSummary(id, state.saved);
                  const unsaved = defs.some((def) => def.category === id && state.drafts[def.key] !== undefined);
                  return (
                    <button key={id} type="button" data-setting-area={id} aria-label={area.label}
                      aria-describedby={unsaved || summary ? `setting-summary-${id}` : undefined}
                      aria-current={!filtering && current?.id === id ? "page" : undefined}
                      onClick={() => navigate(id)}
                    >
                      <Icon aria-hidden size={20} />
                      <span>{area.label}</span>
                      {(unsaved || summary) && (
                        <span id={`setting-summary-${id}`} className="area-summary" data-draft={unsaved}>
                          {unsaved ? "Unsaved" : summary}
                        </span>
                      )}
                      <ChevronRight size={16} aria-hidden className="area-next" />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <Link className="setting-history" href="/admin/security?section=activity">Activity log <ChevronRight aria-hidden size={15} /></Link>
        </nav>

        <div className="setting-pane">
          {filtering && (
            <div className="setting-pane-head">
              <h2 className="setting-pane-title" tabIndex={-1} aria-live="polite">
                {matches.length} {changed ? "changed " : ""}{matches.length === 1 ? "setting" : "settings"}
              </h2>
              <button type="button" onClick={clear}>Clear filters</button>
            </div>
          )}
          <div role="status" aria-live="polite" className="setting-notice">
            {state.notice && !(state.notice.failed && state.open === state.notice.key && matches.some((def) => def.key === state.open)) && (
              <span data-failed={!!state.notice.failed}>
                {!state.notice.failed && <Check size={17} aria-hidden />}
                {state.notice.message}
                <button type="button" aria-label="Dismiss" onClick={() => state.setNotice(undefined)}><X aria-hidden size={15} /></button>
              </span>
            )}
          </div>
          {!matches.length && (
            <p className="setting-empty">
              {term ? "No matches. Try a shorter search." : "All settings use their defaults."}
            </p>
          )}
          {categories.map((area) => {
            const items = matches.filter((d) => d.category === area.id);
            if (!items.length) return null;
            return (
              <section key={area.id} className="setting-category" data-results={filtering}>
                <div className="setting-pane-head">
                  <h2 className="setting-pane-title" tabIndex={-1}>{area.label}</h2>
                  {area.id === "payments" && <Link href="/admin/payment-plans?section=prices">Preview prices</Link>}
                </div>
                {area.id === "teacher" && !filtering && <TeacherPreview saved={state.saved} />}
                <SettingGroup area={area} defs={items} state={state} filtering={filtering} />
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

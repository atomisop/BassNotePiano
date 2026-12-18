import { useEffect, useRef, useState } from "react";
import type { SettingDef, SettingValue } from "@/lib/siteSettingsDefs";

type SaveResult = { ok: true; value: SettingValue } | { ok: false; error: string };

export interface SettingActions {
  initial: Record<string, SettingValue>;
  onSave: (key: string, value: SettingValue) => Promise<SaveResult>;
  onReset: (key: string) => Promise<SaveResult>;
}

type Drafts = Record<string, string>;
type Notice = { key: string; message: string; failed?: boolean };

function withoutKey(values: Drafts, key: string) {
  const next = { ...values };
  delete next[key];
  return next;
}

// Keep edits above the filtered list. Changing the search or category must
// never discard a draft or submit a different setting along with this one.
export function useSettings({ initial, onSave, onReset }: SettingActions) {
  const [saved, setSaved] = useState(initial);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [open, setOpen] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [notice, setNotice] = useState<Notice>();
  const inFlight = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  const hasChanges = Object.keys(drafts).length > 0;

  useEffect(() => {
    if (!notice || notice.failed) return;
    const timer = window.setTimeout(() => setNotice(undefined), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!hasChanges) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasChanges]);

  function edit(def: SettingDef, text: string) {
    setDrafts((prev) => text === String(saved[def.key] ?? def.default)
      ? withoutKey(prev, def.key)
      : { ...prev, [def.key]: text });
    setNotice(undefined);
  }

  function reveal(def: SettingDef, from: HTMLElement) {
    if (open === def.key) return setOpen(undefined);
    setNotice(undefined);
    trigger.current = from;
    setOpen(def.key);
  }

  function close(key: string) {
    setDrafts((prev) => withoutKey(prev, key));
    setOpen((current) => current === key ? undefined : current);
    const button = trigger.current;
    if (open === key && button?.dataset.setting === key) {
      requestAnimationFrame(() => {
        const sameRow = document.querySelector<HTMLElement>(`.setting-row-button[data-setting="${CSS.escape(key)}"]`);
        const target = button.isConnected ? button : sameRow ?? document.querySelector<HTMLInputElement>(".setting-find input");
        target?.focus({ preventScroll: true });
      });
    }
  }

  async function apply(def: SettingDef, next: SettingValue) {
    if (inFlight.current) return;
    const { key } = def;
    inFlight.current = true;
    setBusy(key);
    setNotice(undefined);
    try {
      const result = await (next === def.default ? onReset(key) : onSave(key, next));
      if (!result.ok) {
        setNotice({ key, message: result.error, failed: true });
        return;
      }
      setSaved((prev) => ({ ...prev, [key]: result.value }));
      setNotice({ key, message: `${def.label} saved` });
      close(key);
    } catch {
      setNotice({ key, message: "Couldn’t confirm the change. Check your connection and try again.", failed: true });
    } finally {
      setBusy(undefined);
      inFlight.current = false;
    }
  }


  return { saved, drafts, open, busy, notice, setOpen, setNotice, edit, reveal, close, apply };
}

export type SettingsState = ReturnType<typeof useSettings>;

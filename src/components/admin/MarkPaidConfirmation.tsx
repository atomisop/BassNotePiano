"use client";

import { useEffect, useRef } from "react";
import { buttonVariants } from "@/components/ui/button";
import { NotifyToggle } from "./NotifyToggle";

// The payment queue, an overdue bill and the support sidebar keep separate
// entry points. Show the actual amount, payer and notice preference at each.
export function MarkPaidConfirmation({ cents, payer, notify, setNotify, busy, onBack, onConfirm, support = false }: {
  cents: number;
  payer: string;
  notify: boolean;
  setNotify: (next: boolean) => void;
  busy: boolean;
  onBack: () => void;
  onConfirm: () => void;
  support?: boolean;
}) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus(); }, []);
  const amount = (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  return (
    <fieldset className="w-full min-w-0 space-y-2 py-1" disabled={busy} onKeyDown={(event) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault();
        event.stopPropagation();
        onBack();
      }
    }}>
      <legend className="w-full text-small font-semibold text-slate-100 [overflow-wrap:anywhere]">
        Record {amount} from {payer} as paid?
      </legend>
      <p className="text-small text-slate-400">Confirm only after you receive the full amount.</p>
      <NotifyToggle on={notify} onChange={setNotify} label={support ? "Support notifications" : "Payment notifications"} />
      <div className="flex flex-wrap gap-2">
        <button ref={back} type="button" onClick={onBack} className={buttonVariants({ variant: "secondary", size: "sm" })}>Back</button>
        <button type="button" onClick={onConfirm} className={buttonVariants({ variant: "primary", size: "sm" })}>
          {busy ? "Recording…" : "Yes, mark paid"}
        </button>
      </div>
    </fieldset>
  );
}

// The trigger unmounts during confirmation. Focus the matching row after Back.
export function useMarkPaidFocus() {
  const returning = useRef<string | null>(null);
  const trigger = (id: string) => (button: HTMLButtonElement | null) => {
    if (button && returning.current === id) {
      returning.current = null;
      button.focus();
    }
  };
  const restore = (id: string) => { returning.current = id; };
  return { trigger, restore };
}

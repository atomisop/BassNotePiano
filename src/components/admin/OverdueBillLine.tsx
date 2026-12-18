"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MarkPaidConfirmation, useMarkPaidFocus } from "./MarkPaidConfirmation";
import { toast } from "@/components/ui/Toaster";
import { RemindButton } from "@/components/admin/RemindButton";
import { useNotifyStudent } from "@/components/admin/NotifyToggle";
import { markBillPaidAction } from "@/app/(dashboard)/admin/payments/actions";
import { newIdempotencyKey } from "@/lib/idempotencyClient";
import { overdueLabel, type OverdueBill } from "@/lib/overdueBillRules";
import { cn } from "@/lib/utils";

/**
 * The one overdue label (T7), "Overdue since Dec 3 · $179.99" in red, with its two jobs: Remind (to whoever pays) and, for the owner,
 * Mark paid (two taps) when the bill still waits for the transfer. `showLabel` off when the label is already drawn as a fact above.
 */
export function OverdueBillLine({
  bill,
  userId,
  name,
  canMarkPaid,
  showLabel = true,
  onChanged,
  className,
}: {
  bill: OverdueBill;
  userId: string;
  name: string;
  canMarkPaid: boolean;
  showLabel?: boolean;
  onChanged?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [notify, setNotify] = useNotifyStudent("payments", true);
  const focus = useMarkPaidFocus();
  const [state, setState] = useState<"idle" | "asking" | "working" | "done">("idle");
  const key = useRef(newIdempotencyKey());

  async function markPaid() {
    if (!bill.markableBillId) return;
    setState("working");
    const res = await markBillPaidAction(bill.markableBillId, notify, key.current).catch(() => ({ ok: false, error: "That did not go through. Try again." }));
    if (res.ok) {
      key.current = newIdempotencyKey();
      setState("done");
      toast.success("Marked paid");
      onChanged?.();
      router.refresh();
    } else {
      setState("idle");
      toast.error("Couldn't mark it paid", { description: res.error ?? "Try again." });
    }
  }

  return (
    <div className={cn("space-y-1", className)}>
      {showLabel && <p className="text-small font-medium text-red-300">{overdueLabel(bill)}</p>}
      {bill.payerName && <p className="text-small text-slate-500">{bill.payerName} pays this bill</p>}
      {bill.sentIn && <p className="text-small text-slate-500">Sent in, waiting for your approval</p>}
      {state === "done" ? (
        <p className="text-small text-slate-400">Marked paid</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {state === "idle" && <RemindButton kind="overdue" userId={userId} name={bill.payerName ?? name} />}
          {canMarkPaid && bill.markableBillId && (
            state === "idle" ? (
              <button ref={focus.trigger(userId)} type="button" onClick={() => setState("asking")} className="tap rounded-full bg-neu-base px-2.5 py-0.5 text-small font-medium text-slate-300 shadow-raised-low hover:text-slate-50">
                Mark paid
              </button>
            ) : (
              <MarkPaidConfirmation
                cents={bill.amountCents} payer={bill.payerName ?? name} notify={notify} setNotify={setNotify}
                busy={state === "working"} onConfirm={markPaid}
                onBack={() => { focus.restore(userId); setState("idle"); }}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { newIdempotencyKey } from "@/lib/idempotencyClient";
import { acceptPlanOfferAction } from "../actions";
import { PlanTermsSummary } from "@/components/billing/PlanTermsSummary";

/** One box to agree to the terms, one button. A group waits for the others to say yes; everyone else lands on the first payment. */
export function AcceptPlanForm({ token, perBillCents, amountLabel, waitingFor }: { token: string; perBillCents: number; amountLabel: string; waitingFor: string[] }) {
  const router = useRouter();
  const { update } = useSession();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<string[]>(waitingFor);
  const [key, setKey] = useState(newIdempotencyKey);

  async function accept() {
    setBusy(true);
    setError(null);
    const res = await acceptPlanOfferAction(token, { agreed, expectedPerBillCents: perBillCents, idempotencyKey: key });
    setBusy(false);
    if (res.ok) {
      // The account was set up with the plan (no first-run wizard): the session picks that up before anything else opens.
      await update().catch(() => undefined);
      router.refresh();
      return;
    }
    setKey(newIdempotencyKey());
    if ("waitingFor" in res) setWaiting(res.waitingFor);
    else {
      setError(res.error);
      if (/price changed/i.test(res.error)) router.refresh();
    }
  }

  return (
    <div className="grid gap-4">
      {waiting.length > 0 && (
        <p className="rounded-xl bg-slate-50/5 p-3 text-small text-slate-200">
          Waiting for {waiting.join(", ")} to say yes. Each of them got an invitation in the app. Open this link again once they have, and you can pay.
        </p>
      )}
      <PlanTermsSummary />
      <label className="flex items-start gap-3 text-small text-slate-200">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-signal" />
        <span>
          I agree to the{" "}
          <Link href="/terms" target="_blank" className="underline underline-offset-2">
            Terms
          </Link>{" "}
          and the{" "}
          <Link href="/privacy" target="_blank" className="underline underline-offset-2">
            Privacy policy
          </Link>
          .
        </span>
      </label>
      {error && (
        <p role="alert" className="text-small text-red-400">
          {error}
        </p>
      )}
      <Button type="button" size="lg" disabled={!agreed || busy} loading={busy} onClick={() => void accept()} className="w-full tabular-nums">
        {waiting.length > 0 ? "Check again" : `Accept and pay ${amountLabel}`}
      </Button>
    </div>
  );
}

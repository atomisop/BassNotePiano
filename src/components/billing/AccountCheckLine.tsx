"use client";

import { AlertCircle, Check } from "@/components/ui/appIcons";
import { motion, useReducedMotion } from "framer-motion";
import { MorphingSquare } from "@/components/ui/morphing-square";
import type { MemberCheck } from "@/lib/familyMemberCheck";
import { InviteToRegisterButton } from "@/components/billing/InviteToRegisterButton";

/** "ready" is an account that exists; the rest of the states follow the invitation sent to it. */
export type CheckState = MemberCheck | "checking" | "limited" | "duplicate" | "failed" | "sending" | "waiting" | "accepted" | "declined";

const PROBLEM: Record<Exclude<CheckState, "ready" | "checking" | "sending" | "waiting" | "accepted">, string> = {
  invalid: "Not an email yet",
  no_account: "No account",
  needs_name: "Needs a full name",
  self: "That is you",
  duplicate: "Already added",
  declined: "Declined",
  limited: "Slow down",
  failed: "Could not check",
};

/** The line under one email box: a small square loader while the account is looked up, then a green check, or why not. Takes no room until there is something to say. */
export function AccountCheckLine({ state, email }: { state: CheckState | null; email?: string }) {
  const reduced = useReducedMotion();
  if (!state) return null;
  return (
    <p className="mt-1.5 flex min-h-5 items-center gap-2 pl-1 text-small" role="status" aria-live="polite">
      {state === "checking" || state === "sending" || state === "waiting" ? (
        <>
          <MorphingSquare size={12} className="shrink-0" />
          <span className="text-slate-400">
            {state === "checking" ? "Checking" : state === "sending" ? "Sending" : "Waiting for them"}
          </span>
        </>
      ) : state === "ready" || state === "accepted" ? (
        <>
          <motion.span
            initial={reduced ? false : { scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 520, damping: 22 }}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500"
          >
            <Check aria-hidden className="h-3 w-3 text-white" strokeWidth={3.5} />
          </motion.span>
          <span className="text-emerald-400">{state === "accepted" ? "Accepted" : "Found"}</span>
        </>
      ) : (
        <>
          <AlertCircle aria-hidden className="h-4 w-4 shrink-0 text-yellow-300" />
          <span className="text-yellow-300">{PROBLEM[state]}</span>
          {state === "no_account" && email && <InviteToRegisterButton email={email} />}
        </>
      )}
    </p>
  );
}

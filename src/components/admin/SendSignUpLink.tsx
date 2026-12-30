"use client";

import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { MorphingSquare } from "@/components/ui/morphing-square";
import { sendSignUpLinkToEmailAction } from "@/app/(dashboard)/admin/contacts/actions";

/**
 * Shown where a typed email turns out to have no account (2026-12-30): instead of "ask them to sign up first", one button emails
 * them the studio's sign-up link. When the email cannot go out, the link is shown to copy.
 */
export function SendSignUpLink({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ error: string; link?: string } | null>(null);

  async function send() {
    setBusy(true);
    setProblem(null);
    const res = await sendSignUpLinkToEmailAction(email).catch(() => ({ ok: false as const, error: "That did not send. Try again in a moment." }));
    setBusy(false);
    if (res.ok) return setDone(res.message);
    setProblem({ error: res.error, link: "link" in res ? res.link : undefined });
  }

  if (done) return <span className="text-small text-slate-200">{done}. Come back here once they have signed up.</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} onClick={() => void send()} className={buttonVariants({ variant: "secondary", size: "sm" })}>
        {busy && <MorphingSquare size={12} className="mr-1.5 shrink-0" />}
        Send them a sign-up link
      </button>
      {problem && (
        <span className="text-small text-slate-300">
          {problem.error}
          {problem.link && (
            <>
              {" "}
              <button type="button" onClick={() => void navigator.clipboard?.writeText(problem.link!)} className="underline">
                Copy the link
              </button>
            </>
          )}
        </span>
      )}
    </span>
  );
}

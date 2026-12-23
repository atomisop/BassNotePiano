"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/Toaster";
import { finishKidLoginAction, startKidLoginAction } from "@/app/(dashboard)/parent/kid-login-actions";

/**
 * For a kid with no email of their own: give them their own sign-in. A code goes to the email typed, the parent enters it (the kid reads
 * it out), and the kid can then sign in with "Email me a code". Until then, the parent opens the kid's profile from their own menu.
 */
export function KidLoginCard({ childId, firstName }: { childId: string; firstName: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = "min-h-11 w-full rounded-xl bg-neu-base px-3.5 py-2 text-body text-slate-100 shadow-pressed-low";

  async function send() {
    setBusy(true);
    setError(null);
    const res = await startKidLoginAction(childId, email);
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(res.error);
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    const res = await finishKidLoginAction(childId, email, code);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toast.success(`${firstName} can sign in now`);
    router.refresh();
  }

  return (
    <section aria-labelledby="kid-login" className="grid gap-3 rounded-2xl bg-neu-base p-4 shadow-raised-low">
      <div>
        <h2 id="kid-login" className="text-title font-semibold text-slate-50">
          Give {firstName} their own login
        </h2>
        <p className="mt-1 text-small text-slate-400">
          Right now {firstName} uses the app through your account (open their profile from your profile menu). With their own email they can sign in on their own device. You still manage their classes.
        </p>
      </div>
      {!sent ? (
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <input type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={`${firstName}'s email`} aria-label={`${firstName}'s email`} className={field} />
          <Button type="button" loading={busy} disabled={busy || !email.includes("@")} onClick={() => void send()}>
            Send a code
          </Button>
        </div>
      ) : (
        <div className="grid gap-2">
          <p className="text-small text-slate-300">We sent a 6-digit code to {email}. Enter it here.</p>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" aria-label="Code" className={`${field} tracking-widest`} />
            <Button type="button" loading={busy} disabled={busy || code.length !== 6} onClick={() => void confirm()}>
              Confirm
            </Button>
          </div>
          <button type="button" onClick={() => { setSent(false); setCode(""); }} className="tap justify-self-start text-small text-slate-400 underline">
            Use a different email
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-small text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}

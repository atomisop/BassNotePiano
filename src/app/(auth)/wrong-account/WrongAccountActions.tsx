"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn, signOut } from "next-auth/react";
import { Button, buttonVariants } from "@/components/ui/button";
import { isProtectedPath } from "@/lib/csp";

/** Sign out and come back to the same link (checked again after sign-in), or stay put in the current account. */
export function WrongAccountActions({ next, currentEmail, others = [] }: { next: string; currentEmail: string; others?: { id: string; name: string; hint: string }[] }) {
  const [busy, setBusy] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  async function switchTo(id: string) {
    setSwitching(id);
    setFailed(false);
    const res = await signIn("switch", { userId: id, redirect: false });
    // The link is checked again on arrival: if this was not the account it was for, it comes back here.
    if (res?.ok && !res.error) return void window.location.assign(next);
    setSwitching(null);
    setFailed(true);
  }
  return (
    <div className="mt-5 grid gap-2">
      {others.map((a) => (
        <Button key={a.id} type="button" variant="secondary" loading={switching === a.id} disabled={!!switching} onClick={() => void switchTo(a.id)}>
          Switch to {a.name} <span className="text-slate-400">({a.hint})</span>
        </Button>
      ))}
      {failed && <p role="alert" className="text-small text-red-400">That account could not switch here. Sign out and sign in to it instead.</p>}
      <Button
        type="button"
        loading={busy}
        onClick={() => {
          setBusy(true);
          // A page that needs an account asks for sign-in first (and is checked again after); a public one (unsubscribe) just opens.
          void signOut({ callbackUrl: isProtectedPath(next.split("?")[0]) ? `/login?callbackUrl=${encodeURIComponent(next)}` : next });
        }}
      >
        Sign out and open it with the right account
      </Button>
      <Link href="/dashboard" className={buttonVariants({ variant: "secondary" })}>
        Stay signed in as {currentEmail}
      </Link>
    </div>
  );
}

"use client";

import { useEffect } from "react";
import { signOut } from "next-auth/react";
import { startNavigation } from "@/lib/navigationState";
import { rememberThisAccountAction } from "@/app/actions/accountSwitch";

/**
 * Remembers the signed-in account on this device once per tab (so it shows in the profile menu's account list later). Never for a kid's
 * profile: that one is reached through the parent.
 */
export function RememberThisAccount({ userId, sessionId }: { userId: string; sessionId: string | null }) {
  useEffect(() => {
    // Once per sign-in (a new session id after signing in again, so the parent's password sign-in can lift a kid lock).
    const key = `bnp-remembered-${userId}-${sessionId ?? "none"}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Private mode without storage: remembering once per page load is fine too.
    }
    void rememberThisAccountAction().catch(() => undefined);
  }, [userId, sessionId]);
  return null;
}

/** A thin line over a kid's profile: whose app this is, and the way back to the parent (which asks for the parent's sign-in). */
export function KidProfileBar({ childName, parent }: { childName: string; parent: { name: string; email: string } | null }) {
  return (
    <section aria-label={`${childName}'s profile`} className="flex items-center justify-between gap-3 bg-slate-50/5 px-4 py-2 text-small text-slate-200">
      <span className="min-w-0 truncate">
        <span className="font-semibold text-slate-50">{childName}&apos;s profile</span>
        {parent ? <span className="text-slate-400"> · managed by {parent.name}</span> : null}
      </span>
      {parent && (
        <button
          type="button"
          onClick={() => {
            startNavigation();
            void signOut({ callbackUrl: `/login?${new URLSearchParams({ email: parent.email, callbackUrl: "/parent" })}` });
          }}
          className="tap shrink-0 rounded-lg px-2 py-1 font-medium text-slate-50 underline underline-offset-2"
        >
          Back to {parent.name.split(" ")[0]}
        </button>
      )}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { signIn, signOut } from "next-auth/react";
import { toast } from "@/components/ui/Toaster";
import { UserPlus } from "@/components/ui/appIcons";
import { startNavigation } from "@/lib/navigationState";
import { switchMenuAction } from "@/app/actions/accountSwitch";
import type { SwitchMenu } from "@/lib/accountSwitch";

/**
 * The account part of the profile menu, Google style: the other accounts signed in on this device (one tap to switch), the parent's
 * kids (one tap into a kid's own profile), and "Add another account". Inside a kid's profile it only offers the way back to the parent,
 * which asks for the parent's sign-in. Who may switch where is decided on the server (accountSwitch.ts); this only asks.
 */

const ROW = "tap press-soft flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-small text-slate-300 hover:bg-slate-800/60 hover:text-slate-100 disabled:opacity-60";

function Avatar({ name, image }: { name: string; image: string | null }) {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-50/10 text-caption font-semibold text-slate-100">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="h-full w-full object-cover" />
      ) : (
        <span aria-hidden>{name.charAt(0).toUpperCase()}</span>
      )}
    </span>
  );
}

export function AccountSwitcher({ onDone }: { onDone: () => void }) {
  const [menu, setMenu] = useState<SwitchMenu | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    switchMenuAction()
      .then((m) => live && setMenu(m))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  async function switchTo(userId: string, name: string) {
    setBusy(userId);
    const res = await signIn("switch", { userId, redirect: false });
    if (res?.ok && !res.error) {
      startNavigation();
      // A full load, so nothing of the account just left stays on screen.
      window.location.assign("/dashboard");
      return;
    }
    setBusy(null);
    toast.error(`Could not switch to ${name}. Sign in to that account instead.`);
  }

  function signInAs(email: string, callbackUrl = "/dashboard") {
    onDone();
    startNavigation();
    // Signs out here first, so the sign-in screen is for the other account, then comes back to where they were going.
    void signOut({ callbackUrl: `/login?${new URLSearchParams({ email, callbackUrl })}` });
  }

  if (!menu) return null;

  if (menu.kidProfile) {
    return (
      <div>
        <p className="px-2.5 pb-1 pt-1.5 text-caption font-medium text-slate-500">{menu.kidProfile.childName}&apos;s profile</p>
        {menu.kidProfile.parent && (
          <button type="button" className={ROW} onClick={() => signInAs(menu.kidProfile!.parent!.email, "/parent")}>
            <Avatar name={menu.kidProfile.parent.name} image={null} />
            <span className="min-w-0">
              <span className="block truncate text-slate-100">Back to {menu.kidProfile.parent.name}</span>
              <span className="block text-caption text-slate-500">Asks for their password or an emailed code</span>
            </span>
          </button>
        )}
        <div className="my-1.5 border-t border-ink/10" />
      </div>
    );
  }

  return (
    <div>
      {menu.kids.length > 0 && (
        <>
          <p className="px-2.5 pb-1 pt-1.5 text-caption font-medium text-slate-500">Your kids</p>
          {menu.kids.map((k) => (
            <button key={k.id} type="button" className={ROW} disabled={busy !== null} onClick={() => void switchTo(k.id, k.name)}>
              <Avatar name={k.name} image={k.image} />
              <span className="min-w-0 flex-1 truncate text-slate-100">{k.name}</span>
              <span className="text-caption text-slate-500">{busy === k.id ? "Opening…" : "Open profile"}</span>
            </button>
          ))}
        </>
      )}
      {menu.accounts.length > 0 && (
        <>
          <p className="px-2.5 pb-1 pt-1.5 text-caption font-medium text-slate-500">Other accounts</p>
          {menu.accounts.map((a) => (
            <button
              key={a.id}
              type="button"
              className={ROW}
              disabled={busy !== null}
              onClick={() => (a.instant ? void switchTo(a.id, a.name) : signInAs(a.email))}
            >
              <Avatar name={a.name} image={a.image} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-slate-100">{a.name}</span>
                <span className="block truncate text-caption text-slate-500">{a.hint}</span>
              </span>
              <span className="text-caption text-slate-500">{busy === a.id ? "Switching…" : a.instant ? "Switch" : "Sign in"}</span>
            </button>
          ))}
        </>
      )}
      <Link href="/login?add=1" onClick={onDone} className={ROW}>
        <span className="flex h-7 w-7 items-center justify-center text-slate-500">
          <UserPlus className="h-4 w-4" strokeWidth={1.5} />
        </span>
        Add another account
      </Link>
      <div className="my-1.5 border-t border-ink/10" />
    </div>
  );
}

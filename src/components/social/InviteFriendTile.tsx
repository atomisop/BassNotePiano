"use client";

import { useState } from "react";
import { UserPlus } from "@/components/ui/appIcons";
import { useSwr } from "@/lib/useSwr";
import { cn } from "@/lib/utils";

type Referral = { link: string; percent: number; months: number };

/**
 * "Invite a friend" as an action, done in place (U24): one tap opens the phone's share sheet with the person's invite link, or copies
 * the link where there is no share sheet, and says so. It used to open Settings. Laid out like one `ActionTiles` tile (a whole row).
 */
export function InviteFriendTile({ title = "What do you want to do?", className }: { title?: string; className?: string }) {
  const { data } = useSwr<Referral>("/api/me/referral");
  const [state, setState] = useState<"idle" | "copied" | "shared" | "failed">("idle");

  async function invite() {
    let ref = data;
    if (!ref) {
      try {
        const res = await fetch("/api/me/referral");
        ref = res.ok ? ((await res.json()) as Referral) : undefined;
      } catch {
        ref = undefined;
      }
    }
    if (!ref?.link) {
      setState("failed");
      return;
    }
    const text = "Learn piano, guitar or bass with me at Bass Note Piano.";
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Bass Note Piano", text, url: ref.link });
        setState("shared");
        return;
      } catch (err) {
        // Closing the share sheet is not a failure; anything else falls back to copying.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(ref.link);
      setState("copied");
      setTimeout(() => setState("idle"), 3000);
    } catch {
      setState("failed");
    }
  }

  const detail =
    state === "copied"
      ? "Link copied. Paste it in a message."
      : state === "shared"
        ? "Shared. Thank you!"
        : state === "failed"
          ? "Could not get your link. Try again."
          : data
            ? "Share your invite link"
            : "Share your link";

  return (
    <section aria-label={title} className={className}>
      <h2 className="px-1 text-caption font-medium uppercase tracking-caps text-slate-500">{title}</h2>
      <button
        type="button"
        onClick={invite}
        className={cn(
          "tap press group mt-3 flex w-full items-center gap-3 rounded-card bg-neu-base p-4 text-left shadow-raised-low transition hover:shadow-raised-mid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        )}
      >
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-slate-50/8 text-slate-200 [&>svg]:h-6 [&>svg]:w-6">
          <UserPlus />
        </span>
        <span className="min-w-0">
          <span className="block text-body font-semibold text-slate-50">Invite a friend</span>
          <span aria-live="polite" className="mt-0.5 block text-caption text-slate-500">
            {detail}
          </span>
        </span>
      </button>
    </section>
  );
}

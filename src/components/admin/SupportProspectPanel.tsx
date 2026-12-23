"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { CalendarPlus, ChevronRight, Send, UserPlus } from "@/components/ui/appIcons";
import { toast } from "@/components/ui/Toaster";
import { addThreadToPeopleAction, sendThreadSignUpAction } from "@/app/(dashboard)/admin/contacts/actions";
import type { SignUpLinkResult } from "@/lib/signUpLink";
import type { SupportProspect } from "@/lib/supportProspect";
import { SignUpLinkFallback } from "@/components/admin/SignUpLinkFallback";

/**
 * Beside an email thread from someone with no account (T20): where they are in People, and the two next steps for a new student,
 * Send sign-up link and Hold a time, so the reply is not the end of it.
 */
export function SupportProspectPanel({ threadId, prospect }: { threadId: string; prospect: Extract<SupportProspect, { kind: "none" }> }) {
  const router = useRouter();
  const [sending, startSending] = useTransition();
  const [adding, startAdding] = useTransition();
  const [sent, setSent] = useState(false);
  const [fallback, setFallback] = useState<{ link: string; phone?: string | null; error: string } | null>(null);

  const peopleHref = prospect.contactId
    ? `/admin/contacts/${prospect.contactId}`
    : prospect.registrationId
      ? `/admin/users?filter=classform&q=${encodeURIComponent(prospect.email)}`
      : null;
  const holdHref = `/admin/schedule?${new URLSearchParams({ view: "RESERVED", name: prospect.name ?? "", email: prospect.email, phone: prospect.phone ?? "" }).toString()}`;

  function send() {
    startSending(async () => {
      const result: SignUpLinkResult = await sendThreadSignUpAction(threadId).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment, and if it keeps happening, message us." }));
      if (!result.ok) {
        if (result.link) return void setFallback({ link: result.link, phone: result.phone, error: result.error });
        return void toast.warning(result.error);
      }
      setFallback(null);
      setSent(true);
      toast.success(result.message);
    });
  }

  function add() {
    startAdding(async () => {
      const result = await addThreadToPeopleAction(threadId).catch(() => ({ ok: false as const, error: "That didn't go through. Try again in a moment, and if it keeps happening, message us." }));
      if (!result.ok) return void toast.warning(result.error);
      toast.success("Added to People");
      router.push(`/admin/contacts/${result.id}`);
    });
  }

  return (
    <aside aria-label="Not signed up yet" className="glass-surface grid gap-3 p-4">
      <div>
        <p className="text-body font-semibold text-slate-50">{prospect.name ?? prospect.email}</p>
        <p className="text-small text-slate-400">No account yet{prospect.phone ? ` · ${prospect.phone}` : ""}</p>
      </div>
      {peopleHref ? (
        <Link href={peopleHref} className="group inline-flex w-fit items-center gap-0.5 text-small font-medium text-slate-300 hover:text-slate-50">
          Open in People
          <ChevronRight aria-hidden className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        </Link>
      ) : (
        <Button type="button" size="sm" variant="secondary" className="w-fit gap-1.5" loading={adding} disabled={adding} onClick={add}>
          <UserPlus aria-hidden className="h-4 w-4" /> Add to People
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="primary" className="gap-1.5" loading={sending} disabled={sending || sent} onClick={send}>
          <Send aria-hidden className="h-4 w-4" /> {sent ? "Sign-up link sent" : "Send sign-up link"}
        </Button>
        <Link href={holdHref} className={buttonVariants({ variant: "secondary", size: "sm", className: "gap-1.5" })}>
          <CalendarPlus aria-hidden className="h-4 w-4" /> Hold a time
        </Link>
      </div>
      {fallback && <SignUpLinkFallback {...fallback} />}
    </aside>
  );
}

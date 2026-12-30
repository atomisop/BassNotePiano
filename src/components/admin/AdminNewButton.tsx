"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarPlus, Megaphone, Plus, UserPlus, Users } from "@/components/ui/appIcons";
import { Dialog } from "@/components/ui/Dialog";

/**
 * The "+" on every admin screen (2026-12-30): the things the studio creates, one tap from anywhere, each opening with its form ready.
 * A quiet round button above the dock on phones and in the corner on a computer; owner-only jobs show only to the owner.
 */
export function AdminNewButton({ isOwner }: { isOwner: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // A person's page ends in its own tools; the + would sit on top of the last of them.
  if (/^\/admin\/users\/[^/]+/.test(pathname ?? "")) return null;
  const rows = [
    isOwner ? { href: "/admin/payment-plans?section=enroll", label: "Enroll a student", hint: "Account, plan and weekly time in one go", icon: <UserPlus aria-hidden className="h-5 w-5" /> } : null,
    isOwner ? { href: "/admin/payment-plans?section=links", label: "Plan link", hint: "Set it all up and send them a link to accept and pay", icon: <Users aria-hidden className="h-5 w-5" /> } : null,
    { href: "/admin/users?add=1", label: "Add a person", hint: "Someone with no account yet: a call or a walk-in", icon: <Plus aria-hidden className="h-5 w-5" /> },
    { href: "/admin/schedule?view=TIMES", label: "Weekly class time", hint: "A new time students can book or keep", icon: <CalendarPlus aria-hidden className="h-5 w-5" /> },
    { href: "/admin/schedule?view=RESERVED", label: "Reserve a time", hint: "Keep a day or an hour for a customer", icon: <CalendarPlus aria-hidden className="h-5 w-5" /> },
    { href: "/admin/support?section=messages", label: "Message or announcement", hint: "To one person, several, or everyone", icon: <Megaphone aria-hidden className="h-5 w-5" /> },
  ].filter((r): r is NonNullable<typeof r> => r !== null);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="New" title="New" className="admin-new tap press kb-hide">
        <Plus aria-hidden className="h-5 w-5" />
      </button>
      <Dialog open={open} onOpenChange={setOpen} title="New">
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.href}>
              <Link href={r.href} onClick={() => setOpen(false)} className="flex min-h-14 items-center gap-3 rounded-xl bg-neu-base px-3.5 py-2.5 hover:bg-slate-50/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50/6 text-slate-200">{r.icon}</span>
                <span className="min-w-0">
                  <span className="block text-body font-medium text-slate-50">{r.label}</span>
                  <span className="block text-small text-slate-400">{r.hint}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}

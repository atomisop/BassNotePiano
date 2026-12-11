"use client";

import { useEffect, useState } from "react";
import { HoverWin } from "@/components/ui/HoverWin";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMeStatus } from "@/components/layout/MeStatusProvider";
import { billBarText } from "@/lib/billBarRules";
import { AlertTriangle, CreditCard } from "@/components/ui/appIcons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The bill bar under the top bar on every signed-in screen, from the day a renewal bill opens until it is sent. It cannot be
 * closed. Red from the first day (a friendly reminder up to the due day, firmer words once it is late), then a countdown to the non-payment lock (paymentLock.ts).
 * Read from the live status (billDue), so paying takes it down at once.
 */
export function BillBar() {
  const bill = useMeStatus()?.billDue;
  const pathname = usePathname();
  // The words depend on the viewer's calendar day, which the server cannot know. The first paint uses the studio's clock on both
  // sides (so the page hydrates cleanly), then the viewer's own day takes over.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!bill) return null;
  const text = billBarText(bill, new Date(), mounted ? undefined : "America/New_York");
  const urgent = text.stage !== "reminder";
  const Icon = urgent ? AlertTriangle : CreditCard;
  // A friendly reminder steps aside on the billing pages, whose own band is the bill with its Pay button: two Pay buttons on one
  // screen was one too many (audit S5). A late bill still shows everywhere.
  if (!urgent && pathname.startsWith("/billing") && bill.href.startsWith("/billing")) return null;
  return (
    <div
      role={urgent ? "alert" : "status"}
      className={cn(
        // Like the demos (2026-12-11, the owner: "make the real app the same as the demos"): a friendly reminder is a plain grey row
        // with the one red button; a late bill is the soft red tint, because then it is news.
        "bill-bar flex shrink-0 items-center gap-3 rounded-card p-3",
        urgent ? "bg-neu-base bg-[linear-gradient(rgb(var(--c-rd-500)/0.16),rgb(var(--c-rd-500)/0.16))]" : "bg-neu-base",
      )}
    >
      <Icon aria-hidden className={cn("h-5 w-5 shrink-0", urgent ? "text-red-400" : "text-slate-400")} />
      <div className="min-w-0 flex-1">
        <p className={cn("text-small font-semibold", urgent ? "text-red-300" : "text-slate-50", !urgent && "max-md:hidden")}>{text.title}</p>
        {!urgent && (
          <p className="text-small font-semibold text-slate-50 md:hidden">
            ${(bill.amountCents / 100).toFixed(2)} due{" "}
            {new Date(bill.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}
          </p>
        )}
        {/* On a phone a reminder is one line (its title and Pay now); the details are one tap away. A late bill keeps every word. */}
        <p className={cn("mt-0.5 text-small text-slate-300", !urgent && "max-md:hidden")}>{text.body}</p>
      </div>
      {pathname !== bill.href && (
        <Link href={bill.href} className={cn(buttonVariants({ variant: urgent ? "danger" : "primary", size: "sm" }), "win-host shrink-0")}>
          {/* Elevate pass 3: what paying keeps. */}
          <HoverWin win="Keep your classes">Pay now</HoverWin>
        </Link>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { Coins } from "@/components/ui/appIcons";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useMeStatus } from "@/components/layout/MeStatusProvider";
import { MINUTES_PER_CREDIT, formatCredits } from "@/lib/classCreditPricing";

/**
 * The credit balance in the top bar, next to Ask AI. The badge itself is the "Bubble Button" usage badge from 21st.dev
 * (src/components/ui/bubble-button.tsx). One credit is one 45 minute class. The number is the live balance from
 * MeStatusProvider, minus classes already booked, so it moves the moment credits are granted, spent or refunded.
 */
export function CreditsBadge() {
  const status = useMeStatus();
  if (!status) return null;
  const { credits, heldCredits } = status;
  const label = `${formatCredits(credits)} credit${credits === 1 ? "" : "s"}`;
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link href="/lessons" aria-label={`${label} available. Open lessons.`} className="tap inline-flex h-9 items-center gap-1.5 rounded-full bg-neu-base px-3 text-small font-semibold text-slate-100 hover:bg-neu-lift">
            <Coins className="h-4 w-4 text-signal-fg" aria-hidden />
            <span className="tabular-nums">{formatCredits(credits)}</span>
          </Link>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-center">
          <p>
            {label} available.
            <br />1 credit covers a {MINUTES_PER_CREDIT}-minute class.
            {heldCredits > 0 && (
              <><br />{formatCredits(heldCredits)} held for classes you booked.</>
            )}
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

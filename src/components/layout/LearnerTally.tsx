"use client";

import { CreditsBadge } from "./CreditsBadge";
import { StreakBadge } from "./StreakBadge";
import { useMeStatus } from "./MeStatusProvider";
import { useLinkedChildren } from "@/components/parent/useLinkedChildren";

/**
 * The streak and the credits, for someone who learns here. A parent who only pays for a child (no credits, no streak of their own) is
 * not shown two zeros that mean nothing to them (audit S11), the same reason an admin is not.
 */
export function LearnerTally() {
  const status = useMeStatus();
  const kids = useLinkedChildren(true);
  if (kids.length > 0 && status && status.credits === 0 && (status.heldCredits ?? 0) === 0 && status.streak === 0) return null;
  return (
    <>
      <span className="hidden md:contents">
        <StreakBadge />
      </span>
      <CreditsBadge />
    </>
  );
}

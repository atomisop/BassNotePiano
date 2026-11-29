"use client";

import { CreditsBadge } from "./CreditsBadge";
import { StreakBadge } from "./StreakBadge";
import { useMeStatus } from "./MeStatusProvider";
import { useLinkedChildren } from "@/components/parent/useLinkedChildren";

/**
 * A parent who only pays for a child (no credits, no streak of their own) is not shown two zeros that mean nothing to them (audit S11),
 * the same reason an admin is not.
 */
function useIsPayingParentOnly() {
  const status = useMeStatus();
  const kids = useLinkedChildren(true);
  return kids.length > 0 && !!status && status.credits === 0 && (status.heldCredits ?? 0) === 0 && status.streak === 0;
}

/** The streak badge, for someone who learns here (its own slot in the top bar). */
export function LearnerStreak() {
  return useIsPayingParentOnly() ? null : <StreakBadge />;
}

/** The credits badge, for someone who learns here (its own slot in the top bar). */
export function LearnerCredits() {
  return useIsPayingParentOnly() ? null : <CreditsBadge />;
}

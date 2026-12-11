import type { NextApproval } from "@/lib/entitlementRules";

/**
 * The one line shown under a scale's Unlock on the student page when opening it by hand goes past the drip rules (T17): the
 * previous scale is not finished, a week has not passed since the last unlock, or it is not the next scale at all. Null when
 * unlocking it is exactly what an approval would do.
 */
export function unlockWarning(slug: string, next: NextApproval, nowMs: number): string | null {
  if (next.state === "ALL_UNLOCKED") return null;
  if (slug !== next.nextSlug) return "Skips ahead of the next scale in order.";
  if (next.state === "NEEDS_CHECKLIST") return "Skips the rule: the previous scale is not finished yet.";
  if (next.state === "WAITING_PACE") {
    const day = new Date(Math.max(next.availableAt, nowMs)).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
    return `Skips the one scale a week rule (due ${day}).`;
  }
  return null;
}

/**
 * The owner's numbers that public text (Terms, FAQ, pricing) quotes: the extra class price, the cancel cutoff and the free trial.
 * Pure, so client components can format them; the server reads the settings in `publicPolicy.ts` and passes them down.
 */
import { EXTRA_CLASS_PRICE_CENTS } from "@/lib/classCreditPricing";

export type PublicPolicy = {
  extraClassCents: number;
  cancelCutoffHours: number;
  trialEnabled: boolean;
  trialDays: number;
};

/** The built-in defaults (the same as the settings' own defaults), used when the settings cannot be read. */
export const DEFAULT_PUBLIC_POLICY: PublicPolicy = {
  extraClassCents: EXTRA_CLASS_PRICE_CENTS,
  cancelCutoffHours: 6,
  trialEnabled: true,
  trialDays: 3,
};

/** "6 hours", "1 hour". */
export function hoursPhrase(hours: number): string {
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/** "3-day", for "a 3-day free trial". */
export function trialLengthAdjective(days: number): string {
  return `${days}-day`;
}

/** Whole dollars when there are no cents: "$55", "$55.50". */
export function formatPolicyPrice(cents: number): string {
  const whole = cents % 100 === 0;
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
}

import { getBoolSetting, getNumberSetting } from "@/lib/siteSettings";
import { getDisplayPricingConfig } from "@/lib/pricing";
import { DEFAULT_PUBLIC_POLICY, type PublicPolicy } from "@/lib/publicPolicyRules";

/**
 * The owner's current numbers for public text. Display only: if the settings cannot be read it falls back to the built-in defaults,
 * so a public page never fails to render. Anything that charges or books reads the settings itself.
 */
export async function getPublicPolicy(): Promise<PublicPolicy> {
  try {
    const [pricing, cancelCutoffHours, trialEnabled, trialDays] = await Promise.all([
      getDisplayPricingConfig(),
      getNumberSetting("cancel.cutoffHours"),
      getBoolSetting("trial.enabled"),
      getNumberSetting("trial.days"),
    ]);
    return { extraClassCents: pricing.extraClassCents, cancelCutoffHours, trialEnabled, trialDays };
  } catch (err) {
    console.error("Public policy settings could not be read, showing the built-in numbers:", err);
    return DEFAULT_PUBLIC_POLICY;
  }
}

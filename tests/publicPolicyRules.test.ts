import { describe, expect, it } from "vitest";
import { DEFAULT_PUBLIC_POLICY, formatPolicyPrice, hoursPhrase, trialLengthAdjective } from "@/lib/publicPolicyRules";

describe("public policy wording", () => {
  it("says hours in the singular only for one", () => {
    expect(hoursPhrase(1)).toBe("1 hour");
    expect(hoursPhrase(6)).toBe("6 hours");
    expect(hoursPhrase(0)).toBe("0 hours");
  });

  it("writes the trial length as an adjective", () => {
    expect(trialLengthAdjective(3)).toBe("3-day");
    expect(trialLengthAdjective(14)).toBe("14-day");
  });

  it("drops cents only from whole-dollar prices", () => {
    expect(formatPolicyPrice(5500)).toBe("$55");
    expect(formatPolicyPrice(5550)).toBe("$55.50");
    expect(formatPolicyPrice(4499)).toBe("$44.99");
  });

  it("falls back to the settings' own defaults", () => {
    expect(DEFAULT_PUBLIC_POLICY).toEqual({ extraClassCents: 5500, cancelCutoffHours: 6, trialEnabled: true, trialDays: 3 });
  });
});

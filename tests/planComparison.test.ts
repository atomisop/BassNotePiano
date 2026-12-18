import { describe, expect, it } from "vitest";
import { calculateFamilyBundleTotal, DEFAULT_PRICING, OFFERED_PLAN_CADENCE } from "@/lib/classCreditPricing";
import { checkoutTotals, parseGroupSize, PLAN_CHOICES } from "@/lib/planCheckout";

describe("Pricing to enrollment", () => {
  it("accepts only group sizes that can be filled on the enrollment form", () => {
    for (const value of [undefined, 4, ["3"], "", "0", "1", "9", "01", "4.0", "-3", " two ", "4e0", "3\n", "999999999999"]) {
      expect(parseGroupSize(value)).toBeUndefined();
    }
    for (let size = 2; size <= 8; size++) expect(parseGroupSize(String(size))).toBe(size);
  });

  it("shows the full bill, the per-person payment and the total for every offered term", () => {
    for (const { value: term } of PLAN_CHOICES) {
      for (let people = 2; people <= 8; people++) {
        const items = checkoutTotals({
          term, cadence: OFFERED_PLAN_CADENCE, pricing: DEFAULT_PRICING, audience: "FAMILY",
          memberRows: Array.from({ length: people - 1 }, () => ""),
        });
        const standard = calculateFamilyBundleTotal(OFFERED_PLAN_CADENCE, term, people, DEFAULT_PRICING);
        expect(items.people).toBe(people);
        expect(items.classesPerPayment).toBe(4);
        expect(items.perPaymentCents).toBe(standard.perStudentMonthlyCents);
        expect(items.firstPaymentCents).toBe(standard.perStudentMonthlyCents * people);
        expect(items.allPeopleTermCents).toBe(items.firstPaymentCents * items.payments);
      }
    }
  });
});

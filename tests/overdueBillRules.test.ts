import { describe, expect, it } from "vitest";
import { overdueLabel } from "@/lib/overdueBillRules";

describe("overdueLabel (T7)", () => {
  it("names the day it was due (Eastern) and the amount, one way everywhere", () => {
    expect(overdueLabel({ since: "2026-12-03T17:00:00.000Z", amountCents: 17999 })).toBe("Overdue since Dec 3 · $179.99");
  });
  it("uses the Eastern day, not UTC", () => {
    // 02:00 UTC on Dec 4 is still Dec 3 in New York.
    expect(overdueLabel({ since: "2026-12-04T02:00:00.000Z", amountCents: 5500 })).toBe("Overdue since Dec 3 · $55.00");
  });
});

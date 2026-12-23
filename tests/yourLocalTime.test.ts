import { describe, expect, it } from "vitest";
import { nextWeeklyInstant } from "@/components/billing/YourLocalTime";

describe("nextWeeklyInstant", () => {
  it("finds the next Eastern class in winter (UTC-5)", () => {
    // Wednesday Dec 23 2026, 9am Eastern. Saturday 1pm Eastern is Dec 26 18:00 UTC.
    expect(nextWeeklyInstant(6, "13:00", new Date("2026-12-23T14:00:00Z")).toISOString()).toBe("2026-12-26T18:00:00.000Z");
  });
  it("finds it in summer (UTC-4)", () => {
    expect(nextWeeklyInstant(6, "13:00", new Date("2027-07-07T14:00:00Z")).toISOString()).toBe("2027-07-10T17:00:00.000Z");
  });
  it("skips today's class once it has started", () => {
    // Saturday Dec 26, 2pm Eastern: the 1pm class is over, so the next one is a week later.
    expect(nextWeeklyInstant(6, "13:00", new Date("2026-12-26T19:00:00Z")).toISOString()).toBe("2027-01-02T18:00:00.000Z");
  });
});

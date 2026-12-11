import { describe, expect, it } from "vitest";
import { changeLabel, summariseRevenue } from "@/lib/revenueSummary";

const now = new Date("2026-10-30T20:00:00Z"); // Friday afternoon in New York
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

describe("summariseRevenue", () => {
  const rows = [
    { at: daysAgo(1), amountCents: 16499 },
    { at: daysAgo(6.9), amountCents: 1000 },
    { at: daysAgo(8), amountCents: 2000 }, // last week, still October
    { at: daysAgo(35), amountCents: 5000 }, // September
    { at: daysAgo(400), amountCents: 9999 }, // too old for any bucket
  ];
  const s = summariseRevenue(rows, now, 8, 6);

  it("adds the last 7 days and the 7 before them", () => {
    expect(s.weekCents).toBe(17499);
    expect(s.prevWeekCents).toBe(2000);
  });

  it("adds this calendar month and last month", () => {
    expect(s.monthCents).toBe(19499);
    expect(s.prevMonthCents).toBe(5000);
  });

  it("buckets weeks and months oldest first, ending now", () => {
    expect(s.weeks).toHaveLength(8);
    expect(s.weeks[7].cents).toBe(17499);
    expect(s.weeks[6].cents).toBe(2000);
    expect(s.months.map((m) => m.label)).toEqual(["May", "Jun", "Jul", "Aug", "Sep", "Oct"]);
    expect(s.months[5].cents).toBe(19499);
    expect(s.months[4].cents).toBe(5000);
  });

  it("crosses a year boundary", () => {
    expect(summariseRevenue([], new Date("2026-02-10T12:00:00Z"), 1, 4).months.map((m) => m.label)).toEqual(["Nov", "Dec", "Jan", "Feb"]);
  });
});

describe("changeLabel", () => {
  it("says the change, or nothing without a base", () => {
    expect(changeLabel(150, 100)).toBe("+50%");
    expect(changeLabel(50, 100)).toBe("-50%");
    expect(changeLabel(50, 0)).toBeNull();
  });
  it("says nothing while the current period has no money yet (no \"-100%\" on $0)", () => {
    expect(changeLabel(0, 100)).toBeNull();
  });
});

describe("this month against the same days of last month (T6)", () => {
  it("compares Dec 1 to 10 with Nov 1 to 10, not all of November", () => {
    const now = new Date("2026-12-10T18:00:00Z");
    const rows = [
      { at: new Date("2026-11-05T17:00:00Z"), amountCents: 10000 },
      { at: new Date("2026-11-25T17:00:00Z"), amountCents: 90000 },
      { at: new Date("2026-12-03T17:00:00Z"), amountCents: 12000 },
    ];
    const s = summariseRevenue(rows, now, 8, 6);
    expect([s.monthCents, s.prevMonthCents, s.prevMonthToDateCents, s.prevMonthToDateLabel]).toEqual([12000, 100000, 10000, "Nov 1 to 10"]);
    expect(changeLabel(s.monthCents, s.prevMonthToDateCents)).toBe("+20%");
  });

  it("the week and month figures are the bars' last values (T-ov1)", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    // Corrected to "today", noon Eastern: later than now, still this week and this month.
    const s = summariseRevenue([{ at: new Date("2026-12-10T17:00:00Z"), amountCents: 5000 }], now, 8, 6);
    expect([s.weekCents, s.weeks[7].cents, s.monthCents, s.months[5].cents]).toEqual([5000, 5000, 5000, 5000]);
  });

  it("a short last month caps the span (Mar 31 against Feb 1 to 28)", () => {
    const s = summariseRevenue([{ at: new Date("2027-02-28T17:00:00Z"), amountCents: 100 }], new Date("2027-03-31T16:00:00Z"), 8, 6);
    expect([s.prevMonthToDateCents, s.prevMonthToDateLabel]).toEqual([100, "Feb 1 to 28"]);
  });
});

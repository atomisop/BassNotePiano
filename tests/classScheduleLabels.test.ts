import { describe, expect, it } from "vitest";
import { formatDateTime, labelForDay } from "@/lib/classScheduleLabels";

describe("formatDateTime (U13)", () => {
  it("names the zone exactly once", () => {
    const text = formatDateTime("2026-12-12T00:00:00.000Z");
    expect(text).toBe("Fri, Dec 11, 7:00 PM ET");
    expect(text.match(/ET/g)).toHaveLength(1);
  });
});

describe("labelForDay (U14)", () => {
  // Friday, Dec 11 2026, 7:00 PM Eastern.
  const friday = "2026-12-12T00:00:00.000Z";

  it("keeps a name with no weekday in it", () => {
    expect(labelForDay("Evening class", friday)).toBe("Evening class");
  });
  it("keeps a name that matches the class's own day", () => {
    expect(labelForDay("Friday evening", friday)).toBe("Friday evening");
    expect(labelForDay("Fridays", friday)).toBe("Fridays");
  });
  it("drops a name that names another day", () => {
    expect(labelForDay("Wednesday evening", friday)).toBeNull();
  });
  it("reads the day in Eastern time, not UTC", () => {
    // Saturday in UTC, still Friday in Eastern.
    expect(labelForDay("Saturday class", friday)).toBeNull();
  });
  it("answers null for no name", () => {
    expect(labelForDay(null, friday)).toBeNull();
  });
});

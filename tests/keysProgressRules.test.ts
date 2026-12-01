import { describe, expect, it } from "vitest";
import { classCountdownKeys, litFromAmounts } from "@/lib/keysProgressRules";

describe("piano keys as progress", () => {
  it("lights a key for every day with practice", () => {
    expect(litFromAmounts([0, 12, 0, 5, 0, 0, 30])).toEqual([false, true, false, true, false, false, true]);
  });

  it("fills the octave as the class gets closer", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(classCountdownKeys(new Date("2026-12-01T18:00:00Z"), now).lit.filter(Boolean).length).toBe(6);
    expect(classCountdownKeys(new Date("2026-12-01T18:00:00Z"), now).label).toBe("1 day until your next class");
    expect(classCountdownKeys(new Date("2026-12-04T12:00:00Z"), now).lit.filter(Boolean).length).toBe(4);
    expect(classCountdownKeys(new Date("2026-12-04T12:00:00Z"), now).label).toBe("3 days until your next class");
  });

  it("is full on the day itself and empty more than a week out", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(classCountdownKeys(new Date("2026-12-01T11:00:00Z"), now)).toEqual({ lit: Array(7).fill(true), label: "Your next class is today" });
    expect(classCountdownKeys(new Date("2026-12-20T12:00:00Z"), now).lit.every((k) => !k)).toBe(true);
  });
});

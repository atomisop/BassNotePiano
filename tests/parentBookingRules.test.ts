import { describe, expect, it } from "vitest";
import { childRuleRefuses, forParent, type ChildClassDay } from "@/lib/parentBookingRules";

const day = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

describe("childRuleRefuses (U8)", () => {
  // Tuesday Dec 15 2026; its week runs Sunday Dec 13 to Saturday Dec 19.
  const classes: ChildClassDay[] = [{ id: "a", occurrenceDateMs: day("2026-12-15"), status: "SCHEDULED" }];

  it("leaves out a second class on the same day", () => {
    expect(childRuleRefuses(day("2026-12-15"), classes, { weeklyLimited: false })).toBe(true);
  });
  it("leaves out another day that week for a child on a plan", () => {
    expect(childRuleRefuses(day("2026-12-18"), classes, { weeklyLimited: true })).toBe(true);
    expect(childRuleRefuses(day("2026-12-13"), classes, { weeklyLimited: true })).toBe(true);
  });
  it("offers another day that week for a child with no plan", () => {
    expect(childRuleRefuses(day("2026-12-18"), classes, { weeklyLimited: false })).toBe(false);
  });
  it("offers the next week", () => {
    expect(childRuleRefuses(day("2026-12-20"), classes, { weeklyLimited: true })).toBe(false);
  });
  it("does not count the class being moved", () => {
    expect(childRuleRefuses(day("2026-12-18"), classes, { weeklyLimited: true, movingId: "a" })).toBe(false);
    expect(childRuleRefuses(day("2026-12-15"), classes, { weeklyLimited: true, movingId: "a" })).toBe(false);
  });
  it("counts a class already taught that week", () => {
    const taught: ChildClassDay[] = [{ id: "b", occurrenceDateMs: day("2026-12-14"), status: "COMPLETED" }];
    expect(childRuleRefuses(day("2026-12-18"), taught, { weeklyLimited: true })).toBe(true);
  });
});

describe("forParent (U8)", () => {
  it("words the weekly limit for a parent, with no tab named", () => {
    const text = forParent("You already have your class for that week. Your credits cover one class a week. You can add an extra session from the Extra sessions tab.");
    expect(text).not.toMatch(/Extra sessions/);
    expect(text).toMatch(/^They already have their class that week/);
  });
  it("words the one class a day rule for a parent", () => {
    expect(forParent("You can only book one class per day, message support if you need a second class on the same day.")).toBe("They already have a class that day. Pick another day.");
  });
  it("words the credit shortfall for a parent", () => {
    expect(forParent("You need 1 credit available. You have 0 credits free right now.")).toBe("They need 1 credit for that class and have 0 credits free.");
  });
  it("leaves any other message as it is", () => {
    expect(forParent("That time is no longer open.")).toBe("That time is no longer open.");
  });
});

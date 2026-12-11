import { describe, expect, it } from "vitest";
import { unlockWarning } from "@/lib/scaleUnlockWarning";

const NOW = Date.UTC(2026, 11, 10, 17);

describe("unlockWarning", () => {
  it("says nothing when unlocking is what an approval would do", () => {
    expect(unlockWarning("s2", { state: "READY", nextSlug: "s2" }, NOW)).toBeNull();
    expect(unlockWarning("s2", { state: "ALL_UNLOCKED" }, NOW)).toBeNull();
  });
  it("warns when the previous scale is not finished", () => {
    expect(unlockWarning("s2", { state: "NEEDS_CHECKLIST", nextSlug: "s2", previousSlug: "s1" }, NOW)).toMatch(/previous scale/);
  });
  it("warns with the day the weekly pace would allow it", () => {
    expect(unlockWarning("s2", { state: "WAITING_PACE", nextSlug: "s2", availableAt: Date.UTC(2026, 11, 14, 17) }, NOW)).toBe("Skips the one scale a week rule (due Dec 14).");
  });
  it("warns when it is not the next scale at all", () => {
    expect(unlockWarning("s5", { state: "READY", nextSlug: "s2" }, NOW)).toBe("Skips ahead of the next scale in order.");
  });
});

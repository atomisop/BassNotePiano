import { describe, expect, it } from "vitest";
import { creditSplitLabel, splitCredits } from "@/lib/creditSplit";

describe("splitCredits", () => {
  it("takes the credits booked classes hold out of the free number", () => {
    // Stored in half-classes: 6 stored = 3 credits, 2 stored = 1 credit held.
    expect(splitCredits(6, 2)).toEqual({ free: 2, booked: 1 });
    expect(creditSplitLabel(6, 2)).toBe("2 free · 1 booked");
  });
  it("says only the free number when nothing is booked", () => {
    expect(creditSplitLabel(8, 0)).toBe("4 free");
  });
  it("never shows a negative free number", () => {
    expect(splitCredits(2, 4)).toEqual({ free: 0, booked: 2 });
    expect(creditSplitLabel(1, 0)).toBe("0.5 free");
  });
});

import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { shareOut } from "@/lib/adminPaymentTools";

describe("shareOut (fixing a group's combined bill, M8)", () => {
  it("splits in proportion and always adds up exactly", () => {
    expect(shareOut(30000, [17999, 17999])).toEqual([15000, 15000]);
    const parts = shareOut(10001, [3333, 3333, 3334]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(10001);
    expect(shareOut(0, [100, 200])).toEqual([0, 0]);
    expect(shareOut(5, [0, 0])).toEqual([3, 2]);
    expect(shareOut(100, [])).toEqual([]);
  });
});

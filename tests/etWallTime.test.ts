import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, getServerSession: async () => null, authOptions: {} }));
import { etWallTimeToUtc } from "@/lib/classSchedule";

// B9: class times between about 2:00 and 7:00 ET on the two clock-change Sundays came out an hour off.
const et = (d: Date) => d.toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", month: "short", day: "numeric" });

describe("etWallTimeToUtc", () => {
  it("is exact on ordinary days, summer and winter", () => {
    expect(etWallTimeToUtc(2026, 7, 14, 17, 0).toISOString()).toBe("2026-07-14T21:00:00.000Z");
    expect(etWallTimeToUtc(2026, 12, 14, 17, 0).toISOString()).toBe("2026-12-14T22:00:00.000Z");
  });

  it("is exact on the spring-forward Sunday after the change", () => {
    // March 8, 2026: 2:00 AM EST becomes 3:00 AM EDT.
    for (const h of [3, 4, 5, 6, 7, 9]) expect(et(etWallTimeToUtc(2026, 3, 8, h, 0))).toBe(`Mar 8, ${h}:00 AM`);
    expect(et(etWallTimeToUtc(2026, 3, 8, 1, 0))).toBe("Mar 8, 1:00 AM");
  });

  it("is exact on the fall-back Sunday after the change", () => {
    // November 1, 2026: 2:00 AM EDT becomes 1:00 AM EST.
    for (const h of [2, 3, 4, 5, 6, 7, 9]) expect(et(etWallTimeToUtc(2026, 11, 1, h, 0))).toBe(`Nov 1, ${h}:00 AM`);
  });
});

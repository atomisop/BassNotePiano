import { describe, expect, it } from "vitest";
import { bannerSlotId, currentBannerSlot, isCurrentSlotId } from "@/lib/bannerSlots";

const at = (h: number, m = 0, day = 15) => new Date(2026, 9, day, h, m, 0, 0);

describe("banner slots", () => {
  it("is one slot a day, from 8am", () => {
    expect(currentBannerSlot(at(8, 0)).getHours()).toBe(8);
    expect(currentBannerSlot(at(23, 30)).getHours()).toBe(8);
    expect(currentBannerSlot(at(23, 30)).getDate()).toBe(15);
  });
  it("before 8am still belongs to yesterday's slot", () => {
    const slot = currentBannerSlot(at(7, 59, 16));
    expect(slot.getDate()).toBe(15);
    expect(slot.getHours()).toBe(8);
  });
  it("gives one id a day", () => {
    const ids = new Set([at(9), at(13), at(15), at(19), at(21), at(23)].map(bannerSlotId));
    expect(ids.size).toBe(1);
    expect(bannerSlotId(at(9))).not.toBe(bannerSlotId(at(9, 0, 16)));
  });
  it("accepts only the slot that is running now", () => {
    const now = at(15, 0);
    expect(isCurrentSlotId(bannerSlotId(now), now)).toBe(true);
    expect(isCurrentSlotId(at(8, 0, 14).toISOString(), now)).toBe(false);
    expect(isCurrentSlotId(at(16).toISOString(), now)).toBe(false);
    expect(isCurrentSlotId("nonsense", now)).toBe(false);
  });
});

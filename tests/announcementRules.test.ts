import { describe, expect, it } from "vitest";
import { announcementEndsAt, announcementLastDay, announcementShowing } from "@/lib/announcementRules";

const now = new Date("2026-11-20T17:00:00Z"); // Nov 20, noon Eastern

describe("announcement end dates (U-nav2)", () => {
  it("has no end when the day is left empty", () => {
    expect(announcementEndsAt("", now)).toEqual({ ok: true, endsAt: null });
    expect(announcementEndsAt(null, now)).toEqual({ ok: true, endsAt: null });
  });
  it("shows through the whole last day, Eastern", () => {
    const r = announcementEndsAt("2026-11-26", now);
    expect(r.ok && r.endsAt?.toISOString()).toBe("2026-11-27T05:00:00.000Z");
    const summer = announcementEndsAt("2026-11-20", new Date("2026-06-01T12:00:00Z"));
    expect(summer.ok && summer.endsAt?.toISOString()).toBe("2026-11-21T05:00:00.000Z");
    const july = announcementEndsAt("2026-07-04", new Date("2026-06-01T12:00:00Z"));
    expect(july.ok && july.endsAt?.toISOString()).toBe("2026-07-05T04:00:00.000Z");
  });
  it("reads the last day back for the form", () => {
    expect(announcementLastDay(new Date("2026-11-27T05:00:00Z"))).toBe("2026-11-26");
    expect(announcementLastDay(null)).toBeNull();
  });
  it("refuses a past day, a made-up day and one more than a year out", () => {
    expect(announcementEndsAt("2026-11-19", now).ok).toBe(false);
    expect(announcementEndsAt("2026-02-30", now).ok).toBe(false);
    expect(announcementEndsAt("tomorrow", now).ok).toBe(false);
    expect(announcementEndsAt("2027-12-01", now).ok).toBe(false);
    expect(announcementEndsAt("2026-11-20", now).ok).toBe(true);
  });
  it("stops showing once the end has passed", () => {
    const endsAt = new Date("2026-11-27T05:00:00Z");
    expect(announcementShowing({ active: true, endsAt }, new Date("2026-11-27T04:59:00Z"))).toBe(true);
    expect(announcementShowing({ active: true, endsAt }, new Date("2026-12-10T12:00:00Z"))).toBe(false);
    expect(announcementShowing({ active: false, endsAt: null }, now)).toBe(false);
    expect(announcementShowing({ active: true, endsAt: null }, now)).toBe(true);
  });
});

describe("announcementStartsAt", () => {
  const now = new Date("2026-12-23T15:00:00Z"); // 10am Eastern, Dec 23
  it("is now for an empty day or today", async () => {
    const { announcementStartsAt } = await import("@/lib/announcementRules");
    expect(announcementStartsAt("", now)).toEqual({ ok: true, startsAt: null });
    expect(announcementStartsAt("2026-12-23", now)).toEqual({ ok: true, startsAt: null });
  });
  it("is 8am Eastern on a later day", async () => {
    const { announcementStartsAt } = await import("@/lib/announcementRules");
    expect(announcementStartsAt("2026-12-30", now)).toEqual({ ok: true, startsAt: new Date("2026-12-30T13:00:00Z") });
  });
  it("refuses a past day, a typo and a day over a year out", async () => {
    const { announcementStartsAt } = await import("@/lib/announcementRules");
    expect(announcementStartsAt("2026-12-22", now).ok).toBe(false);
    expect(announcementStartsAt("2026-02-30", now).ok).toBe(false);
    expect(announcementStartsAt("2028-01-01", now).ok).toBe(false);
  });
});

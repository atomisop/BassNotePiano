import { describe, expect, it } from "vitest";
import { groupWeek, pickNextUp, weekOffset, type WeekClass } from "@/lib/teachingDayRules";

const klass = (id: string, iso: string, name = "Pat"): WeekClass => ({ bookingId: id, studentId: `s-${id}`, name, scheduledAt: new Date(iso), attendance: null });

describe("the week at a glance", () => {
  it("lays out seven Eastern days from the start, free days included, classes in time order", () => {
    const days = groupWeek("2026-12-28", "2026-12-31", [
      klass("b", "2026-12-28T22:00:00Z", "Ben"),
      klass("a", "2026-12-28T21:00:00Z", "Amy"),
      // 03:00 UTC on Jan 1 is still Dec 31 in New York.
      klass("c", "2027-01-01T03:00:00Z", "Cy"),
      klass("z", "2027-01-05T17:00:00Z", "Out of range"),
    ]);
    expect(days.map((d) => d.key)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(days[0].label).toBe("Mon, Dec 28");
    expect(days[0].classes.map((c) => c.name)).toEqual(["Amy", "Ben"]);
    expect(days[1].classes).toEqual([]);
    expect(days[3].isToday).toBe(true);
    expect(days[3].classes.map((c) => c.name)).toEqual(["Cy"]);
    expect(days.filter((d) => d.isToday)).toHaveLength(1);
    expect(days.flatMap((d) => d.classes).some((c) => c.name === "Out of range")).toBe(false);
  });

  it("reads the week asked for, and today's week for anything odd", () => {
    expect(weekOffset("2")).toBe(2);
    expect(weekOffset("-8")).toBe(-8);
    for (const bad of [undefined, "9", "-9", "1.5", "abc", ""]) expect(weekOffset(bad)).toBe(0);
  });
});

describe("next up", () => {
  const now = new Date("2026-12-31T22:10:00Z");
  const slot = (iso: string, ...marks: (string | null)[]) => ({ startsAt: new Date(iso), students: marks.map((attendance, i) => ({ attendance, id: `${iso}-${i}` })) });

  it("is the first unmarked student whose class is not long over", () => {
    // A class that started 70 minutes ago is over; the one 10 minutes in is still going.
    const next = pickNextUp([slot("2026-12-31T23:00:00Z", null), slot("2026-12-31T21:00:00Z", null), slot("2026-12-31T22:00:00Z", "PRESENT", null)], now);
    expect(next?.startsAt.toISOString()).toBe("2026-12-31T22:00:00.000Z");
    expect(next?.student.id).toBe("2026-12-31T22:00:00Z-1");
  });

  it("is nobody once everyone is marked or the day is over", () => {
    expect(pickNextUp([slot("2026-12-31T22:00:00Z", "PRESENT"), slot("2026-12-31T20:00:00Z", null)], now)).toBeNull();
    expect(pickNextUp([], now)).toBeNull();
  });
});

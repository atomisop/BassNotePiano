import { describe, expect, it } from "vitest";
import { classOutcome, cleanSongTitle, reportMonth, reportSummary } from "@/lib/progressReport";
import { classesCsv, hourGrid, hourLabel, topPayers, type PaidRow } from "@/lib/incomeYear";

describe("the progress report", () => {
  it("opens the month asked for, and the current one for anything else", () => {
    expect(reportMonth("2026-11", "2026-12-31")).toEqual({ key: "2026-11", label: "November 2026", prev: "2026-10", next: "2026-12", days: 30 });
    expect(reportMonth(undefined, "2026-12-31")).toMatchObject({ key: "2026-12", label: "December 2026", prev: "2026-11", next: null, days: 31 });
    for (const bad of ["2027-01", "2026-13", "abc", "2019-12", "2026-1"]) expect(reportMonth(bad, "2026-12-31").key).toBe("2026-12");
    expect(reportMonth("2026-01", "2026-12-31").prev).toBe("2025-12");
    expect(reportMonth("2024-02", "2026-12-31").days).toBe(29);
  });

  it("names how each class ended, and leaves out a class the studio or a pause removed", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    const past = new Date("2026-12-10T12:00:00Z");
    const c = (over: object) => classOutcome({ status: "SCHEDULED", attendance: null, canceledReason: null, scheduledAt: past, ...over }, now, "Called out");
    expect(c({ status: "COMPLETED", attendance: "PRESENT" })).toBe("Came");
    expect(c({ status: "COMPLETED", attendance: "NO_SHOW" })).toBe("Absent");
    expect(c({ status: "CANCELED", canceledReason: "Called out: sick" })).toBe("Called out");
    expect(c({ status: "CANCELED", canceledReason: "Plan paused" })).toBeNull();
    expect(c({ status: "CANCELED" })).toBeNull();
    expect(c({})).toBe("Not marked yet");
    expect(c({ scheduledAt: new Date("2026-12-20T12:00:00Z") })).toBe("Coming up");
  });

  it("sums the month up in plain words", () => {
    expect(reportSummary({ came: 3, absent: 1, calledOut: 0, practiceDays: 12, daysSoFar: 31 })).toBe("Came to 3 of 4 classes. Practiced on 12 of 31 days.");
    expect(reportSummary({ came: 1, absent: 0, calledOut: 0, practiceDays: 0, daysSoFar: 5 })).toBe("Came to 1 of 1 class. No full practice day yet.");
    expect(reportSummary({ came: 0, absent: 0, calledOut: 0, practiceDays: 2, daysSoFar: 9 })).toBe("Practiced on 2 of 9 days.");
  });

  it("keeps a song title to one clean line", () => {
    expect(cleanSongTitle("  Für   Elise\n")).toBe("Für Elise");
    expect(cleanSongTitle("\u0000")).toBe("");
    expect(cleanSongTitle("a".repeat(200))).toHaveLength(120);
  });
});

describe("busy hours, the class file and top payers", () => {
  it("counts classes by Eastern weekday and hour, Monday first, leaving empty days and hours out", () => {
    // Tuesday Dec 1 2026, 5 PM Eastern (22:00 UTC), twice; Friday Dec 4, 4 PM Eastern.
    const grid = hourGrid([new Date("2026-12-01T22:00:00Z"), new Date("2026-12-01T22:30:00Z"), new Date("2026-12-04T21:00:00Z")]);
    expect(grid.hours).toEqual([16, 17]);
    expect(grid.days).toEqual([{ label: "Tue", counts: [0, 2] }, { label: "Fri", counts: [1, 0] }]);
    expect(grid.top).toBe(2);
    expect(grid.total).toBe(3);
    expect(hourGrid([])).toEqual({ hours: [], days: [], top: 0, total: 0 });
    expect([hourLabel(0), hourLabel(12), hourLabel(17), hourLabel(9)]).toEqual(["12 AM", "12 PM", "5 PM", "9 AM"]);
  });

  it("writes a year of classes, oldest first, with a typed name made safe", () => {
    const csv = classesCsv(
      [
        { at: new Date("2026-12-04T21:00:00Z"), student: "=evil", outcome: "Came" },
        { at: new Date("2026-12-01T22:00:00Z"), student: "Pat Lee", outcome: "Called out" },
        { at: new Date("2025-12-01T22:00:00Z"), student: "Old", outcome: "Came" },
      ],
      2026,
    );
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("Date,Time (ET),Student,Outcome");
    expect(lines[1]).toMatch(/^2026-12-01,5:00\sPM,Pat Lee,Called out$/);
    expect(lines[2]).toContain(",'=evil,Came");
  });

  it("ranks who paid the most in the year, one line per account", () => {
    const row = (email: string, who: string, cents: number, iso = "2026-03-10T16:00:00Z"): PaidRow => ({ at: new Date(iso), amountCents: cents, who, email, what: "", method: "", code: "" });
    const top = topPayers([row("a@x.com", "Amy", 100), row("b@x.com", "Ben", 500), row("a@x.com", "Amy", 700), row("c@x.com", "Cy", 900, "2025-03-10T16:00:00Z")], 2026);
    expect(top).toEqual([{ who: "Amy", cents: 800, count: 2 }, { who: "Ben", cents: 500, count: 1 }]);
  });
});

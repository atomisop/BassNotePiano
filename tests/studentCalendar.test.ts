import { beforeAll, describe, expect, it } from "vitest";
import { buildStudentIcs, isValidStudentCalendarToken, studentCalendarToken, studentCalendarUrls } from "@/lib/studentCalendar";

beforeAll(() => {
  process.env.NEXTAUTH_SECRET = "test-secret";
});

describe("student calendar token", () => {
  it("is tied to the account and the version", () => {
    const t = studentCalendarToken("user1", 0);
    expect(isValidStudentCalendarToken("user1", 0, t)).toBe(true);
    expect(isValidStudentCalendarToken("user2", 0, t)).toBe(false);
    expect(isValidStudentCalendarToken("user1", 1, t)).toBe(false);
    expect(isValidStudentCalendarToken("user1", 0, "")).toBe(false);
    expect(isValidStudentCalendarToken("user1", 0, t.slice(0, -1))).toBe(false);
  });
  it("builds https and webcal links that carry the same token", () => {
    const { https, webcal } = studentCalendarUrls("user1", 3, "https://bassnotepiano.com/");
    expect(https.startsWith("https://bassnotepiano.com/api/calendar/me?u=user1&t=")).toBe(true);
    expect(webcal.startsWith("webcal://bassnotepiano.com/api/calendar/me?u=user1&t=")).toBe(true);
    expect(https.split("t=")[1]).toBe(webcal.split("t=")[1]);
  });
});

describe("buildStudentIcs", () => {
  it("writes one event per class with a reminder and CRLF line ends", () => {
    const ics = buildStudentIcs([{ id: "b1", scheduledAt: new Date("2026-11-05T17:00:00Z"), minutes: 45 }], "https://discord.gg/x", new Date("2026-11-01T00:00:00Z"));
    expect(ics).toContain("UID:b1@bassnotepiano.com");
    expect(ics).toContain("DTSTART:20261105T170000Z");
    expect(ics).toContain("DTEND:20261105T174500Z");
    expect(ics).toContain("TRIGGER:-PT15M");
    expect(ics.split("\r\n").length).toBeGreaterThan(10);
    expect(ics.endsWith("\r\n")).toBe(true);
  });
  it("escapes a semicolon and a comma in text (B10)", () => {
    const ics = buildStudentIcs([{ id: "b1", scheduledAt: new Date("2026-11-05T17:00:00Z"), minutes: 45 }], "https://discord.gg/x;y,z", new Date("2026-11-01T00:00:00Z"));
    expect(ics).toContain("https://discord.gg/x\\;y\\,z");
  });
  it("is a valid empty calendar with no classes", () => {
    const ics = buildStudentIcs([], "https://discord.gg/x", new Date());
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
});

describe("the calendar alert a student chooses", () => {
  it("is read from the link, and anything unsupported falls back to 15 minutes", async () => {
    const { parseCalendarAlert } = await import("@/lib/studentCalendar");
    expect(parseCalendarAlert("30")).toBe(30);
    expect(parseCalendarAlert("0")).toBe(0);
    expect(parseCalendarAlert("7")).toBe(15);
    expect(parseCalendarAlert(null)).toBe(15);
  });
  it("sets the alarm, or leaves it out for no alert", () => {
    const one = [{ id: "b1", scheduledAt: new Date("2026-11-05T17:00:00Z"), minutes: 45 }];
    expect(buildStudentIcs(one, "https://discord.gg/x", new Date("2026-11-01T00:00:00Z"), 60)).toContain("TRIGGER:-PT60M");
    expect(buildStudentIcs(one, "https://discord.gg/x", new Date("2026-11-01T00:00:00Z"), 0)).not.toContain("VALARM");
  });
});

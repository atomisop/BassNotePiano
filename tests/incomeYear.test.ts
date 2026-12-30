import { describe, expect, it } from "vitest";
import { csvCell, incomeCsv, monthsOfYear, paymentWhat, rowsOfYear, studentsCsv, type PaidRow } from "@/lib/incomeYear";

const row = (iso: string, cents: number, who = "Pat Lee"): PaidRow => ({ at: new Date(iso), amountCents: cents, who, email: "pat@example.com", what: "Plan: 28 days of classes", method: "Zelle", code: "BNP-AB12C" });

describe("a year of payments", () => {
  it("places a payment by its Eastern day, not its UTC day", () => {
    // 03:00 UTC on Jan 1 2027 is still Dec 31 2026 in New York.
    const rows = [row("2027-01-01T03:00:00Z", 10000), row("2026-01-01T03:00:00Z", 5000)];
    expect(rowsOfYear(rows, 2026)).toHaveLength(1);
    expect(monthsOfYear(rows, 2026)[11]).toEqual({ label: "Dec", cents: 10000, count: 1 });
    expect(monthsOfYear(rows, 2025)[11].cents).toBe(5000);
  });

  it("adds each month up and leaves empty months at zero", () => {
    const months = monthsOfYear([row("2026-03-10T16:00:00Z", 19999), row("2026-03-20T16:00:00Z", 19999), row("2026-07-04T16:00:00Z", 2500)], 2026);
    expect(months).toHaveLength(12);
    expect(months[2]).toEqual({ label: "Mar", cents: 39998, count: 2 });
    expect(months[6].cents).toBe(2500);
    expect(months[0].cents).toBe(0);
  });

  it("writes one line per payment, oldest first, and a total that matches", () => {
    const csv = incomeCsv([row("2026-07-04T16:00:00Z", 2500), row("2026-03-10T16:00:00Z", 19999), row("2025-03-10T16:00:00Z", 100)], 2026);
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("Date,Receipt,Account,Email,For,Method,Amount (USD)");
    expect(lines[1]).toBe("2026-03-10,BNP-AB12C,Pat Lee,pat@example.com,Plan: 28 days of classes,Zelle,199.99");
    expect(lines[2].startsWith("2026-07-04")).toBe(true);
    expect(lines[3]).toBe(",,,,Total,,224.99");
    expect(lines).toHaveLength(4);
  });

  it("never lets a typed name run as a spreadsheet formula", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csvCell("+1 555")).toBe("'+1 555");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell("Lee, Pat")).toBe("\"Lee, Pat\"");
    expect(csvCell("two\nlines")).toBe("two lines");
    expect(incomeCsv([row("2026-03-10T16:00:00Z", 100, "=cmd")], 2026)).toContain(",'=cmd,");
  });

  it("names what a payment was for", () => {
    expect(paymentWhat("PAYMENT_PLAN_INSTALLMENT")).toBe("Plan: 28 days of classes");
    expect(paymentWhat("FAMILY_PLAN_INSTALLMENT")).toBe("Group plan: 28-day bill");
    expect(paymentWhat("SOMETHING_NEW")).toBe("Payment");
  });

  it("lists students by name, with empty cells where nothing is known", () => {
    const csv = studentsCsv([
      { name: "Zed Young", email: "z@example.com", phone: "", joined: new Date("2026-02-03T16:00:00Z"), plan: "None", nextBill: null, credits: 0, classesTaken: 0 },
      { name: "Amy Adams", email: "", phone: "+1 555 010 9999", joined: new Date("2026-01-05T16:00:00Z"), plan: "Active", nextBill: new Date("2026-12-20T16:00:00Z"), credits: 2.5, classesTaken: 14 },
    ]);
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("Name,Email,Phone,Joined,Plan,Next bill,Credits (classes),Classes taken");
    expect(lines[1]).toBe("Amy Adams,,'+1 555 010 9999,2026-01-05,Active,2026-12-20,2.5,14");
    expect(lines[2]).toBe("Zed Young,z@example.com,,2026-02-03,None,,0,0");
  });
});

// A year of approved payments, two ways (2026-12-30): the studio's income by month with a file for the accountant, and one
// payer's yearly statement. Pure, so the sums and the file are tested without a database (tests/incomeYear.test.ts).

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface PaidRow {
  /** When the payment was approved. */
  at: Date;
  amountCents: number;
  /** The account the payment belongs to. */
  who: string;
  email: string;
  what: string;
  method: string;
  /** The payment's reference code, its receipt number. */
  code: string;
}

/** The Eastern calendar day of a moment, "2026-03-09". */
export function easternDay(at: Date): string {
  return at.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

/** The rows approved in `year` (Eastern time), oldest first. */
export function rowsOfYear<T extends { at: Date }>(rows: T[], year: number): T[] {
  return rows.filter((r) => easternDay(r.at).startsWith(`${year}-`)).sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Twelve buckets, January first, with what came in each month of `year`. */
export function monthsOfYear(rows: { at: Date; amountCents: number }[], year: number): { label: string; cents: number; count: number }[] {
  const out = MONTH.map((label) => ({ label, cents: 0, count: 0 }));
  for (const r of rowsOfYear(rows, year)) {
    const m = Number(easternDay(r.at).slice(5, 7)) - 1;
    out[m].cents += r.amountCents;
    out[m].count += 1;
  }
  return out;
}

/** What a payment was for, in the words a statement and a spreadsheet use. */
export function paymentWhat(purpose: string): string {
  if (purpose === "PAYMENT_PLAN_INSTALLMENT") return "Plan: 28 days of classes";
  if (purpose === "FAMILY_PLAN_START") return "Group plan: first payment";
  if (purpose === "FAMILY_PLAN_INSTALLMENT") return "Group plan: 28-day bill";
  if (purpose === "CLASS_CREDITS" || purpose === "FAMILY_BUNDLE") return "Extra classes";
  if (purpose === "CURRICULUM" || purpose === "CURRICULUM_FAMILY_BUNDLE") return "Curriculum";
  return "Payment";
}

/**
 * One cell of a comma-separated file. A name is typed by a customer, so a cell that a spreadsheet would run as a formula
 * (it starts with =, +, - or @, or a tab or return) gets a leading apostrophe, and quotes are doubled.
 */
export function csvCell(value: string | number): string {
  let text = String(value).replace(/[\r\n]+/g, " ");
  if (typeof value === "string" && /^[=+\-@\t]/.test(text)) text = `'${text}`;
  return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const dollars = (cents: number) => (cents / 100).toFixed(2);

/** The accountant's file: one line per approved payment of the year, then the total. */
export function incomeCsv(rows: PaidRow[], year: number): string {
  const list = rowsOfYear(rows, year);
  const lines = [["Date", "Receipt", "Account", "Email", "For", "Method", "Amount (USD)"].join(",")];
  for (const r of list) lines.push([easternDay(r.at), r.code, r.who, r.email, r.what, r.method, dollars(r.amountCents)].map(csvCell).join(","));
  lines.push(["", "", "", "", "Total", "", dollars(list.reduce((n, r) => n + r.amountCents, 0))].map(csvCell).join(","));
  return `${lines.join("\r\n")}\r\n`;
}

export interface StudentExportRow {
  name: string;
  email: string;
  phone: string;
  joined: Date;
  /** "Active", "Paused" or "None". */
  plan: string;
  nextBill: Date | null;
  /** Classes worth of credit, already converted from the stored number. */
  credits: number;
  classesTaken: number;
}

/** The student list as a file: one line per student, by name. */
export function studentsCsv(rows: StudentExportRow[]): string {
  const lines = [["Name", "Email", "Phone", "Joined", "Plan", "Next bill", "Credits (classes)", "Classes taken"].join(",")];
  for (const r of [...rows].sort((a, b) => a.name.localeCompare(b.name)))
    lines.push([r.name, r.email, r.phone, easternDay(r.joined), r.plan, r.nextBill ? easternDay(r.nextBill) : "", r.credits, r.classesTaken].map(csvCell).join(","));
  return `${lines.join("\r\n")}\r\n`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface HourGrid {
  /** The hours that have any class, as 24-hour numbers, earliest first. */
  hours: number[];
  /** One row per weekday that has any class, Monday first: its label and a count per hour of `hours`. */
  days: { label: string; counts: number[] }[];
  /** The busiest cell, for scaling the tint. */
  top: number;
  total: number;
}

/** "5 PM" */
export function hourLabel(hour: number): string {
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? "AM" : "PM"}`;
}

/** Classes by Eastern weekday and starting hour, leaving out the days and hours with none. */
export function hourGrid(times: Date[]): HourGrid {
  const cells = new Map<string, number>();
  for (const at of times) {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(at);
    const dow = WEEKDAYS.indexOf(parts.find((p) => p.type === "weekday")?.value ?? "");
    const hour = Number(parts.find((p) => p.type === "hour")?.value);
    if (dow < 0 || !Number.isInteger(hour)) continue;
    cells.set(`${dow}:${hour}`, (cells.get(`${dow}:${hour}`) ?? 0) + 1);
  }
  const hours = [...new Set([...cells.keys()].map((k) => Number(k.split(":")[1])))].sort((a, b) => a - b);
  // Monday first, Sunday last.
  const order = [1, 2, 3, 4, 5, 6, 0].filter((d) => hours.some((h) => cells.has(`${d}:${h}`)));
  const days = order.map((d) => ({ label: WEEKDAYS[d], counts: hours.map((h) => cells.get(`${d}:${h}`) ?? 0) }));
  return { hours, days, top: Math.max(0, ...cells.values()), total: times.length };
}

export interface ClassExportRow {
  at: Date;
  student: string;
  /** "Came", "Absent", "Called out", "Canceled", "Booked" or "Not marked". */
  outcome: string;
}

/** A year of classes as a file, oldest first. */
export function classesCsv(rows: ClassExportRow[], year: number): string {
  const lines = [["Date", "Time (ET)", "Student", "Outcome"].join(",")];
  for (const r of rowsOfYear(rows, year))
    lines.push([easternDay(r.at), r.at.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }), r.student, r.outcome].map(csvCell).join(","));
  return `${lines.join("\r\n")}\r\n`;
}

/** The accounts that paid the most in `year`, biggest first. */
export function topPayers(rows: PaidRow[], year: number, take = 5): { who: string; cents: number; count: number }[] {
  const by = new Map<string, { who: string; cents: number; count: number }>();
  for (const r of rowsOfYear(rows, year)) {
    const key = r.email || r.who;
    const seen = by.get(key) ?? { who: r.who, cents: 0, count: 0 };
    seen.cents += r.amountCents;
    seen.count += 1;
    by.set(key, seen);
  }
  return [...by.values()].sort((a, b) => b.cents - a.cents).slice(0, take);
}

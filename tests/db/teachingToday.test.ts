import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, authOptions: {} }));
import { getStillToMark, getTeachingDay, getWeekSchedule } from "@/lib/teachingToday";
import { etDayKey } from "@/lib/fingerPractice";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("td");
const ids: string[] = [];
let slotId = "";

afterAll(async () => {
  await prisma.studentNote.deleteMany({ where: { studentId: { in: ids } } });
  await prisma.classBooking.deleteMany({ where: { studentId: { in: ids } } });
  await prisma.paymentPlan.deleteMany({ where: { userId: { in: ids } } });
  await prisma.classSchedule.deleteMany({ where: { id: slotId } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

describe("getTeachingDay", () => {
  it("groups today's classes by start time and carries what the teacher needs", async () => {
    // A fixed instant mid-afternoon Eastern, so "today" is unambiguous whatever time the test runs.
    const now = new Date("2031-03-12T19:00:00Z");
    const a = await makeUser(tag, "Ann Today");
    const b = await makeUser(tag, "Ben Today", { discordId: "123", discordUsername: "ben#1", classCredits: 6 });
    const c = await makeUser(tag, "Cy Tomorrow");
    ids.push(a.id, b.id, c.id);
    const slot = await prisma.classSchedule.create({ data: { dayOfWeek: 3, startTime: "17:00", durationMin: 45, creditCost: 2, label: `${tag} slot` } });
    slotId = slot.id;
    await prisma.paymentPlan.create({
      data: { userId: b.id, cadence: "MIN_60_WEEKLY", term: "TERM_3", installmentAmountCents: 20000, creditsPerInstallment: 8, termMonths: 3, installmentsPaid: 1, nextDueDate: new Date("2031-03-01") },
    });
    await prisma.studentNote.create({ data: { studentId: b.id, body: "Working on the left hand." } });
    const mk = (studentId: string, at: string, day: number) =>
      prisma.classBooking.create({ data: { studentId, scheduleId: slot.id, occurrenceDate: new Date(Date.UTC(2031, 2, day)), scheduledAt: new Date(at), creditsSpent: 2 } });
    await mk(a.id, "2031-03-12T21:00:00Z", 12);
    await mk(b.id, "2031-03-12T21:00:00Z", 12);
    await mk(c.id, "2031-03-13T21:00:00Z", 13);

    const day = await getTeachingDay(now);
    expect(day.dayKey).toBe(etDayKey(now));
    expect(day.slots).toHaveLength(1);
    const names = day.slots[0].students.map((s) => s.name).sort();
    expect(names).toEqual(["Ann Today", "Ben Today"]);
    const ben = day.slots[0].students.find((s) => s.name === "Ben Today")!;
    expect(ben.discord.connected).toBe(true);
    expect(ben.planLabel).toBe("3 Months");
    expect(ben.billOverdue).toBe(true);
    expect(ben.note?.body).toContain("left hand");
    expect(ben.firstClass).toBe(true);
    // 3 credits, 1 of them held by today's class: the free number the booking rules use, and the booked one beside it.
    expect(ben.credits).toBe("2 free · 1 booked");
    const ann = day.slots[0].students.find((s) => s.name === "Ann Today")!;
    expect(ann.planLabel).toBeNull();
    expect(ann.discord.connected).toBe(false);
    // Ann has no paid plan, so there is no next scale to offer from her row.
    expect(ann.nextScale).toBeNull();

    // Any other day opens with ?day=: the next day holds Cy's class only.
    const next = await getTeachingDay(now, "2031-03-13");
    expect(next.dayKey).toBe("2031-03-13");
    expect(next.slots.flatMap((s) => s.students.map((x) => x.name))).toEqual(["Cy Tomorrow"]);
    expect((await getTeachingDay(now, "2031-03-14")).slots).toEqual([]);
  });

  it("keeps a first class flagged, and in its place, once it is marked present (T9)", async () => {
    const e = await makeUser(tag, "Eve First");
    const f = await makeUser(tag, "Fay First");
    ids.push(e.id, f.id);
    // Class at 2:00 PM Eastern; the teacher marks it at 3:00 PM.
    const at = new Date("2031-05-14T18:00:00Z");
    const now = new Date("2031-05-14T19:00:00Z");
    const mk = (studentId: string) =>
      prisma.classBooking.create({ data: { studentId, scheduleId: slotId, occurrenceDate: new Date(Date.UTC(2031, 4, 14)), scheduledAt: at, creditsSpent: 2 } });
    const eb = await mk(e.id);
    await mk(f.id);
    const before = (await getTeachingDay(now)).slots[0].students.map((s) => s.bookingId);
    await prisma.classBooking.update({ where: { id: eb.id }, data: { status: "COMPLETED", attendance: "PRESENT" } });
    const after = (await getTeachingDay(now)).slots[0].students;
    expect(after.map((s) => s.bookingId)).toEqual(before);
    expect(after.find((s) => s.bookingId === eb.id)!.firstClass).toBe(true);
  });

  it("lists the earlier classes still to mark, oldest first, and leaves marked and later ones out", async () => {
    const d = await makeUser(tag, "Dee Unmarked");
    ids.push(d.id);
    const slot = await prisma.classSchedule.findUniqueOrThrow({ where: { id: slotId } });
    const mk = (at: string, status: "SCHEDULED" | "COMPLETED" = "SCHEDULED") =>
      prisma.classBooking.create({ data: { studentId: d.id, scheduleId: slot.id, occurrenceDate: new Date(at.slice(0, 10)), scheduledAt: new Date(at), creditsSpent: 2, status } });
    const older = await mk("2031-04-01T21:00:00Z");
    const newer = await mk("2031-04-02T21:00:00Z");
    await mk("2031-03-31T22:00:00Z", "COMPLETED");
    const sameDay = await mk("2031-04-03T15:00:00Z");
    const { rows } = await getStillToMark("2031-04-03", 1000);
    const mine = rows.filter((r) => r.studentId === d.id).map((r) => r.bookingId);
    expect(mine).toEqual([older.id, newer.id]);
    expect(mine).not.toContain(sameDay.id);
  });
});

describe("the Overview week strip on the fall-back night (B11)", () => {
  it("lists seven different Eastern days in order", async () => {
    // 12:30 AM EDT on Sunday November 1, 2026: 24 hours later is still November 1 (11:30 PM EST).
    const days = await getWeekSchedule(new Date("2026-11-01T04:30:00Z"));
    expect(days.map((d) => d.dayKey)).toEqual(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"]);
    expect(days.map((d) => d.weekday)).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
    expect(days[0].day).toBe(1);
  });
});

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, authOptions: {} }));
import { ClassBookingError, computeScheduledAt, chunksForSchedule, rescheduleClassBooking, parseCustomTime, ONE_OFF_LABEL, classesOverlap } from "@/lib/classSchedule";
import { getAllClassSchedules } from "@/lib/classScheduleManage";
import { markAttendance } from "@/lib/classScheduleAdmin";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("am");
type Sched = { id: string; startTime: string; durationMin: number };
let stu: { id: string }, other: { id: string }, from: Sched, to: Sched;
const day = 86_400_000;
const dateAt = (daysAhead: number) => {
  const t = new Date(Date.now() + daysAhead * day);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
};

beforeAll(async () => {
  stu = await makeUser(tag, "Mover", { classCredits: 20 });
  other = await makeUser(tag, "Other", { classCredits: 20 });
  from = await prisma.classSchedule.create({ data: { dayOfWeek: 1, startTime: "10:00", durationMin: 45, creditCost: 2, label: `${tag} from` } });
  to = await prisma.classSchedule.create({ data: { dayOfWeek: 3, startTime: "10:00", durationMin: 45, creditCost: 2, label: `${tag} to` } });
});
afterAll(async () => {
  await prisma.classBooking.deleteMany({ where: { studentId: { in: [stu.id, other.id] } } });
  await prisma.notification.deleteMany({ where: { userId: { in: [stu.id, other.id] } } });
  await prisma.paymentPlan.deleteMany({ where: { userId: { in: [stu.id, other.id] } } });
  await prisma.classSchedule.deleteMany({ where: { id: { in: [from.id, to.id] } } });
  await prisma.user.deleteMany({ where: { id: { in: [stu.id, other.id] } } });
});

async function bookingInside(hours: number, planId?: string) {
  // A class starting `hours` from now: inside the cancellation cutoff for a small number.
  const at = new Date(Date.now() + hours * 3_600_000);
  return prisma.classBooking.create({
    data: {
      studentId: stu.id,
      scheduleId: from.id,
      occurrenceDate: new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate())),
      scheduledAt: at,
      creditsSpent: 2,
      reservedByPlanId: planId,
    },
  });
}
const target = (daysAhead: number) => {
  const date = dateAt(daysAhead);
  return { date, ms: date.getTime(), at: computeScheduledAt(to, date, chunksForSchedule(to)[0]) };
};

describe("an admin moves a class in one step", () => {
  it("moves a class that is inside the cutoff, which the student cannot move themselves", async () => {
    const b = await bookingInside(2);
    const t = target(5);
    await expect(rescheduleClassBooking(stu.id, b.id, to.id, t.ms, 0)).rejects.toThrow(/Too close to class time/);
    const moved = await rescheduleClassBooking(stu.id, b.id, to.id, t.ms, 0, undefined, { byAdmin: true });
    expect(moved.scheduledAt.getTime()).toBe(t.at.getTime());
    expect((await prisma.classBooking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("CANCELED");
    expect(await prisma.classBooking.count({ where: { studentId: stu.id, status: "SCHEDULED", scheduleId: to.id } })).toBe(1);
    expect(await prisma.notification.findFirst({ where: { userId: stu.id, title: "Your class was moved" } })).toBeTruthy();
  });

  it("keeps a subscriber's plan link and marks the old week skipped so the weekly job leaves it alone", async () => {
    const plan = await prisma.paymentPlan.create({
      data: { userId: stu.id, cadence: "MIN_60_WEEKLY", term: "MONTHLY", installmentAmountCents: 24000, creditsPerInstallment: 8, termMonths: 1, installmentsPaid: 1, nextDueDate: new Date(Date.now() + 20 * day), status: "ACTIVE" },
    });
    const b = await bookingInside(48, plan.id);
    const t = target(9);
    const moved = await rescheduleClassBooking(stu.id, b.id, to.id, t.ms, 0, undefined, { byAdmin: true });
    expect(moved.reservedByPlanId).toBe(plan.id);
    expect((await prisma.classBooking.findUniqueOrThrow({ where: { id: b.id } })).canceledReason).toBeTruthy();
  });

  it("changes nothing when the new time is already taken by someone else", async () => {
    const b = await bookingInside(72);
    const t = target(12);
    await prisma.classBooking.create({ data: { studentId: other.id, scheduleId: to.id, occurrenceDate: t.date, scheduledAt: t.at, creditsSpent: 2 } });
    await expect(rescheduleClassBooking(stu.id, b.id, to.id, t.ms, 0, undefined, { byAdmin: true })).rejects.toBeInstanceOf(ClassBookingError);
    expect((await prisma.classBooking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("SCHEDULED");
  });

  it("refuses a class that has already started", async () => {
    const past = await prisma.classBooking.create({
      data: { studentId: stu.id, scheduleId: from.id, occurrenceDate: dateAt(-3), scheduledAt: new Date(Date.now() - 3 * day), creditsSpent: 2 },
    });
    await expect(rescheduleClassBooking(stu.id, past.id, to.id, target(15).ms, 0, undefined, { byAdmin: true })).rejects.toThrow(/already started/);
  });

  describe("to any date and time of the admin's choosing", () => {
    const ymd = (daysAhead: number) => dateAt(daysAhead).toISOString().slice(0, 10);

    it("moves a class far into the future on a time no weekly slot offers, and hides the one-off row from the weekly list", async () => {
      const b = await bookingInside(24 * 40);
      const moved = await rescheduleClassBooking(stu.id, b.id, "", 0, 0, undefined, { byAdmin: true, customTime: { date: ymd(200), time: "17:20" } });
      expect(moved.scheduledAt.getTime()).toBe(parseCustomTime(ymd(200), "17:20")!.scheduledAt.getTime());
      expect((await prisma.classBooking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("CANCELED");
      const schedule = await prisma.classSchedule.findUniqueOrThrow({ where: { id: moved.scheduleId } });
      expect(schedule.label).toBe(ONE_OFF_LABEL);
      expect(schedule.active).toBe(false);
      expect((await getAllClassSchedules()).some((x) => x.id === schedule.id)).toBe(false);
    });

    it("refuses a time that overlaps another class, allows one that only touches it", async () => {
      const at = parseCustomTime(ymd(210), "10:00")!;
      await prisma.classBooking.create({ data: { studentId: other.id, scheduleId: to.id, occurrenceDate: at.occurrenceDate, scheduledAt: at.scheduledAt, creditsSpent: 2 } });
      const b = await bookingInside(24 * 41);
      await expect(
        rescheduleClassBooking(stu.id, b.id, "", 0, 0, undefined, { byAdmin: true, customTime: { date: ymd(210), time: "10:30" } }),
      ).rejects.toThrow(/overlaps a class/);
      expect((await prisma.classBooking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("SCHEDULED");
      const moved = await rescheduleClassBooking(stu.id, b.id, "", 0, 0, undefined, { byAdmin: true, customTime: { date: ymd(210), time: "10:45" } });
      expect(classesOverlap(moved.scheduledAt, at.scheduledAt)).toBe(false);
    });

    it("rejects a made-up date or a time in the past", async () => {
      const b = await bookingInside(24 * 42);
      await expect(rescheduleClassBooking(stu.id, b.id, "", 0, 0, undefined, { byAdmin: true, customTime: { date: "2026-02-31", time: "10:00" } })).rejects.toThrow(/real date/);
      await expect(rescheduleClassBooking(stu.id, b.id, "", 0, 0, undefined, { byAdmin: true, customTime: { date: ymd(-2), time: "10:00" } })).rejects.toThrow(/already started/);
    });
  });

  describe("Reschedule (anyTime): a class not yet marked, past ones too, to any time, past ones too", () => {
    const ymd = (daysAhead: number) => dateAt(daysAhead).toISOString().slice(0, 10);
    const pastClass = (daysAgo: number) =>
      prisma.classBooking.create({
        data: { studentId: stu.id, scheduleId: from.id, occurrenceDate: dateAt(-daysAgo), scheduledAt: new Date(Date.now() - daysAgo * day), creditsSpent: 2 },
      });
    const credits = async () => (await prisma.user.findUniqueOrThrow({ where: { id: stu.id }, select: { classCredits: true } })).classCredits;

    it("puts a class booked on the wrong past day on the right one, quietly, and it is charged once when marked there", async () => {
      const wrong = await pastClass(20);
      const before = await credits();
      const notesBefore = await prisma.notification.count({ where: { userId: stu.id } });
      const fixed = await rescheduleClassBooking(stu.id, wrong.id, "", 0, 0, undefined, { byAdmin: true, anyTime: true, customTime: { date: ymd(-18), time: "16:00" } });
      expect(fixed.scheduledAt.getTime()).toBe(parseCustomTime(ymd(-18), "16:00")!.scheduledAt.getTime());
      expect(fixed.status).toBe("SCHEDULED");
      expect((await prisma.classBooking.findUniqueOrThrow({ where: { id: wrong.id } })).status).toBe("CANCELED");
      expect(await credits()).toBe(before);
      expect(await prisma.notification.count({ where: { userId: stu.id } })).toBe(notesBefore);
      await markAttendance(fixed.id, "PRESENT");
      expect(await credits()).toBe(before - 2);
    });

    it("refuses a marked class until the mark is undone", async () => {
      const marked = await pastClass(25);
      await markAttendance(marked.id, "NO_SHOW");
      await expect(
        rescheduleClassBooking(stu.id, marked.id, "", 0, 0, undefined, { byAdmin: true, anyTime: true, customTime: { date: ymd(-24), time: "16:00" } }),
      ).rejects.toThrow(/Undo Present or No-show first/);
    });

    it("moves a missed class into the future as a make-up, and tells the student", async () => {
      const missed = await pastClass(2);
      const moved = await rescheduleClassBooking(stu.id, missed.id, to.id, target(30).ms, 0, undefined, { byAdmin: true, anyTime: true });
      expect(moved.scheduledAt.getTime()).toBe(target(30).at.getTime());
      expect(await prisma.notification.findFirst({ where: { userId: stu.id, title: "Your class was moved", createdAt: { gte: new Date(Date.now() - 60_000) } } })).toBeTruthy();
    });

    it("is the studio's alone: a plain admin move still refuses the past", async () => {
      const past = await pastClass(4);
      await expect(rescheduleClassBooking(stu.id, past.id, "", 0, 0, undefined, { byAdmin: true, customTime: { date: ymd(-3), time: "16:00" } })).rejects.toThrow(/already started/);
    });
  });
});

describe("the studio's Reschedule never needs a second credit (T1)", () => {
  it("moves a class with the student's credits all spoken for, and asks before a second class that day", async () => {
    const tight = await makeUser(tag, "Tight Credits", { classCredits: 2 });
    try {
      // Two booked classes on 2 stored credits (one class's worth): nothing is free, but the moving class carries its own credit.
      const at = computeScheduledAt(from, dateAt(15), chunksForSchedule(from)[0]);
      const moving = await prisma.classBooking.create({ data: { studentId: tight.id, scheduleId: from.id, occurrenceDate: dateAt(15), scheduledAt: at, creditsSpent: 2 } });
      const other = target(16);
      const blocker = await prisma.classBooking.create({ data: { studentId: tight.id, scheduleId: from.id, occurrenceDate: other.date, scheduledAt: new Date(other.at.getTime() - 3 * 3_600_000), creditsSpent: 2 } });
      const dest = target(17);
      await rescheduleClassBooking(tight.id, moving.id, to.id, dest.ms, 0, undefined, { byAdmin: true });
      const now = await prisma.classBooking.findFirstOrThrow({ where: { studentId: tight.id, scheduleId: to.id, status: "SCHEDULED" } });
      expect(now.occurrenceDate.getTime()).toBe(dest.ms);

      // Onto a day that already has their other class: worded for the studio, and a yes lets it through.
      await expect(rescheduleClassBooking(tight.id, now.id, to.id, other.ms, 0, undefined, { byAdmin: true })).rejects.toThrow(/They already have a class that day/);
      await rescheduleClassBooking(tight.id, now.id, to.id, other.ms, 0, undefined, { byAdmin: true, allowSecondClassThatDay: true });
      expect(await prisma.classBooking.count({ where: { studentId: tight.id, occurrenceDate: other.date, status: "SCHEDULED" } })).toBe(2);
      void blocker;
    } finally {
      await prisma.classBooking.deleteMany({ where: { studentId: tight.id } });
      await prisma.notification.deleteMany({ where: { userId: tight.id } });
      await prisma.user.delete({ where: { id: tight.id } });
    }
  });
});

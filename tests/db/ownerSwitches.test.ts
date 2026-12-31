import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, authOptions: {} }));
import { OWNER_EMAIL } from "@/lib/adminNotifications";
import { sendAutoMessages } from "@/lib/autoMessages";
import { bookClass, nextOccurrenceDates } from "@/lib/classSchedule";
import { easternDay } from "@/lib/incomeYear";
import { reportMonth } from "@/lib/progressReport";
import { getProgressReport } from "@/lib/progressReportData";
import { resetSetting, saveSetting } from "@/lib/siteSettings";
import { day, makeUser, newTag, prisma } from "./helpers";

const tag = newTag("os");
const scheduleIds: string[] = [];
let madeOwner = false;
const KEYS = ["parents.seeTeacherNotes", "messages.autoWelcome", "messages.autoMissYou", "booking.maxClassesPerDay"] as const;

afterAll(async () => {
  for (const key of KEYS) await resetSetting(key);
  const users = await prisma.user.findMany({ where: { email: { startsWith: tag } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.appSetting.deleteMany({ where: { OR: [{ key: { startsWith: "auto-welcome:" } }, { key: { startsWith: "auto-miss-you:" } }] } });
  await prisma.mailMessage.deleteMany({ where: { userId: { in: ids } } });
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.zellePayment.deleteMany({ where: { userId: { in: ids } } });
  await prisma.classBooking.deleteMany({ where: { studentId: { in: ids } } });
  await prisma.classSchedule.deleteMany({ where: { id: { in: scheduleIds } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  if (madeOwner) await prisma.user.deleteMany({ where: { email: OWNER_EMAIL } });
});

async function schedule(dayOfWeek = 1) {
  const s = await prisma.classSchedule.create({ data: { dayOfWeek, startTime: "10:00", durationMin: 45, creditCost: 2, label: `${tag} sw${scheduleIds.length}` } });
  scheduleIds.push(s.id);
  return s;
}

describe("parents read your notes", () => {
  it("is off by default, and on it adds only the notes that are not hidden", async () => {
    const teacher = await makeUser(tag, "Teacher", { role: "ADMIN" });
    const kid = await makeUser(tag, "Kid");
    const now = new Date();
    const month = reportMonth(undefined, easternDay(now));
    const at = new Date(`${month.key}-02T17:00:00Z`);
    await prisma.studentNote.create({ data: { studentId: kid.id, authorId: teacher.id, body: "Shown", hiddenFromStudent: false, createdAt: at } });
    await prisma.studentNote.create({ data: { studentId: kid.id, authorId: teacher.id, body: "Private", hiddenFromStudent: true, createdAt: at } });

    expect((await getProgressReport(kid.id, month, "parent"))!.notes).toBeNull();
    await saveSetting("parents.seeTeacherNotes", true);
    expect((await getProgressReport(kid.id, month, "parent"))!.notes!.map((n) => n.body)).toEqual(["Shown"]);
    await resetSetting("parents.seeTeacherNotes");
  });
});

describe("most classes in a day", () => {
  it("refuses a student's booking on a full day, and nothing when the limit is 0", async () => {
    const s = await schedule(2);
    const other = await schedule(2);
    const a = await makeUser(tag, "Day A", { classCredits: 20 });
    const b = await makeUser(tag, "Day B", { classCredits: 20 });
    const date = nextOccurrenceDates(2, 8)[3].getTime();
    await bookClass(a.id, s.id, date, 0, 2);

    await saveSetting("booking.maxClassesPerDay", 1);
    await expect(bookClass(b.id, other.id, date, 0, 2)).rejects.toThrow("That day is full.");
    // The studio is never refused by it.
    await expect(bookClass(b.id, other.id, date, 0, 2, { isAdminAssisted: true })).resolves.toBeTruthy();
    await prisma.classBooking.deleteMany({ where: { studentId: b.id } });

    await saveSetting("booking.maxClassesPerDay", 0);
    await expect(bookClass(b.id, other.id, date, 0, 2)).resolves.toBeTruthy();
    await resetSetting("booking.maxClassesPerDay");
  });
});

describe("messages sent for the owner", () => {
  it("sends nothing while off, then one welcome and one we-miss-you per person", async () => {
    if (!(await prisma.user.findFirst({ where: { email: OWNER_EMAIL } }))) {
      const base = await makeUser(tag, "Owner Standin", { role: "ADMIN" });
      await prisma.user.update({ where: { id: base.id }, data: { email: OWNER_EMAIL } });
      madeOwner = true;
    }
    const fresh = await makeUser(tag, "New Student");
    await prisma.zellePayment.create({
      data: { userId: fresh.id, purpose: "PAYMENT_PLAN_INSTALLMENT", installmentNumber: 1, amountCents: 19999, zelleHandle: "pay@example.com", status: "VERIFIED", reviewedAt: new Date(Date.now() - day) },
    });
    const old = await makeUser(tag, "Old Student");
    await prisma.zellePayment.create({
      data: { userId: old.id, purpose: "PAYMENT_PLAN_INSTALLMENT", installmentNumber: 1, amountCents: 19999, zelleHandle: "pay@example.com", status: "VERIFIED", reviewedAt: new Date(Date.now() - 30 * day) },
    });
    const quiet = await makeUser(tag, "Quiet Student");
    const s = await schedule(3);
    const at = new Date(Date.now() - 90 * day);
    await prisma.classBooking.create({ data: { studentId: quiet.id, scheduleId: s.id, occurrenceDate: new Date(at.toISOString().slice(0, 10)), scheduledAt: at, creditsSpent: 2, status: "COMPLETED", attendance: "PRESENT" } });
    const mail = (userId: string) => prisma.mailMessage.findMany({ where: { userId }, select: { title: true } });

    expect(await sendAutoMessages()).toEqual({ welcomed: 0, missed: 0 });
    expect(await mail(fresh.id)).toHaveLength(0);

    await saveSetting("messages.autoWelcome", true);
    await saveSetting("messages.autoMissYou", true);
    const first = await sendAutoMessages();
    expect(first.welcomed).toBeGreaterThanOrEqual(1);
    expect(first.missed).toBeGreaterThanOrEqual(1);
    expect((await mail(fresh.id)).map((m) => m.title)).toEqual(["Welcome to Bass Note Piano"]);
    expect(await mail(old.id)).toHaveLength(0);
    expect((await mail(quiet.id)).map((m) => m.title)).toEqual(["We miss you in class"]);

    // A second run writes to nobody again.
    await sendAutoMessages();
    expect(await mail(fresh.id)).toHaveLength(1);
    expect(await mail(quiet.id)).toHaveLength(1);
  });
});

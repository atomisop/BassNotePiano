import { afterAll, describe, expect, it } from "vitest";
import { getFollowUpPeople } from "@/lib/adminFollowUps";
import { easternDay } from "@/lib/incomeYear";
import { reportMonth } from "@/lib/progressReport";
import { getProgressReport, reportViewer } from "@/lib/progressReportData";
import { RepertoireError, addRepertoireItem, listRepertoire, removeRepertoireItem } from "@/lib/repertoire";
import { day, makeUser, newTag, prisma } from "./helpers";

const tag = newTag("pr");
const scheduleIds: string[] = [];

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { startsWith: tag } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.classBooking.deleteMany({ where: { studentId: { in: ids } } });
  await prisma.classSchedule.deleteMany({ where: { id: { in: scheduleIds } } });
  await prisma.parentLink.deleteMany({ where: { OR: [{ parentId: { in: ids } }, { childId: { in: ids } }] } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

async function schedule() {
  const s = await prisma.classSchedule.create({ data: { dayOfWeek: 1, startTime: "10:00", durationMin: 45, creditCost: 2, label: `${tag} report` } });
  scheduleIds.push(s.id);
  return s;
}

describe("songs a student has learned", () => {
  it("adds a clean title once, lists newest first, and removes one", async () => {
    const teacher = await makeUser(tag, "Teacher", { role: "ADMIN" });
    const student = await makeUser(tag, "Song Student");
    const first = await addRepertoireItem(teacher.id, student.id, "  Für   Elise ");
    expect(first.title).toBe("Für Elise");
    await expect(addRepertoireItem(teacher.id, student.id, "für elise")).rejects.toBeInstanceOf(RepertoireError);
    await expect(addRepertoireItem(teacher.id, student.id, "   ")).rejects.toBeInstanceOf(RepertoireError);
    await expect(addRepertoireItem(teacher.id, teacher.id, "Not for staff")).rejects.toBeInstanceOf(RepertoireError);
    await addRepertoireItem(teacher.id, student.id, "Ode to Joy");
    expect((await listRepertoire(student.id)).map((s) => s.title).sort()).toEqual(["Für Elise", "Ode to Joy"]);
    await removeRepertoireItem(first.id);
    expect((await listRepertoire(student.id)).map((s) => s.title)).toEqual(["Ode to Joy"]);
    // A student's songs go with the account.
    await prisma.user.delete({ where: { id: student.id } });
    expect(await prisma.repertoireItem.count({ where: { studentId: student.id } })).toBe(0);
  });
});

describe("the progress report", () => {
  it("is for the student, the studio and a linked parent only, and a parent's copy has no teacher notes", async () => {
    const teacher = await makeUser(tag, "Teacher Two", { role: "ADMIN" });
    const student = await makeUser(tag, "Report Student");
    const parent = await makeUser(tag, "Report Parent");
    const stranger = await makeUser(tag, "Report Stranger");
    await prisma.parentLink.create({ data: { parentId: parent.id, childId: student.id, status: "ACCEPTED" } });

    expect(await reportViewer({ id: student.id, role: "STUDENT" }, student.id)).toBe("self");
    expect(await reportViewer({ id: teacher.id, role: "ADMIN" }, student.id)).toBe("studio");
    expect(await reportViewer({ id: parent.id, role: "STUDENT" }, student.id)).toBe("parent");
    expect(await reportViewer({ id: stranger.id, role: "STUDENT" }, student.id)).toBeNull();
    // A parent link the other way round opens nothing.
    expect(await reportViewer({ id: student.id, role: "STUDENT" }, parent.id)).toBeNull();

    const s = await schedule();
    const now = new Date();
    const month = reportMonth(undefined, easternDay(now));
    // Noon UTC on the 2nd of this Eastern month is always inside it.
    const at = new Date(`${month.key}-02T17:00:00Z`);
    const book = (extra: object, hour: number) =>
      prisma.classBooking.create({ data: { studentId: student.id, scheduleId: s.id, occurrenceDate: new Date(`${month.key}-0${2 + hour}`), scheduledAt: new Date(at.getTime() + hour * 3_600_000), creditsSpent: 2, ...extra } });
    await book({ status: "COMPLETED", attendance: "PRESENT" }, 0);
    await book({ status: "COMPLETED", attendance: "NO_SHOW" }, 1);
    await book({ status: "CANCELED", canceledReason: "Called out" }, 2);
    await book({ status: "CANCELED", canceledReason: "Plan paused" }, 3);
    await prisma.fingerPracticeDay.create({ data: { userId: student.id, day: `${month.key}-01`, seconds: 600, completedAt: at } });
    await prisma.fingerPracticeDay.create({ data: { userId: student.id, day: `${month.key}-02`, seconds: 120 } });
    await prisma.studentNote.create({ data: { studentId: student.id, authorId: teacher.id, body: "Shown to the student", hiddenFromStudent: false, createdAt: at } });
    await prisma.studentNote.create({ data: { studentId: student.id, authorId: teacher.id, body: "Private", hiddenFromStudent: true, createdAt: at } });
    const song = await addRepertoireItem(teacher.id, student.id, "Ode to Joy");
    await prisma.repertoireItem.update({ where: { id: song.id }, data: { learnedOn: at } });

    const own = (await getProgressReport(student.id, month, "self", new Date(at.getTime() + 10 * day)))!;
    expect(own.classes.map((c) => c.outcome)).toEqual(["Came", "Absent", "Called out"]);
    expect(own.practice).toEqual({ days: 1, minutes: 12 });
    expect(own.songs.map((x) => x.title)).toEqual(["Ode to Joy"]);
    expect(own.songsTotal).toBe(1);
    expect(own.notes!.map((n) => n.body)).toEqual(["Shown to the student"]);
    expect(own.summary.startsWith("Came to 1 of 3 classes.")).toBe(true);

    const forParent = (await getProgressReport(student.id, month, "parent"))!;
    expect(forParent.notes).toBeNull();
    expect(forParent.classes).toHaveLength(3);

    // Another month holds none of it, and staff have no report.
    const earlier = (await getProgressReport(student.id, reportMonth("2021-01", easternDay(now)), "studio"))!;
    expect(earlier.classes).toHaveLength(0);
    expect(earlier.songs).toHaveLength(0);
    expect(earlier.songsTotal).toBe(1);
    expect(await getProgressReport(teacher.id, month, "studio")).toBeNull();
  });
});

describe("went quiet", () => {
  it("lists someone whose last class was 45 to 180 days ago with no plan and nothing booked", async () => {
    const s = await schedule();
    const klass = (studentId: string, daysFromNow: number, extra: object = { status: "COMPLETED", attendance: "PRESENT" }) => {
      const at = new Date(Date.now() + daysFromNow * day);
      return prisma.classBooking.create({ data: { studentId, scheduleId: s.id, occurrenceDate: new Date(at.toISOString().slice(0, 10)), scheduledAt: at, creditsSpent: 2, ...extra } });
    };
    const quiet = await makeUser(tag, "Quiet One");
    await klass(quiet.id, -90);
    const recent = await makeUser(tag, "Recent One");
    await klass(recent.id, -90);
    await klass(recent.id, -10);
    const gone = await makeUser(tag, "Gone One");
    await klass(gone.id, -300);
    const back = await makeUser(tag, "Coming Back");
    await klass(back.id, -90);
    await klass(back.id, 5, { status: "SCHEDULED" });
    const onPlan = await makeUser(tag, "On Plan");
    await klass(onPlan.id, -90);
    await prisma.paymentPlan.create({
      data: { userId: onPlan.id, cadence: "MIN_60_WEEKLY", term: "MONTHLY", installmentAmountCents: 24000, creditsPerInstallment: 8, termMonths: 1, installmentsPaid: 1, nextDueDate: new Date(Date.now() + 9 * day), status: "ACTIVE" },
    });

    const list = await getFollowUpPeople("quiet");
    expect(list.find((p) => p.id === quiet.id)?.note).toMatch(/^Last class /);
    for (const other of [recent, gone, back, onPlan]) expect(list.some((p) => p.id === other.id)).toBe(false);
    await prisma.paymentPlan.deleteMany({ where: { userId: onPlan.id } });
  });
});

describe("missing classes", () => {
  it("lists a paying student with two no-shows in 30 days, not one with a single miss or no plan", async () => {
    const s = await schedule();
    let n = 0;
    const miss = (studentId: string, daysAgo: number) => {
      const at = new Date(Date.now() - daysAgo * day - ++n * 60_000);
      return prisma.classBooking.create({ data: { studentId, scheduleId: s.id, occurrenceDate: new Date(Date.UTC(2020, 0, n)), scheduledAt: at, creditsSpent: 2, status: "COMPLETED", attendance: "NO_SHOW" } });
    };
    const plan = (userId: string) =>
      prisma.paymentPlan.create({
        data: { userId, cadence: "MIN_60_WEEKLY", term: "MONTHLY", installmentAmountCents: 24000, creditsPerInstallment: 8, termMonths: 1, installmentsPaid: 1, nextDueDate: new Date(Date.now() + 9 * day), status: "ACTIVE" },
      });
    const twice = await makeUser(tag, "Missed Twice");
    await plan(twice.id);
    await miss(twice.id, 3);
    await miss(twice.id, 10);
    const once = await makeUser(tag, "Missed Once");
    await plan(once.id);
    await miss(once.id, 3);
    await miss(once.id, 50);
    const noPlan = await makeUser(tag, "Missed No Plan");
    await miss(noPlan.id, 3);
    await miss(noPlan.id, 10);

    const list = await getFollowUpPeople("missing");
    expect(list.find((p) => p.id === twice.id)?.note).toBe("2 no-shows in 30 days");
    expect(list.some((p) => p.id === once.id)).toBe(false);
    expect(list.some((p) => p.id === noPlan.id)).toBe(false);
    await prisma.paymentPlan.deleteMany({ where: { userId: { in: [twice.id, once.id] } } });
  });
});

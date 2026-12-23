import { afterAll, describe, expect, it, vi } from "vitest";
const session = vi.hoisted(() => ({ user: null as null | { id: string; role: string; email: string } }));
vi.mock("@/lib/auth", () => ({ getServerSession: async () => session, getServerAuthSession: async () => (session.user ? session : null), authOptions: {} }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
import { runningLateAction } from "@/app/(dashboard)/lessons/actions";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("late");
const users: string[] = [];
let scheduleId = "";

afterAll(async () => {
  await prisma.notification.deleteMany({ where: { OR: [{ userId: { in: users } }, { title: { contains: tag } }] } });
  await prisma.classBooking.deleteMany({ where: { studentId: { in: users } } });
  await prisma.rateLimitEvent.deleteMany({ where: { key: { in: users.map((u) => `running-late:${u}`) } } }).catch(() => undefined);
  if (scheduleId) await prisma.classSchedule.deleteMany({ where: { id: scheduleId } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
});

describe("I'm running late", () => {
  it("tells the studio about the student's own class near its start, and refuses other classes and a fourth try", async () => {
    const student = await makeUser(`${tag}s`, `Lena ${tag}`, { emailVerified: new Date() });
    const other = await makeUser(`${tag}o`, "Omar Other", { emailVerified: new Date() });
    const admin = await makeUser(`${tag}a`, "Ada Admin", { emailVerified: new Date(), role: "ADMIN" });
    users.push(student.id, other.id, admin.id);
    const schedule = await prisma.classSchedule.create({ data: { dayOfWeek: 1, startTime: "09:00", durationMin: 45, creditCost: 2, label: `${tag}` } });
    scheduleId = schedule.id;
    const at = (ms: number) => ({ occurrenceDate: new Date(Math.floor((Date.now() + ms) / 86_400_000) * 86_400_000), scheduledAt: new Date(Date.now() + ms) });
    const soon = await prisma.classBooking.create({ data: { studentId: student.id, scheduleId, ...at(30 * 60_000), creditsSpent: 2, status: "SCHEDULED" } });
    const later = await prisma.classBooking.create({ data: { studentId: student.id, scheduleId, ...at(3 * 86_400_000), creditsSpent: 2, status: "SCHEDULED" } });

    session.user = { id: other.id, role: "STUDENT", email: other.email };
    expect(await runningLateAction(soon.id, 10)).toMatchObject({ ok: false });

    session.user = { id: student.id, role: "STUDENT", email: student.email };
    expect(await runningLateAction(later.id, 10)).toMatchObject({ ok: false });
    expect(await runningLateAction(soon.id, 10)).toEqual({ ok: true });
    const alerts = await prisma.notification.count({ where: { title: { contains: `Lena ${tag} is running about 10 minutes late` } } });
    expect(alerts).toBeGreaterThan(0);
    await runningLateAction(soon.id, 5);
    await runningLateAction(soon.id, 5);
    expect(await runningLateAction(soon.id, 5)).toMatchObject({ ok: false });
  });
});

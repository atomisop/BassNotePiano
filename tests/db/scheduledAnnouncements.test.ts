import { afterAll, describe, expect, it } from "vitest";
import { createAnnouncement, getActiveAnnouncementForUser, publishDueAnnouncements } from "@/lib/announcements";
import { easternDay, shiftDay } from "@/lib/teachingDayRules";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("ann");
const users: string[] = [];

afterAll(async () => {
  await prisma.notification.deleteMany({ where: { title: { contains: tag } } });
  await prisma.announcement.deleteMany({ where: { title: { contains: tag } } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
});

describe("a scheduled announcement", () => {
  it("is seen by nobody until its day, then goes out once", async () => {
    const admin = await makeUser(`${tag}a`, "Ann Admin", { emailVerified: new Date(), role: "ADMIN" });
    const student = await makeUser(`${tag}s`, "Sol Student", { emailVerified: new Date() });
    users.push(admin.id, student.id);
    const tomorrow = shiftDay(easternDay(new Date()), 1);
    const a = await createAnnouncement(admin.id, `Closed ${tag}`, "No classes that day.", false, null, tomorrow);
    expect(a.startsAt).toBeTruthy();
    expect(a.publishedAt).toBeNull();
    expect(await prisma.notification.count({ where: { title: `Closed ${tag}` } })).toBe(0);
    expect((await getActiveAnnouncementForUser(student.id))?.id).not.toBe(a.id);

    expect(await publishDueAnnouncements(new Date())).toBe(0);
    const later = new Date(a.startsAt!.getTime() + 60_000);
    expect(await publishDueAnnouncements(later)).toBeGreaterThanOrEqual(1);
    expect(await publishDueAnnouncements(later)).toBe(0);
    expect(await prisma.notification.count({ where: { title: `Closed ${tag}`, userId: student.id } })).toBe(1);
    expect((await getActiveAnnouncementForUser(student.id))?.id).toBe(a.id);
  });
});

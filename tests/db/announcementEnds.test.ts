import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerAuthSession: async () => null, authOptions: {} }));
import { getActiveAnnouncementForUser, updateAnnouncement } from "@/lib/announcements";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("ann");
const day = 86_400_000;
let viewer: { id: string }, owner: { id: string };
let running: { id: string }, ended: { id: string };

beforeAll(async () => {
  viewer = await makeUser(tag, "Annie Viewer");
  owner = await makeUser(`${tag}o`, "Owner Person", { role: "ADMIN" });
  // Dated ahead of every other row, so these two are the newest whatever else the database holds.
  running = await prisma.announcement.create({ data: { title: `${tag} running`, body: "x", createdBy: owner.id, createdAt: new Date(Date.now() + 365 * day), endsAt: new Date(Date.now() + 400 * day) } });
  ended = await prisma.announcement.create({ data: { title: `${tag} ended`, body: "x", createdBy: owner.id, createdAt: new Date(Date.now() + 366 * day), endsAt: new Date(Date.now() - day) } });
});
afterAll(async () => {
  await prisma.announcement.deleteMany({ where: { id: { in: [running.id, ended.id] } } });
  await prisma.user.deleteMany({ where: { id: { in: [viewer.id, owner.id] } } });
});

describe("announcement end dates (U-nav2)", () => {
  it("an announcement past its last day no longer shows, even when it is the newest", async () => {
    expect((await getActiveAnnouncementForUser(viewer.id))?.id).toBe(running.id);
  });
  it("editing the words leaves the end date alone, and an empty last day removes it", async () => {
    await updateAnnouncement(ended.id, `${tag} ended`, "new words");
    expect((await prisma.announcement.findUniqueOrThrow({ where: { id: ended.id } })).endsAt).not.toBeNull();
    await updateAnnouncement(ended.id, `${tag} ended`, "new words", "");
    expect((await prisma.announcement.findUniqueOrThrow({ where: { id: ended.id } })).endsAt).toBeNull();
    expect((await getActiveAnnouncementForUser(viewer.id))?.id).toBe(ended.id);
  });
  it("refuses a last day in the past", async () => {
    await expect(updateAnnouncement(ended.id, `${tag} ended`, "x", "2020-01-01")).rejects.toThrow("past");
  });
});

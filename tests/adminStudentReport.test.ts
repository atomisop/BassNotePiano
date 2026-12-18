import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPeoplePage } from "@/lib/adminData";

const db = vi.hoisted(() => ({
  user: { count: vi.fn(), findMany: vi.fn() },
  classBooking: { groupBy: vi.fn() },
  fingerPracticeDay: { groupBy: vi.fn() },
  assistantEscalation: { groupBy: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

describe("System student report", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.user.count.mockResolvedValue(23);
    db.user.findMany.mockResolvedValue([]);
    db.classBooking.groupBy.mockResolvedValue([]);
    db.fingerPracticeDay.groupBy.mockResolvedValue([]);
    db.assistantEscalation.groupBy.mockResolvedValue([]);
  });

  it("uses the same filtered roster for the result count and the visible page", async () => {
    const report = await getPeoplePage("  Lee  ", "2");
    const where = {
      role: { not: "ADMIN" }, bannedAt: null,
      OR: [{ name: { contains: "Lee", mode: "insensitive" } }, { email: { contains: "Lee", mode: "insensitive" } }],
    };
    expect(db.user.count).toHaveBeenCalledWith({ where });
    expect(db.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 10, skip: 10,
    }));
    expect(report).toMatchObject({ total: 23, page: 2, offset: 10, pageCount: 3 });
  });

  it("keeps a saved page link usable after the roster shrinks", async () => {
    const report = await getPeoplePage("", "9999");
    expect(report).toMatchObject({ page: 3, offset: 20 });
    expect(db.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 10 }));
  });

  it("ignores malformed page numbers and empty search terms", async () => {
    for (const raw of [undefined, "-2", "0", "4.5", "not-a-page", "Infinity"]) {
      expect(await getPeoplePage("  ", raw)).toMatchObject({ page: 1, offset: 0 });
    }
    expect(db.user.count).toHaveBeenCalledWith({ where: { role: { not: "ADMIN" }, bannedAt: null } });
  });

  it("avoids fetching details when there are no matches", async () => {
    db.user.count.mockResolvedValue(0);
    expect(await getPeoplePage("Nobody", "2")).toMatchObject({ total: 0, page: 1, offset: 0, rows: [] });
    expect(db.user.findMany).not.toHaveBeenCalled();
    expect(db.fingerPracticeDay.groupBy).not.toHaveBeenCalled();
  });

  it("only looks up bookings, practice and support for this page", async () => {
    db.user.findMany.mockResolvedValue([{
      id: "on-page", name: "Lee", email: "lee@example.test", createdAt: new Date(0),
      paymentPlans: [], progress: [], knownDevices: [], currentStreak: 0,
      classCredits: 0, _count: { assistantConversation: 0 },
    }]);
    db.fingerPracticeDay.groupBy.mockResolvedValue([{ userId: "on-page", _count: { _all: 4 } }]);
    const { rows } = await getPeoplePage("", "2");
    expect(rows[0]).toMatchObject({ id: "on-page", practiceDays7: 4 });
    for (const [args] of db.classBooking.groupBy.mock.calls) {
      expect(args.where.studentId).toEqual({ in: ["on-page"] });
    }
    expect(db.classBooking.groupBy).toHaveBeenCalledTimes(2);
    expect(db.fingerPracticeDay.groupBy.mock.calls[0][0].where.userId).toEqual({ in: ["on-page"] });
    expect(db.assistantEscalation.groupBy.mock.calls[0][0].where.userId).toEqual({ in: ["on-page"] });
  });
});

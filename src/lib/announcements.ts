import { prisma } from "@/lib/prisma";
import { announcementEndsAt, announcementStartsAt } from "@/lib/announcementRules";
import { notificationTarget } from "@/lib/notificationTargets";
import { kickEmailOutbox, queueEmails } from "@/lib/emailOutbox";

export class AnnouncementError extends Error {}

const MAX_TITLE_LENGTH = 120;
const MAX_BODY_LENGTH = 1000;

// A retry of the same announcement (the admin pressed Publish again after a request that seemed to fail) within this long reuses the
// first one instead of making a second set of notices.
const SAME_ANNOUNCEMENT_MS = 10 * 60_000;

/**
 * Publishes an announcement and gives every user a bell (Notification) entry, all in one transaction (one write for the notices, so a
 * request stopped at its time limit leaves either everything or nothing). Email is opt-in per send (`sendEmail`), per the 2026-08-07
 * decision to stop burning Resend credits silently: the admin's own "Send email" toggle is the explicit ask each time. The emails are
 * not sent inside this request (a few dozen people at Resend's pace would pass the function's time limit and stop partway): they are
 * queued and sent in the background, a step at a time (emailOutbox.ts), so nobody is emailed twice and nobody is missed.
 */
export async function createAnnouncement(adminId: string, title: string, body: string, sendEmail: boolean, lastDay?: string | null, firstDay?: string | null) {
  const trimmedTitle = title.trim();
  const trimmedBody = body.trim();
  if (!trimmedTitle) throw new AnnouncementError("Title can't be empty.");
  if (!trimmedBody) throw new AnnouncementError("Message can't be empty.");
  if (trimmedTitle.length > MAX_TITLE_LENGTH) throw new AnnouncementError(`Title is too long (${MAX_TITLE_LENGTH} characters max).`);
  if (trimmedBody.length > MAX_BODY_LENGTH) throw new AnnouncementError(`Message is too long (${MAX_BODY_LENGTH} characters max).`);
  const end = announcementEndsAt(lastDay);
  if (!end.ok) throw new AnnouncementError(end.error);
  const start = announcementStartsAt(firstDay);
  if (!start.ok) throw new AnnouncementError(start.error);
  if (start.startsAt && end.endsAt && end.endsAt.getTime() <= start.startsAt.getTime()) throw new AnnouncementError("The last day must be on or after the send day.");

  // Scheduled for a later day: saved now, seen by nobody until publishDueAnnouncements sends it (the watchdog job, every 30 minutes).
  if (start.startsAt) {
    return prisma.announcement.create({ data: { title: trimmedTitle, body: trimmedBody, createdBy: adminId, endsAt: end.endsAt, startsAt: start.startsAt, emailOnPublish: sendEmail } });
  }

  const again = await prisma.announcement.findFirst({
    where: { createdBy: adminId, title: trimmedTitle, body: trimmedBody, createdAt: { gte: new Date(Date.now() - SAME_ANNOUNCEMENT_MS) } },
    orderBy: { createdAt: "desc" },
  });
  const href = notificationTarget("ANNOUNCEMENT", "/dashboard");
  const announcement =
    again ??
    (await prisma.$transaction(async (tx) => {
      const created = await tx.announcement.create({ data: { title: trimmedTitle, body: trimmedBody, createdBy: adminId, endsAt: end.endsAt, publishedAt: new Date() } });
      const users = await tx.user.findMany({ select: { id: true } });
      await tx.notification.createMany({
        data: users.map((u) => ({ userId: u.id, type: "ANNOUNCEMENT" as const, title: trimmedTitle, body: trimmedBody, href })),
      });
      return created;
    }));

  if (sendEmail) {
    // Keyed by the announcement, so a retry never queues it twice.
    await queueEmails(`announcement-${announcement.id}`, { kind: "announcement", announcementId: announcement.id, cursor: null, sent: 0, failed: 0 });
    await kickEmailOutbox();
  }

  return announcement;
}

/**
 * Sends every scheduled announcement whose time has come: claims it (publishedAt, once, so two runs never send it twice), gives
 * everyone a bell entry in the same transaction, then queues the emails if the admin chose them. Cheap when nothing is due (one query).
 */
export async function publishDueAnnouncements(now: Date = new Date()): Promise<number> {
  const due = await prisma.announcement.findMany({ where: { startsAt: { lte: now }, publishedAt: null, active: true }, select: { id: true } });
  let sent = 0;
  const href = notificationTarget("ANNOUNCEMENT", "/dashboard");
  for (const { id } of due) {
    const published = await prisma.$transaction(async (tx) => {
      const claimed = await tx.announcement.updateMany({ where: { id, publishedAt: null }, data: { publishedAt: now } });
      if (claimed.count !== 1) return null;
      const a = await tx.announcement.findUniqueOrThrow({ where: { id } });
      const users = await tx.user.findMany({ select: { id: true } });
      await tx.notification.createMany({ data: users.map((u) => ({ userId: u.id, type: "ANNOUNCEMENT" as const, title: a.title, body: a.body, href })) });
      return a;
    });
    if (!published) continue;
    sent++;
    if (published.emailOnPublish) {
      await queueEmails(`announcement-${published.id}`, { kind: "announcement", announcementId: published.id, cursor: null, sent: 0, failed: 0 });
      await kickEmailOutbox();
    }
  }
  return sent;
}

export interface AdminAnnouncementRow {
  id: string;
  title: string;
  body: string;
  active: boolean;
  createdAt: Date;
  endsAt: Date | null;
  /** Set while it waits to go out (a scheduled announcement nobody sees yet). */
  startsAt: Date | null;
  waiting: boolean;
  dismissedCount: number;
}

export async function listAnnouncements(): Promise<AdminAnnouncementRow[]> {
  const announcements = await prisma.announcement.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { dismissals: true } } },
  });

  return announcements.map((a) => ({
    id: a.id,
    title: a.title,
    body: a.body,
    active: a.active,
    createdAt: a.createdAt,
    endsAt: a.endsAt,
    startsAt: a.startsAt,
    waiting: a.startsAt !== null && a.publishedAt === null,
    dismissedCount: a._count.dismissals,
  }));
}

/**
 * Fixes an announcement's wording. The banner shows the new text at once, and the bell entries it already made are changed too (the
 * ones still carrying the old wording). An email already sent cannot be changed.
 */
export async function updateAnnouncement(id: string, title: string, body: string, lastDay?: string | null) {
  const trimmedTitle = title.trim();
  const trimmedBody = body.trim();
  if (!trimmedTitle) throw new AnnouncementError("Title can't be empty.");
  if (!trimmedBody) throw new AnnouncementError("Message can't be empty.");
  if (trimmedTitle.length > MAX_TITLE_LENGTH) throw new AnnouncementError(`Title is too long (${MAX_TITLE_LENGTH} characters max).`);
  if (trimmedBody.length > MAX_BODY_LENGTH) throw new AnnouncementError(`Message is too long (${MAX_BODY_LENGTH} characters max).`);
  const old = await prisma.announcement.findUnique({ where: { id } });
  if (!old) throw new AnnouncementError("That announcement no longer exists.");
  // `undefined` leaves the end as it is; an empty string removes it.
  let endsAt: Date | null | undefined;
  if (lastDay !== undefined) {
    const end = announcementEndsAt(lastDay);
    if (!end.ok) throw new AnnouncementError(end.error);
    endsAt = end.endsAt;
  }
  await prisma.$transaction([
    prisma.announcement.update({ where: { id }, data: { title: trimmedTitle, body: trimmedBody, ...(endsAt !== undefined ? { endsAt } : {}) } }),
    prisma.notification.updateMany({
      where: { type: "ANNOUNCEMENT", title: old.title, body: old.body, createdAt: { gte: new Date(old.createdAt.getTime() - 60_000) } },
      data: { title: trimmedTitle, body: trimmedBody },
    }),
  ]);
}

export async function setAnnouncementActive(id: string, active: boolean) {
  return prisma.announcement.update({ where: { id }, data: { active } });
}

export async function deleteAnnouncement(id: string) {
  return prisma.announcement.delete({ where: { id } });
}

export interface ActiveAnnouncement {
  id: string;
  title: string;
  body: string;
}

/**
 * The single most recent active announcement this user hasn't dismissed,
 * feeds the swipeable banner/popup. Only ever one at a time (not a queue):
 * if several are active, the newest wins and older ones are effectively
 * superseded rather than stacking popups.
 */
export async function getActiveAnnouncementForUser(userId: string): Promise<ActiveAnnouncement | null> {
  const announcement = await prisma.announcement.findFirst({
    // An announcement with an end date stops showing on its own (U-nav2: a Thanksgiving notice was still up in December).
    where: {
      active: true,
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }, { OR: [{ startsAt: null }, { publishedAt: { not: null } }] }],
      dismissals: { none: { userId } },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!announcement) return null;
  return { id: announcement.id, title: announcement.title, body: announcement.body };
}

export async function dismissAnnouncement(userId: string, announcementId: string): Promise<void> {
  await prisma.announcementDismissal.upsert({
    where: { announcementId_userId: { announcementId, userId } },
    update: {},
    create: { announcementId, userId },
  });
}

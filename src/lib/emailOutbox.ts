import { prisma } from "@/lib/prisma";
import { getAppUrl, sendPersonalEmail } from "@/lib/email";
import { reportError } from "@/lib/reportError";

// Emails to many people (an announcement to everyone, a message to up to 50) are sent here, in small steps that each record how far they
// got, instead of inside the request that asked for them. A request (or a function) can be stopped at its time limit at any moment: the
// next run carries on from the last person recorded and never emails anyone twice. Rows live in AppSetting under `email-outbox:` (no
// schema of its own); one row per send, deleted when it is done.
//
// Runs: right after the request that queued it (in the background, `kickEmailOutbox`), and as a safety net in the half-hourly watchdog and the daily cleanup job.

export const OUTBOX_PREFIX = "email-outbox:";
const LEASE_KEY = "email-outbox-lease";
/** Resend's default tier allows about two requests a second. */
const SEND_GAP_MS = 350;
/** How long one runner may hold the outbox before another may take over (a runner that was killed lets go by itself after this). */
const LEASE_MS = 2 * 60_000;
const BATCH = 25;

export type OutboxEntry =
  | { kind: "announcement"; announcementId: string; cursor: string | null; sent: number; failed: number }
  | {
      kind: "message";
      title: string;
      body: string;
      supportCta: boolean;
      /** Who is still to be emailed, in order; each is removed once tried. */
      todo: { userId: string; mailId: string }[];
      sent: number;
      failed: number;
    };

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Queues one send. The key is fixed per announcement, so queueing the same announcement again never makes a second row. */
export async function queueEmails(id: string, entry: OutboxEntry): Promise<void> {
  const key = `${OUTBOX_PREFIX}${id}`;
  await prisma.appSetting.upsert({ where: { key }, update: {}, create: { key, value: JSON.stringify(entry) } });
}

/** Whether anything is waiting (one indexed read), for jobs that must stay nearly free when idle. */
export async function hasQueuedEmails(): Promise<boolean> {
  return (await prisma.appSetting.count({ where: { key: { startsWith: OUTBOX_PREFIX } } })) > 0;
}

async function claimLease(now: number): Promise<boolean> {
  const until = String(now + LEASE_MS).padStart(15, "0");
  const free = String(now).padStart(15, "0");
  // Values are zero-padded so they compare as text in time order.
  const taken = await prisma.appSetting.updateMany({ where: { key: LEASE_KEY, value: { lt: free } }, data: { value: until } });
  if (taken.count === 1) return true;
  try {
    await prisma.appSetting.create({ data: { key: LEASE_KEY, value: until } });
    return true;
  } catch {
    return false; // another runner holds it
  }
}

async function releaseLease(): Promise<void> {
  await prisma.appSetting.updateMany({ where: { key: LEASE_KEY }, data: { value: "0".padStart(15, "0") } }).catch(() => undefined);
}

async function save(key: string, entry: OutboxEntry): Promise<void> {
  await prisma.appSetting.update({ where: { key }, data: { value: JSON.stringify(entry) } });
}

/**
 * Sends what is queued until `budgetMs` is used up, then stops cleanly (the rest waits for the next run). Only one runner at a time
 * (a lease in AppSetting). Every email is followed by a write of how far it got, so a runner killed mid-way repeats nothing.
 */
export async function sendQueuedEmails({ budgetMs }: { budgetMs: number }): Promise<{ sent: number; failed: number; left: boolean }> {
  const started = Date.now();
  const totals = { sent: 0, failed: 0, left: false };
  if (!(await hasQueuedEmails())) return totals;
  if (!(await claimLease(started))) return { ...totals, left: true };
  const timeLeft = () => budgetMs - (Date.now() - started);
  try {
    const rows = await prisma.appSetting.findMany({ where: { key: { startsWith: OUTBOX_PREFIX } }, orderBy: { updatedAt: "asc" } });
    for (const row of rows) {
      if (timeLeft() <= 0) {
        totals.left = true;
        break;
      }
      let entry: OutboxEntry;
      try {
        entry = JSON.parse(row.value) as OutboxEntry;
      } catch (err) {
        reportError(err, `Email outbox row ${row.key} is unreadable; dropped`);
        await prisma.appSetting.delete({ where: { key: row.key } }).catch(() => undefined);
        continue;
      }
      const done = entry.kind === "announcement" ? await runAnnouncement(row.key, entry, timeLeft, totals) : await runMessage(row.key, entry, timeLeft, totals);
      if (done) await prisma.appSetting.delete({ where: { key: row.key } }).catch(() => undefined);
      else totals.left = true;
    }
  } finally {
    await releaseLease();
  }
  return totals;
}

type Totals = { sent: number; failed: number; left: boolean };

async function runAnnouncement(key: string, entry: Extract<OutboxEntry, { kind: "announcement" }>, timeLeft: () => number, totals: Totals): Promise<boolean> {
  const announcement = await prisma.announcement.findUnique({ where: { id: entry.announcementId }, select: { title: true, body: true } });
  if (!announcement) return true; // deleted before it finished: nothing more to send
  while (timeLeft() > 0) {
    // Announcements are messages from the studio: a person who turned off "Social" is not emailed, and a banned account is sent nothing.
    const people = await prisma.user.findMany({
      where: { notifyEmailSocial: true, bannedAt: null, ...(entry.cursor ? { id: { gt: entry.cursor } } : {}) },
      orderBy: { id: "asc" },
      take: BATCH,
      select: { id: true, email: true, name: true },
    });
    if (people.length === 0) return true;
    for (const u of people) {
      if (timeLeft() <= 0) return false;
      // Recorded before the send: a runner stopped mid-send skips this one person rather than ever emailing anyone twice.
      entry.cursor = u.id;
      await save(key, entry);
      try {
        await sendPersonalEmail(u.email, announcement.title, announcement.body, {
          firstName: u.name?.trim().split(/\s+/)[0],
          unsubscribe: { userId: u.id, category: "social" },
        });
        entry.sent++;
        totals.sent++;
      } catch (err) {
        console.error(`Announcement ${entry.announcementId} email to ${u.id} failed:`, err);
        entry.failed++;
        totals.failed++;
      }
      await delay(SEND_GAP_MS);
    }
  }
  return false;
}

async function runMessage(key: string, entry: Extract<OutboxEntry, { kind: "message" }>, timeLeft: () => number, totals: Totals): Promise<boolean> {
  while (entry.todo.length > 0) {
    if (timeLeft() <= 0) return false;
    const next = entry.todo.shift()!;
    // Recorded before the send, for the same reason as above.
    await save(key, entry);
    const person = await prisma.user.findUnique({ where: { id: next.userId }, select: { email: true, name: true, notifyEmailSocial: true, bannedAt: true } });
    if (person && person.notifyEmailSocial && !person.bannedAt) {
      try {
        await sendPersonalEmail(person.email, entry.title, entry.body, {
          firstName: person.name?.trim().split(/\s+/)[0],
          link: entry.supportCta ? { label: "Click here to contact support", url: getAppUrl(`/mail/${next.mailId}`) } : undefined,
          unsubscribe: { userId: next.userId, category: "social" },
        });
        entry.sent++;
        totals.sent++;
      } catch (err) {
        console.error(`Message email to ${next.userId} failed:`, err);
        entry.failed++;
        totals.failed++;
      }
      await delay(SEND_GAP_MS);
    }
  }
  return true;
}

/**
 * Starts sending what was just queued without holding up the request: on Netlify a background function (up to 15 minutes) is asked
 * to run; anywhere else (local development, tests) a short run starts here. Whatever is left is picked up by the watchdog within half an hour.
 */
export async function kickEmailOutbox(): Promise<void> {
  const site = process.env.DEPLOY_URL || process.env.URL;
  if (process.env.NETLIFY && site) {
    try {
      const res = await fetch(`${site}/.netlify/functions/email-outbox-background`, { method: "POST" });
      if (res.ok || res.status === 202) return;
    } catch (err) {
      reportError(err, "Starting the background email send failed");
    }
  }
  void sendQueuedEmails({ budgetMs: 20_000 }).catch((err) => reportError(err, "Email outbox run failed"));
}

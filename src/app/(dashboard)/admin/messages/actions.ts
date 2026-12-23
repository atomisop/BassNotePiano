"use server";

import { knownOrReported } from "@/lib/actionErrors";
import { revalidatePath } from "next/cache";
import { getServerAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendAdminMessage, MailError, type SendAdminMessageResult } from "@/lib/mail";
import { etDayKey } from "@/lib/fingerPractice";
import { easternDayWindow } from "@/lib/teachingDayRules";
import { kickEmailOutbox, queueEmails } from "@/lib/emailOutbox";
import { reportError } from "@/lib/reportError";

async function requireAdminId(): Promise<string> {
  const session = await getServerAuthSession();
  if (!session?.user?.id) throw new MailError("Not signed in.");
  if (session.user.role !== "ADMIN") throw new MailError("Admin access required.");
  return session.user.id;
}

export interface MessageRecipient {
  id: string;
  name: string | null;
  email: string;
}

/** Finds people to write to by name or email. */
export async function searchRecipientsAction(query: string): Promise<MessageRecipient[]> {
  await requireAdminId();
  const q = query.trim();
  if (q.length < 2) return [];
  return prisma.user.findMany({
    where: { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] },
    select: { id: true, name: true, email: true },
    orderBy: { createdAt: "desc" },
    take: 8,
  });
}

const MAX_RECIPIENTS = 50;

/**
 * A whole group for the To list in one tap (T31): "today" is everyone with a class today (Eastern day), "plan" everyone on a running plan.
 * Admins are never in it. At most MAX_RECIPIENTS, the most a message can go to.
 */
export async function groupRecipientsAction(kind: "today" | "plan"): Promise<MessageRecipient[]> {
  await requireAdminId();
  const notAdmin = { role: { not: "ADMIN" as const }, bannedAt: null };
  if (kind === "today") {
    const window = easternDayWindow(etDayKey(new Date()));
    return prisma.user.findMany({
      where: { ...notAdmin, classBookings: { some: { status: { in: ["SCHEDULED", "COMPLETED"] }, scheduledAt: { gte: window.from, lt: window.to } } } },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
      take: MAX_RECIPIENTS,
    });
  }
  if (kind !== "plan") return [];
  return prisma.user.findMany({
    where: { ...notAdmin, paymentPlans: { some: { status: "ACTIVE" } } },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
    take: MAX_RECIPIENTS,
  });
}


export interface SendSummary {
  sent: number;
  emailed: number;
  failed: number;
}

export async function sendMessageAction(
  recipientIds: string[],
  title: string,
  body: string,
  sendEmail: boolean,
  supportCta: boolean,
): Promise<{ ok: true; summary: SendSummary } | { ok: false; error: string }> {
  try {
    const adminId = await requireAdminId();
    const ids = Array.from(new Set(recipientIds));
    if (ids.length === 0) throw new MailError("Choose at least one person.");
    if (ids.length > MAX_RECIPIENTS) throw new MailError(`Send to ${MAX_RECIPIENTS} people at most at a time.`);
    // A retry (the screen showed an error after a request that did in fact go through) must not give anyone the message twice:
    // a person who already has this exact message from this admin in the last 10 minutes is counted as sent and skipped.
    const already = new Set(
      (
        await prisma.mailMessage.findMany({
          where: { userId: { in: ids }, kind: "ADMIN_MESSAGE", sentById: adminId, title: title.trim(), body: body.trim(), createdAt: { gte: new Date(Date.now() - 10 * 60_000) } },
          select: { userId: true },
        })
      ).map((m) => m.userId),
    );
    // One message per person, so each has their own Mail entry and read receipt. The emails are not sent in this request (50 at
    // Resend's pace could pass the function's time limit and stop partway): they are queued and sent in the background (emailOutbox.ts).
    const summary: SendSummary = { sent: 0, emailed: 0, failed: 0 };
    const toEmail: { userId: string; mailId: string }[] = [];
    for (const id of ids) {
      if (already.has(id)) {
        summary.sent++;
        continue;
      }
      try {
        const result: SendAdminMessageResult = await sendAdminMessage(adminId, id, title, body, { sendEmail: false, supportCta });
        summary.sent++;
        if (sendEmail) toEmail.push({ userId: id, mailId: result.mailId });
      } catch (err) {
        // A bad title or body fails the same way for everyone, so surface it instead of counting it.
        if (summary.sent === 0 && summary.failed === 0 && err instanceof MailError) throw err;
        reportError(err, "Bulk message to one person failed");
        summary.failed++;
      }
    }
    if (toEmail.length > 0) {
      const eligible = await prisma.user.count({ where: { id: { in: toEmail.map((t) => t.userId) }, notifyEmailSocial: true, bannedAt: null } });
      await queueEmails(`message-${toEmail[0].mailId}`, { kind: "message", title: title.trim(), body: body.trim(), supportCta, todo: toEmail, sent: 0, failed: 0 });
      await kickEmailOutbox();
      summary.emailed = eligible;
    }
    revalidatePath("/admin/messages");
    return { ok: true, summary };
  } catch (err) {
    if (!(err instanceof MailError)) reportError(err, "sendMessageAction");
    return { ok: false, error: knownOrReported(err, err instanceof MailError, "sendMessageAction", "That didn't go through. Try again in a moment, and if it keeps happening, message us.") };
  }
}

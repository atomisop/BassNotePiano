"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getServerAuthSession } from "@/lib/auth";
import { addHold, addSession, ContactError, createContact, deleteContact, deleteSession, releaseHold, updateContact, type ContactInput } from "@/lib/contacts";
import { reportError } from "@/lib/reportError";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { sendRegisterInvite } from "@/lib/registerInvite";
import { RateLimitError } from "@/lib/rateLimit";
import { removeClassRegistration } from "@/lib/classRegistration";
import { getAppUrl } from "@/lib/email";
import { signUpPath, type SignUpLinkResult } from "@/lib/signUpLink";

async function requireAdmin() {
  const session = await getServerAuthSession();
  if (!session?.user) redirect("/login?callbackUrl=/admin/contacts");
  if (session.user.role !== "ADMIN") redirect("/dashboard");
  return session.user;
}

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function run<T extends object>(work: (adminId: string) => Promise<T>): Promise<Result<T>> {
  const admin = await requireAdmin();
  try {
    const value = await work(admin.id);
    revalidatePath("/", "layout");
    return { ok: true, ...value };
  } catch (err) {
    if (err instanceof ContactError) return { ok: false, error: err.message };
    reportError(err, "Contacts action");
    return { ok: false, error: "That didn't go through. Try again in a moment." };
  }
}

export async function createContactAction(input: ContactInput): Promise<Result<{ id: string }>> {
  return run(async () => ({ id: (await createContact(input)).id }));
}

export async function updateContactAction(contactId: string, input: ContactInput): Promise<Result> {
  return run(async () => {
    await updateContact(contactId, input);
    return {};
  });
}

/** Takes a class form entry off the list (spam, or someone already reached). */
export async function removeClassFormAction(registrationId: string): Promise<Result> {
  return run(async (adminId) => {
    await removeClassRegistration(registrationId, adminId);
    return {};
  });
}

export async function deleteContactAction(contactId: string): Promise<Result> {
  return run(async () => {
    await deleteContact(contactId);
    return {};
  });
}

/** Keeps a weekly time for a contact. `newTime` ("Another time…") is a day and start time with no window yet: one is made for it. */
export async function addHoldAction(contactId: string, scheduleId: string, chunkIndex: number, until: string | null, note: string | null, newTime?: { dayOfWeek: number; startTime: string } | null): Promise<Result> {
  const admin = await requireAdmin();
  return run(async () => {
    const time = newTime ? { dayOfWeek: Number(newTime.dayOfWeek), startTime: String(newTime.startTime ?? "") } : null;
    const hold = await addHold(String(contactId), String(scheduleId ?? ""), Number(chunkIndex), until, note, time);
    if (hold.createdWindowId) {
      await logAudit({ actorId: admin.id, actorEmail: admin.email, action: "schedule.add-time", targetType: "ClassSchedule", targetId: hold.createdWindowId, detail: "Added a weekly time to keep it for a contact" });
    }
    return {};
  });
}

/**
 * Emails `email` the studio's own sign-up invitation (no referral, their address filled in), and says how it went. When the email does not
 * go out, the answer carries the link and their phone so the screen can offer Copy link and Text it (T21).
 */
async function sendStudioSignUp(adminId: string, email: string, phone: string | null): Promise<SignUpLinkResult> {
  const fallback = { link: getAppUrl(signUpPath(email)), phone };
  try {
    const result = await sendRegisterInvite(adminId, email, { fromStudio: true });
    if (result === "sent") return { ok: true, message: `Sign-up link sent to ${email}` };
    if (result === "exists") return { ok: false, error: "That email already has an account. Refresh to set up their plan." };
    if (result === "recent") return { ok: false, error: "A sign-up link already went to that email today. Copy it or text it instead.", ...fallback };
    if (result === "invalid") return { ok: false, error: "That email does not look right." };
    return { ok: false, error: "The email did not go out. Copy the link or text it instead.", ...fallback };
  } catch (err) {
    if (err instanceof RateLimitError) return { ok: false, error: err.message, ...fallback };
    reportError(err, "Studio sign-up link");
    return { ok: false, error: "That didn't send. Copy the link or text it instead.", ...fallback };
  }
}

/**
 * "Send sign-up link" on a contact: emails them an invitation to create an account with the email on file (the studio's wording, no
 * referral). Never to an address that already has an account, at most once a day per address (sendRegisterInvite).
 */
export async function sendContactSignUpAction(contactId: string): Promise<SignUpLinkResult> {
  const admin = await requireAdmin();
  const contact = await prisma.contact.findUnique({ where: { id: String(contactId) }, select: { email: true, phone: true } });
  if (!contact) return { ok: false, error: "That person was not found." };
  if (!contact.email) return { ok: false, error: "Add their email first, then send the link." };
  return sendStudioSignUp(admin.id, contact.email, contact.phone);
}

/** The same "Send sign-up link" on a class form entry, to the address they typed on the form. */
export async function sendClassFormSignUpAction(registrationId: string): Promise<SignUpLinkResult> {
  const admin = await requireAdmin();
  const form = await prisma.classRegistration.findUnique({ where: { id: String(registrationId) }, select: { email: true, phone: true } });
  if (!form) return { ok: false, error: "That class form entry is gone." };
  return sendStudioSignUp(admin.id, form.email, form.phone);
}

/** "Send sign-up link" from an email thread with someone who has no account yet: the address the thread came from (T20). */
export async function sendThreadSignUpAction(escalationId: string): Promise<SignUpLinkResult> {
  const admin = await requireAdmin();
  const thread = await prisma.assistantEscalation.findUnique({ where: { id: String(escalationId) }, select: { contactEmail: true } });
  if (!thread?.contactEmail) return { ok: false, error: "This conversation has no email address." };
  const contact = await prisma.contact.findFirst({ where: { email: { equals: thread.contactEmail, mode: "insensitive" } }, select: { phone: true } });
  return sendStudioSignUp(admin.id, thread.contactEmail, contact?.phone ?? null);
}

/** "Add to People" from an email thread with someone who has no entry yet: a contact with the thread's name and address (T20). */
export async function addThreadToPeopleAction(escalationId: string): Promise<Result<{ id: string }>> {
  return run(async () => {
    const thread = await prisma.assistantEscalation.findUnique({ where: { id: String(escalationId) }, select: { contactEmail: true, contactName: true } });
    if (!thread?.contactEmail) throw new ContactError("This conversation has no email address.");
    const existing = await prisma.contact.findFirst({ where: { email: { equals: thread.contactEmail, mode: "insensitive" } }, select: { id: true } });
    if (existing) return { id: existing.id };
    const name = thread.contactName?.trim() || thread.contactEmail.split("@")[0];
    return { id: (await createContact({ name, email: thread.contactEmail, source: "Email" })).id };
  });
}

export async function releaseHoldAction(holdId: string): Promise<Result> {
  return run(async () => {
    await releaseHold(holdId);
    return {};
  });
}

export async function addSessionAction(contactId: string, day: string, attended: boolean, note: string | null): Promise<Result> {
  return run(async () => {
    await addSession(contactId, day, attended, note);
    return {};
  });
}

export async function deleteSessionAction(sessionId: string): Promise<Result> {
  return run(async () => {
    await deleteSession(sessionId);
    return {};
  });
}

/**
 * "Send them a sign-up link" wherever the studio typed an email that has no account yet (a scholarship, adding staff): the same
 * invitation as a contact's, to that address. Never to one that already has an account, at most once a day per address.
 */
export async function sendSignUpLinkToEmailAction(rawEmail: string): Promise<SignUpLinkResult> {
  const admin = await requireAdmin();
  const email = String(rawEmail ?? "").trim().toLowerCase().slice(0, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email does not look right." };
  return sendStudioSignUp(admin.id, email, null);
}

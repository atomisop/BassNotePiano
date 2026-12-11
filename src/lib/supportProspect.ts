import { prisma } from "@/lib/prisma";

/** Who an email thread's sender is in People when the thread has no account on it (T20). */
export type SupportProspect =
  | { kind: "account"; userId: string; name: string }
  | { kind: "none"; name: string | null; email: string; phone: string | null; contactId: string | null; registrationId: string | null };

/** Looks the thread's address up: an account with it, else the contact or class form entry that holds it. */
export async function findSupportProspect(email: string, name: string | null): Promise<SupportProspect> {
  const address = email.trim();
  const ci = { equals: address, mode: "insensitive" as const };
  const user = await prisma.user.findFirst({ where: { email: ci }, select: { id: true, name: true, email: true } });
  if (user) return { kind: "account", userId: user.id, name: user.name ?? user.email };
  const [contact, form] = await Promise.all([
    prisma.contact.findFirst({ where: { email: ci }, select: { id: true, name: true, phone: true }, orderBy: { createdAt: "desc" } }),
    prisma.classRegistration.findFirst({ where: { email: ci }, select: { id: true, fullName: true, phone: true }, orderBy: { createdAt: "desc" } }),
  ]);
  return {
    kind: "none",
    name: contact?.name ?? form?.fullName ?? name,
    email: address,
    phone: contact?.phone ?? form?.phone ?? null,
    contactId: contact?.id ?? null,
    registrationId: form?.id ?? null,
  };
}

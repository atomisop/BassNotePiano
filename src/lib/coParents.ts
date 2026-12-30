import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";
import { consumeRateLimit, RateLimitError } from "@/lib/rateLimit";
import { sendRegisterInvite } from "@/lib/registerInvite";
import { logAudit } from "@/lib/audit";
import { getAppUrl, sendPersonalEmail } from "@/lib/email";
import { isManagedChildEmail } from "@/lib/planOfferRules";
import { MAX_LINKED_CHILDREN } from "@/lib/parentLinks";

/**
 * A second parent. A parent who already manages kids asks another grown-up, by email, to be a parent of those kids too. Nothing is
 * shared until that person says yes from their own account; then they are linked to every kid the asking parent has, and can do what
 * a parent does in Parent mode: see progress, practice and classes, book and move classes, answer friend requests. The bills stay
 * with whoever pays them (the parent who started the plan).
 *
 * A child can never add a parent this way: only an account that is already an accepted parent can ask, and a child account cannot
 * ask at all. That keeps the one rule parent mode rests on (a kid does not pick who controls their account). At most two parents a kid.
 */
export class CoParentError extends Error {}

export const MAX_PARENTS_PER_CHILD = 2;
/** An invitation nobody answered is forgotten after this long. */
export const CO_PARENT_INVITE_DAYS = 30;
const DAY_MS = 86_400_000;
const fresh = () => new Date(Date.now() - CO_PARENT_INVITE_DAYS * DAY_MS);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const nameOf = (u: { name: string | null; email: string }) => u.name ?? u.email;
const firstName = (u: { name: string | null; email: string }) => (u.name ?? "").split(" ")[0] || "them";

/** The kids this parent manages that a second parent could still be added to (accepted, not banned, fewer than two parents). */
async function kidsToShare(parentId: string, exceptParentId?: string): Promise<{ id: string; name: string | null; email: string }[]> {
  const links = await prisma.parentLink.findMany({
    where: { parentId, status: "ACCEPTED", child: { bannedAt: null } },
    select: { child: { select: { id: true, name: true, email: true, parentLinksAsChild: { where: { status: "ACCEPTED" }, select: { parentId: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  return links
    .map((l) => l.child)
    .filter((c) => c.parentLinksAsChild.filter((p) => p.parentId !== exceptParentId).length < MAX_PARENTS_PER_CHILD)
    .map((c) => ({ id: c.id, name: c.name, email: c.email }));
}

async function isChildAccount(userId: string): Promise<boolean> {
  return (await prisma.parentLink.count({ where: { childId: userId, status: "ACCEPTED" } })) > 0;
}

/**
 * Asks the person with this email to be a second parent. The answer is the same whether or not the email has an account (it says
 * nothing about the address): with an account they get a notice to accept or decline; without one they are emailed an invitation
 * to make an account, and the request waits for them on their Parent mode page.
 */
export async function inviteCoParent(parentId: string, rawEmail: string): Promise<void> {
  const email = String(rawEmail ?? "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) throw new CoParentError("That does not look like an email yet.");
  if (isManagedChildEmail(email)) throw new CoParentError("That does not look like an email yet.");
  try {
    await consumeRateLimit(prisma, `co-parent:${parentId}`, { windowMinutes: 60, max: 10, message: "Too many requests. Please wait a while and try again." });
    await consumeRateLimit(prisma, `co-parent-pair:${parentId}:${email.slice(0, 120)}`, { windowMinutes: 60, max: 3, message: "You already asked this person a few times. Please wait before asking again." });
  } catch (err) {
    if (err instanceof RateLimitError) throw new CoParentError(err.message);
    throw err;
  }
  const me = await prisma.user.findUnique({ where: { id: parentId }, select: { id: true, name: true, email: true, role: true, bannedAt: true } });
  if (!me || me.bannedAt || me.role !== "STUDENT") throw new CoParentError("This account cannot add a parent.");
  if (me.email.toLowerCase() === email) throw new CoParentError("That is your own email.");
  if (await isChildAccount(parentId)) throw new CoParentError("A child account cannot add a parent.");
  const kids = await kidsToShare(parentId);
  if (kids.length === 0) throw new CoParentError(`Add a kid first. A kid can have up to ${MAX_PARENTS_PER_CHILD} parents, so there may be nobody left to share.`);
  if (kids.some((k) => k.email.toLowerCase() === email)) throw new CoParentError("That is one of your kids.");

  await prisma.coParentInvite.deleteMany({ where: { status: "PENDING", createdAt: { lte: fresh() } } });
  const invite = await prisma.coParentInvite.upsert({
    where: { parentId_email: { parentId, email } },
    create: { parentId, email },
    update: { status: "PENDING", createdAt: new Date(), respondedAt: null, acceptedById: null },
  });
  const other = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true, role: true, bannedAt: true } });
  if (other) {
    // An account that could never accept (staff, banned, a kid's own) is simply not told; the asker sees the same "sent".
    if (other.role === "STUDENT" && !other.bannedAt && !(await isChildAccount(other.id))) {
      await createNotification({
        userId: other.id,
        type: "PARENT_LINK_REQUEST",
        emailCategory: "roleUpdates",
        title: `${nameOf(me)} asked you to be a parent too`,
        body: `${nameOf(me)} wants to add you as a second parent for ${kids.length === 1 ? firstName(kids[0]) : `${kids.length} kids`}. If you accept, you can see their progress, practice and classes, and book or move their classes. ${firstName(me)} keeps paying the bills. Nothing is shared unless you accept.`,
        cta: { label: "Answer", path: "/parent" },
      }).catch((err) => console.error("Second parent notice failed (non-blocking):", err));
    }
  } else {
    // At most one invitation to an address every two weeks, whoever asks (registerInvite.ts). The request is remembered either way.
    await sendRegisterInvite(parentId, email, { purpose: "parent" }).catch((err) => {
      if (!(err instanceof RateLimitError)) console.error("Second parent sign-up invitation failed (non-blocking):", err);
    });
  }
  await logAudit({ actorId: parentId, action: "parent.co-invite", targetType: "CoParentInvite", targetId: invite.id, detail: `Asked ${email} to be a second parent` }).catch(() => undefined);
}

/** Takes back a request that has not been answered. */
export async function cancelCoParentInvite(parentId: string, inviteId: string): Promise<void> {
  await prisma.coParentInvite.deleteMany({ where: { id: inviteId, parentId, status: "PENDING" } });
}

export interface CoParentRequest {
  inviteId: string;
  fromName: string;
  kids: string[];
}

/** Requests waiting for this account: sent to its own, confirmed email. */
export async function listCoParentRequests(userId: string): Promise<CoParentRequest[]> {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } });
  if (!me?.emailVerified) return [];
  const invites = await prisma.coParentInvite.findMany({
    where: { email: me.email.toLowerCase(), status: "PENDING", createdAt: { gt: fresh() }, parent: { bannedAt: null } },
    select: { id: true, parentId: true, parent: { select: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
  });
  const out: CoParentRequest[] = [];
  for (const i of invites) {
    const kids = await kidsToShare(i.parentId, userId);
    out.push({ inviteId: i.id, fromName: nameOf(i.parent), kids: kids.filter((k) => k.id !== userId).map((k) => firstName(k)) });
  }
  return out;
}

/** The answer. Only the account whose own confirmed email the request was sent to can give it, and only once. */
export async function respondToCoParentInvite(userId: string, inviteId: string, accept: boolean): Promise<{ linked: number }> {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, emailVerified: true, role: true, bannedAt: true } });
  if (!me || me.bannedAt || me.role !== "STUDENT") throw new CoParentError("This account cannot be a parent.");
  if (!me.emailVerified) throw new CoParentError("Confirm your email first, then answer.");
  const invite = await prisma.coParentInvite.findFirst({ where: { id: inviteId, email: me.email.toLowerCase(), status: "PENDING", createdAt: { gt: fresh() } }, select: { id: true, parentId: true } });
  if (!invite) throw new CoParentError("That request is no longer waiting.");
  if (!accept) {
    await prisma.coParentInvite.updateMany({ where: { id: invite.id, status: "PENDING" }, data: { status: "DECLINED", respondedAt: new Date() } });
    return { linked: 0 };
  }
  if (await isChildAccount(userId)) throw new CoParentError("Your own account is managed by a parent, so it cannot be a parent.");
  const kids = (await kidsToShare(invite.parentId, userId)).filter((k) => k.id !== userId);
  const mine = await prisma.parentLink.findMany({ where: { parentId: userId, status: { in: ["PENDING", "ACCEPTED"] } }, select: { childId: true, status: true } });
  const already = new Set(mine.filter((l) => l.status === "ACCEPTED").map((l) => l.childId));
  const toLink = kids.filter((k) => !already.has(k.id));
  if (mine.length + toLink.filter((k) => !mine.some((l) => l.childId === k.id)).length > MAX_LINKED_CHILDREN) throw new CoParentError(`A parent can have up to ${MAX_LINKED_CHILDREN} kids linked.`);
  // Taken once: a second tap or tab finds it answered.
  const claimed = await prisma.coParentInvite.updateMany({ where: { id: invite.id, status: "PENDING" }, data: { status: "ACCEPTED", respondedAt: new Date(), acceptedById: userId } });
  if (claimed.count !== 1) throw new CoParentError("That request is no longer waiting.");
  const now = new Date();
  for (const kid of toLink) {
    // Never the wrong way round: someone a kid is the "parent" of is not made that kid's parent.
    if (await prisma.parentLink.findFirst({ where: { parentId: kid.id, childId: userId, status: { not: "DECLINED" } }, select: { id: true } })) continue;
    await prisma.parentLink.upsert({
      where: { parentId_childId: { parentId: userId, childId: kid.id } },
      create: { parentId: userId, childId: kid.id, status: "ACCEPTED", respondedAt: now },
      update: { status: "ACCEPTED", respondedAt: now },
    });
  }
  await createNotification({
    userId: invite.parentId,
    type: "PARENT_LINK_ACCEPTED",
    emailCategory: "roleUpdates",
    title: `${nameOf(me)} is now a parent too`,
    body: `${nameOf(me)} accepted. They can see your kids' progress, practice and classes, and book or move their classes. You keep paying the bills, and you can remove them from Parent mode at any time.`,
    cta: { label: "Open Parent mode", path: "/parent" },
  }).catch((err) => console.error("Second parent accepted notice failed (non-blocking):", err));
  await logAudit({ actorId: userId, action: "parent.co-accept", targetType: "CoParentInvite", targetId: invite.id, detail: `Became a second parent of ${toLink.length} kid(s)` }).catch(() => undefined);
  return { linked: toLink.length };
}

export interface CoParentState {
  /** Kids a second parent could still be added to. */
  canInvite: boolean;
  /** The other parents of this account's kids. `removable` when this account added them; `mine` false means they added this account. */
  others: { parentId: string; name: string; kids: string[]; removable: boolean }[];
  /** Requests this account sent that nobody answered yet. */
  sent: { inviteId: string; email: string }[];
  /** Requests waiting for this account's answer. */
  requests: CoParentRequest[];
}

export async function getCoParentState(userId: string): Promise<CoParentState> {
  const [kidLinks, sent, requests, added, child] = await Promise.all([
    prisma.parentLink.findMany({
      where: { parentId: userId, status: "ACCEPTED" },
      select: { child: { select: { name: true, email: true, parentLinksAsChild: { where: { status: "ACCEPTED", parentId: { not: userId } }, select: { parentId: true, parent: { select: { name: true, email: true } } } } } } },
    }),
    prisma.coParentInvite.findMany({ where: { parentId: userId, status: "PENDING", createdAt: { gt: fresh() } }, select: { id: true, email: true }, orderBy: { createdAt: "asc" } }),
    listCoParentRequests(userId),
    prisma.coParentInvite.findMany({ where: { parentId: userId, status: "ACCEPTED", acceptedById: { not: null } }, select: { acceptedById: true } }),
    isChildAccount(userId),
  ]);
  const addedIds = new Set(added.map((a) => a.acceptedById));
  const others = new Map<string, { parentId: string; name: string; kids: string[]; removable: boolean }>();
  for (const l of kidLinks) {
    for (const p of l.child.parentLinksAsChild) {
      const row = others.get(p.parentId) ?? { parentId: p.parentId, name: nameOf(p.parent), kids: [], removable: addedIds.has(p.parentId) };
      row.kids.push(firstName(l.child));
      others.set(p.parentId, row);
    }
  }
  return { canInvite: !child && (await kidsToShare(userId)).length > 0, others: [...others.values()], sent: sent.map((s) => ({ inviteId: s.id, email: s.email })), requests };
}

/**
 * Ends a second parent's links to the kids the two share. The parent who added them can remove them; a second parent can remove
 * themselves (`otherParentId` is then the parent who added them). Nobody removes the parent who added THEM.
 */
export async function removeCoParent(userId: string, otherParentId: string): Promise<void> {
  const iAdded = await prisma.coParentInvite.findFirst({ where: { parentId: userId, acceptedById: otherParentId, status: "ACCEPTED" }, select: { id: true } });
  const theyAdded = iAdded ? null : await prisma.coParentInvite.findFirst({ where: { parentId: otherParentId, acceptedById: userId, status: "ACCEPTED" }, select: { id: true } });
  if (!iAdded && !theyAdded) throw new CoParentError("Only the parent who added them can remove them. Message the studio if that needs to change.");
  const leaving = iAdded ? otherParentId : userId;
  const staying = iAdded ? userId : otherParentId;
  const shared = await prisma.parentLink.findMany({ where: { parentId: staying, status: "ACCEPTED" }, select: { childId: true } });
  await prisma.parentLink.deleteMany({ where: { parentId: leaving, childId: { in: shared.map((s) => s.childId) }, status: "ACCEPTED" } });
  await prisma.coParentInvite.deleteMany({ where: { id: (iAdded ?? theyAdded)!.id } });
  const [a, b] = await Promise.all([
    prisma.user.findUnique({ where: { id: leaving }, select: { name: true, email: true } }),
    prisma.user.findUnique({ where: { id: staying }, select: { name: true, email: true } }),
  ]);
  if (a && b) {
    const tell = iAdded ? leaving : staying;
    await createNotification({
      userId: tell,
      type: "PARENT_LINK_ACCEPTED",
      emailCategory: "roleUpdates",
      title: "A second parent was removed",
      body: iAdded ? `${nameOf(b)} removed you as a second parent. You no longer see or manage their kids.` : `${nameOf(a)} is no longer a second parent of your kids.`,
    }).catch(() => undefined);
  }
  await logAudit({ actorId: userId, action: "parent.co-remove", targetType: "User", targetId: leaving, detail: `Second parent removed (${a?.email ?? leaving})` }).catch(() => undefined);
}

/** The steps a second parent with no account yet is emailed (pure, so the wording is tested). No kid is named: the address was typed by hand. */
export function coParentInviteEmail(firstParentName: string, kids: number): { subject: string; body: string; label: string } {
  const who = kids === 1 ? "their kid" : `their ${kids} kids`;
  return {
    subject: `${firstParentName} added you as a parent at Bass Note Piano`,
    label: "Create your account",
    body: [
      `${firstParentName} asked us to add you as a second parent for ${who} at Bass Note Piano. You will be able to see their lessons, practice and classes, and book or move a class when plans change. ${firstParentName} keeps paying the bills.`,
      "It takes about two minutes:",
      "1. Tap the link below and create your account with this email address.\n2. Type the 6-digit code we email you to confirm it is you.\n3. Parent mode opens with the request waiting. Tap Accept.\n4. That is it. Tap your profile picture any time to open a kid's profile.",
      "If you were not expecting this, you can ignore this email and nothing is shared.",
    ].join("\n\n"),
  };
}

/**
 * The studio's second parent has no account yet: the request is saved as if the first parent had asked (it waits 30 days on the new
 * account's Parent mode page, and only an account that confirms THIS email can accept it), and they are emailed the steps.
 */
async function inviteNewCoParent(adminId: string, first: { id: string; name: string | null; email: string }, email: string): Promise<{ name: string; linked: number; invited: true }> {
  if (!EMAIL.test(email) || email.length > 254 || isManagedChildEmail(email)) throw new CoParentError("That does not look like an email yet.");
  const kids = await kidsToShare(first.id);
  if (kids.length === 0) throw new CoParentError(`${nameOf(first)} has no kid a second parent can be added to (a kid can have up to ${MAX_PARENTS_PER_CHILD} parents).`);
  const invite = await prisma.coParentInvite.upsert({
    where: { parentId_email: { parentId: first.id, email } },
    create: { parentId: first.id, email },
    update: { status: "PENDING", createdAt: new Date(), respondedAt: null, acceptedById: null },
  });
  const text = coParentInviteEmail(nameOf(first), kids.length);
  try {
    await sendPersonalEmail(email, text.subject, text.body, { link: { label: text.label, url: getAppUrl(`/register?email=${encodeURIComponent(email)}&callbackUrl=${encodeURIComponent("/parent")}`) } });
  } catch (err) {
    await prisma.coParentInvite.deleteMany({ where: { id: invite.id, status: "PENDING" } });
    console.error("Second parent invitation email failed:", err);
    throw new CoParentError("The invitation email could not be sent. Check the address and try again.");
  }
  await logAudit({ actorId: adminId, action: "parent.co-invite", targetType: "CoParentInvite", targetId: invite.id, detail: `The studio invited ${email} (no account yet) to be a second parent for ${first.email}` }).catch(() => undefined);
  return { name: email, linked: 0, invited: true };
}

/**
 * The studio adds a second parent directly (Parent links on the first parent's page): the account with this email is linked, already
 * accepted, to every kid the first parent has that has room. Both are told. Recorded like an accepted request, so the first parent
 * can remove them later.
 */
export async function adminAddCoParent(adminId: string, parentId: string, rawEmail: string): Promise<{ name: string; linked: number; invited?: boolean }> {
  const email = String(rawEmail ?? "").trim().toLowerCase();
  const [first, second] = await Promise.all([
    prisma.user.findUnique({ where: { id: parentId }, select: { id: true, name: true, email: true } }),
    prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true, name: true, email: true, role: true, bannedAt: true } }),
  ]);
  if (!first) throw new CoParentError("That account no longer exists.");
  if (!second) return inviteNewCoParent(adminId, first, email);
  if (second.id === first.id) throw new CoParentError("That is this same account.");
  if (second.role !== "STUDENT" || second.bannedAt) throw new CoParentError(`${second.email} cannot be a parent.`);
  if (await isChildAccount(second.id)) throw new CoParentError(`${nameOf(second)}'s own account is managed by a parent, so it cannot be a parent.`);
  const kids = (await kidsToShare(first.id, second.id)).filter((k) => k.id !== second.id);
  const have = new Set((await prisma.parentLink.findMany({ where: { parentId: second.id, status: "ACCEPTED" }, select: { childId: true } })).map((l) => l.childId));
  const toLink = kids.filter((k) => !have.has(k.id));
  if (toLink.length === 0) throw new CoParentError(`${nameOf(first)} has no kid a second parent can be added to (a kid can have up to ${MAX_PARENTS_PER_CHILD} parents).`);
  if (have.size + toLink.length > MAX_LINKED_CHILDREN) throw new CoParentError(`A parent can have up to ${MAX_LINKED_CHILDREN} kids linked.`);
  const now = new Date();
  for (const kid of toLink) {
    await prisma.parentLink.upsert({
      where: { parentId_childId: { parentId: second.id, childId: kid.id } },
      create: { parentId: second.id, childId: kid.id, status: "ACCEPTED", respondedAt: now },
      update: { status: "ACCEPTED", respondedAt: now },
    });
  }
  await prisma.coParentInvite.upsert({
    where: { parentId_email: { parentId: first.id, email: second.email.toLowerCase() } },
    create: { parentId: first.id, email: second.email.toLowerCase(), status: "ACCEPTED", acceptedById: second.id, respondedAt: now },
    update: { status: "ACCEPTED", acceptedById: second.id, respondedAt: now },
  });
  const names = toLink.map((k) => firstName(k)).join(", ");
  await createNotification({ userId: second.id, type: "PARENT_LINK_ACCEPTED", emailCategory: "roleUpdates", title: "You were added as a parent", body: `The studio added you as a second parent for ${names}. Open Parent mode to see their progress, practice and classes. ${nameOf(first)} keeps paying the bills.`, cta: { label: "Open Parent mode", path: "/parent" } }).catch(() => undefined);
  await createNotification({ userId: first.id, type: "PARENT_LINK_ACCEPTED", emailCategory: "roleUpdates", title: `${nameOf(second)} is now a parent too`, body: `The studio added ${nameOf(second)} as a second parent for ${names}. You keep paying the bills, and you can remove them from Parent mode.` }).catch(() => undefined);
  await logAudit({ actorId: adminId, action: "parent.co-add", targetType: "User", targetId: first.id, detail: `Added ${second.email} as a second parent of ${toLink.length} kid(s) of ${first.email}` }).catch(() => undefined);
  return { name: nameOf(second), linked: toLink.length };
}

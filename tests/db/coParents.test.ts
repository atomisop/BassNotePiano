import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerSession: async () => null, getServerAuthSession: async () => null, authOptions: {} }));
import { adminAddCoParent, cancelCoParentInvite, CoParentError, getCoParentState, inviteCoParent, listCoParentRequests, removeCoParent, respondToCoParentInvite } from "@/lib/coParents";
import { assertParentOf, endParentLink, managedChildrenOf } from "@/lib/parentLinks";
import { managedChildEmail } from "@/lib/planOfferRules";
import { randomBytes } from "node:crypto";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("cop");
const ids: string[] = [];

async function person(label: string, name: string, extra: Record<string, unknown> = {}) {
  const u = await makeUser(`${tag}${label}`, name, { emailVerified: new Date(), onboardedAt: new Date(), ...extra });
  ids.push(u.id);
  return u;
}

/** A parent with kids they manage: `managed` kids have no email of their own. */
async function family(label: string, kids: number) {
  const parent = await person(`${label}p`, `Parent ${label.toUpperCase()}x`);
  const children: { id: string }[] = [];
  for (let i = 0; i < kids; i++) {
    const kid = await prisma.user.create({ data: { email: managedChildEmail(randomBytes(8).toString("hex")), name: `Kid${i}`, emailVerified: new Date() } });
    ids.push(kid.id);
    await prisma.parentLink.create({ data: { parentId: parent.id, childId: kid.id, status: "ACCEPTED", respondedAt: new Date() } });
    children.push(kid);
  }
  return { parent, children };
}

afterAll(async () => {
  await prisma.appSetting.deleteMany({ where: { key: { contains: tag } } }).catch(() => undefined);
  await prisma.coParentInvite.deleteMany({ where: { parentId: { in: ids } } });
  await prisma.parentLink.deleteMany({ where: { OR: [{ parentId: { in: ids } }, { childId: { in: ids } }] } });
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.mailMessage.deleteMany({ where: { userId: { in: ids } } }).catch(() => undefined);
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

describe("a second parent", () => {
  it("is asked by email, shares nothing until they accept, then manages every kid with the first parent", async () => {
    const { parent, children } = await family("a", 2);
    const second = await person("a2", "Second Parent");
    await inviteCoParent(parent.id, second.email.toUpperCase());
    // Nothing yet: not a parent of anyone.
    await expect(assertParentOf(second.id, children[0].id)).rejects.toThrow();
    const requests = await listCoParentRequests(second.id);
    expect(requests).toHaveLength(1);
    expect(requests[0].kids).toEqual(["Kid0", "Kid1"]);
    expect((await getCoParentState(parent.id)).sent.map((s) => s.email)).toEqual([second.email.toLowerCase()]);

    expect(await respondToCoParentInvite(second.id, requests[0].inviteId, true)).toEqual({ linked: 2 });
    for (const kid of children) await assertParentOf(second.id, kid.id);
    // Answered once.
    await expect(respondToCoParentInvite(second.id, requests[0].inviteId, true)).rejects.toBeInstanceOf(CoParentError);
    const state = await getCoParentState(parent.id);
    expect(state.others).toEqual([{ parentId: second.id, name: "Second Parent", kids: ["Kid0", "Kid1"], removable: true }]);
    // Two parents is the most: nobody is left to share.
    expect(state.canInvite).toBe(false);
    expect((await getCoParentState(second.id)).others[0]).toMatchObject({ parentId: parent.id, removable: false });
  });

  it("only the account whose own email was asked can accept, and a decline shares nothing", async () => {
    const { parent, children } = await family("b", 1);
    const asked = await person("b2", "Asked Person");
    const stranger = await person("b3", "Stranger Person");
    await inviteCoParent(parent.id, asked.email);
    const [request] = await listCoParentRequests(asked.id);
    expect(await listCoParentRequests(stranger.id)).toEqual([]);
    await expect(respondToCoParentInvite(stranger.id, request.inviteId, true)).rejects.toThrow(/no longer waiting/);
    await respondToCoParentInvite(asked.id, request.inviteId, false);
    await expect(assertParentOf(asked.id, children[0].id)).rejects.toThrow();
    expect(await listCoParentRequests(asked.id)).toEqual([]);
  });

  it("cannot be added by a kid, by someone with no kids, or as oneself", async () => {
    const { parent, children } = await family("c", 1);
    const lone = await person("c2", "No Kids");
    const other = await person("c3", "Other Adult");
    await expect(inviteCoParent(children[0].id, other.email)).rejects.toThrow(/child account/);
    await expect(inviteCoParent(lone.id, other.email)).rejects.toThrow(/Add a kid first/);
    await expect(inviteCoParent(parent.id, parent.email)).rejects.toThrow(/your own/);
    await expect(inviteCoParent(parent.id, "not an email")).rejects.toThrow(/email/);
    // A kid's own account cannot accept a request to be a parent.
    const kidWithEmail = await person("c4", "Teen Kid");
    await prisma.parentLink.create({ data: { parentId: other.id, childId: kidWithEmail.id, status: "ACCEPTED", respondedAt: new Date() } });
    await inviteCoParent(parent.id, kidWithEmail.email);
    const [request] = await listCoParentRequests(kidWithEmail.id);
    await expect(respondToCoParentInvite(kidWithEmail.id, request.inviteId, true)).rejects.toThrow(/managed by a parent/);
  });

  it("the parent who added them can remove them, the second parent can leave, and neither can remove the first", async () => {
    const { parent, children } = await family("d", 1);
    const second = await person("d2", "Second Dee");
    await inviteCoParent(parent.id, second.email);
    await respondToCoParentInvite(second.id, (await listCoParentRequests(second.id))[0].inviteId, true);
    // A kid with no email keeps a way in through the other parent, so the first parent's account is no longer their only one.
    expect(await managedChildrenOf(parent.id)).toEqual([]);
    // The second parent leaves: their links go, the first parent's stay.
    await removeCoParent(second.id, parent.id);
    await expect(assertParentOf(second.id, children[0].id)).rejects.toThrow();
    await assertParentOf(parent.id, children[0].id);
    expect((await managedChildrenOf(parent.id)).map((k) => k.id)).toEqual([children[0].id]);
    // Asked again and accepted, then removed by the first parent.
    await inviteCoParent(parent.id, second.email);
    await respondToCoParentInvite(second.id, (await listCoParentRequests(second.id))[0].inviteId, true);
    const outsider = await person("d3", "Out Sider");
    await expect(removeCoParent(outsider.id, second.id)).rejects.toBeInstanceOf(CoParentError);
    await removeCoParent(parent.id, second.id);
    await expect(assertParentOf(second.id, children[0].id)).rejects.toThrow();
    // The last parent of a kid with no email still cannot end the link.
    await expect(endParentLink(parent.id, children[0].id)).rejects.toThrow(/no email of their own/);
  });

  it("a request can be withdrawn, and the studio can add a second parent directly", async () => {
    const { parent, children } = await family("e", 2);
    const second = await person("e2", "Studio Added");
    await inviteCoParent(parent.id, "someone.new@example.com");
    const sent = (await getCoParentState(parent.id)).sent;
    expect(sent).toHaveLength(1);
    await cancelCoParentInvite(parent.id, sent[0].inviteId);
    expect((await getCoParentState(parent.id)).sent).toEqual([]);

    const admin = await person("eadmin", "Owner Admin", { role: "ADMIN" });
    expect(await adminAddCoParent(admin.id, parent.id, second.email)).toEqual({ name: "Studio Added", linked: 2 });
    for (const kid of children) await assertParentOf(second.id, kid.id);
    await expect(adminAddCoParent(admin.id, parent.id, second.email)).rejects.toThrow(/no kid a second parent can be added to/);
    await expect(adminAddCoParent(admin.id, parent.id, "nobody@example.com")).rejects.toThrow(/No account/);
    // The first parent can remove someone the studio added.
    await removeCoParent(parent.id, second.id);
    await expect(assertParentOf(second.id, children[0].id)).rejects.toThrow();
  });
});

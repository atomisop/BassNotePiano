import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerSession: async () => null, getServerAuthSession: async () => null, authOptions: {} }));
import { acceptPlanOffer, cancelPlanOffer, createPlanOffer, getPlanLinkContext, getPlanOfferView, renewPlanOfferLink, searchPlanLinkPeople } from "@/lib/planOffers";
import { respondToFamilyInvite } from "@/lib/familyInvites";
import { isManagedChildEmail } from "@/lib/planOfferRules";
import { weeklyTimeFacts } from "@/lib/planSetup";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("po");
const DAY = 86_400_000;
const ids: string[] = [];
const slotIds: string[] = [];
const offerIds: string[] = [];
let ownerId = "";

const etYmd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const weekdayIn = (days: number) => new Date(`${etYmd(new Date(Date.now() + days * DAY))}T12:00:00Z`).getUTCDay();
const tokenOf = (url: string) => url.split("/plan/")[1];

async function person(label: string, name: string, extra: Record<string, unknown> = {}) {
  const u = await makeUser(`${tag}${label}`, name, { emailVerified: new Date(), onboardedAt: new Date(), ...extra });
  ids.push(u.id);
  return u;
}

async function owner() {
  if (!ownerId) ownerId = (await person("owner", "Owner Person", { role: "ADMIN" })).id;
  return ownerId;
}

async function slot(daysAhead: number, startTime = "16:00") {
  const s = await prisma.classSchedule.create({ data: { dayOfWeek: weekdayIn(daysAhead), startTime, durationMin: 45, creditCost: 2, label: `${tag} ${slotIds.length}` } });
  slotIds.push(s.id);
  const next = weeklyTimeFacts(s, 0)!.nextClass!;
  return { scheduleId: s.id, chunkIndex: 0, firstClassDate: next };
}

async function make(email: string, term: string, details: unknown) {
  const made = await createPlanOffer(await owner(), { email, term, details });
  offerIds.push(made.id);
  return { ...made, token: tokenOf(made.url) };
}

afterAll(async () => {
  // Accounts this test made for children are linked to its parents.
  const kids = await prisma.parentLink.findMany({ where: { parentId: { in: ids } }, select: { childId: true } });
  const all = [...ids, ...kids.map((k) => k.childId)];
  await prisma.planOffer.deleteMany({ where: { id: { in: offerIds } } });
  await prisma.notification.deleteMany({ where: { userId: { in: all } } });
  await prisma.mailMessage.deleteMany({ where: { userId: { in: all } } }).catch(() => undefined);
  await prisma.classBooking.deleteMany({ where: { studentId: { in: all } } });
  await prisma.creditGrant.deleteMany({ where: { userId: { in: all } } });
  await prisma.zellePayment.deleteMany({ where: { userId: { in: all } } });
  await prisma.paymentPlan.deleteMany({ where: { userId: { in: all } } });
  await prisma.familyPlanGroup.deleteMany({ where: { payerId: { in: all } } });
  await prisma.familyInvite.deleteMany({ where: { OR: [{ payerId: { in: all } }, { inviteeId: { in: all } }] } });
  await prisma.parentLink.deleteMany({ where: { OR: [{ parentId: { in: all } }, { childId: { in: all } }] } });
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: all } }, { targetId: { in: [...all, ...offerIds] } }] } });
  await prisma.classSchedule.deleteMany({ where: { id: { in: slotIds } } });
  await prisma.user.deleteMany({ where: { id: { in: all } } });
});

describe("plan links", () => {
  it("renews a student whose finished plan still keeps their time: the link works for that time, starts at the chosen first class and opens the first bill", async () => {
    const stu = await person("renew", "Mesh Renew Tessema");
    const time = await slot(4, "13:00");
    // A finished 3 Month plan whose last credits are still live, so it still keeps this weekly time (the Meshesha case).
    const old = await prisma.paymentPlan.create({
      data: { userId: stu.id, cadence: "MIN_60_WEEKLY", term: "TERM_3", installmentAmountCents: 19999, creditsPerInstallment: 8, termMonths: 3, installmentsPaid: 3, nextDueDate: new Date(Date.now() - 20 * DAY), status: "COMPLETED", reservedScheduleId: time.scheduleId, reservedChunkIndex: 0 },
    });
    await prisma.creditGrant.create({ data: { userId: stu.id, source: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: old.id, creditsGranted: 8, creditsRemaining: 4, expiresAt: new Date(Date.now() + 5 * DAY) } });

    const ctx = await getPlanLinkContext(stu.email);
    expect(ctx.account?.id).toBe(stu.id);
    expect(ctx.slots.some((s) => s.scheduleId === time.scheduleId)).toBe(true);

    const later = new Date(Date.parse(`${time.firstClassDate}T00:00:00Z`) + 7 * DAY).toISOString().slice(0, 10);
    const link = await make(stu.email, "TERM_3", { kind: "SOLO", self: { ...time, firstClassDate: later } });
    expect(link.quote.perBillCents).toBe(19999);

    // Signed out: no plan details, only a masked address and a sign-in.
    const out = await getPlanOfferView(link.token, null);
    expect(out?.access.state).toBe("signed-out");
    expect(out?.people).toEqual([]);
    // The price (what they are signing up for) shows before sign-in; who and when wait for it.
    expect(out?.quote.perBillCents).toBe(19999);

    const ready = await getPlanOfferView(link.token, stu.id);
    expect(ready?.access.state).toBe("ready");
    expect(ready?.blocked).toBeNull();
    expect(ready?.quote.perBillCents).toBe(19999);

    expect(await acceptPlanOffer(link.token, stu.id, { agreed: false })).toEqual({ ok: false, error: "Tick the box to agree to the terms first." });
    const res = await acceptPlanOffer(link.token, stu.id, { agreed: true, expectedPerBillCents: 19999 });
    expect(res).toMatchObject({ ok: true });
    const plan = await prisma.paymentPlan.findFirstOrThrow({ where: { userId: stu.id, status: "ACTIVE" } });
    expect(plan.reservedScheduleId).toBe(time.scheduleId);
    expect(plan.term).toBe("TERM_3");
    expect(etYmd(plan.startsAt!)).toBe(later);
    const bill = await prisma.zellePayment.findFirstOrThrow({ where: { paymentPlanId: plan.id } });
    expect(res).toEqual({ ok: true, paymentId: bill.id });
    expect(bill.amountCents).toBe(19999);
    expect(bill.status).toBe("AWAITING_TRANSFER");

    const offer = await prisma.planOffer.findUniqueOrThrow({ where: { id: link.id } });
    expect(offer.status).toBe("ACCEPTED");
    expect(offer.termsAcceptedAt).not.toBeNull();
    expect(offer.paymentId).toBe(bill.id);
    expect((await getPlanOfferView(link.token, stu.id))?.payment?.id).toBe(bill.id);
    // Used once only.
    expect(await acceptPlanOffer(link.token, stu.id, { agreed: true })).toMatchObject({ ok: false });
    expect(await prisma.paymentPlan.count({ where: { userId: stu.id, status: "ACTIVE" } })).toBe(1);
  });

  it("is refused to every other account, and closed once canceled or renewed", async () => {
    const payer = await person("only", "Only Payer Person");
    const stranger = await person("stranger", "Some Stranger Person");
    const time = await slot(5, "17:00");
    const link = await make(payer.email, "MONTHLY", { kind: "SOLO", self: time });
    expect((await getPlanOfferView(link.token, stranger.id))?.access.state).toBe("wrong-account");
    expect((await getPlanOfferView(link.token, stranger.id))?.people).toEqual([]);
    expect(await acceptPlanOffer(link.token, stranger.id, { agreed: true })).toEqual({ ok: false, error: "This plan is for another email. Sign in with the email it was sent to." });
    expect(await acceptPlanOffer("not-a-real-token", payer.id, { agreed: true })).toMatchObject({ ok: false });

    const renewed = await renewPlanOfferLink(await owner(), link.id);
    expect(await getPlanOfferView(link.token, payer.id)).toBeNull();
    const fresh = tokenOf(renewed.url);
    expect((await getPlanOfferView(fresh, payer.id))?.access.state).toBe("ready");
    await cancelPlanOffer(await owner(), link.id);
    expect((await getPlanOfferView(fresh, payer.id))?.access.state).toBe("canceled");
    expect(await acceptPlanOffer(fresh, payer.id, { agreed: true })).toMatchObject({ ok: false });
    expect(await prisma.paymentPlan.count({ where: { userId: payer.id } })).toBe(0);
  });

  it("is closed once expired", async () => {
    const payer = await person("late", "Late Payer Person");
    const time = await slot(6, "18:00");
    const link = await make(payer.email, "MONTHLY", { kind: "SOLO", self: time });
    await prisma.planOffer.update({ where: { id: link.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await getPlanOfferView(link.token, payer.id))?.access.state).toBe("expired");
    expect(await acceptPlanOffer(link.token, payer.id, { agreed: true })).toMatchObject({ ok: false });
  });

  it("a parent with two children and no emails: makes two accounts the parent manages, links them, and opens one combined first payment at the group rate", async () => {
    const parent = await person("dad", "Johnny Haile");
    const a = await slot(3, "15:00");
    const b = await slot(3, "16:00");
    const link = await make(parent.email, "TERM_3", { kind: "PARENT", children: [{ name: "Abel Haile", email: "", ...a }, { name: "Sara Haile", email: "", ...b }], self: null });
    expect(link.quote.perBillCents).toBe(35998);

    const res = await acceptPlanOffer(link.token, parent.id, { agreed: true, expectedPerBillCents: 35998 });
    expect(res).toMatchObject({ ok: true });
    const links = await prisma.parentLink.findMany({ where: { parentId: parent.id }, include: { child: { select: { id: true, email: true, name: true, passwordHash: true } } } });
    expect(links.map((l) => l.status)).toEqual(["ACCEPTED", "ACCEPTED"]);
    expect(links.map((l) => l.child.name).sort()).toEqual(["Abel Haile", "Sara Haile"]);
    for (const l of links) {
      expect(isManagedChildEmail(l.child.email)).toBe(true);
      expect(l.child.passwordHash).toBeNull();
    }
    const plans = await prisma.paymentPlan.findMany({ where: { userId: { in: links.map((l) => l.child.id) } } });
    expect(plans).toHaveLength(2);
    expect(new Set(plans.map((p) => p.reservedScheduleId))).toEqual(new Set([a.scheduleId, b.scheduleId]));
    const start = await prisma.zellePayment.findFirstOrThrow({ where: { userId: parent.id, purpose: "FAMILY_PLAN_START" } });
    expect(start.amountCents).toBe(35998);
    expect(res).toEqual({ ok: true, paymentId: start.id });
    // A child with no email can only use the app through this parent: the link cannot be ended, by either side or the studio.
    const { endParentLink, ParentLinkError } = await import("@/lib/parentLinks");
    const { adminUnlinkParent } = await import("@/lib/adminGroupTools");
    await expect(endParentLink(parent.id, links[0].child.id)).rejects.toBeInstanceOf(ParentLinkError);
    await expect(adminUnlinkParent(await owner(), parent.id, links[0].id)).rejects.toThrow(/no email of their own/);
    expect(await prisma.parentLink.count({ where: { parentId: parent.id, status: "ACCEPTED" } })).toBe(2);
    // Nothing meant for a managed child is emailed anywhere.
    const childMail = await prisma.emailLog.findMany({ where: { to: { in: links.map((l) => l.child.email) } } });
    expect(childMail.every((m) => m.status === "SKIPPED")).toBe(true);
  });

  it("kids by first name only, with no email: two kids on two weekly times, and both plans start", async () => {
    const parent = await person("mom", "Marta Bekele");
    const a = await slot(4, "15:00");
    const b = await slot(4, "16:00");
    const link = await make(parent.email, "TERM_3", { kind: "PARENT", children: [{ name: "Noah", ...a }, { name: "Lily", ...b }], self: null });
    const res = await acceptPlanOffer(link.token, parent.id, { agreed: true, expectedPerBillCents: link.quote.perBillCents });
    expect(res).toMatchObject({ ok: true });
    const links = await prisma.parentLink.findMany({ where: { parentId: parent.id }, include: { child: { select: { id: true, email: true, name: true } } } });
    expect(links.map((l) => l.child.name).sort()).toEqual(["Lily", "Noah"]);
    expect(links.every((l) => l.status === "ACCEPTED" && isManagedChildEmail(l.child.email))).toBe(true);
    const plans = await prisma.paymentPlan.findMany({ where: { userId: { in: links.map((l) => l.child.id) } } });
    expect(new Set(plans.map((p) => p.reservedScheduleId))).toEqual(new Set([a.scheduleId, b.scheduleId]));
    // The kids' accounts never show in the "who pays" search; the parent does, by name, email or phone.
    expect((await searchPlanLinkPeople("Noah")).some((p) => links.some((l) => p.key === `account:${l.child.id}`))).toBe(false);
  });

  it("siblings on one weekly time share one class there: both are booked on a one-seat time, and nobody else can take it", async () => {
    const { approveZellePayment, submitZellePaymentReference } = await import("@/lib/payments");
    const { createParentPlans } = await import("@/lib/paymentPlans");
    const { OFFERED_PLAN_CADENCE } = await import("@/lib/classCreditPricing");
    const parent = await person("share", "Selam Tesfaye");
    const a = await slot(5, "15:00");
    const link = await make(parent.email, "TERM_3", { kind: "PARENT", children: [{ name: "Noah", ...a }, { name: "Lily", ...a }], self: null });
    const view = await getPlanOfferView(link.token, parent.id);
    expect(view?.people.map((p) => p.time)).toEqual([expect.stringContaining("together with Lily"), expect.stringContaining("together with Noah")]);
    const res = await acceptPlanOffer(link.token, parent.id, { agreed: true, expectedPerBillCents: link.quote.perBillCents });
    if (!res.ok || !res.paymentId) throw new Error("the link did not start");
    const kids = (await prisma.parentLink.findMany({ where: { parentId: parent.id }, select: { childId: true, child: { select: { email: true } } } }));
    const plans = await prisma.paymentPlan.findMany({ where: { userId: { in: kids.map((k) => k.childId) } } });
    expect(plans.map((p) => p.reservedScheduleId)).toEqual([a.scheduleId, a.scheduleId]);
    // Each kid has their own plan, at the price for two people less the shared class discount (10%): $161.99 each, not $179.99.
    expect(link.quote).toMatchObject({ perPersonCents: 17999, sharing: 2, sharedPersonCents: 16199, perBillCents: 32398 });
    expect(plans.map((p) => [p.installmentAmountCents, p.sharedClassListCents])).toEqual([[16199, 17999], [16199, 17999]]);
    expect((await prisma.zellePayment.findUniqueOrThrow({ where: { id: res.paymentId } })).amountCents).toBe(32398);

    await submitZellePaymentReference(parent.id, res.paymentId, { senderName: "Selam Tesfaye" });
    await approveZellePayment(res.paymentId, null);
    const classes = await prisma.classBooking.findMany({ where: { studentId: { in: kids.map((k) => k.childId) }, status: "SCHEDULED" }, orderBy: { scheduledAt: "asc" } });
    // Both kids have a class at each of the same moments.
    expect(classes.length).toBeGreaterThanOrEqual(2);
    const first = classes.filter((c) => c.scheduledAt.getTime() === classes[0].scheduledAt.getTime());
    expect(new Set(first.map((c) => c.studentId)).size).toBe(2);
    // The family holds the time's one seat: another student's plan link for it is refused.
    const other = await person("outsider", "Other Student");
    await expect(createPlanOffer(await owner(), { email: other.email, term: "TERM_3", details: { kind: "SOLO", self: a } })).rejects.toThrow();
    // The kids fight, so one goes to another day: both go back to the ordinary price by themselves, and the parent is told.
    const { setSharedClassDiscount } = await import("@/lib/adminPlanTools");
    const { moveWeeklyTime } = await import("@/lib/adminWeeklyTime");
    const [noah, lily] = plans;
    const b = await slot(6, "15:00");
    await moveWeeklyTime(lily.id, await owner(), { scheduleId: b.scheduleId, chunkIndex: 0 });
    const apart = await prisma.paymentPlan.findMany({ where: { id: { in: plans.map((p) => p.id) } } });
    expect(apart.map((p) => [p.installmentAmountCents, p.sharedClassListCents])).toEqual([[17999, null], [17999, null]]);
    expect((await prisma.notification.count({ where: { userId: parent.id, title: "Shared class discount ended" } })) + (await prisma.mailMessage.count({ where: { userId: parent.id, title: "Shared class discount ended" } }))).toBe(2);
    await expect(setSharedClassDiscount(await owner(), noah.id, false)).rejects.toThrow(/does not have/);
    // Back together: the studio puts Lily on the time her brother keeps (one seat for the family) and the discount returns by itself.
    await moveWeeklyTime(lily.id, await owner(), { scheduleId: a.scheduleId, chunkIndex: 0 });
    const together = await prisma.paymentPlan.findMany({ where: { id: { in: plans.map((p) => p.id) } } });
    expect(together.map((p) => [p.reservedScheduleId, p.installmentAmountCents, p.sharedClassListCents])).toEqual([[a.scheduleId, 16199, 17999], [a.scheduleId, 16199, 17999]]);
    expect((await prisma.notification.count({ where: { userId: parent.id, title: "Shared class discount added" } })) + (await prisma.mailMessage.count({ where: { userId: parent.id, title: "Shared class discount added" } }))).toBe(2);
    await expect(setSharedClassDiscount(await owner(), noah.id, true)).rejects.toThrow(/already/);
    // One kid's plan ends: the other has the class alone, so their discount ends too.
    const { cancelPaymentPlanBySelf } = await import("@/lib/paymentPlans");
    await cancelPaymentPlanBySelf(lily.userId, "SCHEDULE_CONFLICT", null, { byParentId: parent.id });
    const alone = await prisma.paymentPlan.findUniqueOrThrow({ where: { id: noah.id } });
    expect(alone.sharedClassListCents).toBeNull();

    // A parent choosing times themselves still gives each kid their own.
    const selfServe = await person("selfserve", "Self Serve");
    await expect(
      createParentPlans({ payerId: selfServe.id, cadence: OFFERED_PLAN_CADENCE, term: "TERM_3", zelleHandle: "z", includeSelf: false, children: kids.map((k) => ({ email: k.child.email, ...a })) }),
    ).rejects.toThrow(/same weekly time/);
  });

  it("the shared class discount can be turned on and off for someone on a plan of their own, and the price comes back exactly", async () => {
    const { setSharedClassDiscount } = await import("@/lib/adminPlanTools");
    const dad = await person("soloshare", "Kaleb Father");
    const link = await make(dad.email, "TERM_3", { kind: "SOLO", self: await slot(7, "15:00") });
    const res = await acceptPlanOffer(link.token, dad.id, { agreed: true });
    expect(res).toMatchObject({ ok: true });
    const plan = await prisma.paymentPlan.findFirstOrThrow({ where: { userId: dad.id } });
    expect(plan.installmentAmountCents).toBe(19999);
    expect(await setSharedClassDiscount(await owner(), plan.id, true)).toBe("$179.99");
    const on = await prisma.paymentPlan.findUniqueOrThrow({ where: { id: plan.id } });
    expect([on.installmentAmountCents, on.sharedClassListCents]).toEqual([17999, 19999]);
    // The unpaid bill at the old price is closed, so the next one is made at the new price.
    expect(await prisma.zellePayment.count({ where: { paymentPlanId: plan.id, status: "AWAITING_TRANSFER" } })).toBe(0);
    expect(await setSharedClassDiscount(await owner(), plan.id, false)).toBe("$199.99");
    const off = await prisma.paymentPlan.findUniqueOrThrow({ where: { id: plan.id } });
    expect([off.installmentAmountCents, off.listAmountCents, off.sharedClassListCents]).toEqual([19999, null, null]);
  });

  it("finds who pays by name, email or phone, and lists a class form sender with no account once", async () => {
    const digits = `555${String(Date.now()).slice(-7)}`;
    const payer = await person("find", `Zerihun ${tag}`, { phone: `+1${digits}` });
    const key = `account:${payer.id}`;
    expect((await searchPlanLinkPeople(`zerihun ${tag}`)).map((p) => p.key)).toContain(key);
    expect((await searchPlanLinkPeople(payer.email.slice(0, 12))).map((p) => p.key)).toContain(key);
    const byPhone = await searchPlanLinkPeople(`(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`);
    expect(byPhone.find((p) => p.key === key)).toMatchObject({ email: payer.email.toLowerCase(), source: "ACCOUNT", runningPlan: null });
    const contact = await prisma.contact.create({ data: { name: `Walkin ${tag}`, phone: "555 000 1111", email: null } });
    const again = await prisma.contact.create({ data: { name: `Zerihun ${tag} again`, email: payer.email } });
    try {
      // No email on file: listed, but a link cannot be made for them yet.
      expect((await searchPlanLinkPeople(`walkin ${tag}`)).find((p) => p.key === `contact:${contact.id}`)).toMatchObject({ email: null, source: "ADDED" });
      // The same person as their account: listed once.
      expect((await searchPlanLinkPeople(`zerihun ${tag}`)).filter((p) => p.email === payer.email.toLowerCase())).toHaveLength(1);
    } finally {
      await prisma.contact.deleteMany({ where: { id: { in: [contact.id, again.id] } } });
    }
    expect(await searchPlanLinkPeople("z")).toEqual([]);
  });

  it("takes back the child accounts it made when the plan cannot start, and the link stays open", async () => {
    const parent = await person("mom", "Hana Bekele");
    const other = await person("taker", "Time Taker Person");
    const a = await slot(2, "14:00");
    const link = await make(parent.email, "MONTHLY", { kind: "PARENT", children: [{ name: "Liya Bekele", email: "", ...a }], self: null });
    // Someone else's plan takes the time after the link was made.
    await prisma.paymentPlan.create({ data: { userId: other.id, cadence: "MIN_60_WEEKLY", term: "MONTHLY", installmentAmountCents: 22000, creditsPerInstallment: 8, termMonths: 1, nextDueDate: new Date(), reservedScheduleId: a.scheduleId, reservedChunkIndex: 0 } });
    const res = await acceptPlanOffer(link.token, parent.id, { agreed: true });
    expect(res).toMatchObject({ ok: false });
    expect(await prisma.parentLink.count({ where: { parentId: parent.id } })).toBe(0);
    expect(await prisma.user.count({ where: { name: "Liya Bekele", email: { endsWith: ".invalid" } } })).toBe(0);
    expect((await prisma.planOffer.findUniqueOrThrow({ where: { id: link.id } })).status).toBe("OPEN");
  });

  it("a child who already has an account says yes first; a link they turned down is never switched on by the plan link", async () => {
    const parent = await person("pa", "Pat Alemu");
    const kid = await person("kid", "Kidus Alemu");
    const other = await person("kid2", "Selam Alemu");
    const a = await slot(2, "11:00");
    const b = await slot(2, "12:00");
    const link = await make(parent.email, "MONTHLY", { kind: "PARENT", children: [{ name: "Kidus Alemu", email: kid.email, ...a }], self: null });

    const first = await acceptPlanOffer(link.token, parent.id, { agreed: true });
    expect(first).toEqual({ ok: false, waitingFor: ["Kidus Alemu"] });
    const pending = await prisma.parentLink.findUniqueOrThrow({ where: { parentId_childId: { parentId: parent.id, childId: kid.id } } });
    expect(pending.status).toBe("PENDING");
    expect((await prisma.planOffer.findUniqueOrThrow({ where: { id: link.id } })).status).toBe("OPEN");
    await prisma.parentLink.update({ where: { id: pending.id }, data: { status: "ACCEPTED", respondedAt: new Date() } });
    expect(await acceptPlanOffer(link.token, parent.id, { agreed: true })).toMatchObject({ ok: true });

    // Selam ended a link with this parent: the plan link asks again (the 30 day rule still applies) and never turns it on itself.
    await prisma.parentLink.create({ data: { parentId: parent.id, childId: other.id, status: "DECLINED", respondedAt: new Date() } });
    const second = await make(parent.email, "MONTHLY", { kind: "PARENT", children: [{ name: "Selam Alemu", email: other.email, ...b }], self: null });
    expect(await acceptPlanOffer(second.token, parent.id, { agreed: true, expectedPerBillCents: 1 })).toMatchObject({ ok: false });
    expect((await prisma.parentLink.findUniqueOrThrow({ where: { parentId_childId: { parentId: parent.id, childId: other.id } } })).status).toBe("DECLINED");
    expect(await prisma.paymentPlan.count({ where: { userId: other.id } })).toBe(0);
  });

  it("a child account a parent manages cannot take a plan link for itself", async () => {
    const parent = await person("pb", "Pam Bekele");
    const kid = await person("kb", "Kal Bekele");
    await prisma.parentLink.create({ data: { parentId: parent.id, childId: kid.id, status: "ACCEPTED", respondedAt: new Date() } });
    const link = await make(kid.email, "MONTHLY", { kind: "SOLO", self: await slot(3, "10:00") });
    expect((await getPlanOfferView(link.token, kid.id))?.blocked).toMatch(/parent manages/);
    expect(await acceptPlanOffer(link.token, kid.id, { agreed: true })).toMatchObject({ ok: false });
  });

  it("a group: the others say yes first, then the payer's link starts it", async () => {
    const payer = await person("grp", "Group Payer Person");
    const friend = await person("friend", "Friend Member Person");
    const time = await slot(5, "19:00");
    const link = await make(payer.email, "TERM_3", { kind: "GROUP", members: [{ name: "Friend", email: friend.email }], self: time });

    const first = await acceptPlanOffer(link.token, payer.id, { agreed: true });
    expect(first).toEqual({ ok: false, waitingFor: ["Friend"] });
    expect((await prisma.planOffer.findUniqueOrThrow({ where: { id: link.id } })).status).toBe("OPEN");
    const invite = await prisma.familyInvite.findFirstOrThrow({ where: { payerId: payer.id, inviteeId: friend.id } });
    expect(invite.status).toBe("PENDING");
    await respondToFamilyInvite(friend.id, invite.id, true);

    const second = await acceptPlanOffer(link.token, payer.id, { agreed: true, expectedPerBillCents: link.quote.perBillCents });
    expect(second).toMatchObject({ ok: true });
    expect(await prisma.paymentPlan.count({ where: { userId: { in: [payer.id, friend.id] }, status: "ACTIVE" } })).toBe(2);
  });

  it("refuses a group member with no account when the link is made", async () => {
    const payer = await person("grp2", "Second Payer Person");
    const time = await slot(6, "20:00");
    await expect(createPlanOffer(await owner(), { email: payer.email, term: "TERM_3", details: { kind: "GROUP", members: [{ name: "Nobody", email: `${tag}nobody@example.com` }], self: time } })).rejects.toThrow(/no account yet/);
  });

  it("'Another time' in the builder puts a new weekly time on the schedule and hands it back ready to pick", async () => {
    const { addPlanLinkTime } = await import("@/lib/planOffers");
    const payer = await person("newtime", "New Time Person");
    const time = { dayOfWeek: 0, startTime: "02:35" };
    const first = await addPlanLinkTime(await owner(), payer.email, time);
    const made = first.context.slots.find((x) => x.key === first.key)!;
    slotIds.push(made.scheduleId);
    expect(first.created).toBe(true);
    expect(made).toMatchObject({ dayOfWeek: 0, chunkIndex: 0 });
    expect(made.dates.length).toBeGreaterThan(0);
    // Asking for the same time again finds it: no second window.
    const again = await addPlanLinkTime(await owner(), payer.email, time);
    expect(again).toMatchObject({ created: false, key: first.key });
    expect(await prisma.classSchedule.count({ where: { dayOfWeek: 0, startTime: "02:35", active: true } })).toBe(1);
    // The link can be made on it straight away.
    const link = await make(payer.email, "TERM_3", { kind: "SOLO", self: { scheduleId: made.scheduleId, chunkIndex: 0, firstClassDate: made.dates[0] } });
    expect(link.url).toContain("/plan/");
  });
});


import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ getServerSession: async () => null, getServerAuthSession: async () => null, authOptions: {} }));
import { bookClass, nextOccurrenceDates } from "@/lib/classSchedule";
import { adminCancelClassBooking } from "@/lib/classScheduleAdmin";
import { createPaymentPlan } from "@/lib/paymentPlans";
import { addBillingCycles } from "@/lib/billingCycle";
import { addKidByName, KidLoginError } from "@/lib/kidLogin";
import { isManagedChildEmail } from "@/lib/planOfferRules";
import { acceptPlanOffer, createPlanOffer } from "@/lib/planOffers";
import { weeklyTimeFacts } from "@/lib/planSetup";
import { createNotification } from "@/lib/notifications";
import { makeUser, newTag, prisma } from "./helpers";

const tag = newTag("fr");
const DAY = 86_400_000;
const ms = (d: Date) => d.getTime();
const users: string[] = [];
const schedules: string[] = [];
let mon: { id: string };
let wed: { id: string };
let fri: { id: string };

async function person(label: string, name: string, extra: Record<string, unknown> = {}) {
  const u = await makeUser(`${tag}${label}`, name, { emailVerified: new Date(), onboardedAt: new Date(), ...extra });
  users.push(u.id);
  return u;
}

async function runningPlan(userId: string) {
  const p = await prisma.paymentPlan.create({
    data: { userId, cadence: "MIN_60_WEEKLY", term: "MONTHLY", installmentAmountCents: 22000, creditsPerInstallment: 8, termMonths: 1, installmentsPaid: 1, nextDueDate: new Date(Date.now() + 20 * DAY), status: "ACTIVE" },
  });
  await prisma.creditGrant.create({ data: { userId, source: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: p.id, creditsGranted: 8, creditsRemaining: 8, expiresAt: new Date(Date.now() + 20 * DAY) } });
  return p;
}

beforeAll(async () => {
  mon = await prisma.classSchedule.create({ data: { dayOfWeek: 1, startTime: "09:00", durationMin: 45, creditCost: 2, label: `${tag} Monday` } });
  wed = await prisma.classSchedule.create({ data: { dayOfWeek: 3, startTime: "09:00", durationMin: 45, creditCost: 2, label: `${tag} Wednesday` } });
  fri = await prisma.classSchedule.create({ data: { dayOfWeek: 5, startTime: "09:00", durationMin: 45, creditCost: 2, label: `${tag} Friday` } });
  schedules.push(mon.id, wed.id, fri.id);
});

afterAll(async () => {
  const kids = await prisma.parentLink.findMany({ where: { parentId: { in: users } }, select: { childId: true } });
  const all = [...users, ...kids.map((k) => k.childId)];
  await prisma.notification.deleteMany({ where: { userId: { in: all } } });
  await prisma.mailMessage.deleteMany({ where: { userId: { in: all } } }).catch(() => undefined);
  await prisma.classBooking.deleteMany({ where: { studentId: { in: all } } });
  await prisma.creditGrant.deleteMany({ where: { userId: { in: all } } });
  await prisma.zellePayment.deleteMany({ where: { userId: { in: all } } });
  await prisma.paymentPlan.deleteMany({ where: { userId: { in: all } } });
  await prisma.parentLink.deleteMany({ where: { OR: [{ parentId: { in: all } }, { childId: { in: all } }] } });
  await prisma.planOffer.deleteMany({ where: { email: { contains: tag } } });
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: all } }, { targetId: { in: all } }] } });
  await prisma.rateLimitEvent.deleteMany({ where: { key: { contains: tag } } }).catch(() => undefined);
  await prisma.classSchedule.deleteMany({ where: { id: { in: schedules } } });
  await prisma.user.deleteMany({ where: { id: { in: all } } });
});

describe("a class the studio cancels", () => {
  it("keeps its credit past the end of the cycle, and the student can book it as a makeup in a week that already has a class", async () => {
    const stu = await person("sc", "Sam Cancel", { classCredits: 8 });
    await runningPlan(stu.id);
    const monDates = nextOccurrenceDates(1, 8);
    const wedDates = nextOccurrenceDates(3, 8);
    const m = monDates[1];
    const w = wedDates.find((d) => ms(d) - ms(m) === 2 * DAY)!;
    // Without a kept credit, a second class that week is refused (the weekly rule).
    await bookClass(stu.id, mon.id, ms(m), 0, 2);
    await expect(bookClass(stu.id, wed.id, ms(w), 0, 2)).rejects.toThrow(/one class a week/);

    const booked = await prisma.classBooking.findFirstOrThrow({ where: { studentId: stu.id, status: "SCHEDULED" } });
    await adminCancelClassBooking(booked.id);
    const grants = await prisma.creditGrant.findMany({ where: { userId: stu.id }, orderBy: { createdAt: "asc" } });
    expect(grants.find((g) => g.expiresAt !== null)?.creditsRemaining).toBe(6);
    expect(grants.find((g) => g.expiresAt === null)).toMatchObject({ creditsGranted: 2, creditsRemaining: 2 });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: stu.id } })).classCredits).toBe(8);
    const notice = await prisma.notification.findFirst({ where: { userId: stu.id, type: "LESSON_BOOKING_CANCELED" } });
    expect(notice?.body).toMatch(/does not expire/);

    // The makeup: a class in a week that has one is allowed while a kept credit is there.
    await bookClass(stu.id, mon.id, ms(m), 0, 2).catch(() => undefined);
    await bookClass(stu.id, wed.id, ms(w), 0, 2);
    // One kept class is one makeup: a third class that week is refused again.
    const f = nextOccurrenceDates(5, 8).find((d) => ms(d) - ms(m) === 4 * DAY)!;
    await expect(bookClass(stu.id, fri.id, ms(f), 0, 2)).rejects.toThrow(/one class a week/);
  });
});

describe("carrying on after a finished plan", () => {
  it("takes the same weekly time the finished plan still keeps, and starts where the paid days end", async () => {
    const stu = await person("rn", "Rae Renew");
    const old = await prisma.paymentPlan.create({
      data: { userId: stu.id, cadence: "MIN_60_WEEKLY", term: "TERM_3", installmentAmountCents: 19999, creditsPerInstallment: 8, termMonths: 3, installmentsPaid: 3, nextDueDate: new Date(Date.now() - 10 * DAY), status: "COMPLETED", reservedScheduleId: fri.id, reservedChunkIndex: 0 },
    });
    await prisma.creditGrant.create({ data: { userId: stu.id, source: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: old.id, creditsGranted: 8, creditsRemaining: 4, expiresAt: new Date(Date.now() + 18 * DAY) } });
    const plan = await createPaymentPlan(stu.id, "MIN_60_WEEKLY", "TERM_3", "pay@studio.test", fri.id, 0);
    expect(plan.status).toBe("ACTIVE");
    expect(plan.startsAt?.getTime()).toBe(addBillingCycles(old.nextDueDate, 1).getTime());
    expect(plan.installmentPayments[0].status).toBe("AWAITING_TRANSFER");
  });

  it("is still refused a time someone else's finished plan keeps", async () => {
    const owner = await person("ow", "Otto Owner");
    const other = await person("ot", "Ola Other");
    const old = await prisma.paymentPlan.create({
      data: { userId: owner.id, cadence: "MIN_60_WEEKLY", term: "TERM_3", installmentAmountCents: 19999, creditsPerInstallment: 8, termMonths: 3, installmentsPaid: 3, nextDueDate: new Date(Date.now() - 10 * DAY), status: "COMPLETED", reservedScheduleId: mon.id, reservedChunkIndex: 0 },
    });
    await prisma.creditGrant.create({ data: { userId: owner.id, source: "PAYMENT_PLAN_INSTALLMENT", paymentPlanId: old.id, creditsGranted: 8, creditsRemaining: 4, expiresAt: new Date(Date.now() + 18 * DAY) } });
    await expect(createPaymentPlan(other.id, "MIN_60_WEEKLY", "TERM_3", "pay@studio.test", mon.id, 0)).rejects.toThrow();
  });
});

describe("Parent mode: a kid by name", () => {
  it("makes a profile the parent manages, linked at once, and refuses a repeat or a child account", async () => {
    const parent = await person("kp", "Kay Parent");
    const kid = await addKidByName(parent.id, "Lily  Parent");
    const made = await prisma.user.findUniqueOrThrow({ where: { id: kid.id } });
    expect(isManagedChildEmail(made.email)).toBe(true);
    expect(made.name).toBe("Lily Parent");
    expect(await prisma.parentLink.findFirst({ where: { parentId: parent.id, childId: kid.id, status: "ACCEPTED" } })).toBeTruthy();
    await expect(addKidByName(parent.id, "Lily Parent")).rejects.toBeInstanceOf(KidLoginError);
    await expect(addKidByName(parent.id, "Lily")).rejects.toBeInstanceOf(KidLoginError);
    await expect(addKidByName(kid.id, "Tiny Parent")).rejects.toBeInstanceOf(KidLoginError);
  });
});

describe("a managed kid's class notices", () => {
  it("reach the parent once, named, but not when the parent made the change themselves", async () => {
    const parent = await person("np", "Nia Parent");
    const kid = await addKidByName(parent.id, "Abel Parent");
    await createNotification({ userId: kid.id, type: "LESSON_BOOKING_CANCELED", title: "A class was canceled", emailCategory: "classes" });
    await createNotification({ userId: kid.id, type: "LESSON_BOOKING_CONFIRMED", title: "A class was booked for you", emailCategory: "classes", actorId: parent.id });
    const toParent = await prisma.notification.findMany({ where: { userId: parent.id }, select: { title: true } });
    expect(toParent.map((n) => n.title)).toEqual(["Abel: A class was canceled"]);
  });
});

describe("a plan link payer", () => {
  it("comes out of accepting set up, with a username, so no wizard stands between them and the app", async () => {
    const owner = await person("own", "Owner Studio", { role: "ADMIN" });
    const payer = await person("pl", "Pia Link", { onboardedAt: null, username: null });
    const sat = await prisma.classSchedule.create({ data: { dayOfWeek: 6, startTime: "09:00", durationMin: 45, creditCost: 2, label: `${tag} Saturday` } });
    schedules.push(sat.id);
    const made = await createPlanOffer(owner.id, { email: payer.email, term: "MONTHLY", details: { kind: "SOLO", self: { scheduleId: sat.id, chunkIndex: 0, firstClassDate: weeklyTimeFacts(sat, 0)!.nextClass! } } });
    const token = made.url.split("/plan/")[1];
    expect(await acceptPlanOffer(token, payer.id, { agreed: true })).toMatchObject({ ok: true });
    const after = await prisma.user.findUniqueOrThrow({ where: { id: payer.id } });
    expect(after.onboardedAt).not.toBeNull();
    expect(after.username).toBeTruthy();
    await prisma.planOffer.delete({ where: { id: made.id } });
  });
});

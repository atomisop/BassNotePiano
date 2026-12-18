import { describe, expect, it } from "vitest";
import { describeLockedScale, gettingStartedStep } from "@/lib/lockedScale";

const base = { lockedBecause: "not-yet-approved" as const, slug: "natural-minor", previousTitle: "Scale 1: The Major Scale" };

describe("describeLockedScale", () => {
  it("sends a student with no plan to the plans", () => {
    const m = describeLockedScale({ ...base, lockedBecause: "no-plan", next: { state: "ALL_UNLOCKED" } });
    expect(m.primary?.href).toBe("/billing/plans");
    expect(m.canAsk).toBe(false);
  });
  it("names the unfinished scale and links to it", () => {
    const m = describeLockedScale({ ...base, next: { state: "NEEDS_CHECKLIST", nextSlug: "natural-minor", previousSlug: "major-scale" } });
    expect(m.lines.join(" ")).toContain("The Major Scale");
    expect(m.primary?.href).toBe("/scales/major-scale");
    expect(m.canAsk).toBe(false);
  });
  it("gives the earliest release date when only the weekly pacing is left", () => {
    const m = describeLockedScale(
      { ...base, next: { state: "WAITING_PACE", nextSlug: "natural-minor", availableAt: Date.UTC(2026, 9, 14, 12) } },
      "en-US",
    );
    expect(m.heading).toContain("October 14");
    expect(m.canAsk).toBe(false);
  });
  it("lets a ready student ask the teacher", () => {
    const m = describeLockedScale({ ...base, next: { state: "READY", nextSlug: "natural-minor" } });
    expect(m.canAsk).toBe(true);
  });
  it("says a scale further ahead simply comes later", () => {
    const m = describeLockedScale({ ...base, next: { state: "READY", nextSlug: "some-other-scale" } });
    expect(m.heading).toBe("This scale comes later");
    expect(m.canAsk).toBe(false);
  });
});

describe("gettingStartedStep", () => {
  it("points someone with no access (trial over) at a plan, or a word with an instructor", () => {
    const s = gettingStartedStep({ kind: "NONE" });
    expect(s?.href).toBe("/billing/plans");
    expect(s?.secondary?.href).toBe("/classes");
    // Class applications were removed (2026-11-09): nothing is "being reviewed" any more.
    expect(`${s?.action} ${s?.detail}`).not.toMatch(/apply|application|review/i);
  });
  it("says the free trial ended, and what is kept, when it ran out (U6)", () => {
    const s = gettingStartedStep({ kind: "NONE", trialEnded: true });
    expect(s?.action).toBe("Your free trial ended");
    expect(s?.detail).toMatch(/progress/);
    expect(s?.href).toBe("/billing/plans");
  });
  it("a locked scale after the trial says the trial ended instead of only pointing at plans", () => {
    const m = describeLockedScale({ ...base, lockedBecause: "no-plan", trialEnded: true, next: { state: "ALL_UNLOCKED" } });
    expect(m.heading).toBe("Your free trial ended");
    expect(m.primary?.href).toBe("/billing/plans");
  });
  it("stays out of the way of anyone with access", () => {
    for (const kind of ["ADMIN", "PAID", "COMPED", "TRIAL"] as const) expect(gettingStartedStep({ kind })).toBeNull();
  });
});

describe("Home for a parent", () => {
  it("never pitches a free trial to a parent who only manages children: it opens Parent mode", () => {
    const one = gettingStartedStep({ kind: "NONE", children: 1 });
    expect(one?.href).toBe("/parent");
    expect(one?.action).toBe("Your child's classes");
    expect(`${one?.cta} ${one?.detail}`).not.toMatch(/trial/i);
    expect(gettingStartedStep({ kind: "NONE", children: 2 })?.action).toBe("Your children's classes");
  });
  it("a parent learning too (with access) is not given the parent step", () => {
    expect(gettingStartedStep({ kind: "PAID", children: 2 })).toBeNull();
  });
});

describe("Home for a plan waiting for its first payment (U-pay1)", () => {
  const first = { planName: "6 Months", amountCents: 17999, heldUntil: new Date("2026-12-13T17:00:00Z") };
  it("names the plan, the amount and the hold deadline, with Pay $X as the button", () => {
    const s = gettingStartedStep({ kind: "NONE", firstPayment: first });
    expect(s?.action).toContain("6 Months");
    expect(s?.cta).toBe("Pay $179.99");
    expect(s?.detail).toContain("$179.99");
    expect(s?.detail).toContain("Dec 13");
    expect(s?.href).toBe("/billing/plans");
  });
  it("also shows during the trial, since the weekly time is let go", () => {
    expect(gettingStartedStep({ kind: "TRIAL", firstPayment: first })?.cta).toBe("Pay $179.99");
  });
  it("never asks a member to pay what someone else pays, and says a sent payment is being checked", () => {
    const member = gettingStartedStep({ kind: "NONE", firstPayment: { ...first, payerName: "Ana Ruiz" } });
    expect(member?.cta).not.toMatch(/Pay/);
    expect(member?.detail).toContain("Ana Ruiz");
    const sent = gettingStartedStep({ kind: "NONE", firstPayment: { ...first, sent: true } });
    expect(sent?.cta).not.toMatch(/Pay/);
  });
  it("leaves anyone with paid access alone", () => {
    expect(gettingStartedStep({ kind: "PAID", firstPayment: first })).toBeNull();
  });
});

describe("Home with an existing plan", () => {
  it("keeps an active plan visible when lesson access lapses", () => {
    const next = gettingStartedStep({ kind: "NONE", hasActivePlan: true, trialEnded: true });
    expect(next).toMatchObject({ href: "/billing/plans", cta: "View my plan" });
    expect(gettingStartedStep({ kind: "NONE", hasActivePlan: true, children: 1 })?.secondary?.href).toBe("/parent");
  });
});

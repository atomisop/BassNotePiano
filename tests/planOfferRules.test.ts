import { describe, expect, it } from "vitest";
import { DEFAULT_PRICING } from "@/lib/classCreditPricing";
import { isManagedChildEmail, managedChildEmail, offerAccess, offerPeoplePriceLine, parsePlanOfferDetails, planLinkSearchTerms, quotePlanOffer, sharedOfferTimes } from "@/lib/planOfferRules";

const slot = (id: string, date = "2027-01-02") => ({ scheduleId: id, chunkIndex: 0, firstClassDate: date });

describe("parsePlanOfferDetails", () => {
  it("takes one person with a weekly time", () => {
    expect(parsePlanOfferDetails({ kind: "SOLO", self: slot("a") }, "x@y.com")).toEqual({ kind: "SOLO", self: slot("a") });
  });

  it("needs a time and a first class", () => {
    expect(parsePlanOfferDetails({ kind: "SOLO", self: { scheduleId: "a", chunkIndex: 0 } }, "x@y.com")).toEqual({ error: "Pick the first class for them." });
    expect(parsePlanOfferDetails({ kind: "SOLO" }, "x@y.com")).toEqual({ error: "Pick a weekly time for them." });
  });

  it("takes siblings who share a surname, with or without an email", () => {
    const out = parsePlanOfferDetails(
      { kind: "PARENT", children: [{ name: "Abel  Haile ", email: "", ...slot("a") }, { name: "Sara Haile", email: "Sara@Mail.com", ...slot("b") }], self: null },
      "dad@mail.com",
    );
    expect(out).toEqual({
      kind: "PARENT",
      children: [
        { name: "Abel Haile", email: null, ...slot("a") },
        { name: "Sara Haile", email: "sara@mail.com", ...slot("b") },
      ],
      self: null,
    });
  });

  it("takes a child by first name alone, with no email", () => {
    expect(parsePlanOfferDetails({ kind: "PARENT", children: [{ name: " Abel ", ...slot("a") }, { name: "Sara", email: null, ...slot("b") }] }, "d@m.com")).toEqual({
      kind: "PARENT",
      children: [
        { name: "Abel", email: null, ...slot("a") },
        { name: "Sara", email: null, ...slot("b") },
      ],
      self: null,
    });
  });

  it("refuses a child with no name, the parent's own email, and the same child twice", () => {
    expect(parsePlanOfferDetails({ kind: "PARENT", children: [{ name: "  ", ...slot("a") }] }, "d@m.com")).toEqual({ error: "Write child 1's name." });
    expect(parsePlanOfferDetails({ kind: "PARENT", children: [{ name: "123", ...slot("a") }] }, "d@m.com")).toEqual({ error: "Write 123's name." });
    expect(parsePlanOfferDetails({ kind: "PARENT", children: [{ name: "Abel Haile", email: "D@m.com", ...slot("a") }] }, "d@m.com")).toEqual({ error: "Abel Haile needs their own email, or none." });
    expect(parsePlanOfferDetails({ kind: "PARENT", children: [{ name: "Abel Haile", ...slot("a") }, { name: "abel haile", ...slot("b") }] }, "d@m.com")).toEqual({ error: "Two children have the same name." });
    expect(parsePlanOfferDetails({ kind: "PARENT", children: [] }, "d@m.com")).toEqual({ error: "Add at least one child." });
  });

  it("lets the owner put siblings (and the parent) on one weekly time, and says who shares it", () => {
    const out = parsePlanOfferDetails({ kind: "PARENT", children: [{ name: "Noah", ...slot("a") }, { name: "Lily", ...slot("a") }, { name: "Max", ...slot("b") }], self: slot("a") }, "d@m.com");
    if ("error" in out) throw new Error(out.error);
    expect(sharedOfferTimes(out)).toEqual([{ key: "a:0", names: ["Noah", "Lily", "You"] }]);
    const apart = parsePlanOfferDetails({ kind: "PARENT", children: [{ name: "Noah", ...slot("a") }, { name: "Lily", ...slot("b") }] }, "d@m.com");
    if ("error" in apart) throw new Error(apart.error);
    expect(sharedOfferTimes(apart)).toEqual([]);
  });

  it("needs everyone else in a group to have an email, and not the payer's", () => {
    expect(parsePlanOfferDetails({ kind: "GROUP", members: [{ name: "Liya", email: "liya@m.com" }], self: slot("a") }, "p@m.com")).toEqual({
      kind: "GROUP",
      members: [{ name: "Liya", email: "liya@m.com" }],
      self: slot("a"),
    });
    expect(parsePlanOfferDetails({ kind: "GROUP", members: [{ name: "Liya", email: "" }], self: slot("a") }, "p@m.com")).toEqual({ error: "Write Liya's email. Everyone in a group needs their own account." });
    expect(parsePlanOfferDetails({ kind: "GROUP", members: [{ name: "Me", email: "P@m.com" }], self: slot("a") }, "p@m.com")).toEqual({ error: "Me has the same email as the person paying." });
  });

  it("refuses anything else", () => {
    expect(parsePlanOfferDetails(null, "x@y.com")).toEqual({ error: "Pick who the plan is for." });
    expect(parsePlanOfferDetails({ kind: "OTHER" }, "x@y.com")).toEqual({ error: "Pick who the plan is for." });
  });
});

describe("planLinkSearchTerms", () => {
  it("searches a name or an email as typed, and a phone number by its digits", () => {
    expect(planLinkSearchTerms("  Abel   Haile ")).toEqual({ text: "Abel Haile", digits: null });
    expect(planLinkSearchTerms("dad@mail.com")).toEqual({ text: "dad@mail.com", digits: null });
    expect(planLinkSearchTerms("(555) 123-4567")).toEqual({ text: "(555) 123-4567", digits: "5551234567" });
    expect(planLinkSearchTerms("+1 555 123")).toEqual({ text: "+1 555 123", digits: "1555123" });
    // A name with a number in it is not a phone number.
    expect(planLinkSearchTerms("abel99")).toEqual({ text: "abel99", digits: null });
  });

  it("waits for two characters", () => {
    expect(planLinkSearchTerms("a")).toBeNull();
    expect(planLinkSearchTerms(null)).toBeNull();
  });
});

describe("quotePlanOffer", () => {
  it("is the solo price for one person", () => {
    const q = quotePlanOffer({ kind: "SOLO", self: slot("a") }, "TERM_3", DEFAULT_PRICING);
    expect(q).toEqual({ perPersonCents: 19999, people: 1, perBillCents: 19999, bills: 3, totalCents: 59997, sharing: 0, sharedPersonCents: 19999, breakdown: { regularCents: 21999, discounts: [{ label: "3 Month plan (10% off)", cents: 2000 }] } });
  });

  it("is the group rate for a parent paying for two children", () => {
    const details = { kind: "PARENT" as const, children: [{ name: "Abel Haile", email: null, ...slot("a") }, { name: "Sara Haile", email: null, ...slot("b") }], self: null };
    expect(quotePlanOffer(details, "TERM_3", DEFAULT_PRICING)).toMatchObject({ perPersonCents: 17999, people: 2, perBillCents: 35998, bills: 3, totalCents: 107994, sharing: 0 });
    expect(quotePlanOffer(details, "TERM_6", DEFAULT_PRICING)).toMatchObject({ perPersonCents: 16499, people: 2, perBillCents: 32998, bills: 6, totalCents: 197988, sharing: 0 });
  });

  it("takes the shared class discount off each person who shares a weekly time, and says who pays what", () => {
    const kid = (name: string, id: string) => ({ name, email: null, ...slot(id) });
    const two = quotePlanOffer({ kind: "PARENT", children: [kid("Noah", "a"), kid("Lily", "a")], self: null }, "TERM_6", DEFAULT_PRICING);
    // $164.99 each becomes $147.99 each: $295.98 for the two instead of $329.98.
    expect(two).toMatchObject({ perPersonCents: 16499, sharing: 2, sharedPersonCents: 14799, perBillCents: 29598, totalCents: 177588 });
    expect(offerPeoplePriceLine(two)).toBe("2 people: 2 share a class at $147.99 each ($164.99 each on their own times).");
    // Every discount is named, and the lines add up to exactly what they pay.
    expect(two.breakdown).toEqual({
      regularCents: 43998,
      discounts: [
        { label: "6 Month plan (20% off)", cents: 8000 },
        { label: "Group of 2 (10% off)", cents: 3000 },
        { label: "Shared class, 2 people together (10% off)", cents: 3400 },
      ],
    });
    expect(two.breakdown.regularCents - two.breakdown.discounts.reduce((sum, d) => sum + d.cents, 0)).toBe(two.perBillCents);
    const three = quotePlanOffer({ kind: "PARENT", children: [kid("Noah", "a"), kid("Lily", "a"), kid("Max", "b")], self: null }, "TERM_6", DEFAULT_PRICING);
    expect(three.sharing).toBe(2);
    expect(three.perBillCents).toBe(three.sharedPersonCents * 2 + three.perPersonCents);
    expect(offerPeoplePriceLine(three)).toContain("and 1 at ");
    // Switched off in Billing > Prices: sharing a time changes no price.
    const off = quotePlanOffer({ kind: "PARENT", children: [kid("Noah", "a"), kid("Lily", "a")], self: null }, "TERM_6", { ...DEFAULT_PRICING, sharedClassDiscountRate: 0 });
    expect(off.perBillCents).toBe(32998);
    expect(offerPeoplePriceLine(off)).toBe("2 people at $164.99 each.");
  });

  it("is the solo price for a parent paying for one child", () => {
    const details = { kind: "PARENT" as const, children: [{ name: "Abel Haile", email: null, ...slot("a") }], self: null };
    expect(quotePlanOffer(details, "TERM_3", DEFAULT_PRICING).perBillCents).toBe(19999);
  });

  it("counts the payer in a group", () => {
    const q = quotePlanOffer({ kind: "GROUP", members: [{ name: "Liya", email: "l@m.com" }], self: slot("a") }, "TERM_3", DEFAULT_PRICING);
    expect(q.people).toBe(2);
    expect(q.perBillCents).toBe(35998);
  });
});

describe("managed child email", () => {
  it("is never a real address and is recognised", () => {
    const e = managedChildEmail("ABCDEF0123456789");
    expect(e).toBe("child-abcdef0123456789@managed.bassnotepiano.invalid");
    expect(isManagedChildEmail(e)).toBe(true);
    expect(isManagedChildEmail(e.toUpperCase())).toBe(true);
    expect(isManagedChildEmail("child@managed.bassnotepiano.com")).toBe(false);
    expect(isManagedChildEmail(null)).toBe(false);
  });
});

describe("offerAccess", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  const open = { status: "OPEN" as const, email: "Dad@Mail.com", expiresAt: new Date("2027-01-01T00:00:00Z"), acceptedById: null };
  it("shows the plan only to the account it was made for", () => {
    expect(offerAccess(open, null, now)).toEqual({ state: "signed-out" });
    expect(offerAccess(open, { id: "1", email: "dad@mail.com" }, now)).toEqual({ state: "ready" });
    expect(offerAccess(open, { id: "2", email: "other@mail.com" }, now)).toEqual({ state: "wrong-account" });
  });
  it("is closed once expired, canceled or taken", () => {
    expect(offerAccess({ ...open, expiresAt: now }, { id: "1", email: "dad@mail.com" }, now)).toEqual({ state: "expired" });
    expect(offerAccess({ ...open, status: "CANCELED" }, null, now)).toEqual({ state: "canceled" });
    expect(offerAccess({ ...open, status: "ACCEPTED", acceptedById: "1" }, { id: "1", email: "dad@mail.com" }, now)).toEqual({ state: "accepted" });
    expect(offerAccess({ ...open, status: "ACCEPTED", acceptedById: "1" }, { id: "2", email: "x@mail.com" }, now)).toEqual({ state: "accepted-by-other" });
    expect(offerAccess(null, null, now)).toEqual({ state: "gone" });
  });
});

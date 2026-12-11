import { describe, expect, it } from "vitest";
import { paySheetSummary } from "@/components/billing/planBillState";

const bill = (status: "AWAITING_TRANSFER" | "REJECTED" | "PENDING_REVIEW") => ({ status, amountCents: 17999, installmentNumber: 1, isBundle: false }) as never;

describe("paySheetSummary", () => {
  it("names the plan, the amount and the hold deadline for a first payment", () => {
    const line = paySheetSummary("3 Months", { installmentsPaid: 0, termMonths: 3, heldUntil: "2026-12-14T17:00:00.000Z" }, bill("AWAITING_TRANSFER"));
    expect(line).toBe("3 Months: first payment of $179.99. Your weekly time is held until Monday, December 14.");
  });
  it("leaves the date out when there is none, and says nothing for a renewal or a payment being checked", () => {
    expect(paySheetSummary("1 Month", { installmentsPaid: 0, termMonths: 1 }, bill("REJECTED"))).toBe("1 Month: first payment of $179.99.");
    expect(paySheetSummary("1 Month", { installmentsPaid: 2, termMonths: 6, heldUntil: null }, bill("AWAITING_TRANSFER"))).toBeNull();
    expect(paySheetSummary("1 Month", { installmentsPaid: 0, termMonths: 6 }, bill("PENDING_REVIEW"))).toBeNull();
  });
});

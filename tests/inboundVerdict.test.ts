import { describe, expect, it } from "vitest";
import { isSenderAuthenticated, parseMessageHeaders } from "@/lib/inboundEmail";

const SIG: [string, string] = ["DKIM-Signature", "v=1; d=student.com; b=x"];
const verdict = (pairs: [string, string][]) => isSenderAuthenticated(parseMessageHeaders(JSON.stringify([...pairs, SIG])), "ana@student.com", JSON.stringify([...pairs, SIG]));

describe("sender verdict headers", () => {
  it("passes when Mailgun's verdict is pass", () => {
    expect(verdict([["X-Mailgun-Dkim-Check-Result", "Pass"]])).toBe(true);
  });

  it("a forged pass written by the sender cannot hide Mailgun's real fail, in either order", () => {
    expect(verdict([["X-Mailgun-Dkim-Check-Result", "Pass"], ["X-Mailgun-Dkim-Check-Result", "Fail"]])).toBe(false);
    expect(verdict([["X-Mailgun-Dkim-Check-Result", "Fail"], ["X-Mailgun-Dkim-Check-Result", "Pass"]])).toBe(false);
  });

  it("no verdict is not a pass", () => {
    expect(verdict([])).toBe(false);
  });
});

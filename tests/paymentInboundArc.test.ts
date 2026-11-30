import { describe, expect, it } from "vitest";
import { checkForwardedBankMail, dkimSigningDomain, gmailSawBankSignature } from "@/lib/paymentInbound";

const headers = (arc: string) => JSON.stringify([["ARC-Authentication-Results", arc], ["Subject", "x"]]);

describe("what Gmail recorded about the bank's signature", () => {
  it("sees a passing signature from the sender's own domain on the first hop", () => {
    const h = headers("i=1; mx.google.com; dkim=pass header.i=@o.sofi.org header.s=s1 header.b=abc; spf=pass smtp.mailfrom=o.sofi.org");
    expect(gmailSawBankSignature(h, "no-reply@o.sofi.org")).toBe(true);
    expect(gmailSawBankSignature(h, "no-reply@notifications.o.sofi.org")).toBe(true);
  });
  it("does not for another domain, a failed result, a later hop, or no header", () => {
    expect(gmailSawBankSignature(headers("i=1; mx.google.com; dkim=pass header.i=@evil.example"), "no-reply@o.sofi.org")).toBe(false);
    expect(gmailSawBankSignature(headers("i=1; mx.google.com; dkim=fail header.i=@o.sofi.org"), "no-reply@o.sofi.org")).toBe(false);
    expect(gmailSawBankSignature(headers("i=2; mx.google.com; dkim=pass header.i=@o.sofi.org"), "no-reply@o.sofi.org")).toBe(false);
    expect(gmailSawBankSignature(null, "no-reply@o.sofi.org")).toBe(false);
    expect(gmailSawBankSignature("not json", "no-reply@o.sofi.org")).toBe(false);
  });
  it("is only a hint: a failed Mailgun check stays failed, with the hint attached", () => {
    const h = headers("i=1; mx.google.com; dkim=pass header.i=@o.sofi.org");
    const check = checkForwardedBankMail({ fromEmail: "no-reply@o.sofi.org", dkimResult: "fail", rawHeaders: h });
    expect(check.ok).toBe(false);
    expect(check.gmailSawBankSignature).toBe(true);
  });
});

describe("an email Mailgun gave no verdict on", () => {
  const signed = (arc: string, d = "o.sofi.org") => JSON.stringify([["DKIM-Signature", `v=1; a=rsa-sha256; d=${d}; s=x; b=abc`], ["ARC-Authentication-Results", arc]]);
  const arc = "i=1; mx.google.com; dkim=pass header.i=@o.sofi.org";
  it("is never trusted (every header left to read could be written by the sender), but carries Gmail's hint for the owner", () => {
    const check = checkForwardedBankMail({ fromEmail: "no-reply@o.sofi.org", dkimResult: undefined, rawHeaders: signed(arc) });
    expect(check).toMatchObject({ ok: false, gmailSawBankSignature: true });
    expect(check).not.toHaveProperty("soft");
  });
});

describe("a passing verdict on a message signed by more than one domain", () => {
  const two = JSON.stringify([
    ["DKIM-Signature", "v=1; a=rsa-sha256; d=attacker.example; s=s1; b=x"],
    ["DKIM-Signature", "v=1; a=rsa-sha256; d=sofi.org; s=bogus; b=y"],
  ]);
  it("is not trusted, because Mailgun's one verdict cannot say which signature passed", () => {
    const check = checkForwardedBankMail({ fromEmail: "no-reply@o.sofi.org", dkimResult: "Pass", rawHeaders: two });
    expect(check.ok).toBe(false);
    expect(check.reason).toMatch(/also signed by attacker\.example/);
  });
  it("is trusted when every signature belongs to the sender's domain", () => {
    const both = JSON.stringify([["DKIM-Signature", "d=o.sofi.org; s=a"], ["DKIM-Signature", "d=sofi.org; s=b"]]);
    expect(checkForwardedBankMail({ fromEmail: "no-reply@o.sofi.org", dkimResult: "Pass", rawHeaders: both }).ok).toBe(true);
  });
});

describe("a DKIM d= hidden inside another tag", () => {
  it("is not read as the signing domain, so the message is not trusted", () => {
    const sneaky = JSON.stringify([["DKIM-Signature", "v=1; a=rsa-sha256; x-note=a d=o.sofi.org; d=attacker.example; s=s1; b=x"]]);
    expect(dkimSigningDomain("v=1; a=rsa-sha256; x-note=a d=o.sofi.org; d=attacker.example; s=s1; b=x")).toBe("attacker.example");
    expect(checkForwardedBankMail({ fromEmail: "no-reply@o.sofi.org", dkimResult: "Pass", rawHeaders: sneaky }).ok).toBe(false);
  });
  it("treats two d= tags, or none, as unreadable", () => {
    expect(dkimSigningDomain("v=1; d=sofi.org; d=attacker.example; s=x")).toBe("(unreadable)");
    expect(dkimSigningDomain("v=1; s=x; b=y")).toBe("(unreadable)");
    expect(checkForwardedBankMail({ fromEmail: "no-reply@o.sofi.org", dkimResult: "Pass", rawHeaders: JSON.stringify([["DKIM-Signature", "v=1; d=sofi.org; d=attacker.example"]]) }).ok).toBe(false);
  });
});

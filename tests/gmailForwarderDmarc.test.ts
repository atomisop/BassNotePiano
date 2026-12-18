import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";

// The Gmail backup script (scripts/gmail-payment-forwarder.gs) is plain Apps Script, so its sender check is pulled out of the file and run here.
const source = readFileSync(join(__dirname, "..", "scripts", "gmail-payment-forwarder.gs"), "utf8").replace(/\r\n/g, "\n");
const start = source.indexOf("function gmailDmarcPassed(");
const end = source.indexOf("\n}\n", start) + 2;
const gmailDmarcPassed = new Function(`${source.slice(start, end)}; return gmailDmarcPassed;`)() as (header: string, from: string) => boolean;

const gmail = (verdict: string, extra = "") =>
  [
    "Delivered-To: owner@gmail.com",
    "ARC-Authentication-Results: i=1; mx.google.com;\r\n       dmarc=fail header.from=o.sofi.org",
    `Authentication-Results: mx.google.com;\r\n       dkim=pass header.i=@o.sofi.org;\r\n       ${verdict}`,
    "From: SoFi <no-reply@o.sofi.org>",
    extra,
  ]
    .filter(Boolean)
    .join("\r\n");

describe("the Gmail script's DMARC check", () => {
  it("passes Gmail's own pass for the sender's domain (a parent domain counts)", () => {
    expect(gmailDmarcPassed(gmail("dmarc=pass (p=REJECT) header.from=o.sofi.org"), "SoFi <no-reply@o.sofi.org>")).toBe(true);
    expect(gmailDmarcPassed(gmail("dmarc=pass (p=REJECT) header.from=sofi.org"), "no-reply@o.sofi.org")).toBe(true);
  });

  it("refuses a Gmail fail even when 'dmarc=pass' appears later in sender-written headers", () => {
    const forged = gmail("dmarc=fail (p=NONE) header.from=o.sofi.org", "Subject: You received money dmarc=pass header.from=o.sofi.org\r\nAuthentication-Results: mx.google.com; dmarc=pass header.from=o.sofi.org");
    expect(gmailDmarcPassed(forged, "SoFi <no-reply@o.sofi.org>")).toBe(false);
  });

  it("refuses a pass for another domain, and a first header not written by Google", () => {
    expect(gmailDmarcPassed(gmail("dmarc=pass header.from=attacker.example"), "SoFi <no-reply@o.sofi.org>")).toBe(false);
    expect(gmailDmarcPassed("Authentication-Results: evil.example; dmarc=pass header.from=o.sofi.org", "no-reply@o.sofi.org")).toBe(false);
  });

  it("ignores 'dmarc=pass header.from=' written by the sender into Gmail's own header (the envelope sender in spf=)", () => {
    const header = [
      "Authentication-Results: mx.google.com;\r\n       dkim=pass header.i=@attacker.example;\r\n       spf=pass (google.com: domain of dmarc=pass.header.from=o.sofi.org@attacker.example designates 1.2.3.4 as permitted sender) smtp.mailfrom=dmarc=pass.header.from=o.sofi.org@attacker.example;\r\n       dmarc=fail (p=NONE sp=NONE dis=NONE) header.from=o.sofi.org",
      "From: SoFi <no-reply@o.sofi.org>",
    ].join("\r\n");
    expect(gmailDmarcPassed(header, "SoFi <no-reply@o.sofi.org>")).toBe(false);
    const quoted = 'Authentication-Results: mx.google.com; spf=pass smtp.mailfrom="x;dmarc=pass header.from=o.sofi.org"@attacker.example; dmarc=fail header.from=o.sofi.org';
    expect(gmailDmarcPassed(quoted, "no-reply@o.sofi.org")).toBe(false);
  });
});

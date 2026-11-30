import { describe, expect, it } from "vitest";
import { inviteSenderName, registerInviteText } from "@/lib/registerInvite";

describe("the invitation email never carries free text from a student's name", () => {
  it("uses the first word of the name, letters only", () => {
    expect(inviteSenderName("Maya Lee")).toBe("Maya");
    expect(inviteSenderName("Security alert: verify at evil.example now")).toBe("Security");
    expect(inviteSenderName("José-María O'Neil")).toBe("José-María");
    expect(inviteSenderName("http://evil.example")).toBe("httpevilexample".slice(0, 24));
  });
  it("falls back when nothing readable is left", () => {
    expect(inviteSenderName("")).toBe("A student");
    expect(inviteSenderName("!!!")).toBe("A student");
    expect(inviteSenderName(null)).toBe("A student");
  });
  it("the subject is fixed", () => {
    expect(registerInviteText("Maya", "classes").subject).toBe("You are invited to Bass Note Piano");
    expect(registerInviteText("Maya", "parent").subject).toBe("You are invited to Bass Note Piano");
  });
});

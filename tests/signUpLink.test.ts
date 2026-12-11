import { describe, expect, it } from "vitest";
import { signUpPath, signUpTextBody, smsHref } from "@/lib/signUpLink";

describe("sign-up link fallback", () => {
  it("fills in the address", () => {
    expect(signUpPath(" Ann@Example.com ")).toBe("/register?email=ann%40example.com");
  });
  it("texts only a real-looking number", () => {
    expect(smsHref("(555) 201-3344", signUpTextBody("https://x/r"))).toBe(`sms:5552013344?&body=${encodeURIComponent("Create your Bass Note Piano account here: https://x/r")}`);
    expect(smsHref("", "hi")).toBeNull();
    expect(smsHref(null, "hi")).toBeNull();
  });
});

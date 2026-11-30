import { describe, expect, it } from "vitest";
import { canonicalEmail, sameInboxForSignIn } from "@/lib/canonicalEmail";

describe("canonicalEmail", () => {
  it("treats Gmail dots, plus tags and case as one inbox", () => {
    expect(canonicalEmail("A.b+promo@Gmail.com")).toBe("ab@gmail.com");
    expect(canonicalEmail("ab@googlemail.com")).toBe("ab@gmail.com");
  });
  it("keeps dots at other domains (a dot there can be another person) but drops a plus tag everywhere", () => {
    expect(canonicalEmail("j.doe@work.com")).toBe("j.doe@work.com");
    expect(canonicalEmail("J.Doe+x@Work.com")).toBe("j.doe@work.com");
    expect(canonicalEmail("sam+trial2@outlook.com")).toBe("sam@outlook.com");
    expect(canonicalEmail("sam+a+b@icloud.com")).toBe("sam@icloud.com");
  });
});

describe("sameInboxForSignIn", () => {
  it("is the exact address everywhere but Gmail", () => {
    expect(sameInboxForSignIn("Bob@Corp.example", "bob@corp.example")).toBe(true);
    expect(sameInboxForSignIn("bob+x@corp.example", "bob@corp.example")).toBe(false);
    expect(sameInboxForSignIn("sam@outlook.com", "sam+1@outlook.com")).toBe(false);
  });
  it("lets Gmail dots, plus tags and googlemail.com reach the same inbox", () => {
    expect(sameInboxForSignIn("j.doe+x@gmail.com", "jdoe@googlemail.com")).toBe(true);
    expect(sameInboxForSignIn("jdoe@gmail.com", "jdoe@corp.example")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { initialOpenSections } from "@/lib/personSections";

const ids = ["overview", "learning", "classes", "scheduler", "money", "support"] as const;

describe("initialOpenSections", () => {
  it("opens every section on a computer and only the first two on a phone", () => {
    expect([...initialOpenSections(ids, { phone: false, saved: () => null })]).toEqual([...ids]);
    expect([...initialOpenSections(ids, { phone: true, saved: () => null })]).toEqual(["overview", "learning"]);
  });
  it("follows what this device remembers per section", () => {
    const saved = (id: string) => (id === "money" ? "1" : id === "learning" ? "0" : null);
    expect([...initialOpenSections(ids, { phone: true, saved })]).toEqual(["overview", "money"]);
    expect([...initialOpenSections(ids, { phone: false, saved })]).toEqual(["overview", "classes", "scheduler", "money", "support"]);
  });
});

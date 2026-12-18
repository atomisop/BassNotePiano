import { describe, expect, it } from "vitest";
import { crumbsFor } from "@/components/layout/Breadcrumb";

describe("breadcrumb destinations", () => {
  it("goes directly to the roadmap without changing the lesson URL", () => {
    expect(crumbsFor("/scales/major-scale")).toEqual([
      { label: "Scales", href: "/roadmap" },
      { label: "Major scale", href: "/scales/major-scale" },
    ]);
  });

  it("directs billing parents to pages that exist", () => {
    expect(crumbsFor("/billing/receipt/c12345678901234567890").map((c) => c.href)).toEqual([
      "/billing/plans", "/billing/history",
    ]);
    expect(crumbsFor("/billing/history")[1].href).toBe("/billing/history");
  });
});

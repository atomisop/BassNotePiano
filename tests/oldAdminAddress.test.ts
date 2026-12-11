import { describe, expect, it } from "vitest";
import { movedAdminAddress } from "@/lib/oldAdminAddress";

const go = (path: string, query = "") => movedAdminAddress(path, new URLSearchParams(query));

describe("movedAdminAddress", () => {
  it("sends each merged page to the page that holds it now", () => {
    expect(go("/admin/today")).toBe("/admin/schedule?view=TODAY");
    expect(go("/admin/pricing")).toBe("/admin/payment-plans?section=prices");
    expect(go("/admin/scholarships")).toBe("/admin/payment-plans?section=scholarships");
    expect(go("/admin/discord")).toBe("/admin/lessons?section=discord");
    expect(go("/admin/roadmaps")).toBe("/admin/lessons?section=roadmaps");
    expect(go("/admin/data")).toBe("/admin/security?section=data");
    expect(go("/admin/activity")).toBe("/admin/security?section=activity");
    expect(go("/admin/employees")).toBe("/admin/users?filter=staff");
    expect(go("/admin/sent")).toBe("/admin/support?section=messages&tab=sent");
    expect(go("/admin/messages")).toBe("/admin/support?section=messages");
    expect(go("/admin/money-check")).toBe("/admin/payments?tab=check");
  });

  it("keeps the link's own parameters, its view parameter losing to the new page's", () => {
    expect(go("/admin/today", "day=2026-12-11")).toBe("/admin/schedule?day=2026-12-11&view=TODAY");
    expect(go("/admin/data", "tab=people&q=sam")).toBe("/admin/security?tab=people&q=sam&section=data");
    expect(go("/admin/messages", "to=a,b&tab=announcements")).toBe("/admin/support?to=a%2Cb&tab=announcements&section=messages");
    expect(go("/admin/sent", "tab=email")).toBe("/admin/support?section=messages&tab=sent");
    expect(go("/admin/activity", "user=u1&days=all")).toBe("/admin/security?user=u1&days=all&section=activity");
  });

  it("drops the framework's own request parameter", () => {
    expect(go("/admin/today", "_rsc=abc")).toBe("/admin/schedule?view=TODAY");
  });

  it("reads the old People addresses into the new filters", () => {
    expect(go("/admin/students", "q= sam@x.com ")).toBe("/admin/users?filter=classform&q=sam%40x.com");
    expect(go("/admin/contacts", "show=application")).toBe("/admin/users?filter=classform");
    expect(go("/admin/contacts", "show=added&q=Pat")).toBe("/admin/users?filter=added&q=Pat");
    expect(go("/admin/contacts")).toBe("/admin/users");
    expect(go("/admin/today/")).toBe("/admin/schedule?view=TODAY");
  });

  it("leaves every page that did not move alone", () => {
    for (const path of ["/admin", "/admin/schedule", "/admin/contacts/c1", "/admin/users/u1", "/admin/today/x", "/dashboard"]) expect(go(path)).toBeNull();
  });
});

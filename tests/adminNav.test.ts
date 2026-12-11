import { describe, expect, it } from "vitest";
import { ADMIN_HUBS, adminPlaceLabel, allAdminPages, hubWaiting, isAdminPath, locateAdminPage, splitHubPages } from "@/lib/adminNav";

describe("admin menu", () => {
  it("has six choices", () => {
    expect(ADMIN_HUBS.map((h) => h.label)).toEqual(["Overview", "Billing", "People", "Classes", "Inbox", "Setup"]);
  });

  it("lists every page once, so no page is missing and none is repeated", () => {
    const hrefs = allAdminPages().map((p) => p.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toHaveLength(9);
    // The pages the menu has now (2026-11-10: twelve pages became views of the page they belong with, so the menu is under ten pages).
    for (const href of ["/admin", "/admin/payments", "/admin/payment-plans", "/admin/users", "/admin/schedule", "/admin/lessons", "/admin/support", "/admin/settings", "/admin/security"]) {
      expect(hrefs).toContain(href);
    }
    // Their old addresses only redirect to the page that holds them.
    for (const href of ["/admin/scholarships", "/admin/employees", "/admin/roadmaps", "/admin/activity", "/admin/sent", "/admin/pricing", "/admin/money-check", "/admin/today", "/admin/discord", "/admin/messages", "/admin/data"]) expect(hrefs).not.toContain(href);
    // Applicants and Contacts are gone as pages: their addresses only redirect to the class form list on People (2026-11-10).
    expect(hrefs).not.toContain("/admin/students");
    expect(hrefs).not.toContain("/admin/contacts");
    expect(locateAdminPage("/admin/users")?.page).toMatchObject({ label: "People" });
    expect(locateAdminPage("/admin/users")?.page.more).toBeFalsy();
  });

  it("keeps each hub short enough for its tabs to fit across a phone", () => {
    for (const hub of ADMIN_HUBS) expect(hub.pages.length).toBeLessThanOrEqual(5);
    // Five only fit across a 320px phone while the labels stay short: 36 characters in all (measured: Settings, Security, Activity, Roadmaps and Data).
    // Pages under "More" are not tabs, so only the visible tabs plus the word More are measured.
    for (const hub of ADMIN_HUBS) {
      const { tabs, more } = splitHubPages(hub);
      const shown = tabs.length + (more.length ? 1 : 0);
      if (shown === 5) expect(tabs.reduce((n, p) => n + p.label.length, 0) + (more.length ? 4 : 0)).toBeLessThanOrEqual(36);
    }
  });
});

describe("locateAdminPage", () => {
  it("finds the hub and page for an address", () => {
    expect(locateAdminPage("/admin/payments")?.hub.id).toBe("billing");
    expect(locateAdminPage("/admin/schedule")?.hub.id).toBe("classes");
    expect(locateAdminPage("/admin/security")?.hub.id).toBe("setup");
  });
  it("never reads Payment Plans as Payments, or the Overview as everything", () => {
    expect(locateAdminPage("/admin/payment-plans")?.page.label).toBe("Plans");
    expect(locateAdminPage("/admin")?.hub.id).toBe("overview");
    expect(locateAdminPage("/admin/users")?.hub.id).toBe("people");
  });
  it("counts a student's own page as People", () => {
    expect(locateAdminPage("/admin/users/abc123")?.page.label).toBe("People");
  });
  it("lights the page that now holds an older address", () => {
    expect(locateAdminPage("/admin/contacts/abc123")?.page.label).toBe("People");
    expect(locateAdminPage("/admin/contacts")?.hub.id).toBe("people");
    expect(locateAdminPage("/admin/today")?.page.label).toBe("Schedule");
    expect(locateAdminPage("/admin/announcements")?.hub.id).toBe("inbox");
  });
  it("returns null for an address in no hub", () => {
    expect(locateAdminPage("/admin/unknown")).toBeNull();
    expect(locateAdminPage("/admin/paymentsx")).toBeNull();
  });
});

describe("hubWaiting", () => {
  it("adds what is waiting across a hub's pages and ignores the rest", () => {
    const billing = ADMIN_HUBS.find((h) => h.id === "billing")!;
    expect(hubWaiting(billing, { "/admin/payments": 3, "/admin/payment-plans": 2, "/admin/support": 9 })).toBe(5);
    expect(hubWaiting(billing, {})).toBe(0);
    expect(hubWaiting(billing, { "/admin/payments": -4 })).toBe(0);
  });
});

describe("splitHubPages", () => {
  it("keeps every page reachable: tabs plus More are the whole hub, and no section shows more than three tabs", () => {
    for (const hub of ADMIN_HUBS) {
      const { tabs, more } = splitHubPages(hub);
      expect([...tabs, ...more].map((p) => p.href).sort()).toEqual(hub.pages.map((p) => p.href).sort());
      expect(tabs.length).toBeLessThanOrEqual(3);
      expect(tabs.length).toBeGreaterThan(0);
    }
  });
  it("puts a page marked more under More (no page needs it now: the menu is nine pages)", () => {
    const hub = { id: "billing" as const, label: "Billing", pages: [{ href: "/a", label: "A" }, { href: "/b", label: "B", more: true }] };
    const { tabs, more } = splitHubPages(hub);
    expect(tabs.map((p) => p.href)).toEqual(["/a"]);
    expect(more.map((p) => p.href)).toEqual(["/b"]);
  });
});

describe("adminPlaceLabel", () => {
  it("names the section and the page on a phone, once when the section is one page", () => {
    expect(adminPlaceLabel("/admin/schedule")).toBe("Classes · Schedule");
    expect(adminPlaceLabel("/admin/today")).toBe("Classes · Schedule");
    expect(adminPlaceLabel("/admin/data")).toBe("Setup · System");
    expect(adminPlaceLabel("/admin/payment-plans")).toBe("Billing · Plans");
    expect(adminPlaceLabel("/admin/users/abc")).toBe("People");
    expect(adminPlaceLabel("/admin")).toBe("Overview");
    expect(adminPlaceLabel("/admin/unknown")).toBe("Overview");
  });
});

describe("isAdminPath", () => {
  it("is true only for admin addresses", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/users/1")).toBe(true);
    expect(isAdminPath("/administer")).toBe(false);
    expect(isAdminPath("/dashboard")).toBe(false);
  });
});

// The admin menu's shape: six hubs, each holding the related pages as tabs. Pure, so it is tested without a browser.
//
// Nine pages (it was twenty-one): related pages are views of one page, with `?section=` or `?tab=` pills.
// Seventeen pages used to be seventeen choices. Related ones now sit together (Billing holds Payments, Payment Plans and Pricing, and
// so on), so the menu is six items and the rest are one tap away inside the page. Every page keeps its own address, so a link in an
// email or a notification still opens exactly where it did.

export type AdminHubId = "overview" | "billing" | "people" | "classes" | "inbox" | "setup";

export interface AdminPage {
  href: string;
  /** The tab's name; it is also the page's own heading. Kept to one short word so a hub's tabs fit across a 320px phone (four,
      or five when one of them is as short as "Data"). */
  label: string;
  /** A page used now and then: it sits under the section's "More" tab instead of being a tab of its own. Still a page with its own
      address, still found by `locateAdminPage`, still counted by `hubWaiting`. */
  more?: boolean;
}

export interface AdminHub {
  id: AdminHubId;
  label: string;
  pages: AdminPage[];
}

export const ADMIN_HUBS: AdminHub[] = [
  { id: "overview", label: "Overview", pages: [{ href: "/admin", label: "Overview" }] },
  {
    id: "billing",
    label: "Billing",
    pages: [
      // Payments holds Unmatched emails, Class credits and the money Check; Plans holds Prices and Scholarships (2026-11-10).
      { href: "/admin/payments", label: "Payments" },
      { href: "/admin/payment-plans", label: "Plans" },
    ],
  },
  {
    id: "people",
    label: "People",
    // Accounts and Contacts are one list, and Staff is a view of it (2026-11-10).
    pages: [{ href: "/admin/users", label: "People" }],
  },
  {
    id: "classes",
    label: "Classes",
    pages: [
      // Schedule holds Today, Times, Requests, Attendance and Reserved; Lessons holds Roadmaps and Discord (2026-11-10).
      { href: "/admin/schedule", label: "Schedule" },
      { href: "/admin/lessons", label: "Lessons" },
    ],
  },
  {
    id: "inbox",
    label: "Inbox",
    // Chats and email threads, and Messages with what was Sent, are one page (2026-11-10).
    pages: [{ href: "/admin/support", label: "Inbox" }],
  },
  {
    id: "setup",
    label: "Setup",
    // System holds Activity and Data (2026-11-10).
    pages: [
      { href: "/admin/settings", label: "Settings" },
      { href: "/admin/security", label: "System" },
    ],
  },
];

/** What is waiting, by page address. Pages with nothing waiting have no entry. */
export type AdminNavBadges = Record<string, number>;

function matches(href: string, pathname: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Older addresses that still open a page of their own (a contact's detail page, Announcements) or redirect to one: each belongs to the
 * page that holds it now, so the menu lights the right section on them (T22: a contact's page lit Overview).
 */
const ADDRESS_HOME: [prefix: string, href: string][] = [
  ["/admin/contacts", "/admin/users"],
  ["/admin/students", "/admin/users"],
  ["/admin/employees", "/admin/users"],
  ["/admin/today", "/admin/schedule"],
  ["/admin/roadmaps", "/admin/lessons"],
  ["/admin/discord", "/admin/lessons"],
  ["/admin/messages", "/admin/support"],
  ["/admin/sent", "/admin/support"],
  ["/admin/announcements", "/admin/support"],
  ["/admin/activity", "/admin/security"],
  ["/admin/data", "/admin/security"],
  ["/admin/scholarships", "/admin/payment-plans"],
  ["/admin/pricing", "/admin/payment-plans"],
  ["/admin/money-check", "/admin/payments"],
];

/** The hub and page an address belongs to (a student's own page counts as Accounts), or null for an address that is in no hub. */
export function locateAdminPage(pathname: string): { hub: AdminHub; page: AdminPage } | null {
  const home = ADDRESS_HOME.find(([prefix]) => matches(prefix, pathname));
  if (home) pathname = home[1];
  let best: { hub: AdminHub; page: AdminPage } | null = null;
  for (const hub of ADMIN_HUBS) {
    for (const page of hub.pages) {
      if (!matches(page.href, pathname)) continue;
      // The longest address wins, so /admin/payment-plans is never read as /admin/payments.
      if (!best || page.href.length > best.page.href.length) best = { hub, page };
    }
  }
  return best;
}

/** Everything waiting inside a hub, for the number on its tile. */
export function hubWaiting(hub: AdminHub, badges: AdminNavBadges): number {
  return hub.pages.reduce((sum, page) => sum + Math.max(0, badges[page.href] ?? 0), 0);
}

/** Every page, once: a hub's pages are the menu's whole content, so nothing can be missing or listed twice. */
export function allAdminPages(): AdminPage[] {
  return ADMIN_HUBS.flatMap((hub) => hub.pages);
}

/** The tabs a section shows, and the pages tucked under "More". A section whose pages are all everyday ones has no More. */
export function splitHubPages(hub: AdminHub): { tabs: AdminPage[]; more: AdminPage[] } {
  return { tabs: hub.pages.filter((p) => !p.more), more: hub.pages.filter((p) => p.more) };
}

/**
 * Where you are, in words, for a phone (where no admin page shows a title): "Classes · Schedule", or just "People" when the section
 * is one page. An address in no section reads as the Overview, as the menu does.
 */
export function adminPlaceLabel(pathname: string): string {
  const located = locateAdminPage(pathname);
  if (!located) return ADMIN_HUBS[0].label;
  const { hub, page } = located;
  return hub.pages.length < 2 || page.label === hub.label ? hub.label : `${hub.label} · ${page.label}`;
}

/** Is this an admin address (the phone dock then shows the six sections instead of the student tabs)? */
export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

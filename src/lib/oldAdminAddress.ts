// Old admin addresses (pages merged into another page on 2026-11-10) answered by the middleware with a real 307 redirect, before
// the admin layout ever renders. A redirect from inside the page rendered the whole signed-in layout first and then threw it away,
// which loaded the app twice and made React throw error #310 on the way. Pure and edge safe, so it is tested without a server.
//
// The page files at the old addresses stay as a fallback (same targets), so a link still works if the middleware is ever skipped.

/** Every old address, the page that holds it now, and the parameters that pick its view there (they win over the link's own). */
const MOVED: Record<string, { to: string; set: Record<string, string> }> = {
  "/admin/today": { to: "/admin/schedule", set: { view: "TODAY" } },
  "/admin/pricing": { to: "/admin/payment-plans", set: { section: "prices" } },
  "/admin/scholarships": { to: "/admin/payment-plans", set: { section: "scholarships" } },
  "/admin/discord": { to: "/admin/lessons", set: { section: "discord" } },
  "/admin/roadmaps": { to: "/admin/lessons", set: { section: "roadmaps" } },
  "/admin/data": { to: "/admin/security", set: { section: "data" } },
  "/admin/activity": { to: "/admin/security", set: { section: "activity" } },
  "/admin/employees": { to: "/admin/users", set: { filter: "staff" } },
  "/admin/sent": { to: "/admin/support", set: { section: "messages", tab: "sent" } },
  "/admin/messages": { to: "/admin/support", set: { section: "messages" } },
  "/admin/money-check": { to: "/admin/payments", set: { tab: "check" } },
};

// Parameters the framework adds to its own requests; never carried to the new address.
const INTERNAL = new Set(["_rsc"]);

/**
 * The new address (path and query) for an old admin address, keeping every parameter the link carried, or null when the address
 * has not moved. `/admin/students` and `/admin/contacts` read their parameters into a different shape, so they are handled here too.
 */
export function movedAdminAddress(pathname: string, search: URLSearchParams): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const keep = new URLSearchParams();
  search.forEach((value, key) => {
    if (!INTERNAL.has(key)) keep.append(key, value);
  });

  if (path === "/admin/students") {
    const q = (keep.get("q") ?? "").trim().slice(0, 200);
    const out = new URLSearchParams({ filter: "classform" });
    if (q) out.set("q", q);
    return `/admin/users?${out.toString()}`;
  }
  if (path === "/admin/contacts") {
    const show = (keep.get("show") ?? "").toLowerCase();
    const filter = show === "application" ? "classform" : show === "added" ? "added" : "";
    const out = new URLSearchParams();
    if (filter) out.set("filter", filter);
    const q = keep.get("q");
    if (q) out.set("q", q);
    const query = out.toString();
    return `/admin/users${query ? `?${query}` : ""}`;
  }

  const move = MOVED[path];
  if (!move) return null;
  for (const key of Object.keys(move.set)) keep.delete(key);
  for (const [key, value] of Object.entries(move.set)) keep.set(key, value);
  return `${move.to}?${keep.toString()}`;
}

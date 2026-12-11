import { isAdminPath } from "@/lib/adminNav";

/** Where the owner's Admin switch goes: the page last open on that side in this tab, else the side's front page. */
const KEY = { admin: "bnp-view-last-admin", student: "bnp-view-last-student" } as const;
const FRONT = { admin: "/admin", student: "/dashboard" } as const;

/** Pages never worth returning to through the switch (sign-in steps, one-off screens). */
const SKIP = ["/onboarding", "/verify-phone", "/wrong-account", "/account-locked"];

/** The side a page belongs to, or null for a page the switch should not remember. Pure, for tests. */
export function viewSideOf(pathname: string): "admin" | "student" | null {
  if (!pathname.startsWith("/") || SKIP.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  return isAdminPath(pathname) ? "admin" : "student";
}

/** The page to open for a side, given what was remembered. Only a same-site path on that side is trusted. Pure, for tests. */
export function pickViewTarget(side: "admin" | "student", remembered: string | null): string {
  if (remembered && remembered.startsWith("/") && !remembered.startsWith("//") && viewSideOf(remembered.split(/[?#]/)[0]) === side) return remembered;
  return FRONT[side];
}

export function rememberViewPage(pathname: string): void {
  const side = viewSideOf(pathname);
  if (!side) return;
  try {
    sessionStorage.setItem(KEY[side], pathname + window.location.search);
  } catch {
    // Storage off: the switch just opens the front page.
  }
}

export function adminViewTarget(toAdmin: boolean): string {
  const side = toAdmin ? "admin" : "student";
  let remembered: string | null = null;
  try {
    remembered = sessionStorage.getItem(KEY[side]);
  } catch {
    remembered = null;
  }
  return pickViewTarget(side, remembered);
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "@/components/ui/appIcons";
import { locateAdminPage } from "@/lib/adminNav";

// Where you are, in the top bar of a wide screen: "Bass Note Piano > Lessons". Names come from this one list; an address
// not in it shows its own words with the first letter capitalized, and ids in an address (long random strings) are skipped.
const SECTION_NAMES: Record<string, string> = {
  dashboard: "Home",
  roadmap: "Roadmap",
  mail: "Mail",
  streak: "Practice history",
  leaderboard: "Leaderboard",
  receipt: "Receipt",
  piano: "Piano practice",
  practice: "Practice",
  lessons: "Lessons", // the same word as the page title and the menu (audit G18)
  friends: "Friends",
  messages: "Messages",
  account: "Settings",
  profile: "Profile",
  billing: "Billing",
  parent: "Parent mode",
  about: "About",
  scales: "Scales",
  admin: "Admin",
};

function nameOf(segment: string): string {
  return SECTION_NAMES[segment] ?? segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, " ");
}

function isId(segment: string): boolean {
  return segment.length > 16 && /^[a-z0-9]+$/i.test(segment);
}

// These parent paths only redirect. Prefetch the real page directly, while
// keeping the original path for subsequent segments such as /scales/major-scale.
const PARENT_PAGES: Record<string, string> = {
  "/scales": "/roadmap",
  "/billing": "/billing/plans",
  "/billing/receipt": "/billing/history",
};

export function crumbsFor(pathname: string): { label: string; href: string }[] {
  const parts = pathname.split("/").filter(Boolean).filter((p) => !isId(p));
  if (parts.length === 0) return [];
  if (parts[0] === "admin") {
    const located = locateAdminPage(pathname);
    const crumbs = [{ label: "Admin", href: "/admin" }];
    if (located?.hub.id === "overview") crumbs.push({ label: "Overview", href: "/admin" });
    if (located && located.hub.id !== "overview") crumbs.push({ label: located.hub.label, href: located.hub.pages[0].href });
    if (located && located.page.href !== "/admin" && located.page.label !== located.hub.label) crumbs.push({ label: located.page.label, href: located.page.href });
    if (parts[1] === "users" && pathname.split("/").length > 3) crumbs.push({ label: "Student", href: pathname });
    if (parts[1] === "support" && pathname.split("/").length > 3) crumbs.push({ label: "Conversation", href: pathname });
    return crumbs;
  }
  if (parts[0] === "mail" && pathname.split("/").length > 2) return [{ label: "Mail", href: "/mail" }, { label: "Message", href: pathname }];
  if (parts[0] === "parent" && pathname.split("/").length > 2) return [{ label: "Parent mode", href: "/parent" }, { label: "Child profile", href: pathname }];
  let href = "";
  return parts.slice(0, 3).map((segment) => {
    href += `/${segment}`;
    return { label: nameOf(segment), href: PARENT_PAGES[href] ?? href };
  });
}

export function Breadcrumb() {
  const pathname = usePathname();
  const crumbs = crumbsFor(pathname);
  if (crumbs.length === 0) return null;
  const home = pathname === "/dashboard";
  const teacher = pathname.startsWith("/admin");
  const group = teacher ? locateAdminPage(pathname)?.hub : null;
  const practiceTool = pathname === "/practice/piano" || pathname === "/practice/assignments";
  const shortTitle = teacher ? (group && group.id !== "overview" ? group.label : "Studio")
    : practiceTool ? "Practice"
    : pathname.startsWith("/billing/") ? "Billing"
    : null;
  const hubPage = group?.pages.some((page) => page.href === pathname);
  const largeTitle = home || practiceTool || hubPage ||
    ["/practice", "/roadmap", "/lessons", "/friends", "/account", "/leaderboard", "/mail", "/about", "/parent", "/streak"].includes(pathname);
  return (
    <nav aria-label="Breadcrumb" className="app-crumbs" data-large-title={largeTitle || undefined} data-long-title={pathname === "/leaderboard" || undefined}>
      {!home && !teacher && (
        <Link href="/dashboard" className="trail-home">Home</Link>
      )}
      {crumbs.map((crumb, index) => {
        const last = index === crumbs.length - 1;
        return (
          <span key={index + crumb.href} className={last ? "trail-current" : "trail-parent"}>
            {(!home && !teacher || index > 0) && <ChevronRight size={13} aria-hidden />}
            {last ? (
              <span aria-current="page" title={crumb.label}>
                {shortTitle && <span className="trail-mobile">{shortTitle}</span>}
                <span className={shortTitle ? "trail-name" : ""}>{crumb.label}</span>
              </span>
            ) : <Link href={crumb.href}>{crumb.label}</Link>}
          </span>
        );
      })}
    </nav>
  );
}

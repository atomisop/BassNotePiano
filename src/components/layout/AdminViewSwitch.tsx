"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRightLeft } from "@/components/ui/appIcons";
import { isAdminPath } from "@/lib/adminNav";
import { adminViewTarget, rememberViewPage } from "@/lib/adminViewSwitch";

/**
 * The owner's Admin switch, next to the profile picture in the top bar (2026-12-11, the owner: "a switch only visible to the owner on top
 * next to the profile that changes to admin view instead of using admin in the dock"). On means the admin view: the dock and the sidebar
 * show the six admin sections. Off is the student view, the app as a student sees it. Each side returns to the page you last had open
 * there in this tab, so flipping back and forth never loses your place.
 */
export function AdminViewSwitch() {
  const pathname = usePathname();
  const router = useRouter();
  const on = isAdminPath(pathname);
  // The switch flips at once on a tap, before the new page arrives.
  const [pending, setPending] = useState<boolean | null>(null);
  useEffect(() => setPending(null), [pathname]);
  useEffect(() => rememberViewPage(pathname), [pathname]);
  const shown = pending ?? on;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={shown}
      aria-label="Admin view"
      title={shown ? "Switch to student view" : "Switch to admin view"}
      disabled={pending !== null}
      onClick={() => {
        setPending(!on);
        router.push(adminViewTarget(!on));
      }}
      className="view-mode tap press flex h-9 items-center gap-1.5 rounded-full px-1.5 text-small font-medium text-slate-200 hover:text-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal md:gap-2 md:px-2"
    >
      {/* On a phone the bar is full, so the word becomes a small shield; the switch keeps its name either way. */}
      <span>{shown ? "Admin" : "Student"}</span>
      <ArrowRightLeft aria-hidden size={16} />
    </button>
  );
}

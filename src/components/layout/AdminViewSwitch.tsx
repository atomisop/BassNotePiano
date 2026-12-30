"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { isAdminPath } from "@/lib/adminNav";
import { adminViewTarget, rememberViewPage } from "@/lib/adminViewSwitch";

/**
 * The owner's Admin switch, next to the profile picture in the top bar (2026-12-11, the owner: "a switch only visible to the owner on top
 * next to the profile that changes to admin view instead of using admin in the dock"). Since 2026-12-30 it is one round button: two
 * arrows chasing each other around a letter, A on the admin view and S on the student view (the owner: "just a circle icon with arrows
 * ... at the center a little S and A"). On means the admin view: the dock and the sidebar show the six admin sections. Each side returns
 * to the page you last had open there in this tab, so flipping back and forth never loses your place.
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
      title={shown ? "Admin view. Tap for the student view" : "Student view. Tap for the admin view"}
      disabled={pending !== null}
      onClick={() => {
        setPending(!on);
        router.push(adminViewTarget(!on));
      }}
      className="view-mode tap press relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neu-base text-slate-300 shadow-raised-low hover:text-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
    >
      {/* Two arrows around the rim, turning half a circle on each flip. */}
      <svg aria-hidden viewBox="0 0 36 36" className="absolute inset-0 h-full w-full transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `rotate(${shown ? 180 : 0}deg)` }}>
        <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.2 14.2a11.4 11.4 0 0 1 20.3-3.4" />
          <path d="M27.9 6.6v4.6h-4.6" />
          <path d="M28.8 21.8a11.4 11.4 0 0 1-20.3 3.4" />
          <path d="M8.1 29.4v-4.6h4.6" />
        </g>
      </svg>
      <span aria-hidden className="relative text-small font-bold leading-none text-slate-50">
        {shown ? "A" : "S"}
      </span>
    </button>
  );
}

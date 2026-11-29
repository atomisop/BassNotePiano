"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";

/**
 * Screens that show no notices (2026-11-29, the owner: everywhere "except the screen where they see the lessons"): the Roadmap's scale
 * cards and the lesson player. Not the admin either: the announcement is written to students and the studio has no bill of its own
 * (audit G1, 2026-11-29). The bell and Home still carry them.
 */
const QUIET_PATHS = /^\/(roadmap|scales|admin)(\/|$)/;

/** Wide enough for a page's right column to sit beside its main one (Home's grid splits at lg). */
const WIDE = "(min-width: 1024px)";

/**
 * Where the announcement and the open bill sit: in their own cards, in the page, never over it (2026-11-29, the owner: "in their own
 * card on the right side of the screen above the content on the right side. no more placing them over the things").
 *
 * A page with a right column marks its top with `data-notices-slot` (Home), and from lg up the cards go there, above that column's
 * content. On any other page they get a right column of their own from 1440px up, beside the page (`.page-frame`, globals.css); below
 * that they sit side by side in one short row at the top of the page, so a page with its own columns is never squeezed (audit G1). Neither card can be closed. The Roadmap and the lesson player show neither (QUIET_PATHS).
 */
export function NoticesSlot({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const main = document.getElementById("app-scroll");
    if (!main) return;
    const wide = window.matchMedia(WIDE);
    let frame = 0;
    const find = () => {
      frame = 0;
      const slot = wide.matches ? main.querySelector<HTMLElement>("[data-notices-slot]") : null;
      setTarget((current) => (current === slot ? current : slot));
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(find);
    };
    find();
    // A page streams in after the shell, so the slot can appear (or go) later.
    const observer = new MutationObserver(queue);
    observer.observe(main, { childList: true, subtree: true });
    wide.addEventListener("change", queue);
    return () => {
      observer.disconnect();
      wide.removeEventListener("change", queue);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [pathname]);

  if (QUIET_PATHS.test(pathname)) return null;
  if (target) return createPortal(<div className="page-notices">{children}</div>, target);
  return (
    <div className="page-notices" data-inline="">
      {children}
    </div>
  );
}

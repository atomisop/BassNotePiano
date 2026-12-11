"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/** How far the page scrolls while the title shrinks to its small form, and its smallest size against its full size (as on a computer). */
const SHRINK_SPAN = 90;
const TITLE_MIN = 0.72;
/**
 * Off since 2026-11-29 (the owner: "the greeting should not be on any card or blurry stuff... just text that vanishes when scrolled up"):
 * the page's heading stays in the page on phones too and scrolls away with it. Set to true to move the title into the top bar again.
 */
const TITLE_IN_BAR = false;

/**
 * The page title, on phones, as the second row of the top card (logo, credits, Ask AI and profile are the first), so the title and the
 * buttons are one card, as in the Claude app. Each page still writes its own heading (`[data-deck-header] h1`); this reads its words
 * and hides that heading on phones (a `data-bar-title` flag on <html>, see globals.css), along with the small label above it. A heading
 * block left with nothing in it is hidden too. Home's greeting is its title, with today's date above it. From md up the heading stays in the page and this row is gone.
 *
 * It also reports the card's height (`--bar-h` on <html>) so the page's top padding, the announcement bar and the pinned headings
 * follow it when the title row appears or goes.
 */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function BarTitle() {
  const pathname = usePathname();
  const [title, setTitle] = useState("");
  const [eyebrow, setEyebrow] = useState("");
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const main = document.getElementById("app-scroll");
    const phone = window.matchMedia("(max-width: 767.98px)");
    if (!main) return;
    let frame = 0;

    function read() {
      frame = 0;
      if (!main) return;
      const root = document.documentElement;
      if (!TITLE_IN_BAR || !phone.matches) {
        root.removeAttribute("data-bar-title");
        setTitle("");
        setEyebrow("");
        return;
      }
      const text = main.querySelector<HTMLElement>("[data-deck-header] h1, h1[data-page-title]")?.textContent?.trim() ?? "";
      // Only a flag on <html>, never an edit inside the page: the page's own markup is React's, and changing it before it has hydrated breaks it.
      if (text) root.setAttribute("data-bar-title", "");
      else root.removeAttribute("data-bar-title");
      setTitle(text);
      // Home also has a small line above its greeting (today's date); the page marks it so it can ride in the card with the title.
      setEyebrow(text ? (main.querySelector<HTMLElement>("[data-bar-eyebrow]")?.textContent?.replace(/\u00a0/g, "").trim() ?? "") : "");
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };

    read();
    const observer = new MutationObserver(queue);
    observer.observe(main, { childList: true, subtree: true });
    phone.addEventListener("change", queue);
    return () => {
      observer.disconnect();
      document.documentElement.removeAttribute("data-bar-title");
      phone.removeEventListener("change", queue);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [pathname]);

  // The title shrinks as the page scrolls, like a pinned heading on a computer (2026-11-29, owner: "do the same on phone too"): over the
  // first SHRINK_SPAN px the date above it fades, the title slides up into its place and scales to TITLE_MIN, and the frosted strip
  // behind the bar (--bar-band, globals.css .top-card) follows its height. Only transforms move, so the page under it never jumps.
  useEffect(() => {
    const main = document.getElementById("app-scroll");
    const row = rowRef.current;
    if (!main || !row) return;
    const root = document.documentElement;
    let frame = 0;
    const apply = () => {
      frame = 0;
      const bar = row.closest("header");
      const h1 = row.querySelector<HTMLElement>("h1");
      if (!bar || !h1 || row.offsetHeight === 0) {
        row.style.removeProperty("--hp");
        root.style.removeProperty("--bar-band");
        return;
      }
      const p = Math.min(Math.max(main.scrollTop / SHRINK_SPAN, 0), 1);
      const lift = h1.offsetTop - row.offsetTop - (parseFloat(getComputedStyle(row).paddingTop) || 0);
      row.style.setProperty("--hp", p.toFixed(3));
      row.style.setProperty("--bar-lift", `${Math.max(lift, 0)}px`);
      const saved = Math.max(lift, 0) + h1.offsetHeight * (1 - TITLE_MIN);
      root.style.setProperty("--bar-band", `${Math.round(bar.offsetHeight - saved * p)}px`);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    apply();
    main.addEventListener("scroll", queue, { passive: true });
    const sizes = new ResizeObserver(queue);
    sizes.observe(row);
    return () => {
      main.removeEventListener("scroll", queue);
      sizes.disconnect();
      if (frame) cancelAnimationFrame(frame);
      root.style.removeProperty("--bar-band");
    };
  }, [pathname, title, eyebrow]);

  // Tell the page how tall the card is now (before paint, so the first frame the app draws already uses it).
  useBeforePaint(() => {
    const bar = rowRef.current?.closest("header");
    if (!bar) return;
    const report = () => document.documentElement.style.setProperty("--bar-h", `${bar.offsetHeight}px`);
    report();
    const sizes = new ResizeObserver(report);
    sizes.observe(bar);
    return () => {
      sizes.disconnect();
      document.documentElement.style.removeProperty("--bar-h");
    };
  }, []);

  return (
    <div ref={rowRef} data-bar-title-row="" className={`pointer-events-none basis-full px-2 md:hidden ${title ? "pb-3 pt-3" : "hidden"}`}>
      {eyebrow && <p data-bar-above="" className="truncate text-small font-medium text-slate-400">{eyebrow}</p>}
      {/* Only when there is a title: an empty, hidden h1 here made every signed-in page carry two h1 headings (P3). */}
      {title && <h1 className="truncate font-hero text-headline font-bold text-slate-50">{title}</h1>}
    </div>
  );
}

"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** How much of each earlier card stays showing above the next one. */
const TIP = 12;
/** At most this many tips stack up; later cards stop at the last place, so a long list never squeezes the card being read. */
const MAX_TIPS = 5;
/** Where the first card stops, against the scroll area's top padding (just under the top bar). */
const START = -8;
/** Where a page heading that stays put stops (its own top padding sits above the bar's edge). */
const HEADER_TOP = -16;
/** How far the page scrolls, after a heading pins, while it shrinks to its small form. */
const SHRINK_SPAN = 90;
/** The pinned title's smallest size, against its full size. */
const TITLE_MIN = 0.64;
/** Room kept clear above the dock. */
const DOCK_SPACE = 104;

/**
 * Page headings that stay put (every signed-in page, `data-deck-header`) and the card deck (Home, Roadmap, the admin overview on phones and tablets; Home, Streak and Leaderboard on a computer too): every
 * `.deck-card` slides up and stops under the top bar, the next one is drawn over it, and the earlier cards' top edges stay showing as a
 * stack of tips (globals.css makes them sticky). This works out where each card stops: its tip's place in the stack, or, for a card
 * too tall to fit, low enough that its bottom is seen before it stops. Cards are taken in the order they appear on screen (Home
 * reorders them with CSS `order`). On a computer a screen can have two columns of cards; each column is its own stack.
 */
export function DeckStack() {
  const pathname = usePathname();

  useEffect(() => {
    const main = document.getElementById("app-scroll");
    if (!main) return;
    const phone = window.matchMedia("(max-width: 1023px)");
    let frame = 0;

    const layout = () => {
      frame = 0;
      const all = [...main.querySelectorAll<HTMLElement>(".deck-card")];
      // On a computer only the screens that ask for it (`data-deck-desktop`) keep the deck; everywhere else scrolls normally.
      const cards = phone.matches ? all : all.filter((c) => c.closest("[data-deck-desktop]"));
      all.filter((c) => !cards.includes(c)).forEach((c) => {
        c.style.removeProperty("--deck-top");
        c.style.removeProperty("z-index");
      });
      const headerEls = [...main.querySelectorAll<HTMLElement>("[data-deck-header]")];
      const ordered = cards
        .filter((card) => card.offsetHeight > 0)
        .map((card, index) => ({ card, index, order: Number(getComputedStyle(card).order) || 0 }))
        .sort((a, b) => a.order - b.order || a.index - b.index);
      // A sticky `top` counts from the inside of the scroll area's top padding, which already clears the top bar; start the stack a
      // little above that so the first tip tucks right under the bar.
      const padTop = parseFloat(getComputedStyle(main).paddingTop) || 0;
      const floor = main.clientHeight - DOCK_SPACE - padTop;
      // Headings that stay put (Home's greeting; the Scales heading and its tabs row): each sticks under the one before, and the
      // deck starts just under the last.
      // Only headings that are really pinned count (on a computer a heading with a title scrolls away with the page).
      const headers = headerEls.filter((h) => h.offsetHeight > 0 && getComputedStyle(h).position === "sticky");
      let start = START;
      if (headers.length > 0) {
        let edge = HEADER_TOP;
        headers.forEach((h) => {
          h.style.setProperty("--deck-top", `${edge}px`);
          edge += h.offsetHeight;
        });
        start = edge + 4;
      }
      if (cards.length === 0) return;
      // One stack per column: cards that start at the same left edge share a stack (a phone has just the one).
      const column = new Map<number, number>();
      ordered.forEach(({ card }, n) => {
        // A later card is drawn over an earlier one in the order they are SEEN: Home reorders its cards with CSS `order`, and a sticky
        // card is otherwise painted in source order, which slid the tip card under the leaderboard.
        card.style.zIndex = String(n + 1);
        const left = phone.matches ? 0 : Math.round(card.getBoundingClientRect().left);
        const i = column.get(left) ?? 0;
        column.set(left, i + 1);
        const top = Math.min(start + Math.min(i, MAX_TIPS) * TIP, floor - card.offsetHeight);
        card.style.setProperty("--deck-top", `${Math.round(top)}px`);
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(layout);
    };

    const sizes = new ResizeObserver(schedule);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(main);
      main.querySelectorAll(".deck-card, [data-deck-header]").forEach((c) => sizes.observe(c));
      schedule();
    };
    // Cards stream in (and lists grow) after the first paint: pick them up as they arrive.
    const added = new MutationObserver(watch);
    added.observe(main, { childList: true, subtree: true });
    phone.addEventListener("change", schedule);
    watch();

    // A heading that stays put is marked `data-stuck` while it is pinned, so globals.css fills the strip above it (under the
    // see-through top bar) only then. Filled all the time, it would cover whatever sits above the heading before you scroll.
    // While pinned it also shrinks with the scroll (2026-11-29, owner: "interactive with the scroll ... smaller and stay on top as part of
    // the page"): over the first SHRINK_SPAN px after it pins, what sits above the title (Back, the small label, the date) fades away,
    // the title slides up into its place and scales to TITLE_MIN, and the frosted strip behind it (globals.css, --deck-band) follows the
    // heading's shrinking height. --hp is that progress, 0 to 1. A heading with more under its title (a line of text, buttons) keeps its
    // size and only gets the frosted strip, so nothing under the title is ever covered.
    const pinnedAt = new WeakMap<HTMLElement, number>();
    let stuckFrame = 0;
    const markStuck = () => {
      stuckFrame = 0;
      const top = main.getBoundingClientRect().top + (parseFloat(getComputedStyle(main).paddingTop) || 0);
      main.querySelectorAll<HTMLElement>("[data-deck-header]").forEach((h) => {
        const stop = parseFloat(h.style.getPropertyValue("--deck-top")) || HEADER_TOP;
        const rectTop = h.getBoundingClientRect().top;
        const pinned = main.scrollTop > 0 && rectTop <= top + stop + 1;
        if (pinned) h.dataset.stuck = "";
        else {
          delete h.dataset.stuck;
          // Where in the scroll it will pin, read while it still sits in its own place.
          pinnedAt.set(h, main.scrollTop + rectTop - (top + stop));
        }
        const title = h.querySelector<HTMLElement>("h1");
        const fullHeight = h.offsetHeight;
        if (!title || hasContentAfter(h, title)) {
          h.style.setProperty("--hp", "0");
          h.style.setProperty("--deck-band", `${fullHeight}px`);
          return;
        }
        const above = markAbove(h, title);
        const p = pinned ? Math.min(Math.max((main.scrollTop - (pinnedAt.get(h) ?? 0)) / SHRINK_SPAN, 0), 1) : 0;
        // The title's own place inside the heading, before any shrink (offsets ignore transforms).
        const titleTop = offsetWithin(title, h);
        const padTop = parseFloat(getComputedStyle(h).paddingTop) || 0;
        const lift = above ? Math.max(titleTop - padTop, 0) : 0;
        const titleHeight = title.offsetHeight;
        const compact = padTop + titleHeight * TITLE_MIN + 12;
        h.style.setProperty("--hp", p.toFixed(3));
        h.style.setProperty("--deck-lift", `${lift}px`);
        h.style.setProperty("--deck-band", `${Math.round(fullHeight + (compact - fullHeight) * p)}px`);
        h.toggleAttribute("data-shrunk", p >= 0.62);
      });
    };
    const onScroll = () => {
      if (!stuckFrame) stuckFrame = requestAnimationFrame(markStuck);
    };
    main.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    return () => {
      sizes.disconnect();
      added.disconnect();
      phone.removeEventListener("change", schedule);
      main.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      if (stuckFrame) cancelAnimationFrame(stuckFrame);
    };
  }, [pathname]);

  return null;
}

/** Distance from the top of `ancestor` to the top of `el`, ignoring transforms. */
function offsetWithin(el: HTMLElement, ancestor: HTMLElement): number {
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== ancestor) {
    y += node.offsetTop;
    const parent: Element | null = node.offsetParent;
    if (!(parent instanceof HTMLElement) || !ancestor.contains(parent)) break;
    node = parent;
  }
  return y;
}

/** Marks everything drawn above the title inside the heading (Back, the small label, the date) as `data-deck-above`; says if any is shown. */
function markAbove(header: HTMLElement, title: HTMLElement): boolean {
  let any = false;
  for (let node: HTMLElement | null = title; node && node !== header; node = node.parentElement) {
    for (let sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) {
      if (!(sib instanceof HTMLElement)) continue;
      sib.setAttribute("data-deck-above", "");
      if (sib.offsetHeight > 0) any = true;
    }
  }
  return any;
}

/** Whether the heading shows anything after its title (a line of text, buttons). */
function hasContentAfter(header: HTMLElement, title: HTMLElement): boolean {
  for (let node: HTMLElement | null = title; node && node !== header; node = node.parentElement) {
    for (let sib = node.nextElementSibling; sib; sib = sib.nextElementSibling) {
      if (sib instanceof HTMLElement && sib.offsetHeight > 0) return true;
    }
  }
  return false;
}

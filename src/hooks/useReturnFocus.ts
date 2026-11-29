"use client";

import { useRef } from "react";

/**
 * For a Radix dialog opened from our own button (not a Radix `<Dialog.Trigger>`): Radix gives focus back only to its own trigger, so
 * closing left keyboard focus at the top of the page (audit, 2026-11-29). Pass `open`, and hand the returned function to the Content's
 * `onCloseAutoFocus`: focus goes back to whatever had it when the dialog opened, or, when that was an action inside a menu that has
 * closed since (ActionMenu keeps its panel mounted but hidden, marked data-menu-panel), to that menu's own button.
 *
 * What had focus is read during render on purpose: Radix moves focus into the dialog in an effect that runs before any effect here.
 */
export function useReturnFocus(open: boolean) {
  const opener = useRef<HTMLElement | null>(null);
  if (open && !opener.current && typeof document !== "undefined") opener.current = document.activeElement as HTMLElement | null;
  return (e: Event) => {
    let back = opener.current;
    opener.current = null;
    // Not read from aria-hidden: Radix hides the rest of the page while a dialog is open and, on close, puts back the value it found
    // when it opened (the menu was still open then), so a closed menu can read aria-hidden="false". data-open is ours alone.
    const closedMenu = back?.closest<HTMLElement>("[data-menu-panel][id]:not([data-open])");
    if (closedMenu) back = document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(closedMenu.id)}"]`) ?? back;
    if (back && back.isConnected && back !== document.body) {
      e.preventDefault();
      back.focus({ preventScroll: true });
    }
  };
}

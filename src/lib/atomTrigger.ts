/**
 * Lets a button elsewhere in the app (the dashboard TopBar's "Ask AI") open
 * Atom's chat panel, and lets Atom know that button exists so its own floating
 * launcher and greeting bubble step aside. Same same-tab CustomEvent pattern as
 * overlayNav.ts.
 */
export const OPEN_ATOM_EVENT = "bnp-open-atom";
export const ATOM_TRIGGER_EVENT = "bnp-atom-trigger";
export const OPEN_ATOM_CASE_EVENT = "bnp-open-atom-case";

/** Where the button that opened Atom sits, so the chat window can open next to it and point at it. */
export interface AtomAnchor {
  left: number;
  top: number;
  width: number;
}

/** Opens Atom's chat. With an anchor (the sidebar's Ask AI) it opens just above that button, pointing at it. */
export function openAtom(anchor?: AtomAnchor) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AtomAnchor | null>(OPEN_ATOM_EVENT, { detail: anchor ?? null }));
}

/** Opens Atom straight into a live support case that was just created elsewhere (for example from Mail). */
export function openAtomWithCase(escalationId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(OPEN_ATOM_CASE_EVENT, { detail: escalationId }));
}

export function setAtomTriggerPresent(present: boolean) {
  if (typeof window === "undefined") return;
  (window as unknown as { __atomTrigger?: boolean }).__atomTrigger = present;
  window.dispatchEvent(new CustomEvent<boolean>(ATOM_TRIGGER_EVENT, { detail: present }));
}

export function isAtomTriggerPresent() {
  return typeof window !== "undefined" && Boolean((window as unknown as { __atomTrigger?: boolean }).__atomTrigger);
}

/** Pages where Atom's own floating launcher stays out of the way: the public pricing page. The Ask AI button in the bar still shows
 * there and opens the chat (U-nav4), as on every other page. */
export function atomHiddenOn(pathname: string | null): boolean {
  if (!pathname) return false;
  return pathname === "/pricing" || pathname.startsWith("/pricing/");
}

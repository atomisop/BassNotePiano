"use client";


/** The two auth pages that share the studio photo under the glass card (CLAUDE.md, "Log in is a page"). */
export const PHOTO_AUTH_PATHS = ["/login", "/register"] as const;

export function isPhotoAuthPath(pathname: string | null | undefined): boolean {
  return !!pathname && (PHOTO_AUTH_PATHS as readonly string[]).includes(pathname);
}

/**
 * The full-screen photo that used to sit behind /login and /register under a glass card. Since the app went neumorphic (2026-11-30, the
 * owner: "remove all glass morphism") both pages are the plain page with a raised card, so this draws nothing; it stays so the auth layout
 * and the card keep one place that knows which pages are the two sign-in pages.
 */
export function AuthBackdrop() {
  return null;
}

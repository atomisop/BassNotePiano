"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The two auth pages that share the studio photo under the glass card (CLAUDE.md, "Log in is a page"). */
export const PHOTO_AUTH_PATHS = ["/login", "/register"] as const;

export function isPhotoAuthPath(pathname: string | null | undefined): boolean {
  return !!pathname && (PHOTO_AUTH_PATHS as readonly string[]).includes(pathname);
}

/**
 * The full-screen photo behind /login and /register (a dark green room with a yellow sofa and two guitars), back for the "Stage" redesign
 * (the owner, 2026-11-30: a photo behind sign-in again, docs/redesign/REDESIGN-PLAN.md): the glass card on top (AuthGlassCard, through
 * GlassBacking) bends it. The photo is small (640 x 960), so it is softly blurred and darkened at every width, and the overlay is strong
 * enough for the text above it to pass contrast. Every other auth page keeps the plain background.
 */
export function AuthBackdrop() {
  const pathname = usePathname();
  if (!isPhotoAuthPath(pathname)) return null;
  return (
    <div aria-hidden data-auth-photo className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black">
      <Image
        src="/auth/login-bg.jpg"
        alt=""
        fill
        priority
        sizes="100vw"
        // Blurred at every width: sharp on a phone, the guitars and rug showed through the see-through fields and the labels got lost
        // in them (audit P1, 2026-11-28). The photo and the glass card stay.
        className="scale-110 object-cover blur-[10px] md:blur-[14px]"
      />
      {/* Darker at the top, where the logo and the back link sit, and darker overall on wide screens. */}
      <div className="absolute inset-0 bg-black/70 md:bg-black/65" />
      <div className="absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-black/60 to-transparent" />
    </div>
  );
}

/**
 * The two photo pages are always dark, like the public pages: the studio photo is dark, so a light theme's black text and white glass
 * would sit on it unread. Every other auth page follows the visitor's theme.
 */
export function AuthPhotoMode({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (!isPhotoAuthPath(pathname)) return <>{children}</>;
  return (
    <div data-theme="ink" data-mode="dark" style={{ colorScheme: "dark" }} className="contents">
      {children}
    </div>
  );
}

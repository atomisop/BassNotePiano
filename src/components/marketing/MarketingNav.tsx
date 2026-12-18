"use client";

import { AskAiButton } from "@/components/layout/AskAiButton";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useSwr } from "@/lib/useSwr";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useSession, signOut } from "next-auth/react";
import { DiscordIcon } from "@/components/ui/icons";
import { DISCORD_INVITE_URL } from "@/lib/discord";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { setFullscreenNavOpen } from "@/lib/overlayNav";
import { EASE_IOS } from "@/lib/motionTokens";
import { startNavigation } from "@/lib/navigationState";
import { useSessionHint } from "@/components/marketing/SessionHint";
import { X } from "@/components/ui/appIcons";
import { useDialogFocus } from "@/hooks/useDialogFocus";

const LINKS = [
  { label: "Home", href: "/" },
  { label: "Classes", href: "/classes" },
  { label: "Pricing", href: "/pricing" },
  { label: "Shop", href: "/shop" },
];

export function MarketingNav() {
  const { data: session, status } = useSession();

  const hint = useSessionHint();
  const isLoggedIn = status === "loading" && hint !== null ? hint : Boolean(session?.user);
  const loadingSession = status === "loading" && hint === null;
  const reduced = useReducedMotion();
  const pathname = usePathname();

  const [lifted, setLifted] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);

  const avatar = useSwr<{ image: string | null }>(status === "authenticated" ? "/api/account/avatar" : null, { staleMs: 60_000 });
  const image = avatar.data?.image ?? null;

  useEffect(() => {
    const onScroll = () => {
      setLifted(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

  useEffect(() => {
    setFullscreenNavOpen(menuOpen);
    return () => setFullscreenNavOpen(false);
  }, [menuOpen]);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const close = () => { if (wide.matches) setMenuOpen(false); };
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  const menuRef = useDialogFocus<HTMLDivElement>(menuOpen, () => setMenuOpen(false));

  const primary = isLoggedIn
    ? { label: "Go to Home", href: "/dashboard" }
    : { label: "Sign up", href: "/register" };

  const loginTarget = pathname && pathname !== "/" && pathname !== "/login" ? `/login?${new URLSearchParams({ callbackUrl: pathname })}` : "/login";
  const secondary = isLoggedIn ? null : { label: "Log in", href: loginTarget };

  return (
    <>
      <header className="public-bar" data-scrolled={lifted} data-front={pathname === "/"}>
        <nav className="site-frame public-nav" aria-label="Main">
          <Link href="/" className="public-brand" aria-label="Bass Note Piano, home">
            <BrandLogo height={26} />
            <span>Bass Note Piano</span>
          </Link>
          <div className="public-links">
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined}>
                {link.label}
              </Link>
            ))}
            <a href={DISCORD_INVITE_URL} rel="noopener noreferrer" target="_blank" aria-label="Join Discord in a new tab" title="Join Discord">
              <DiscordIcon size={18} />
            </a>
          </div>
          <div className="public-actions">
            <AskAiButton compactOnPhones surface="bg-neu-base" />
            {loadingSession ? <span aria-hidden className="w-20" /> : (
              <>
                {secondary && <Link href={secondary.href} className="public-login">{secondary.label}</Link>}
                {isLoggedIn && (
                  <ProfileMenu name={session?.user?.name ?? null} username={null} email={session?.user?.email ?? null}
                    image={image} triggerClassName="!h-9 !w-9" />
                )}
                <Link className="public-start" href={primary.href}>{primary.label}</Link>
              </>
            )}
            <button className="public-toggle" type="button" onClick={() => setMenuOpen(true)}
              aria-controls={menuOpen ? "public-menu" : undefined} aria-expanded={menuOpen} aria-label="Open menu">
              <span /><span />
            </button>
          </div>
        </nav>
      </header>
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            ref={menuRef}
            role="dialog"
            aria-modal="true"
            id="public-menu" aria-label="Menu"
            tabIndex={-1}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -12 }}
            transition={{ duration: reduced ? 0.15 : 0.4, ease: EASE_IOS }}
            // overflow-y-auto/overscroll-contain: this panel's own link list
            // (Classes/Pricing/Shop, +Profile/Settings/Log out once signed
            // in, +Discord, +the Dashboard/Start-learning button) is taller
            // than the visible area on plenty of real phones, especially
            // signed in, and the effect below locks `document.body` itself
            // to `overflow: hidden` the whole time this is open, so without
            // its own scroll the overflow isn't just visually cut off, it's
            // completely unreachable: reported live as the bottom button
            // being cut off by Safari's own toolbar with no way to get to
            // it. Same `overscroll-contain` convention `<main>` already uses
            // in `(dashboard)/layout.tsx`, so this panel's own scroll can't
            // rubber-band chain up into the (already non-scrolling) body.
            className="site-drawer fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-950/97 backdrop-blur-2xl lg:hidden"
          >
            <div className="flex h-20 items-center justify-between px-6">
              <span className="text-body font-semibold tracking-tight text-slate-50">
                Bass Note Piano
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="-mr-3 flex h-11 w-11 items-center justify-center text-slate-50"
              >
                <X size={18} />
              </button>
            </div>

            {/* pb-10 plus the safe-area env(), not just pb-10 alone: the
                Dashboard/Start-learning button is the last thing in this
                list, so it's the one that would otherwise land flush
                against the home indicator (or, pre-scroll-fix above, get
                clipped by it entirely) on a notched phone. */}
            <div className="flex flex-col px-6 pt-8 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
              {[...LINKS, ...(secondary ? [secondary] : [])].map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={`display-3 border-b border-slate-50/8 py-4 ${
                      isActive ? "text-slate-50" : ""
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
              {/* No dropdown on a full-screen sheet, it's already the
                  expanded state, so Profile/Settings/Log out are just flat
                  rows here instead of nesting ProfileMenu inside it. */}
              {isLoggedIn && (
                <>
                  <Link
                    href="/profile"
                    onClick={() => setMenuOpen(false)}
                    className="display-3 border-b border-slate-50/8 py-6"
                  >
                    Profile
                  </Link>
                  <Link
                    href="/account"
                    onClick={() => setMenuOpen(false)}
                    className="display-3 border-b border-slate-50/8 py-6"
                  >
                    Settings
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      startNavigation();
                      void signOut({ callbackUrl: "/" });
                    }}
                    className="display-3 border-b border-slate-50/8 py-6 text-left text-slate-300"
                  >
                    Log out
                  </button>
                </>
              )}
              <a
                href={DISCORD_INVITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
                className="display-3 flex items-center gap-3 border-b border-slate-50/8 py-6"
              >
                <DiscordIcon size={28} className="text-slate-300" />
                Discord
              </a>
              <Link
                href={primary.href}
                onClick={() => setMenuOpen(false)}
                className="site-action mt-8 w-full"
              >
                {primary.label}
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </>
  );
}

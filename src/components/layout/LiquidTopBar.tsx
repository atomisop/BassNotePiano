"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LiquidNavbar, type NimbusFx } from "@/components/ui/liquid-glass-navbar";
import { useTheme } from "@/components/theme/ThemeProvider";
import { NAV_BEND, NAV_SELECTOR } from "@/lib/navSelector";
import { themeMode } from "@/lib/themes";

export type TopBarSlot = {
  /** What the slot is, for the record only (each control names itself to a screen reader). */
  label: string;
  node: ReactNode;
  fx?: NimbusFx;
  /** Classes on the slot, to show it only at some widths (use the `!` form, the navbar's own display rule is unlayered). */
  className?: string;
};

/**
 * The computer's top bar as the liquid glass navbar (2026-11-29, the owner: an exact copy of its look and mechanics). It holds the top
 * bar's own controls, unchanged: the page path, streak and credits, search, the light and dark switch, the owner's notes and attendance,
 * the bell, the admin's alerts and the profile picture. The water drop rests under the page path and moves to whichever control is
 * tapped, splitting on long jumps, and that control's icon plays its scene; a new page puts it back under the path.
 *
 * On a phone it is the same pill, spanning the screen like the dock, with the logo as its first item (2026-11-29, the owner: "let
 * everything on top bar sit on one long pill that is exactly like the dock"); every control stays mounted once (the profile menu opens the
 * panels of the ones hidden on a phone).
 */
export function LiquidTopBar({ slots }: { slots: TopBarSlot[] }) {
  const { resolvedTheme } = useTheme();
  const pathname = usePathname();
  // At rest the selector sits under the page path on a computer; on a phone there is no path, and resting it on the logo made the
  // logo read as a selected tab (U40), so it rests on nothing. A new page puts it back.
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const home = phone ? -1 : 1;
  const [active, setActive] = useState(1);
  useEffect(() => setActive(home), [pathname, home]);

  return (
    <LiquidNavbar
      ariaLabel="Tools"
      selector={NAV_SELECTOR}
      bend={NAV_BEND}
      className="topbar-nimbus"
      tone={themeMode(resolvedTheme) === "dark" ? "dark" : "light"}
      active={active}
      onChange={(i) => setActive(i)}
      items={slots.map((s) => ({ label: s.label, render: s.node, fx: s.fx ?? "pop", className: s.className }))}
    />
  );
}

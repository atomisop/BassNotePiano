"use client";

import { useEffect, useState } from "react";
import { Moon, Search, Sun } from "@/components/ui/appIcons";
import { Kbd } from "@/components/ui/Kbd";
import { OPEN_COMMAND_EVENT } from "@/lib/shortcuts";
import { themeMode } from "@/lib/themes";
import { useTheme } from "@/components/theme/ThemeProvider";
import { IconSwap } from "@/components/ui/IconSwap";

/** Search: opens the command menu, which grows out of this button. Computers (lg and up) only; the top bar's slot hides it below. */
export function SearchButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_EVENT))}
      data-search-trigger=""
      title="Search and commands"
      className="tap press flex h-9 items-center gap-2 rounded-full bg-neu-base px-3 text-small font-medium text-slate-300 shadow-raised-low hover:text-slate-100 hover:shadow-raised-mid active:shadow-pressed-low"
    >
      <Search className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <span>Search</span>
      <Kbd keys={["Mod", "K"]} />
    </button>
  );
}

/**
 * Elevate pass 7: phones and upright tablets get the command menu too, as one small search button (the full "Search Ctrl K" pill needs
 * a computer's width and keyboard).
 */
export function SearchIconButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_COMMAND_EVENT))}
      data-search-trigger=""
      aria-label="Search and quick actions"
      className="tap press flex h-9 w-9 items-center justify-center rounded-full text-slate-300 hover:text-slate-100"
    >
      <Search className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
    </button>
  );
}

/** The light and dark switch. Computers (lg and up) only; the top bar's slot hides it below. */
export function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = themeMode(resolvedTheme) === "dark";
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "paper" : "ink")}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className="tap press flex h-9 w-9 items-center justify-center rounded-full bg-neu-base text-slate-300 shadow-raised-low hover:text-slate-100 hover:shadow-raised-mid active:shadow-pressed-low"
    >
      {/* Before mounting, an empty square of the same size (the theme is only known in the browser). */}
      {mounted ? <IconSwap state={dark}>{dark ? <Sun className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden /> : <Moon className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden />}</IconSwap> : <span className="h-[18px] w-[18px]" />}
    </button>
  );
}

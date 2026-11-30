"use client";

import { useTheme } from "@/components/theme/ThemeProvider";
import type { ThemeChoice } from "@/lib/themes";
import { cn } from "@/lib/utils";

const CHOICES: { id: ThemeChoice; label: string }[] = [
  { id: "paper", label: "Light" },
  { id: "ink", label: "Dark" },
  { id: "system", label: "System" },
];

/** A little picture of a screen in that look: a card with two lines of text and the orange dot. */
function Preview({ choice }: { choice: ThemeChoice }) {
  const light = (
    <span className="absolute inset-1.5 rounded-md border border-black/10 bg-[#FEFFFA]">
      <span className="absolute left-2 top-2 h-0.5 w-7 rounded-full bg-black/35" />
      <span className="absolute left-2 top-3.5 h-0.5 w-5 rounded-full bg-black/35" />
      <span className="absolute bottom-2 right-2 h-2.5 w-2.5 rounded-full bg-[#d23a00]" />
    </span>
  );
  const dark = (
    <span className="absolute inset-1.5 rounded-md border border-white/10 bg-[#14110f]">
      <span className="absolute left-2 top-2 h-0.5 w-7 rounded-full bg-white/45" />
      <span className="absolute left-2 top-3.5 h-0.5 w-5 rounded-full bg-white/45" />
      <span className="absolute bottom-2 right-2 h-2.5 w-2.5 rounded-full bg-[#d23a00]" />
    </span>
  );
  if (choice === "paper") return <span className="absolute inset-0 bg-[#efe8dc]">{light}</span>;
  if (choice === "ink") return <span className="absolute inset-0 bg-[#000000]">{dark}</span>;
  // System: light on the top left, dark on the bottom right, split on the diagonal.
  return (
    <>
      <span className="absolute inset-0 bg-[#efe8dc]">{light}</span>
      <span className="absolute inset-0 bg-[#000000] [clip-path:polygon(100%_0,100%_100%,0_100%)]">{dark}</span>
    </>
  );
}

/**
 * Appearance, right in the Settings list (like the Claude app): three pictures, Light, Dark and System, and one tap switches. It replaces
 * the separate "Themes & Appearance" screen. `compact` fits the computer's side menu.
 */
export function AppearanceTiles({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Appearance" className={cn("grid grid-cols-3", compact ? "gap-2" : "gap-3")}>
      {CHOICES.map((c) => {
        const on = theme === c.id;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            // A radio group is one Tab stop; the arrow keys move between the choices (the ARIA radio pattern; audit, 2026-11-29).
            tabIndex={on || (!CHOICES.some((x) => x.id === theme) && c === CHOICES[0]) ? 0 : -1}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
              if (!step) return;
              e.preventDefault();
              const i = (CHOICES.indexOf(c) + step + CHOICES.length) % CHOICES.length;
              setTheme(CHOICES[i].id);
              const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
              buttons?.[i]?.focus();
            }}
            onClick={() => setTheme(c.id)}
            className="tap group flex flex-col items-center gap-1.5 focus-visible:outline-none"
          >
            <span
              className={cn(
                "relative block w-full overflow-hidden rounded-xl ring-2 transition group-focus-visible:ring-ring",
                compact ? "h-11" : "h-16 sm:h-20",
                on ? "ring-signal" : "ring-transparent hover:ring-slate-50/20",
              )}
            >
              <Preview choice={c.id} />
            </span>
            <span className={cn("text-small", on ? "font-semibold text-signal-fg" : "text-slate-300")}>{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}

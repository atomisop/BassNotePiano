import { cn } from "@/lib/utils";

/**
 * The piano keys as the app's progress language ("Stage", docs/redesign/REDESIGN-PLAN.md): one octave of white keys, each one a step
 * (a day of the week, a day until class, a part of a scale), lit in Burnt Orange when it is done. The black keys sit between them as on
 * a real keyboard (after the 1st, 2nd, 4th, 5th and 6th white key of every octave) and never carry meaning. Lit keys rise in one after
 * another when the row first appears; reduced motion shows them at once.
 *
 * It is a picture with a label: give `label` the sentence a screen reader should hear ("Practiced 4 of 7 days this week").
 */
export function KeysProgress({
  lit,
  current,
  label,
  className,
  size = "sm",
  tone = "accent",
}: {
  /** One entry per white key: true when that step is done. */
  lit: boolean[];
  /** The step that is now (today), drawn with a ring so it can be found even when not yet lit. */
  current?: number;
  label: string;
  className?: string;
  size?: "sm" | "md";
  /** "neutral" lights the keys in the text colour instead of red, for small figures beside the screen's one red thing (Home's tiles). */
  tone?: "accent" | "neutral";
}) {
  const blackAfter = new Set([0, 1, 3, 4, 5]);
  return (
    <span
      role="img"
      aria-label={label}
      // Keys are taller than wide, as on a real keyboard: a minimum height (a caller's smaller h-* cannot squash them into a barcode)
      // and a cap on the width of the row, so each key stays a key at every size (G1).
      className={cn("keys-progress relative flex w-full gap-[2px]", size === "sm" ? "h-8 min-h-7 max-w-[12rem]" : "h-12 min-h-10 max-w-[16rem]", className)}
    >
      {lit.map((on, i) => (
        <span
          key={i}
          className={cn(
            "keys-progress-white relative block flex-1 rounded-b-[4px] rounded-t-[1px]",
            // An unlit key is still clearly a key (the last keys used to fade into the surface).
            on ? (tone === "neutral" ? "bg-slate-50/85" : "bg-signal") : "bg-slate-50/22 shadow-[inset_0_0_0_1px_rgb(var(--c-s-50)/0.14)]",
            current === i && !on && (tone === "neutral" ? "ring-1 ring-inset ring-slate-50/60" : "ring-1 ring-inset ring-signal-fg/70"),
          )}
          style={on ? { animationDelay: `${i * 45}ms` } : undefined}
          data-on={on ? "" : undefined}
        >
          {blackAfter.has(i % 7) && i < lit.length - 1 && (
            <span
              aria-hidden
              // Between two white keys, about 60% of their height, narrower than a white key: a black key, not a square.
              className="keys-progress-black absolute -right-[calc(21%+1px)] top-0 z-10 block h-[60%] w-[42%] rounded-b-[3px] bg-[#0a0a0a] shadow-[0_0_0_1.5px_rgb(var(--neu-base))]"
            />
          )}
        </span>
      ))}
    </span>
  );
}

export { litFromAmounts } from "@/lib/keysProgressRules";

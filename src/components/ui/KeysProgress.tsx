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
}: {
  /** One entry per white key: true when that step is done. */
  lit: boolean[];
  /** The step that is now (today), drawn with a ring so it can be found even when not yet lit. */
  current?: number;
  label: string;
  className?: string;
  size?: "sm" | "md";
}) {
  const blackAfter = new Set([0, 1, 3, 4, 5]);
  return (
    <span
      role="img"
      aria-label={label}
      className={cn("keys-progress relative flex w-full gap-[2px]", size === "sm" ? "h-6" : "h-10", className)}
    >
      {lit.map((on, i) => (
        <span
          key={i}
          className={cn(
            "keys-progress-white relative block flex-1 rounded-b-[4px] rounded-t-[1px]",
            on ? "bg-signal" : "bg-slate-50/12",
            current === i && !on && "ring-1 ring-inset ring-signal-fg/70",
          )}
          style={on ? { animationDelay: `${i * 45}ms` } : undefined}
          data-on={on ? "" : undefined}
        >
          {blackAfter.has(i % 7) && i < lit.length - 1 && (
            <span
              aria-hidden
              className="keys-progress-black absolute -right-[calc(25%+1px)] top-0 z-10 block h-[58%] w-1/2 rounded-b-[3px] bg-[#0a0a0a] shadow-[0_0_0_1.5px_rgb(var(--neu-base))]"
            />
          )}
        </span>
      ))}
    </span>
  );
}

export { litFromAmounts } from "@/lib/keysProgressRules";

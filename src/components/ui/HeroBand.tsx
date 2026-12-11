import { Children, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { KeysProgress } from "@/components/ui/KeysProgress";

/**
 * The app's hero band (DESIGN.md, "Band, sheet and tiles"): the screen's one big fact, with a quiet sheet joined to its foot for the
 * controls. At most one per screen. Drawn as the clean highlight card (the "See it work" look, 2026-12-11): a flat soft red tint, no
 * gradient, no decorative keyboard, text in the theme's own colours. The sheet joins the band's foot as one card.
 *
 * `title` is a sentence ("Nothing booked yet"). Give `figure` as well when the fact is a figure (a time, an amount, a count): then
 * `title` is the small line over it and the figure is the biggest thing on the screen.
 */
export function HeroBand({
  eyebrow,
  title,
  figure,
  meta,
  children,
  progress,
  figureSize = "hero",
  className,
}: {
  eyebrow: string;
  title: ReactNode;
  figure?: ReactNode;
  /** One quiet line under the fact (a `Meta`, or plain text). Drawn light whatever it holds. */
  meta?: ReactNode;
  /** The controls, drawn on the sheet under the band. Children that render nothing leave no sheet. */
  children?: ReactNode;
  /** Kept for callers; the clean card draws no artwork. */
  artwork?: string;
  /** Kept for callers; the clean card draws no decorative keys. */
  keys?: boolean;
  /** An octave of keys under the fact that lights step by step (KeysProgress); on the band the lit keys are white. */
  progress?: { lit: boolean[]; label: string };
  /** `figure` for a counter that is the point of the screen (the streak, DESIGN.md `text-figure`); `hero` for any other figure. */
  figureSize?: "hero" | "figure";
  className?: string;
}) {
  const hasSheet = Children.toArray(children).length > 0;
  // No overflow clipping on the section itself: a menu in the sheet has to open past the card's edge.
  return (
    <section aria-label={eyebrow} className={cn("relative rounded-card", className)}>
      <div className={cn("band-art clean-highlight relative overflow-hidden", hasSheet ? "rounded-t-card" : "rounded-card")}>
        <div className="relative px-5 pt-5 pb-5 md:px-6 md:pt-6 md:pb-6">
          <p className="text-small font-medium text-signal-fg">{eyebrow}</p>
          {figure !== undefined && figure !== null ? (
            <>
              <p className="mt-1 text-body font-medium text-slate-200">{title}</p>
              <p className={cn("mt-0.5 font-bold leading-none tabular-nums text-slate-50", figureSize === "figure" ? "text-figure" : "text-hero")}>{figure}</p>
            </>
          ) : (
            <p className="mt-1 max-w-xl text-headline font-semibold leading-tight text-slate-50 text-balance">{title}</p>
          )}
          {meta && <div className="mt-2 text-small text-slate-300">{meta}</div>}
          {progress && <KeysProgress {...progress} className="mt-4 max-w-[16rem]" />}
        </div>
      </div>
      {/* The sheet joins the band's foot as one card (audit G9): with frosted glass, a sheet drawn half over the band let the band show
          through it, which read as two cards colliding. */}
      {hasSheet && <div className="band-sheet relative rounded-b-card bg-neu-base px-5 pb-4 pt-3 sm:px-6">{children}</div>}
    </section>
  );
}

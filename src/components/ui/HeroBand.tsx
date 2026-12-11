import { Children, type CSSProperties, type ReactNode } from "react";
import { artworkColors } from "@/components/home/RoadmapArtwork";
import { RoadmapKeys } from "@/components/home/RoadmapCard";
import { cn } from "@/lib/utils";
import { KeysProgress } from "@/components/ui/KeysProgress";

/**
 * The app's hero band (DESIGN.md, "Band, sheet and tiles"): one colored sky over piano keys carrying the screen's one big fact, with a
 * quiet sheet joined to its foot for the controls. At most one per screen. The band is the same in both themes, so its
 * text is always light; a dark veil keeps that text above 4.5:1. The sheet joins the band's foot as one card.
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
  artwork = "dusk",
  keys = true,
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
  /** A roadmap artwork key (dusk, dawn, ...); see `ROADMAP_ARTWORKS`. */
  artwork?: string;
  /** The row of piano keys along the band's foot. */
  keys?: boolean;
  /** An octave of keys under the fact that lights step by step (KeysProgress); on the band the lit keys are white. */
  progress?: { lit: boolean[]; label: string };
  /** `figure` for a counter that is the point of the screen (the streak, DESIGN.md `text-figure`); `hero` for any other figure. */
  figureSize?: "hero" | "figure";
  className?: string;
}) {
  const a = artworkColors(artwork);
  const hasSheet = Children.toArray(children).length > 0;
  // No overflow clipping on the section itself: a menu in the sheet has to open past the card's edge. Only the colored layer clips.
  return (
    <section aria-label={eyebrow} className={cn("relative rounded-sheet shadow-raised-mid", className)}>
      <div
        className={cn("band-art color-tile relative overflow-hidden text-white", hasSheet ? "rounded-t-sheet" : "rounded-sheet")}
        style={{ "--band-from": a.from, "--band-via": a.via, "--band-to": a.to } as CSSProperties}
      >
        <div aria-hidden className="band-shade absolute inset-0 bg-gradient-to-b from-black/30 via-black/20 to-black/30" />
        {/* The decorative keyboard steps aside when the band carries progress keys, so there is one row of keys, not two. */}
        {keys && !progress && (
          <div aria-hidden className="absolute inset-0 opacity-60">
            <RoadmapKeys />
          </div>
        )}
        <div className={cn("relative px-6 pt-6 md:px-8 md:pt-8", "pb-6 md:pb-8")}>
          <p className="text-small font-medium text-white/90">{eyebrow}</p>
          {figure !== undefined && figure !== null ? (
            <>
              <p className="mt-1 text-body font-medium text-white/95">{title}</p>
              <p className={cn("mt-0.5 font-bold leading-none tabular-nums", figureSize === "figure" ? "text-figure" : "text-hero")}>{figure}</p>
            </>
          ) : (
            <p className="mt-2 max-w-xl text-headline font-semibold leading-tight text-balance">{title}</p>
          )}
          {meta && <div className="mt-3 text-small text-white/95 [&_*]:!text-white/95">{meta}</div>}
          {progress && <KeysProgress {...progress} className="mt-4 max-w-[16rem]" />}
        </div>
      </div>
      {/* The sheet joins the band's foot as one card (audit G9): with frosted glass, a sheet drawn half over the band let the band show
          through it, which read as two cards colliding. */}
      {hasSheet && <div className="band-sheet relative rounded-b-sheet border-t border-white/10 bg-neu-base px-5 pb-4 pt-3 sm:px-6">{children}</div>}
    </section>
  );
}

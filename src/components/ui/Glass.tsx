"use client";

/**
 * Glass for the floating layer, the one way the app uses the liquid glass component ("Stage", docs/redesign/REDESIGN-PLAN.md).
 *
 * Glass goes only on what floats over content: the dock, the top bar, sheets, menus, toasts, Atom and the one main button over art.
 * Never on a card, a row or a table. This wrapper:
 * - follows the theme (dark or light glass) so no caller picks an appearance by hand;
 * - uses frosted glass ("regular") for chrome that carries words, clear glass for a button over a picture;
 * - respects reduced motion (the component's "full" motion already reads prefers-reduced-motion);
 * - keeps a budget: each glass element paints its own map on the main thread, so past GLASS_BUDGET live pieces a new one draws as a
 *   plain solid floating surface (`.stage-float`) instead of glass. A screen that hits the budget is using glass where it should not.
 */
import * as React from "react";
import {
  LiquidGlass,
  LiquidGlassButton,
  type LiquidGlassButtonProps,
  type LiquidGlassProps,
} from "@/components/ui/apple-tahoe-liquid-glass-button";
import { useTheme } from "@/components/theme/ThemeProvider";
import { themeMode } from "@/lib/themes";
import { cn } from "@/lib/utils";

export const GLASS_BUDGET = 16;

let live = 0;

/** Claims one place in the budget for as long as the element is mounted. The first render decides; it never flips while mounted. */
function useGlassSlot(): boolean {
  const [granted] = React.useState(() => live < GLASS_BUDGET);
  React.useEffect(() => {
    if (!granted) return;
    live += 1;
    return () => {
      live -= 1;
    };
  }, [granted]);
  return granted;
}

function useAppearance(): "dark" | "light" {
  const { resolvedTheme } = useTheme();
  return themeMode(resolvedTheme) === "dark" ? "dark" : "light";
}

type Kind = "chrome" | "over-art";

type GlassProps = Omit<LiquidGlassProps, "appearance" | "material"> & {
  /** "chrome" (default): frosted, for bars, sheets and menus that carry words. "over-art": clear, for something resting on a picture. */
  kind?: Kind;
  /** Only for a screen pinned to one mode whatever the theme (the dark sign-in photo pages). */
  forceAppearance?: "dark" | "light";
};

export const Glass = React.forwardRef<HTMLDivElement, GlassProps>(function Glass(
  { kind = "chrome", className, asChild, children, forceAppearance, ...rest },
  ref,
) {
  const themeAppearance = useAppearance();
  const appearance = forceAppearance ?? themeAppearance;
  const granted = useGlassSlot();
  if (!granted) {
    if (asChild && React.isValidElement<{ className?: string }>(children)) {
      return React.cloneElement(children, { className: cn(children.props.className, "stage-float") });
    }
    return (
      <div ref={ref} className={cn("stage-float", className)} {...rest}>
        {children}
      </div>
    );
  }
  return (
    <LiquidGlass
      ref={ref}
      asChild={asChild}
      appearance={appearance}
      material={kind === "chrome" ? "regular" : "clear"}
      className={className}
      {...rest}
    >
      {children}
    </LiquidGlass>
  );
});

type GlassButtonProps = Omit<LiquidGlassButtonProps, "appearance" | "material" | "interactive"> & {
  /** The one main action: tinted Burnt Orange so it reads as the thing to press. */
  primary?: boolean;
  /** Resting on a picture (Home's hero, the scale art): dark frosted glass whatever the theme, so its white words keep their contrast
   *  over a bright picture. */
  onArt?: boolean;
};

/** The main button over art (Home's hero, the scale page, the public hero). Press, squish and glow springs on. With `asChild` the
 *  single child (a Link) becomes the button. */
export const GlassButton = React.forwardRef<HTMLButtonElement, GlassButtonProps>(function GlassButton(
  { primary = false, onArt = false, className, children, asChild, ...rest },
  ref,
) {
  const themeAppearance = useAppearance();
  const granted = useGlassSlot();
  if (!granted) {
    const solid = cn("stage-float inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 font-semibold", className);
    if (asChild && React.isValidElement<{ className?: string }>(children)) {
      return React.cloneElement(children, { className: cn(children.props.className, solid) });
    }
    return (
      <button ref={ref} className={solid} {...rest}>
        {children}
      </button>
    );
  }
  return (
    <LiquidGlassButton
      ref={ref}
      asChild={asChild}
      appearance={onArt ? "dark" : themeAppearance}
      material={onArt ? "regular" : "clear"}
      interactive
      tint={primary ? "#DE1F38" : undefined}
      className={cn(primary && "text-signal-ink", onArt && "text-white", className)}
      {...rest}
    >
      {children}
    </LiquidGlassButton>
  );
});

/**
 * Glass behind a floating panel's content (sheets, dialogs, menus, drawers). Put it first inside the panel; the panel takes the class
 * `stage-glass` (transparent, the floating shadow, its own stacking context) so the glass shows. The veil on top keeps long text and
 * forms readable (`--stage-panel-veil`). Over the budget it is a solid `.stage-float` layer instead. Short panels only: in a panel
 * that scrolls as a whole, the backing scrolls with it, so put it on the panel's outer, non-scrolling element.
 */
export function GlassBacking({ forceAppearance }: { forceAppearance?: "dark" | "light" } = {}) {
  return (
    <Glass
      aria-hidden
      forceAppearance={forceAppearance}
      className="pointer-events-none absolute inset-0 -z-10"
      style={{ borderRadius: "inherit", boxShadow: "none" }}
    >
      <span aria-hidden className="absolute inset-0" style={{ borderRadius: "inherit", background: "var(--stage-panel-veil)" }} />
    </Glass>
  );
}

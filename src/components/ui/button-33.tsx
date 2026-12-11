import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Sparkles } from "@/components/ui/appIcons";

// From the 21st.dev "Generate AI Button" (shadcnspace/button-33). The animated
// gradient border is split out as `AiBorder` so Atom's panel, bubbles and inputs
// can wear the exact same border; the button itself is unchanged apart from
// making its label, click handler and a few button props configurable.
// Kept faint on purpose: Atom and the Ask AI button sit on the app surface, so a hint of warmth is enough.
/** Was a faint orange glow around Atom's pieces; empty since the elevate declutter pass (2026-12-04), kept so callers compile. */
export const AI_HALO = "0 0 0 0 transparent";

export function AiBorder({
  rounded = "rounded-full",
  spin = true,
  spinClass = "size-40",
  surface = "bg-background",
  glow = false,
  plain = false,
  calm = false,
}: {
  rounded?: string;
  spin?: boolean;
  spinClass?: string;
  /** Fill inside the border. Atom passes the neumorphic base so its parts sit on the same surface as the app. */
  surface?: string;
  /** Still, even ring: the same blue and orange blended all the way around instead of a moving arc. */
  glow?: boolean;
  /** No gradient at all: just the neutral ring. */
  plain?: boolean;
  /** Solid, quiet ring that makes one slow orbit every 10 seconds and rests in between. */
  calm?: boolean;
}) {
  // Elevate pass 1 (declutter, 2026-12-04): the orange-to-amber glow and the spinning arc were decoration, so every AI border is now the
  // plain hairline ring. The props stay so callers keep compiling; spin, glow, calm and plain all draw the same quiet ring.
  void spin; void spinClass; void glow; void plain; void calm;
  return (
    <div className={`pointer-events-none absolute inset-0 z-0 overflow-hidden bg-border ${rounded}`}>
      <div className={`absolute inset-px ${surface} ${rounded}`} />
    </div>
  );
}

const GenerateAIButton = ({
  label = "Ask AI",
  children,
  onClick,
  type = "button",
  disabled,
  ariaLabel,
  icon = true,
  spin = true,
  glow = false,
  plain = false,
  calm = false,
  surface,
  className = "",
}: {
  label?: string;
  children?: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  ariaLabel?: string;
  icon?: boolean;
  /** false = the gradient glow stays but holds still. */
  spin?: boolean;
  /** Still, smooth ambient glow all around the button (replaces the moving arc). */
  glow?: boolean;
  /** Neutral ring, no gradient (e.g. a send button with nothing to send yet). */
  plain?: boolean;
  /** Quiet version for the always-visible Ask AI button: one orbit every 10 seconds, a faint still glow the rest of the time. */
  calm?: boolean;
  surface?: string;
  className?: string;
}) => {
  return (
    <Button
      variant="secondary"
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`relative h-10 gap-2 overflow-hidden rounded-full border-transparent px-6 text-primary cursor-pointer ${calm ? "ai-orbit-host" : ""} ${className}`}
    >
      {/* No border: the grey fill of a secondary button, as in the demos (the border props are kept for callers). */}
      {void spin}{void surface}{void glow}{void plain}

      <span className="relative z-10 flex items-center justify-center gap-2">
        {icon && <Sparkles className="size-4" fill="currentColor" />}
        {children ?? label}
      </span>
    </Button>
  );
};

export default GenerateAIButton;

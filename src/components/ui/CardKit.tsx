import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The pieces every card is built from, so each one has the same clear order: what it is (eyebrow), which one (title, the one loud
 * line), the few facts that matter (value first, label under it), one quiet meta line, at most one problem, and the actions at the foot.
 * The rules behind them are in DESIGN.md, "Hierarchy".
 */

type Tone = "default" | "muted" | "success" | "warning" | "danger" | "accent";

const VALUE_TONE: Record<Tone, string> = {
  default: "text-slate-100",
  muted: "text-slate-400",
  success: "text-emerald-400",
  warning: "text-slate-50",
  danger: "text-red-400",
  accent: "text-signal-fg",
};

/**
 * A card's head: a small eyebrow naming the kind of thing, the title (the one loud line), an optional quiet subtitle, and at most one
 * status on the right. `title` is the focal point of the card, so nothing else in the card should be this size.
 */
export function CardHead({
  eyebrow,
  title,
  subtitle,
  status,
  as: Heading = "h2",
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  status?: ReactNode;
  as?: "h2" | "h3" | "p";
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="text-caption font-medium uppercase tracking-caps text-slate-500">{eyebrow}</p>}
        <Heading className={cn("text-title font-semibold text-slate-50 text-balance", eyebrow && "mt-1")}>{title}</Heading>
        {subtitle && <p className="mt-1 text-small text-slate-400">{subtitle}</p>}
      </div>
      {status && <div className="shrink-0 pt-0.5">{status}</div>}
    </div>
  );
}

/** A short set of facts read side by side: two across on a phone, up to four on a computer. Holds `Fact`s. */
export function Facts({ children, className, columns = 4 }: { children: ReactNode; className?: string; columns?: 2 | 3 | 4 }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-4", columns === 3 && "sm:grid-cols-3", columns === 4 && "sm:grid-cols-4", className)}>{children}</dl>
  );
}

/**
 * One fact, value first: the value is what you read (body, medium, bright; one step below the card's title so it never competes with it),
 * the label is a small muted word under it. Labels are a
 * last resort, so keep them to one or two words ("Next bill", "Paid"). The label stays first in the markup (a `dt` must come before
 * its `dd`) and is drawn under the value.
 */
export function Fact({
  label,
  value,
  tone = "default",
  hero,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  tone?: Tone;
  /** The one figure the card is about (a date, an amount): headline size, so it is the first thing read after the title. At most one per card. */
  hero?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col-reverse justify-end", className)}>
      <dt className="mt-0.5 text-caption text-slate-500">{label}</dt>
      {/* Ordinary values wrap instead of being cut ("Dec 23, 9:52 A…" at 768px, friction #131); a hero figure stays on one line. */}
      <dd className={cn("font-medium tabular-nums", hero ? "truncate text-headline font-semibold" : "break-words text-body", VALUE_TONE[tone])}>{value}</dd>
    </div>
  );
}

/** One quiet line of supporting facts, joined with " · ". Empty items are dropped, so callers can pass conditionals. */
export function Meta({ items, className }: { items: (ReactNode | null | undefined | false)[]; className?: string }) {
  const shown = items.filter((item) => item !== null && item !== undefined && item !== false && item !== "");
  if (shown.length === 0) return null;
  return (
    <p className={cn("text-small text-slate-500", className)}>
      {shown.map((item, i) => (
        <span key={i}>
          {i > 0 && <span aria-hidden> · </span>}
          {item}
        </span>
      ))}
    </p>
  );
}

// A tint over the card's own fill, never a bare tint: over the studio photo a bare 10% tint let the logo and guitars show through the
// warning and its title fell to 1.49:1 in light mode (audit G4). `.surface-solid` keeps the fill nearly opaque.
const CALLOUT_TONE = {
  warning: "bg-neu-base bg-[linear-gradient(rgb(var(--c-ye-300)/0.12),rgb(var(--c-ye-300)/0.12))] text-slate-100",
  danger: "bg-neu-base bg-[linear-gradient(rgb(var(--c-rd-400)/0.12),rgb(var(--c-rd-400)/0.12))] text-slate-100",
  neutral: "bg-neu-base text-slate-300",
} as const;

/**
 * The one thing on a card that needs a person (a late bill, a payment with no record): a tinted strip with one sentence and, if there is
 * one, the action that fixes it. At most one per card, or nothing stands out.
 */
export function Callout({
  tone = "warning",
  children,
  action,
  className,
}: {
  tone?: keyof typeof CALLOUT_TONE;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("surface-solid flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-control px-3 py-2.5 text-small", CALLOUT_TONE[tone], className)}>
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Where a card's actions live: under a hairline, right-aligned. Put at most one primary button here, one or two quiet ones, and
 * everything else (and anything destructive) in a "More" `ActionMenu` as the last item.
 */
export function CardFoot({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-50/8 pt-3", className)}>{children}</div>;
}

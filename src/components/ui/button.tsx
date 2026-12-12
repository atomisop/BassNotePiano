import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { MorphingSquare } from "@/components/ui/morphing-square"

/**
 * The one button for the whole app, in the app's one design language (DESIGN.md "Buttons"; Higgsfield shapes since 2026-12-12):
 * 12px rounded rectangles in the studio's red, black, white and grey.
 *
 * - primary: the solid red fill with a darker lip along its foot (`hf-primary`), the screen's ONE main action (Von Restorff).
 * - secondary: a faint fill with a thin edge (`hf-secondary`), every other action beside it.
 * - ghost: text with no fill until hover, for menu rows and tertiary actions.
 * - destructive: red words on a faint red fill, an action that removes or ends something.
 * - danger: solid red, only the final, irreversible step of a destructive flow.
 * - link: words in the accent, inside running text.
 *
 * Every button answers a press at once (Doherty: it dims and the main button sinks onto its lip while held), and is big enough to hit
 * (Fitts: 36px on a computer at the smallest, 44px on a touch screen through `tap`). Never made of glass. `outline`, `paper`,
 * `glass` and `default` are kept as names so older call sites compile, and they draw the same as secondary or primary.
 */
const press = "transition-[opacity,background-color,filter,transform,box-shadow] duration-150 ease-out active:opacity-80"
const primary = "hf-primary bg-signal text-signal-ink font-semibold hover:brightness-110"
const secondary = "hf-secondary bg-slate-50/[0.06] text-slate-50 font-semibold hover:bg-slate-50/10"

const buttonCva = cva(
  cn(
    "tap inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[12px] text-small focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40",
    press,
  ),
  {
    variants: {
      variant: {
        default: primary,
        primary,
        paper: secondary,
        secondary,
        outline: secondary,
        glass: secondary,
        ghost: "font-medium text-slate-200 hover:bg-slate-50/[0.08] hover:text-slate-50",
        destructive: "bg-red-500/[0.12] font-semibold text-red-300 hover:bg-red-500/[0.18]",
        danger: "bg-red-600 font-semibold text-white hover:brightness-110",
        link: "font-medium text-signal-fg underline-offset-4 hover:underline active:opacity-70",
      },
      size: {
        default: "h-10 px-4",
        sm: "h-9 px-3.5",
        lg: "h-12 px-6 text-body",
        icon: "h-10 w-10 px-0",
        iconSm: "h-9 w-9 px-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

/**
 * cva only joins strings, so a caller's override such as `className: "text-red-300"` on a ghost button used to lose to the variant's own
 * `text-slate-300` (whichever rule the stylesheet happened to print last won). Every quiet red "Cancel" in the app rendered gray because of
 * it. Running the result through `cn` (tailwind-merge) makes the caller's class always win.
 */
const buttonVariants = (props?: Parameters<typeof buttonCva>[0]) => cn(buttonCva(props))

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={asChild ? disabled : disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {!asChild && loading ? (
          <>
            <MorphingSquare size={14} className="shrink-0" />
            {children}
          </>
        ) : (
          children
        )}
      </Comp>
    )
  },
)
Button.displayName = "Button"

export { Button, buttonVariants }

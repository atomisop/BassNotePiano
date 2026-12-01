/**
 * The look of the dock and the computer's top bar (LiquidNavbar's `selector`). "Stage" (the owner, 2026-11-30,
 * docs/redesign/REDESIGN-PLAN.md): the pill is the app's liquid glass (`Glass`) and the selector is a light Burnt Orange capsule.
 * The earlier looks stay available: "neu" (the neumorphic pill of earlier the same day), "frost" (a frosted capsule), "signal" (a burnt
 * orange one) and "water" (the navbar's original WebGL drop).
 */
export const NAV_SELECTOR: "water" | "frost" | "signal" | "neu" | "stage" = "stage";

/** Whether a capsule selector bends the light behind it with the navbar's own lens. Off: under "stage" the pill's Glass does the bending. */
export const NAV_BEND = false;

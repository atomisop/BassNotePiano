/**
 * The selector the dock and the computer's top bar draw under the current item (LiquidNavbar's `selector`). The owner, 2026-11-30: the
 * app is neumorphic, so both bars are a raised pill of the page's own colour with the selector pressed into it ("neu"). The earlier looks
 * stay available: "frost" (a frosted capsule), "signal" (a burnt orange one) and "water" (the navbar's original WebGL drop).
 */
export const NAV_SELECTOR: "water" | "frost" | "signal" | "neu" = "neu";

/** Whether a capsule selector bends the light behind it. Off: nothing in the app bends light since it went neumorphic (2026-11-30). */
export const NAV_BEND = false;

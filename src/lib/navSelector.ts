/**
 * The selector the dock and the computer's top bar draw under the current item (LiquidNavbar's `selector`). The owner, 2026-11-29: not
 * the white water drop ("it doesn't go with the theme of the rest of the app"), a frosted round capsule like Instagram's. "signal" is the
 * burnt orange version that was tried beside it; "water" is the navbar's original WebGL drop. Change it here and both bars follow.
 */
export const NAV_SELECTOR: "water" | "frost" | "signal" = "frost";

/** The capsule bends the light behind it at its rim, with no colour fringe and no blur (the owner, 2026-11-29: "bend light without
 *  creating that refraction colors"). Chrome, Edge and Android only; other browsers show the same clear capsule without the bend. */
export const NAV_BEND = true;

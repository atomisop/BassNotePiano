/**
 * Every surface in the app is solid (2026-11-30, the owner: "remove all glass morphism, change the app to neumorphism"). The old "Solid
 * surfaces" setting is gone because there is nothing left to switch: THEME_BOOT_SCRIPT sets this attribute on every page before first
 * paint, and the CSS that keys on it keeps the last glass utilities opaque.
 */
export const SOLID_SURFACES_ATTRIBUTE = "data-solid-surfaces";

/** Always true, for code that would otherwise build a glass lens (GlassLens, LoginGlass): no lens is ever built. */
export function solidSurfacesOn(): boolean {
  return true;
}

/**
 * THEME_BOOT_SCRIPT sets this attribute on every page before first paint, and the CSS that keys on it keeps the old glass utilities
 * opaque. Content surfaces are solid ("Stage", docs/redesign/REDESIGN-PLAN.md); only `Glass` (the floating layer) is see-through.
 */
export const SOLID_SURFACES_ATTRIBUTE = "data-solid-surfaces";

import { describe, expect, it } from "vitest";
import { THEME_BOOT_SCRIPT } from "@/lib/themes";
import { SOLID_SURFACES_ATTRIBUTE, solidSurfacesOn } from "@/lib/solidSurfaces";

describe("solid surfaces (the app is neumorphic, never glass)", () => {
  it("is always on, so no glass lens is ever built", () => {
    expect(solidSurfacesOn()).toBe(true);
  });

  it("the boot script sets the attribute on every page before first paint, whatever is stored", () => {
    expect(THEME_BOOT_SCRIPT).toContain(`d.setAttribute('${SOLID_SURFACES_ATTRIBUTE}', 'on');`);
    expect(THEME_BOOT_SCRIPT).not.toContain("bnp-solid-surfaces");
  });
});

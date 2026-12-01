import { describe, expect, it } from "vitest";
import { THEME_BOOT_SCRIPT } from "@/lib/themes";
import { SOLID_SURFACES_ATTRIBUTE } from "@/lib/solidSurfaces";

describe("solid surfaces (content is never glass)", () => {
  it("the boot script sets the attribute on every page before first paint, whatever is stored", () => {
    expect(THEME_BOOT_SCRIPT).toContain(`d.setAttribute('${SOLID_SURFACES_ATTRIBUTE}', 'on');`);
    expect(THEME_BOOT_SCRIPT).not.toContain("bnp-solid-surfaces");
  });
});

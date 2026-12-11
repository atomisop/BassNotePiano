import { describe, expect, it } from "vitest";
import { pickViewTarget, viewSideOf } from "@/lib/adminViewSwitch";

describe("owner's Admin switch", () => {
  it("sorts pages into the admin and student sides", () => {
    expect(viewSideOf("/admin")).toBe("admin");
    expect(viewSideOf("/admin/users/abc")).toBe("admin");
    expect(viewSideOf("/dashboard")).toBe("student");
    expect(viewSideOf("/lessons")).toBe("student");
    expect(viewSideOf("/administrator")).toBe("student");
    expect(viewSideOf("/onboarding")).toBeNull();
  });

  it("returns to the remembered page on the same side", () => {
    expect(pickViewTarget("admin", "/admin/schedule?view=TODAY")).toBe("/admin/schedule?view=TODAY");
    expect(pickViewTarget("student", "/lessons")).toBe("/lessons");
  });

  it("falls back to the side's front page", () => {
    expect(pickViewTarget("admin", null)).toBe("/admin");
    expect(pickViewTarget("student", null)).toBe("/dashboard");
    expect(pickViewTarget("admin", "/lessons")).toBe("/admin");
    expect(pickViewTarget("student", "/admin")).toBe("/dashboard");
    expect(pickViewTarget("student", "//evil.example/x")).toBe("/dashboard");
    expect(pickViewTarget("student", "https://evil.example")).toBe("/dashboard");
  });
});

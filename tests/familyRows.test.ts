import { describe, expect, it } from "vitest";
import { groupFamilies } from "@/lib/familyRows";

const row = (id: string, label: string) => ({ id, label });

describe("families on the People list", () => {
  const rows = [row("a", "Abel Stone"), row("d", "Dawit Montero"), row("m", "Mimi Montero"), row("s", "Sara"), row("y", "Yosef"), row("z", "Zed Alone")];

  it("puts parents and their kids together, parents first, where the family's first member stood", () => {
    const out = groupFamilies(rows, [{ parentId: "d", childId: "y" }, { parentId: "d", childId: "s" }, { parentId: "m", childId: "y" }]);
    expect(out.map((r) => r.id)).toEqual(["a", "d", "m", "s", "y", "z"]);
    expect(out.map((r) => r.family?.position ?? null)).toEqual([null, "first", "middle", "middle", "last", null]);
    expect(out.find((r) => r.id === "d")!.family).toMatchObject({ role: "parent", line: "Parent of Yosef and Sara" });
    expect(out.find((r) => r.id === "m")!.family).toMatchObject({ role: "parent", line: "Parent of Yosef" });
    expect(out.find((r) => r.id === "y")!.family).toMatchObject({ role: "kid", line: "Kid of Dawit and Mimi" });
  });

  it("pulls a kid up to the parent even when their names sort far apart", () => {
    const out = groupFamilies([row("k", "Aaron"), row("x", "Bea Middle"), row("p", "Zara Parent")], [{ parentId: "p", childId: "k" }]);
    expect(out.map((r) => r.id)).toEqual(["p", "k", "x"]);
    expect(out[0].family?.position).toBe("first");
    expect(out[1].family?.position).toBe("last");
  });

  it("leaves the list alone when nobody on it is linked, or the other side is filtered out", () => {
    expect(groupFamilies(rows, [])).toEqual(rows);
    const out = groupFamilies(rows, [{ parentId: "gone", childId: "y" }]);
    expect(out.map((r) => r.id)).toEqual(rows.map((r) => r.id));
    expect(out.every((r) => !r.family)).toBe(true);
  });
});

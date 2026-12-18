import { describe, it, expect } from "vitest";
import { positionLabel, readChapters, validateChapters } from "@/lib/lessonChapters";

describe("Teacher chapter markers", () => {
  it("sorts, strips extra data and reads a page number or timestamp", () => {
    expect(validateChapters([
      { at: 82, title: "  Hands   together ", hidden: true }, { at: 0, title: "Listen" },
    ], "VIDEO", 83)).toEqual([{ at: 0, title: "Listen" }, { at: 82, title: "Hands together" }]);
    expect(positionLabel("PDF", 3)).toBe("Page 3");
    expect(positionLabel("VIDEO", 83)).toBe("1:23");
    expect(positionLabel("VIDEO", 3602)).toBe("60:02");
    expect(validateChapters([], "VIDEO")).toEqual([]);
  });
  it("treats the start of a video and the first page differently", () => {
    const marker = { at: 0, title: "Listen" };
    expect(() => validateChapters([marker], "PDF")).toThrow("page");
    expect(() => validateChapters([{ ...marker, at: 10 }], "VIDEO", 10)).toThrow("end");
    expect(() => validateChapters([marker, marker], "VIDEO")).toThrow("already");
    expect(readChapters([marker], "PDF")).toEqual([]);
  });
  it("requires a list of real positions with short, readable titles", () => {
    for (const input of [null, 42, false, [null], [{ at: NaN, title: "Title" }], [{ at: 1.2, title: "Intro" }],
      [{ at: 1, title: " " }], [{ at: 1, title: "a".repeat(81) }], new Array(51).fill({ at: 3, title: "Section" })]) {
      expect(() => validateChapters(input, "PDF")).toThrow();
      expect(readChapters(input, "PDF")).toEqual([]);
    }
  });
});

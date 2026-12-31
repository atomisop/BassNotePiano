import { describe, expect, it } from "vitest";
import { NOTE_STARTERS, addNoteStarter, messageTemplates } from "@/lib/messageTemplates";

describe("message templates", () => {
  it("fill in the first name, fit the message sheet, and carry no em dash", () => {
    const list = messageTemplates(" Yosef ");
    expect(list.map((t) => t.id)).toEqual(["late", "soon", "makeup", "great", "welcome", "report", "miss", "review", "practice"]);
    for (const t of list) {
      expect(t.body.startsWith("Hi Yosef,")).toBe(true);
      expect(t.title.length).toBeLessThanOrEqual(120);
      expect(t.body.length).toBeLessThanOrEqual(4000);
      expect(`${t.title}${t.body}`).not.toMatch(/\u2014/);
    }
  });

  it("still reads right with no name", () => {
    expect(messageTemplates("")[0].body.startsWith("Hi there,")).toBe(true);
  });

  it("adds a note starter on its own line, after what is already written", () => {
    expect(addNoteStarter("", "Homework: ")).toBe("Homework: ");
    expect(addNoteStarter("Worked on: scales  \n", "Arrived late.")).toBe("Worked on: scales\nArrived late.");
    expect(NOTE_STARTERS.every((n) => !n.text.includes("\u2014"))).toBe(true);
  });
});

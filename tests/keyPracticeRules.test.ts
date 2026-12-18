import { describe, expect, it } from "vitest";
import { isPlayedKey, keyProgress, nextUnplayed, playerPosition, practiceInstrument } from "@/lib/keyPracticeRules";
import { ROOT_KEYS, type RootKey } from "@/lib/music-theory";

describe("Remembering practice", () => {
  it("follows the circle of fifths, skips saved keys and wraps around", () => {
    const played = new Set<RootKey>();
    for (const root of ROOT_KEYS) {
      expect(nextUnplayed(played)).toBe(root);
      played.add(root);
    }
    expect(nextUnplayed(played)).toBeNull();
    played.delete("Db");
    expect(nextUnplayed(played, "Bb")).toBe("Db");
    expect(nextUnplayed(played, "Db")).toBe("Db");
  });
  it("resumes each instrument separately and holds the last key for review after all twelve", () => {
    const rows = [
      ...ROOT_KEYS.slice().reverse().map(key => ({ key, instrument: "GUITAR" as const })),
      { key: "F#" as const, instrument: "BASS" as const },
    ];
    expect(keyProgress(rows, "GUITAR")).toMatchObject({ next: null, resume: ROOT_KEYS[0] });
    expect(keyProgress(rows, "BASS")).toMatchObject({ next: "Db", resume: "Db" });
    expect(keyProgress(rows, "PIANO_KEYBOARD")).toMatchObject({ next: "C", resume: "C" });
  });

  it("keeps only supported instruments and spellings", () => {
    expect(practiceInstrument("BASS")).toBe("BASS");
    expect(practiceInstrument(null)).toBe("PIANO_KEYBOARD");
    expect(isPlayedKey({ instrument: "BASS", key: "Db" })).toBe(true);
    expect(isPlayedKey({ instrument: "OTHER", key: "Db" })).toBe(false);
    expect(isPlayedKey({ instrument: "GUITAR", key: "Cb" })).toBe(false);
  });
  it("does not treat a PDF page like elapsed video time", () => {
    expect(playerPosition("VIDEO", 0)).toBe(true);
    expect(playerPosition("PDF", 0)).toBe(false);
    expect(playerPosition("PDF", 1)).toBe(true);
    for (const x of [null, {}, "3", 1.5, -1, 2 ** 31]) expect(playerPosition("VIDEO", x)).toBe(false);
  });
});

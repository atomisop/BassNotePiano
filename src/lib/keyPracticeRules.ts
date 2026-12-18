import type { PrimaryInstrument } from "@prisma/client";
import { ROOT_KEYS, type RootKey } from "./music-theory";

export const KEY_INSTRUMENTS = ["PIANO_KEYBOARD", "GUITAR", "BASS"] as const;
export type KeyInstrument = (typeof KEY_INSTRUMENTS)[number];
export type PlayedKey = { instrument: KeyInstrument; key: RootKey };

export function practiceInstrument(instrument: PrimaryInstrument | null): KeyInstrument {
  return instrument === "GUITAR" || instrument === "BASS" ? instrument : "PIANO_KEYBOARD";
}

export function isPlayedKey(entry: { instrument: string; key: string }): entry is PlayedKey {
  return KEY_INSTRUMENTS.some((name) => name === entry.instrument) && ROOT_KEYS.some((name) => name === entry.key);
}

// The school teaches the circle of fifths in this order, including the change from F# to Db.
export function nextUnplayed(played: ReadonlySet<RootKey>, after?: RootKey) {
  const start = after ? ROOT_KEYS.indexOf(after) + 1 : 0;
  for (let step = 0; step < ROOT_KEYS.length; step++) {
    const key = ROOT_KEYS[(start + step) % ROOT_KEYS.length];
    if (!played.has(key)) return key;
  }
  return null;
}

/** Saved rows arrive in play order. Keep each instrument's place separately. */
export function keyProgress(rows: readonly PlayedKey[], instrument: KeyInstrument) {
  const saved = rows.filter((row) => row.instrument === instrument).map((row) => row.key);
  const played = new Set(saved);
  const last = saved.at(-1);
  const next = nextUnplayed(played, last);
  return { played, next, resume: next ?? last ?? "C" };
}

export function playerPosition(type: "VIDEO" | "PDF", value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value <= 2_147_483_647 && value >= (type === "PDF" ? 1 : 0);
}

export function parsePracticeSelection(instrument: unknown, key: unknown): PlayedKey | null {
  if (typeof instrument !== "string" || typeof key !== "string") return null;
  const entry = { instrument, key };
  return isPlayedKey(entry) ? entry : null;
}

export function keyPracticeLink(slug: string, entry?: PlayedKey | null) {
  const params = new URLSearchParams({ step: "practice" });
  if (entry) {
    params.set("instrument", entry.instrument);
    params.set("key", entry.key);
  }
  return "/scales/" + encodeURIComponent(slug) + "?" + params.toString();
}

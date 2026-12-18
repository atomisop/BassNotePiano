import type { InstrumentVoice } from "./audio-engine";
import { ROOT_KEYS, type RootKey } from "./music-theory";
import { noteLabel } from "./piano/notes";
import { arrangeDuet, DUET_TEMPOS } from "./tizitaDuet";

// One public arrangement per browser. public/offline.html reads this version
// independently of the authenticated app. Never put a user, URL or assignment here.
const STORE = "bnp-duet-v1";
const ENTRY = "/__practice__/tizita";
export type DuetChoice = { root: RootKey; instrument: InstrumentVoice; tempo: number };

export async function savedDuet(): Promise<DuetChoice | null> {
  const entry = await caches.match(ENTRY, { cacheName: STORE });
  const value = entry?.headers.get("X-BNP-Duet");
  if (!value) return null;
  try {
    const { root, instrument, tempo } = JSON.parse(value);
    if (!ROOT_KEYS.includes(root) || !DUET_TEMPOS.includes(tempo) || !["PIANO", "GUITAR", "BASS"].includes(instrument)) return null;
    return { root, instrument, tempo };
  } catch {
    // A damaged local entry should still be replaceable.
    return null;
  }
}

export async function saveDuet({ root, instrument, tempo }: DuetChoice) {
  const [{ downloadMix }, { duetSheet }] = await Promise.all([import("./duetRecording"), import("./duetSheet")]);
  const { board, lead, backing } = arrangeDuet(root, instrument);
  const notes = board.notes.map((midi) => noteLabel(board.names[midi]));
  const form = new FormData();
  form.set("notes", JSON.stringify(notes));
  form.set("guide", await downloadMix([...backing, ...lead], tempo), "guide.wav");
  form.set("backing", await downloadMix(backing, tempo), "backing.wav");
  form.set("sheet", await duetSheet(root), "Tizita-Major.pdf");
  const response = new Response(form, {
    headers: { "X-BNP-Duet": JSON.stringify({ root, instrument, tempo }) },
  });
  // Replace only after all three files are ready. A failed export leaves the
  // previous duet playable, including when the device runs out of storage.
  const cache = await caches.open(STORE);
  await cache.put(ENTRY, response);
}

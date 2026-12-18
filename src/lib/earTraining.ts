export type EarPitch = { midi: number; name: string };

// Short original calls. Start with the tonic and introduce one extra note at a time.
// The indexes refer to the currently selected scale, including its spelling in this key.
const CALLS = [
  [0, 2, 1], [0, 1, 3], [0, 3, 2], [0, 1, 0],
  [0, 2, 3, 1], [0, 3, 2, 0], [0, 1, 3, 4], [0, 4, 2, 3],
  [0, 1, 3, 2, 0], [0, 2, 1, 4, 3], [0, 3, 4, 3, 1], [0, 4, 2, 1, 0],
];

export function earPhrase(pitches: EarPitch[], round: number): EarPitch[] {
  const pool = pitches.filter((pitch, i) => pitches.findIndex(item => item.midi % 12 === pitch.midi % 12) === i);
  if (pool.length < 3) return [];
  const pattern = CALLS[round % CALLS.length];
  const shift = Math.floor(round / CALLS.length) % Math.max(1, pool.length - 1);
  const result: EarPitch[] = [];
  for (const degree of pattern) {
    const index = degree === 0 ? 0 : 1 + (degree - 1 + shift) % (pool.length - 1);
    const pitch = pool[index];
    result.push(result.at(-1) === pitch ? pool[(index + 1) % pool.length] : pitch);
  }
  return result;
}

export type EarRun = { index: number; misses: number; wrong: boolean; hint: boolean };
export const emptyEarRun: EarRun = { index: 0, misses: 0, wrong: false, hint: false };

export function matchByEar(notes: EarPitch[], run: EarRun, midi: number): EarRun {
  const target = notes[run.index];
  if (!target) return run;
  return midi % 12 === target.midi % 12
    ? { ...run, index: run.index + 1, wrong: false, hint: false }
    : { ...run, misses: run.misses + 1, wrong: true };
}

export function earFeedback(notes: EarPitch[], run: EarRun) {
  const current = notes[run.index];
  if (!current) return run.misses === 0 ? "Every note correct." : run.misses === 1 ? "Phrase complete. One retry." : "Phrase complete. " + run.misses + " retries.";
  if (run.hint) return "Try " + current.name + ".";
  const previous = notes[run.index - 1];
  if (!previous) return "Start on " + current.name + ". Any octave works.";
  if (!run.wrong) return "Play note " + (run.index + 1) + " of " + notes.length + ".";
  return "Go " + (current.midi > previous.midi ? "higher" : "lower") + " than " + previous.name + ".";
}

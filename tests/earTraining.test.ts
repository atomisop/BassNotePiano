import { describe, expect, it } from "vitest";
import { earPhrase, emptyEarRun, matchByEar, earFeedback } from "@/lib/earTraining";
import { notesToAscendingMidi } from "@/lib/audio-engine";
import { ROOT_KEYS } from "@/lib/music-theory";
import { SCALE_CONTENT, variantInAllKeys } from "@/lib/scale-content";

function pitches(names: string[]) {
  return notesToAscendingMidi(names).map((midi, index) => ({ name: names[index], midi }));
}

const tizita = pitches(["C", "D", "E", "G", "A", "C"]);
const call = earPhrase(tizita, 0);

describe("play by ear", () => {
  it("starts on the root with a three-note phrase and adds one note after four correct calls", () => {
    expect(call.map(p => p.name)).toEqual(["C", "E", "D"]);
    expect(Array.from({ length: 13 }, (_, i) => earPhrase(tizita, i).length)).toEqual([3,3,3,3,4,4,4,4,5,5,5,5,3]);
    expect(earPhrase(tizita.slice(0, 2), 0)).toEqual([]);
    expect(earPhrase([tizita[0], tizita[1], tizita[5]], 0)).toEqual([]);
  });

  it("stays in each scale, avoids adjacent repeats and never repeats the root in a second octave", () => {
    for (const variant of Object.values(SCALE_CONTENT).flat()) {
      const all = variantInAllKeys(variant);
      for (const key of ROOT_KEYS) {
        const scale = pitches(all[key]);
        const unique = new Set(scale.map(p => p.midi % 12));
        const calls = Array.from({ length: unique.size * 12 }, (_, i) => earPhrase(scale, i));
        expect(calls.every(notes => notes.length >= 3 && notes[0] === scale[0] &&
          notes.every((p, i) => scale.includes(p) && p.midi < scale[0].midi + 12 &&
            (i === 0 || p.midi !== notes[i - 1].midi))), variant.name + " in " + key).toBe(true);
        expect(new Set(calls.flat().map(p => p.midi % 12))).toEqual(unique);
      }
    }
  });

  it("counts only correct pitches, including octave equivalents, and gives direction before the student asks for a hint", () => {
    expect(earFeedback(call, emptyEarRun)).toBe("Start on C. Any octave works.");
    const one = matchByEar(call, emptyEarRun, 36);
    expect(earFeedback(call, one)).toBe("Play note 2 of 3.");
    const missed = matchByEar(call, one, 38);
    expect(missed.index).toBe(1);
    expect(earFeedback(call, missed)).toBe("Go higher than C.");
    expect(earFeedback(call, { ...missed, hint: true })).toBe("Try E.");
    const two = matchByEar(call, { ...missed, hint: true }, 76);
    expect(two.hint).toBe(false);
    const lower = matchByEar(call, two, 65);
    expect(earFeedback(call, lower)).toBe("Go lower than E.");
    const done = matchByEar(call, lower, 74);
    expect(earFeedback(call, done)).toBe("Phrase complete. 2 retries.");
    expect(matchByEar(call, done, 60)).toBe(done);
    const perfect = call.reduce((state, note) => matchByEar(call, state, note.midi), emptyEarRun);
    expect(earFeedback(call, perfect)).toBe("Every note correct.");
    expect(earFeedback(call, { ...perfect, misses: 1 })).toBe("Phrase complete. One retry.");
  });
});

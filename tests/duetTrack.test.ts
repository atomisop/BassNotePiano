import { statSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ROOT_KEYS } from "@/lib/music-theory";
import { duetTrack, playRecording, recordedBeat, RECORDING_TEMPO } from "@/lib/duetTrack";

describe("recordings for browsers without Web Audio", () => {
  it("provides all three melodies and two accompaniments for each key", () => {
    const paths = new Set<string>();
    for (const root of ROOT_KEYS) {
      for (const instrument of ["PIANO", "GUITAR", "BASS"] as const) {
        const guide = duetTrack(root, instrument);
        const backing = duetTrack(root, instrument, true);
        expect(guide).toMatch(/^\/audio\/tizita\/[a-g](-flat|-sharp)?\/(bass|guitar|piano)\.mp3$/);
        expect(backing.endsWith(instrument === "PIANO" ? "guitar-backing.mp3" : "piano-backing.mp3")).toBe(true);
        paths.add(guide);
        paths.add(backing);
      }
    }
    expect(paths.size).toBe(60);
    for (const path of paths) expect(statSync("public" + path).size).toBeGreaterThan(100000);
    expect(duetTrack("F#", "PIANO")).toContain("/f-sharp/");
    expect(duetTrack("Db", "GUITAR")).toContain("/d-flat/");
  });

  it("leaves the player usable when a media request stalls or is cancelled", () => {
    vi.useFakeTimers();
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal("Audio", class {
      pause() {}
      removeAttribute() {}
      load() {}
      play() { return new Promise<void>(() => {}); }
    });
    try {
      const onError = vi.fn();
      const onEnd = vi.fn();
      const request = { root: "C", instrument: "BASS", onBeat: vi.fn(), onError, onEnd } as const;
      const stop = playRecording(request);
      stop();
      vi.advanceTimersByTime(11000);
      expect(onError).not.toHaveBeenCalled();
      playRecording(request);
      vi.advanceTimersByTime(11000);
      expect(onError).toHaveBeenCalledOnce();
      expect(onEnd).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it("aligns count-in, notes and the final hold to the recording clock", () => {
    expect(RECORDING_TEMPO).toBe(72);
    for (let i = 0; i <= 21; i++) {
      const click = .115 + i * 60 / RECORDING_TEMPO;
      expect(recordedBeat(click - .01)).toBe(i - 4);
      expect(recordedBeat(click + .01)).toBe(i - 3);
    }
  });
});

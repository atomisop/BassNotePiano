import type { InstrumentVoice } from "./audio-engine";
import type { RootKey } from "./music-theory";
import { BEATS_PER_PHRASE, COUNT_IN, DUET_BEATS } from "./tizitaDuet";

// These MP3s were rendered from the same six-bar arrangement as the live
// player. The first click follows the Web Audio lead-in plus encoder delay.
export const RECORDING_TEMPO = 72;
const FIRST_CLICK = .09 + 1105 / 44100;

export function duetTrack(root: RootKey, instrument: InstrumentVoice, backing = false) {
  const key = root.replace("#", "-sharp").replace("b", "-flat").toLowerCase();
  const part = backing ? instrument === "PIANO" ? "guitar-backing" : "piano-backing" : instrument.toLowerCase();
  return "/audio/tizita/" + key + "/" + part + ".mp3";
}

export function recordedBeat(seconds: number) {
  return Math.floor((seconds - FIRST_CLICK) * RECORDING_TEMPO / 60) - COUNT_IN;
}

type RecordedPart = {
  root: RootKey;
  instrument: InstrumentVoice;
  backing?: boolean;
  tempo?: number;
  /** An excerpt omits the count-in. Index 3 selects all three lines. */
  excerpt?: number;
  onBeat: (beat: number) => void;
  onEnd: () => void;
  onError: () => void;
};

// Use an ordinary media element when the browser can play music but has
// no AudioContext. No file request is made until someone presses Play.
export function playRecording(part: RecordedPart) {
  const audio = new Audio(duetTrack(part.root, part.instrument, part.backing));
  const line = part.excerpt;
  const start = line !== undefined && line < 3 ? line * BEATS_PER_PHRASE : 0;
  const end = line !== undefined && line < 3 ? start + BEATS_PER_PHRASE : DUET_BEATS;
  let previous = -COUNT_IN - 1;
  let frame = 0;
  let done = false;
  let timer: ReturnType<typeof setTimeout>;
  const watch = () => {
    clearTimeout(timer);
    timer = setTimeout(fail, 10000);
  };
  const release = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    audio.onplaying = audio.onwaiting = null;
    audio.onerror = audio.onended = audio.onloadedmetadata = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  };
  function fail() {
    if (done) return;
    release();
    part.onError();
  }
  function finish() {
    if (done) return;
    release();
    part.onEnd();
  }
  const tick = () => {
    if (done) return;
    const beat = recordedBeat(audio.currentTime);
    if (beat >= end) return finish();
    if (beat !== previous && (line === undefined || beat >= start)) {
      part.onBeat(beat);
      previous = beat;
    }
    frame = requestAnimationFrame(tick);
  };
  // A stalled media request can leave play() pending without firing error.
  audio.onwaiting = watch;
  audio.onplaying = () => clearTimeout(timer);
  audio.onerror = fail;
  audio.onended = finish;
  audio.defaultPlaybackRate = (part.tempo ?? RECORDING_TEMPO) / RECORDING_TEMPO;
  audio.onloadedmetadata = () => {
    audio.playbackRate = audio.defaultPlaybackRate;
    if (line !== undefined) audio.currentTime = FIRST_CLICK + (COUNT_IN + start) * 60 / RECORDING_TEMPO;
  };
  watch();
  void audio.play().then(tick, fail);
  return release;
}

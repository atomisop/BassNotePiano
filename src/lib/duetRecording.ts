import { renderDuet } from "./audio-engine";
import { COUNT_IN, DUET_BEATS, type DuetTone } from "./tizitaDuet";

// Uncompressed mono PCM works in the browser and in ordinary lesson players.
// Limit the render to one pass through the six bars, including the count-in.
export function encodeWave(samples: Float32Array, rate: number) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const data = new DataView(buffer);
  const ascii = (pos: number, word: string) => {
    for (let i = 0; i < word.length; i++) data.setUint8(pos + i, word.charCodeAt(i));
  };
  ascii(0, "RIFF");
  data.setUint32(4, buffer.byteLength - 8, true);
  ascii(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  ascii(36, "data");
  data.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    data.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }
  return buffer;
}

export async function downloadMix(tones: DuetTone[], tempo: number) {
  const rate = 44100;
  const seconds = (COUNT_IN + DUET_BEATS) * 60 / tempo + .6;
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
  renderDuet(ctx, tones, tempo, COUNT_IN);
  const recording = await ctx.startRendering();
  return new Blob([encodeWave(recording.getChannelData(0), rate)], { type: "audio/wav" });
}

import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { ROOT_KEYS } from "@/lib/music-theory";
import { duetSheet } from "@/lib/duetSheet";
import { encodeWave } from "@/lib/duetRecording";

describe("duet practice files", () => {
  it("typesets each key on a single letter sheet without an account or network dependency", async () => {
    for (const root of ROOT_KEYS) {
      const sheet = await duetSheet(root);
      expect(sheet.type).toBe("application/pdf");
      const doc = await PDFDocument.load(await sheet.arrayBuffer());
      expect(doc.getTitle()).toBe("Tizita Major in " + root);
      expect(doc.getAuthor()).toBe("Bass Note Piano");
      expect(doc.getPageCount()).toBe(1);
      expect(doc.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    }
  });

  it("writes mono 16-bit WAV, preserves silence and bounds out-of-range samples", () => {
    const data = new DataView(encodeWave(new Float32Array([-2, -.5, 0, .5, 1.25]), 44100));
    const chars = (start: number, n: number) => String.fromCharCode(...new Uint8Array(data.buffer, start, n));
    expect(chars(0, 4)).toBe("RIFF");
    expect(data.getUint32(4, true)).toBe(data.byteLength - 8);
    expect(chars(8, 8)).toBe("WAVEfmt ");
    expect(data.getUint16(20, true)).toBe(1);
    expect(data.getUint16(22, true)).toBe(1);
    expect(data.getUint32(24, true)).toBe(44100);
    expect(data.getUint32(28, true)).toBe(88200);
    expect(data.getUint16(34, true)).toBe(16);
    expect(chars(36, 4)).toBe("data");
    expect(data.getUint32(40, true)).toBe(10);
    expect(data.getInt16(44, true)).toBe(-32767);
    expect(data.getInt16(48, true)).toBe(0);
    expect(data.getInt16(52, true)).toBe(32767);
  });
});

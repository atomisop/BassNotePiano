// Loaded only when a student asks for a handout. This sheet uses the same
// pitches and fret choices as the interactive exercise, with no file lookup.
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { RootKey } from "./music-theory";
import { arrangeDuet, SECTIONS } from "./tizitaDuet";

const ink = rgb(.095, .09, .08);
const muted = rgb(.32, .30, .28);
const copper = rgb(.65, .25, .14);
const white = rgb(1, 1, 1);
const light = rgb(.69, .68, .65);
const signature: Record<RootKey, number> = {
  C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, Db: -5, Ab: -4, Eb: -3, Bb: -2, F: -1,
};
const staffSpace = 7.1;
const bar = 391;
const beats = [241, 301, 361, 421, 481, 541];

export async function duetSheet(key: RootKey) {
  const doc = await PDFDocument.create();
  doc.setTitle("Tizita Major in " + key);
  doc.setAuthor("Bass Note Piano");
  const page = doc.addPage([612, 792]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const { exercise, board } = arrangeDuet(key, "PIANO");
  const guitar = arrangeDuet(key, "GUITAR").board;
  const bass = arrangeDuet(key, "BASS").board;

  function text(s: string, x: number, y: number, size = 10, font = regular, color = ink, align: "left" | "center" | "right" = "left") {
    const width = font.widthOfTextAtSize(s, size);
    page.drawText(s, { x: x - (align === "right" ? width : align === "center" ? width / 2 : 0), y, font, color, size });
  }

  function line(x: number, y: number, x2: number, y2: number, color = light, thickness = .55) {
    page.drawLine({ start: { x, y }, end: { x: x2, y: y2 }, color, thickness });
  }

  function clef(y: number) {
    page.drawSvgPath("M24 56 C12 51 20 36 30 43 C40 51 29 65 17 59 C7 54 8 43 16 35 C23 28 34 18 26 5 C19 12 19 20 21 29 L29 68 C31 80 17 81 17 73",
      { x: 105, y: y + staffSpace * 5.8, scale: .71, borderWidth: 2.1, borderColor: ink });
    page.drawCircle({ x: 118.5, y: y - 10, size: 2.1, color: ink });
    const count = signature[key];
    const signs = count > 0 ? [8, 5, 9, 6, 3, 7] : [4, 7, 3, 6, 2];
    for (let n = 0; n < Math.abs(count); n++) {
      const x = 142 + n * 8.15;
      const middle = y + signs[n] * staffSpace / 2;
      if (count > 0) {
        for (const dx of [-1.5, 1.5]) line(x + dx, middle - 7, x + dx, middle + 7, ink, .8);
        for (const dy of [-2.2, 2.2]) line(x - 3.5, middle + dy - .8, x + 3.5, middle + dy + .8, ink, 1.7);
      } else {
        line(x - 1.5, middle - 3, x - 1.5, middle + 11, ink, .9);
        page.drawSvgPath("M-1.5 -.5 C4 -6 5 1 -1.5 3 C3 0 2 -3 -1.5 0", { x, y: middle, color: ink });
      }
    }
  }

  function staff(y: number, section: number) {
    text("Piano", 37, y + 11, 10, bold, muted);
    for (let i = 0; i < 5; i++) line(109, y + i * staffSpace, 575, y + i * staffSpace, muted);
    for (const x of [109, bar, 575]) line(x, y, x, y + 4 * staffSpace, ink, .9);
    clef(y);
    if (section === 0) {
      text("3", 196, y + 16, 14, bold, ink, "center");
      text("4", 196, y + 2, 14, bold, ink, "center");
    }
    if (section === 2) {
      line(571, y, 571, y + 4 * staffSpace, ink, .85);
      line(575, y, 575, y + 4 * staffSpace, ink, 2.8);
    }
    for (let i = 0; i < 5; i++) {
      const x = beats[i];
      const name = exercise.names[board.notes[section * 5 + i]];
      // E4 is the bottom staff line. The spelling, including the octave,
      // places each pitch independently of its accidental.
      const pitch = "CDEFGAB".indexOf(name[0]) - 2 + 7 * (Number(name.at(-1)) - 4);
      for (let j = -2; j >= pitch; j -= 2) line(x - 7, y + j * staffSpace / 2, x + 7, y + j * staffSpace / 2, ink, .8);
      const cy = y + pitch * staffSpace / 2;
      const side = pitch >= 4 ? -1 : 1;
      const head = { x, y: cy, rotate: degrees(22) };
      page.drawEllipse({ ...head, xScale: 4.62, yScale: 3.17, color: ink });
      if (i === 4) page.drawEllipse({ ...head, xScale: 3.9, yScale: 1.48, color: white });
      line(x + side * 4.15, cy + side * .66, x + side * 4.15, cy + side * 24.4, ink, .9);
      text(name, x, y - 33, 10.5, bold, ink, "center");
    }
    text("Hold", beats[5], y - 33, 9, regular, muted, "center");
  }

  function tab(title: string, part: typeof guitar, y: number, section: number) {
    const bottom = y - 7.3 * (part.rows.length - 1);
    text(title, 37, (y + bottom) / 2 - 3, 10, bold, muted);
    for (const row of part.rows) {
      const sy = y - 7.3 * (row.number - 1);
      line(125, sy, 575, sy);
      text(row.label, 115, sy - 2.3, 7, regular, muted, "center");
    }
    for (const x of [125, bar, 575]) line(x, bottom, x, y, muted, .65);
    for (let i = 0; i < 5; i++) {
      const midi = part.notes[section * 5 + i];
      for (const row of part.rows) {
        const position = row.keys.find((k) => k.midi === midi);
        if (!position) continue;
        const sy = y - 7.3 * (row.number - 1);
        page.drawRectangle({ x: beats[i] - 6, y: sy - 3.5, width: 12, height: 7, color: white });
        text(String(position.fret), beats[i], sy - 3, 8.6, bold, ink, "center");
        break;
      }
    }
  }

  text("Bass Note Piano", 37, 752, 14, bold);
  text("Piano    /    Guitar    /    Bass", 575, 752, 10, regular, muted, "right");
  line(37, 736, 575, 736, ink, .9);
  text("Tizita Major", 37, 701, 31, bold);
  text("Duet", 218, 703, 14, bold, copper);
  text("Key of " + key, 575, 702, 18, bold, copper, "right");
  text("Count three clicks. Play one note per beat. Hold the last note of each line for two beats.", 37, 680, 11);
  const cues = ["Sing the five notes before you play.", "Reach the higher octave on the last note.", "Finish on the note you started with."];
  SECTIONS.forEach((name, i) => {
    const top = 651 - i * 208;
    text("0" + (i + 1), 37, top, 10, bold, copper);
    text(name, 61, top, 13.5, bold);
    text(cues[i], 575, top, 10, regular, muted, "right");
    staff(top - 58, i);
    tab("Guitar", guitar, top - 106.5, i);
    tab("Bass", bass, top - 158, i);
    if (i < 2) line(37, top - 193, 575, top - 193);
  });
  line(37, 39, 575, 39, muted, .67);
  text("Tab numbers are frets. The top line is the thinnest string. Play 0 as an open string.", 37, 21, 9.5, regular, muted);
  text("3 beats per bar", 575, 21, 9.5, bold, copper, "right");
  const bytes = await doc.save();
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}

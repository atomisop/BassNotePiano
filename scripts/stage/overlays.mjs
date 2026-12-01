// Screenshots of the floating layer (command menu, a dialog, a menu) on the LOCAL app, for the Stage redesign. Local only.
// Usage: PW_CHROMIUM=/opt/pw-browsers/chromium node scripts/stage/overlays.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const out = process.argv[2] ?? "docs/redesign/evidence/phase-1/check";
mkdirSync(out, { recursive: true });
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) process.exit(2);
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
for (const theme of ["ink", "paper"]) for (const w of [390, 1280]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 860 }, reducedMotion: "reduce", storageState: ".auth/student.json" });
  await ctx.addInitScript((t) => { try { localStorage.setItem("bnp-theme", t); } catch {} }, theme);
  const p = await ctx.newPage();
  await p.goto(base + "/dashboard", { waitUntil: "load" });
  await p.waitForTimeout(3000);
  // A dialog: Settings > Edit email.
  await p.goto(base + "/account", { waitUntil: "load" });
  await p.waitForTimeout(2500);
  const edit = p.getByRole("button", { name: /^edit email$/i }).first();
  if (await edit.count()) { await edit.click(); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/dialog-${theme}-${w}.jpg`, type: "jpeg", quality: 70 }); await p.keyboard.press("Escape"); await p.waitForTimeout(600); }
  else console.log("no Edit email button at", w);
  await p.goto(base + "/dashboard", { waitUntil: "load" });
  await p.waitForTimeout(2500);
  if (w === 1280) {
    await p.keyboard.press("Control+k"); await p.waitForTimeout(1200);
    await p.screenshot({ path: `${out}/command-${theme}-${w}.jpg`, type: "jpeg", quality: 70 }); await p.keyboard.press("Escape"); await p.waitForTimeout(600);
  }
  // A menu: the profile picture's menu (the last button in the top bar).
  const prof = p.locator("[aria-haspopup='menu'], [aria-haspopup='true']").last();
  if (await prof.count()) { await prof.click(); await p.waitForTimeout(1000); await p.screenshot({ path: `${out}/menu-${theme}-${w}.jpg`, type: "jpeg", quality: 70 }); }
  else console.log("no menu button at", w);
  await ctx.close();
}
await b.close();

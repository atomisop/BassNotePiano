// The admin's phone section menu (a Dialog bottom sheet) on the LOCAL app, both themes. Local only.
// Usage: PW_CHROMIUM=/opt/pw-browsers/chromium node scripts/stage/admin-sheet.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) process.exit(2);
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
for (const theme of ["ink", "paper"]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", storageState: ".auth/owner.json" });
  await ctx.addInitScript((t) => { try { localStorage.setItem("bnp-theme", t); } catch {} }, theme);
  const p = await ctx.newPage();
  await p.goto(base + "/admin/payments", { waitUntil: "load" });
  await p.waitForTimeout(3000);
  const bar = p.getByRole("button", { name: /billing/i }).first();
  console.log(theme, "buttons:", await bar.count());
  if (await bar.count()) { await bar.click(); await p.waitForTimeout(1500); }
  console.log(theme, "dialog open:", await p.locator('[role="dialog"]').count());
  await p.screenshot({ path: `${out}/admin-sheet-${theme}-390.jpg`, type: "jpeg", quality: 70 });
  await ctx.close();
}
await b.close();

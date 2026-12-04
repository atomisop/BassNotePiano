// Opens a student's admin page on the LOCAL app, lists its tabs and buttons, and screenshots each tab (to check nothing is missing). Local only.
// Usage: PW_CHROMIUM=/opt/pw-browsers/chromium node scripts/stage/admin-person.mjs <out-dir> [width]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const w = Number(process.argv[3] ?? 1280);
const base = "http://localhost:3101";
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const ctx = await b.newContext({ viewport: { width: w, height: 900 }, storageState: ".auth/owner.json" });
const p = await ctx.newPage();
p.on("console", (m) => { if (m.type() === "error") console.log("console error:", m.text().slice(0, 200)); });
p.on("pageerror", (e) => console.log("page error:", String(e).slice(0, 300)));
await p.goto(base + "/admin/users", { waitUntil: "load" });
await p.waitForTimeout(2500);
const href = await p.locator('a[href^="/admin/users/c"]').nth(4).getAttribute("href");
await p.goto(base + href, { waitUntil: "load" });
await p.waitForTimeout(3500);
const tabs = await p.locator('[role="tab"]').allInnerTexts();
console.log("tabs:", JSON.stringify(tabs));
console.log("buttons:", JSON.stringify((await p.locator("main button").allInnerTexts()).map((t) => t.trim()).filter(Boolean).slice(0, 60)));
await p.screenshot({ path: `${out}/person-${w}-full.jpg`, type: "jpeg", quality: 60, fullPage: true });
for (const t of tabs) {
  const tab = p.getByRole("tab", { name: t.trim(), exact: true }).first();
  try { await tab.click({ timeout: 4000 }); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/person-${w}-${t.trim().replace(/\W+/g, "_")}.jpg`, type: "jpeg", quality: 60 }); console.log("tab ok:", t.trim()); }
  catch (e) { console.log("tab FAILED:", t.trim(), String(e).split("\n")[0]); }
}
await b.close();

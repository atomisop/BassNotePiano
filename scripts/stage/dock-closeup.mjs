// Close-up of the phone dock (2x) with the page scrolled under it, and which glass mode each Glass element ended in. Local only.
import { chromium } from "@playwright/test";
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
for (const theme of ["ink","paper"]) {
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, storageState: ".auth/student.json" });
await ctx.addInitScript((t) => localStorage.setItem("bnp-theme", t), theme);
const p = await ctx.newPage();
await p.goto("http://localhost:3101/dashboard", { waitUntil: "load" });
await p.waitForTimeout(3500);
await p.evaluate(() => document.getElementById("app-scroll")?.scrollBy(0, 250));
await p.waitForTimeout(1200);
console.log(theme, await p.evaluate(() => [...document.querySelectorAll("[data-liquid-glass]")].map(e => e.getAttribute("data-liquid-glass") + ":" + e.getBoundingClientRect().width.toFixed(0)).join(" ")));
await p.screenshot({ path: `docs/redesign/evidence/phase-0/after/dock-closeup-${theme}.png`, clip: { x: 0, y: 700, width: 390, height: 144 } });
await ctx.close();
}
await b.close();

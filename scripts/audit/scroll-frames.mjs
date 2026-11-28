// Screenshots a LOCAL page one screen at a time while scrolling a normal-sized window (for pages built from screen-height, scroll-driven
// sections, where growing the window to the page's height distorts them). Usage:
// node scripts/audit/scroll-frames.mjs <session> <path> <out dir> <width>x<height> [theme dark|light] [max frames]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
const [session, path, out, size, theme = "dark", maxArg = "40"] = process.argv.slice(2);
const [w, h] = size.split("x").map(Number);
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) { console.error("local only"); process.exit(2); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, storageState: `.auth/${session}.json`, ...(w < 500 ? { hasTouch: true, isMobile: true } : {}) });
const p = await ctx.newPage();
await p.addInitScript((t) => { try { localStorage.setItem("bnp-theme", t); } catch {} }, theme === "light" ? "paper" : "ink");
await p.goto(base + path, { waitUntil: "load" });
await p.waitForTimeout(2500);
const total = await p.evaluate(() => document.scrollingElement.scrollHeight);
const frames = Math.min(Number(maxArg), Math.ceil(total / h));
for (let i = 0; i < frames; i++) {
  await p.evaluate((y) => window.scrollTo(0, y), i * h);
  await p.waitForTimeout(900);
  await p.screenshot({ path: join(out, `${String(i).padStart(2, "0")}.png`) });
}
console.log(`height ${total}, ${frames} frames`);
await browser.close();

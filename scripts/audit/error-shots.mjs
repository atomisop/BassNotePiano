// Error states on the LOCAL app (docs/UI-AUDIT-RULE.md). Run it while the local database is STOPPED: every page that reads the database
// then fails for real, and this records what the visitor sees (the route's error.tsx, global-error, or something worse such as a blank
// page or a raw message). Screenshots each page.
// Usage: node scripts/audit/error-shots.mjs <session in .auth, or "none"> <out dir> <path> [path...]
// ERR_WIDTH sets the width (default 390).
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [session, out, ...paths] = process.argv.slice(2);
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) { console.error("local only"); process.exit(2); }
const width = Number(process.env.ERR_WIDTH ?? 390);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const results = [];

for (const path of paths) {
  const ctx = await browser.newContext({
    viewport: { width, height: width < 500 ? 844 : 900 },
    reducedMotion: "reduce",
    ...(width < 500 ? { hasTouch: true, isMobile: true } : {}),
    ...(session === "none" ? {} : { storageState: `.auth/${session}.json` }),
  });
  const page = await ctx.newPage();
  const res = await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 60000 }).catch((e) => ({ status: () => `failed: ${e.message}` }));
  await page.waitForTimeout(2500);
  const name = path.replace(/^\//, "").replace(/[\/?=&]+/g, "_") || "home";
  const file = join(out, `${name}--error-${width}.png`);
  await page.screenshot({ path: file, fullPage: true });
  const text = await page.evaluate(() => (document.body?.innerText ?? "").replace(/\s+/g, " ").slice(0, 160));
  const kind = /This page didn.t load/.test(text) ? "route error screen" : /failed to start/.test(text) ? "GLOBAL error screen" : !text.trim() ? "BLANK" : "page or other";
  results.push({ path, status: res?.status?.(), kind, finalUrl: new URL(page.url()).pathname, text, file });
  console.log(path, res?.status?.(), kind, "->", new URL(page.url()).pathname, "|", text.slice(0, 90));
  await ctx.close();
}
writeFileSync(join(out, "errors.json"), JSON.stringify(results, null, 2));
await browser.close();

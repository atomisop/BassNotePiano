// Loading states on the LOCAL app (docs/UI-AUDIT-RULE.md): opens a starting page, holds every server-component request for a few
// seconds, moves to each target page from inside the app (as a tap on a link would) and screenshots what shows while it waits: the
// route's loading.tsx skeleton. Also notes whether something on screen says it is loading (aria-busy, a status, a skeleton).
// Usage: node scripts/audit/loading-shots.mjs <session in .auth> <out dir> <start path> <target path> [target path...]
// LOAD_WIDTH sets the width (default 390).
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [session, out, start, ...targets] = process.argv.slice(2);
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) { console.error("local only"); process.exit(2); }
const width = Number(process.env.LOAD_WIDTH ?? 390);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const results = [];

for (const target of targets) {
  const ctx = await browser.newContext({
    viewport: { width, height: width < 500 ? 844 : 900 },
    reducedMotion: "reduce",
    ...(width < 500 ? { hasTouch: true, isMobile: true } : {}),
    storageState: `.auth/${session}.json`,
  });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("bnp-add-to-home-seen", "1"); } catch {} });
  await page.goto(base + start, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  // From now on, hold every request for a server component (the in-app navigation) for 6 seconds.
  let hold = true;
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (hold && (req.headers()["rsc"] === "1" || req.url().includes("_rsc="))) await new Promise((r) => setTimeout(r, 6000));
    await route.continue().catch(() => {});
  });
  // LOAD_CLICK=1 taps a real link to the target when the page has one (what a person does), so the app's own "going there" feedback
  // runs; otherwise, or when there is no such link, the router is told to go there directly.
  const link = page.locator(`a[href="${target}"]:visible`).first();
  if (process.env.LOAD_CLICK && (await link.count())) await link.click({ noWaitAfter: true }).catch(() => {});
  else await page.evaluate((t) => window.next?.router?.push(t), target);
  await page.waitForTimeout(1500);
  const name = target.replace(/^\//, "").replace(/[\/?=&]+/g, "_") || "home";
  const file = join(out, `${name}--loading-${width}.png`);
  await page.screenshot({ path: file });
  const facts = await page.evaluate(() => ({
    busy: !!document.querySelector('[aria-busy="true"], [role="status"], [role="progressbar"], .animate-pulse, .skeleton, [data-skeleton]'),
    url: location.pathname,
  }));
  hold = false;
  results.push({ target, file, ...facts });
  console.log(target, facts.busy ? "shows loading" : "NO LOADING SIGN", facts.url);
  await ctx.close();
}
writeFileSync(join(out, "loading.json"), JSON.stringify(results, null, 2));
await browser.close();

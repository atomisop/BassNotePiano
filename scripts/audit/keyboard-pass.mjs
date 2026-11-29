// Keyboard-only pass over the LOCAL app (docs/UI-AUDIT-RULE.md): for each page, presses Tab from the top and records every stop,
// flagging a stop with no visible focus ring, a stop that is off screen or hidden, focus falling back to the page, and a first stop
// that is not the "Skip to content" link. Then presses Shift+Tab once to check focus can go back.
// Usage: node scripts/audit/keyboard-pass.mjs <session name in .auth, or "none"> <out json> <path> [path...]
// Set KB_WIDTH (default 1280) and KB_STOPS (default 45).
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

const [session, out, ...paths] = process.argv.slice(2);
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) { console.error("local only"); process.exit(2); }
const width = Number(process.env.KB_WIDTH ?? 1280);
const STOPS = Number(process.env.KB_STOPS ?? 45);
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const results = [];

for (const path of paths) {
  const ctx = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
    ...(session === "none" ? {} : { storageState: `.auth/${session}.json` }),
  });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("bnp-add-to-home-seen", "1"); } catch {} });
  await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => null);
  await page.waitForTimeout(2500);
  const stops = [];
  const problems = [];
  for (let i = 0; i < STOPS; i++) {
    await page.keyboard.press("Tab");
    await page.waitForTimeout(60);
    const s = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return { body: true };
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      // A ring is an outline, a box-shadow or a visible change of border; :focus-visible styles are all applied by now.
      const ring = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== "none");
      const name = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("title") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 40);
      const onScreen = r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
      // Is the element really the top thing at its centre (not covered by a bar, a sheet or the dock)?
      const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), cy = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1);
      const top = document.elementFromPoint(cx, cy);
      const covered = onScreen && top && !el.contains(top) && !top.contains(el);
      return { tag: el.tagName.toLowerCase(), name, ring, onScreen, covered: !!covered, coveredBy: covered ? `${top.tagName.toLowerCase()}.${(top.className?.toString?.() ?? "").split(" ").slice(0, 2).join(".")}` : "", w: Math.round(r.width), h: Math.round(r.height) };
    });
    stops.push(s);
    if (s.body) { if (i > 0) problems.push(`stop ${i + 1}: focus fell back to the page`); continue; }
    if (i === 0 && !/skip/i.test(s.name)) problems.push(`first stop is "${s.name}" (${s.tag}), not a skip link`);
    if (!s.ring) problems.push(`stop ${i + 1}: no visible focus ring on ${s.tag} "${s.name}"`);
    if (!s.onScreen && s.w > 0) problems.push(`stop ${i + 1}: ${s.tag} "${s.name}" is focused off screen (not scrolled into view)`);
    if (s.w === 0 || s.h === 0) problems.push(`stop ${i + 1}: ${s.tag} "${s.name}" is focused but has no size (hidden)`);
    if (s.covered) problems.push(`stop ${i + 1}: ${s.tag} "${s.name}" is covered by ${s.coveredBy}`);
  }
  // Two stops in a row on the same thing usually means a nested focusable (a link around a button).
  for (let i = 1; i < stops.length; i++) if (!stops[i].body && stops[i].name && stops[i].name === stops[i - 1].name && stops[i].tag === stops[i - 1].tag) problems.push(`stops ${i}-${i + 1}: "${stops[i].name}" takes two Tab presses`);
  await page.keyboard.press("Shift+Tab");
  const back = await page.evaluate(() => document.activeElement !== document.body);
  if (!back) problems.push("Shift+Tab lost focus");
  results.push({ path, width, problems, stops: stops.map((s) => (s.body ? "(page)" : `${s.tag}:${s.name}${s.ring ? "" : " [no ring]"}`)) });
  console.log(path, problems.length ? `\n  - ${[...new Set(problems)].join("\n  - ")}` : "ok");
  await ctx.close();
}
writeFileSync(out, JSON.stringify(results, null, 2));
await browser.close();

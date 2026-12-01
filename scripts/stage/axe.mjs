// axe-core (WCAG 2.2 AA) on the Stage redesign's screens, both themes, phone and computer widths. LOCAL app only.
// Usage: PW_CHROMIUM=/opt/pw-browsers/chromium node scripts/stage/axe.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) { console.error("local only"); process.exit(2); }
const SCREENS = [
  ["student", "/dashboard"], ["student", "/lessons"], ["student", "/account"], ["student", "/billing/plans"], ["student", "/streak"],
  ["student", "/practice"], ["student", "/roadmap"], ["student", "/scales/melodic-minor"], ["student", "/billing/history"],
  ["parent", "/parent"], ["owner", "/admin"], ["owner", "/admin/payments"], ["owner", "/admin/users"],
  [null, "/login"], [null, "/register"], [null, "/forgot-password"], [null, "/"],
];
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
let total = 0;
for (const [session, path] of SCREENS) for (const theme of ["ink", "paper"]) for (const w of [390, 1280]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 860 }, reducedMotion: "reduce", ...(session ? { storageState: `.auth/${session}.json` } : {}) });
  await ctx.addInitScript((t) => { try { localStorage.setItem("bnp-theme", t); } catch {} }, theme);
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: "load" });
  await page.waitForTimeout(2500);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  for (const v of r.violations) { total += v.nodes.length; console.log(`${path} ${theme} ${w}: ${v.id} (${v.nodes.length}) ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`); }
  await ctx.close();
}
console.log("violations:", total);
await browser.close();

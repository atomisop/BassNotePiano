// Close-up checks for the elevate skill's passes on the LOCAL app: the hover win on Home and Approve, the wallpaper behind frosted
// panels, the admin Overview steps, the profile menu labels, the phone search button and the command menu's quick actions.
// Usage: PW_CHROMIUM=... node scripts/stage/elevate-check.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const base = "http://localhost:3101";
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
async function page(session, path, w = 1280, theme = "ink") {
  const ctx = await b.newContext({ viewport: { width: w, height: 860 }, deviceScaleFactor: 1, storageState: `.auth/${session}.json` });
  await ctx.addInitScript((t) => { try { localStorage.setItem("bnp-theme", t); } catch {} }, theme);
  const p = await ctx.newPage();
  await p.goto(base + path, { waitUntil: "load" });
  await p.waitForTimeout(3000);
  return { p, ctx };
}
// 1. Hover win on Home's hero button.
{ const { p, ctx } = await page("student", "/dashboard");
  const btn = p.locator(".win-host").first();
  console.log("home button name:", await btn.evaluate((e) => e.getAttribute("aria-label") ?? e.innerText.split("\n")[0]));
  await btn.hover(); await p.waitForTimeout(700);
  await btn.screenshot({ path: `${out}/win-home-hover.png` });
  const shown = await btn.evaluate((e) => [...e.querySelectorAll(".win-gain")].map((g) => getComputedStyle(g).opacity + ":" + g.textContent));
  console.log("home win on hover:", JSON.stringify(shown));
  await ctx.close(); }
// 2. Approve on admin payments.
{ const { p, ctx } = await page("owner", "/admin/payments");
  const btn = p.locator("button.win-host").first();
  if (await btn.count()) { await btn.hover(); await p.waitForTimeout(700); await btn.screenshot({ path: `${out}/win-approve-hover.png` });
    console.log("approve win:", await btn.locator(".win-gain").textContent()); } else console.log("no approve button");
  await ctx.close(); }
// 3. Wallpaper + frosted panels, both themes; and the Overview steps.
for (const theme of ["ink", "paper"]) {
  const { p, ctx } = await page("student", "/dashboard", 1280, theme);
  const alpha = await p.evaluate(() => getComputedStyle(document.querySelector("[data-surface=app]")).getPropertyValue("--neu-alpha"));
  console.log(theme, "panel alpha:", alpha.trim(), "wallpaper:", await p.evaluate(() => getComputedStyle(document.querySelector(".app-wallpaper"), "::before").backgroundImage.slice(0, 40)));
  await p.screenshot({ path: `${out}/home-${theme}.jpg`, type: "jpeg", quality: 70 });
  await ctx.close();
  const o = await page("owner", "/admin", 1280, theme);
  console.log(theme, "overview steps:", JSON.stringify(await o.p.locator(".step-section summary").allInnerTexts()));
  await o.p.screenshot({ path: `${out}/overview-${theme}.jpg`, type: "jpeg", quality: 70 });
  await o.ctx.close();
}
// 4. Phone: search button, profile menu labels, command menu quick actions.
{ const { p, ctx } = await page("owner", "/admin", 390);
  const search = p.getByRole("button", { name: "Search and quick actions" });
  console.log("phone search button:", await search.count());
  await search.first().click(); await p.waitForTimeout(1200);
  console.log("quick actions:", JSON.stringify((await p.locator("[cmdk-group]").first().innerText()).split("\n").slice(0, 8)));
  await p.screenshot({ path: `${out}/command-phone.jpg`, type: "jpeg", quality: 70 });
  await p.keyboard.press("Escape"); await p.waitForTimeout(600);
  await p.getByRole("button", { name: /^your account/i }).last().click(); await p.waitForTimeout(1000);
  console.log("profile menu:", JSON.stringify((await p.locator('[aria-label="Account menu"]').last().innerText()).split("\n").filter(Boolean)));
  await p.screenshot({ path: `${out}/profile-menu-phone.jpg`, type: "jpeg", quality: 70 });
  await ctx.close(); }
await b.close();

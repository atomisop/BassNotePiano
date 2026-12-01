// Screenshots of the floating layer on the LOCAL app for the Stage redesign: the command menu, the admin phone menu (a Dialog sheet),
// the Edit profile slide-over, the notifications inbox, the profile menu and an ActionMenu, in both themes. Local only.
// Usage: PW_CHROMIUM=/opt/pw-browsers/chromium node scripts/stage/overlays.mjs <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
const out = process.argv[2] ?? "docs/redesign/evidence/overlays";
mkdirSync(out, { recursive: true });
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) process.exit(2);
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });

async function shot(session, theme, w, path, name, open) {
  const ctx = await b.newContext({ viewport: { width: w, height: w < 768 ? 844 : 860 }, reducedMotion: "reduce", storageState: `.auth/${session}.json` });
  await ctx.addInitScript((t) => { try { localStorage.setItem("bnp-theme", t); } catch {} }, theme);
  const p = await ctx.newPage();
  await p.goto(base + path, { waitUntil: "load" });
  await p.waitForTimeout(3000);
  try {
    await open(p);
    await p.waitForTimeout(1800);
    const glass = await p.evaluate(() => [...document.querySelectorAll("[data-liquid-glass]")].map((e) => e.getAttribute("data-liquid-glass")).join(","));
    await p.screenshot({ path: `${out}/${name}-${theme}-${w}.jpg`, type: "jpeg", quality: 70 });
    // With AXE=1, run axe-core (WCAG 2.2 AA) with the panel open: contrast over glass is the risk this checks.
    let axe = "";
    if (process.env.AXE) {
      const r = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      axe = " axe: " + (r.violations.map((v) => `${v.id}(${v.nodes.length}) ${v.nodes[0].target.join(" ")}`).join(" | ") || "0");
    }
    console.log(name, theme, w, "glass:", glass + axe);
  } catch (e) {
    console.log(name, theme, w, "FAILED", String(e).split("\n")[0]);
  }
  await ctx.close();
}

const only = process.argv[3] ? new Set(process.argv[3].split(",")) : null;
const want = (name) => !only || only.has(name);
for (const theme of ["ink", "paper"]) {
  if (want("command")) await shot("student", theme, 1280, "/dashboard", "command", (p) => p.keyboard.press("Control+k"));
  if (want("admin-sheet")) await shot("owner", theme, 390, "/admin/payments", "admin-sheet", (p) => p.getByRole("button", { name: /billing/i }).first().click());
  if (want("slideover")) await shot("student", theme, 1280, "/profile", "slideover", (p) => p.getByRole("button", { name: /^edit/i }).first().click());
  if (want("inbox")) await shot("student", theme, 1280, "/dashboard", "inbox", (p) => p.getByRole("button", { name: /^notifications, mail and support/i }).first().click());
  if (want("profile-menu")) await shot("student", theme, 1280, "/dashboard", "profile-menu", (p) => p.getByRole("button", { name: /^M$|account|profile/i }).last().click());
  if (want("action-menu")) await shot("owner", theme, 1280, "/admin/users", "action-menu", async (p) => {
    const href = await p.locator('a[href^="/admin/users/c"]').nth(4).getAttribute("href");
    await p.goto(base + href, { waitUntil: "load" });
    await p.waitForTimeout(3000);
    await p.getByRole("button", { name: "Plan", exact: true }).first().click();
  });
}
await b.close();

// Screenshots of the LOCAL app for the "Stage" redesign (docs/redesign/REDESIGN-PLAN.md), before and after each phase.
// Usage: [STAGE_PHASE=phase-2] PW_CHROMIUM=/opt/pw-browsers/chromium node scripts/stage/shots.mjs <before|after> [only-name]
// Needs .auth/student.json and .auth/owner.json from scripts/audit/login.mjs and the app on E2E_BASE_URL (default :3101).
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const [phase, only] = process.argv.slice(2);
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) { console.error("local only"); process.exit(2); }
const SCREENS = [
  ["home", "student", "/dashboard"],
  ["lessons", "student", "/lessons"],
  ["practice", "student", "/practice"],
  ["roadmap", "student", "/roadmap"],
  ["scale", "student", "/scales/melodic-minor"],
  ["settings", "student", "/account"],
  ["plans", "student", "/billing/plans"],
  ["admin", "owner", "/admin"],
  ["admin-payments", "owner", "/admin/payments"],
  ["login", null, "/login"],
  ["register", null, "/register"],
  ["forgot", null, "/forgot-password"],
  ["streak", "student", "/streak"],
  ["leaderboard", "student", "/leaderboard"],
  ["profile", "student", "/profile"],
  ["friends", "student", "/friends"],
  ["mail", "student", "/mail"],
  ["about", "student", "/about"],
  ["history", "student", "/billing/history"],
  ["parent", "parent", "/parent"],
  ["admin-users", "owner", "/admin/users"],
  ["admin-schedule", "owner", "/admin/schedule"],
  ["admin-support", "owner", "/admin/support"],
  ["admin-settings", "owner", "/admin/settings"],
  ["admin-security", "owner", "/admin/security"],
  ["public-home", null, "/", 900],
  ["pricing", null, "/pricing"],
  ["shop", null, "/shop"],
];
const out = join("docs/redesign/evidence", process.env.STAGE_PHASE ?? "phase-0", phase);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
for (const [name, session, path, scroll] of SCREENS) {
  if (only && name !== only) continue;
  for (const theme of ["ink", "paper"]) {
    // The admin is also checked at tablet width (docs/UI-AUDIT-RULE.md).
    for (const [w, h] of session === "owner" ? [[390, 844], [768, 1024], [1280, 860]] : [[390, 844], [1280, 860]]) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: "reduce",
        ...(session ? { storageState: `.auth/${session}.json` } : {}),
      });
      await ctx.addInitScript((t) => { try { localStorage.setItem("bnp-theme", t); } catch {} }, theme);
      const page = await ctx.newPage();
      const res = await page.goto(base + path, { waitUntil: "load" });
      await page.waitForTimeout(3000);
      // Some screens are checked scrolled (the public nav turns to glass once the page moves under it).
      if (scroll) { await page.mouse.wheel(0, scroll); await page.waitForTimeout(1500); }
      const file = join(out, `${name}-${theme}-${w}.jpg`);
      await page.screenshot({ path: file, type: "jpeg", quality: 70 });
      console.log(res?.status(), file);
      await ctx.close();
    }
  }
}
await browser.close();

// Lists every visible control (buttons, links, tabs) on each admin page of two LOCAL builds and prints what one has and the other lacks,
// at phone and computer widths. Used to check the redesign removed no admin function. Local only.
// Usage: PW_CHROMIUM=... node scripts/stage/controls-diff.mjs http://localhost:3102 http://localhost:3101
import { chromium } from "@playwright/test";
const [beforeBase, afterBase] = process.argv.slice(2);
const PAGES = ["/admin", "/admin/payments", "/admin/payment-plans", "/admin/users", "/admin/schedule", "/admin/schedule?view=TODAY", "/admin/schedule?view=ATTENDANCE",
  "/admin/schedule?view=RESERVED", "/admin/lessons", "/admin/support", "/admin/settings", "/admin/security", "PERSON"];
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
async function controls(base, path, w) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, storageState: ".auth/owner.json" });
  // The session cookie is for localhost on any port.
  const p = await ctx.newPage();
  if (path === "PERSON") {
    await p.goto(base + "/admin/users", { waitUntil: "load" }); await p.waitForTimeout(2500);
    path = await p.locator('a[href^="/admin/users/c"]').nth(4).getAttribute("href");
  }
  await p.goto(base + path, { waitUntil: "load" });
  await p.waitForTimeout(3500);
  const list = await p.evaluate(() => {
    const seen = new Set();
    for (const el of document.querySelectorAll('a, button, [role="tab"], [role="menuitem"], select, input')) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      const visible = r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none" && Number(st.opacity) > 0.05 && !el.closest('[aria-hidden="true"]');
      if (!visible) continue;
      const name = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || el.getAttribute("name") || "").replace(/\s+/g, " ").replace(/\d+/g, "#").trim().slice(0, 60);
      if (name) seen.add(el.tagName.toLowerCase() + ":" + name);
    }
    return [...seen];
  });
  await ctx.close();
  return { path, list: new Set(list) };
}
for (const path of PAGES) for (const w of [390, 1280]) {
  const before = await controls(beforeBase, path, w);
  const after = await controls(afterBase, path, w);
  const lost = [...before.list].filter((x) => !after.list.has(x));
  const gained = [...after.list].filter((x) => !before.list.has(x));
  if (lost.length || gained.length) console.log(`\n${path === "PERSON" ? "person page" : path} @${w}\n  only before: ${JSON.stringify(lost)}\n  only after:  ${JSON.stringify(gained)}`);
  else console.log(`${path === "PERSON" ? "person page" : path} @${w}: same (${before.list.size} controls, at ${before.path})`);
}
await b.close();

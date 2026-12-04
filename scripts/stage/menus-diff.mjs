// Opens each ActionMenu on a student's admin page (Plan, Manage, More...) in two LOCAL builds and lists its items, at phone and computer
// widths, with a screenshot of each open menu. Local only. Usage: node scripts/stage/menus-diff.mjs <before-base> <after-base> <out-dir>
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const [beforeBase, afterBase, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
async function menus(base, tag, w) {
  const ctx = await b.newContext({ viewport: { width: w, height: 844 }, storageState: ".auth/owner.json" });
  const p = await ctx.newPage();
  await p.goto(base + "/admin/users/cmx3rp6fo006hrw0o6vxcgx5i", { waitUntil: "load" });
  await p.waitForTimeout(3500);
  const result = {};
  for (const name of ["Plan", "Manage"]) {
    const btn = p.getByRole("button", { name, exact: true }).first();
    if (!(await btn.count())) { result[name] = "NO BUTTON"; continue; }
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    await p.waitForTimeout(900);
    const panel = p.locator("[data-menu-panel][data-open]").last();
    const items = (await panel.locator("button, a").allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    const box = await panel.boundingBox();
    const fits = await panel.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, scrollH: el.scrollHeight, clientH: el.clientHeight };
    }).catch(() => null);
    result[name] = { items, box: box && { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) }, fits };
    await p.screenshot({ path: `${out}/${tag}-${name}-${w}.jpg`, type: "jpeg", quality: 60 });
    await p.keyboard.press("Escape");
    await p.mouse.click(5, 5);
    await p.waitForTimeout(500);
  }
  await ctx.close();
  return result;
}
for (const w of [390, 1280]) {
  console.log(`\n@${w} BEFORE`, JSON.stringify(await menus(beforeBase, "before", w)));
  console.log(`@${w} AFTER `, JSON.stringify(await menus(afterBase, "after", w)));
}
await b.close();

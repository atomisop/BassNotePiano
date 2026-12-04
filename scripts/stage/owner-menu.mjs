// The owner's profile menu at phone width on the LOCAL app (the top bar's extra buttons live there under 768px). Local only.
import { chromium } from "@playwright/test";
const out = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
for (const w of [390, 1280]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 844 }, storageState: ".auth/owner.json" });
  const p = await ctx.newPage();
  await p.goto("http://localhost:3101/admin", { waitUntil: "load" });
  await p.waitForTimeout(3000);
  await p.getByRole("button", { name: /^your account/i }).last().click();
  await p.waitForTimeout(1200);
  const region = p.locator('[aria-label="Account menu"]').last();
  console.log(w, "menu items:", JSON.stringify((await region.locator("a,button").allInnerTexts()).map((t) => t.trim())));
  const box = await region.boundingBox();
  const sh = await region.evaluate((el) => ({ scrollH: el.scrollHeight, clientH: el.clientHeight }));
  console.log(w, "box", JSON.stringify(box), JSON.stringify(sh));
  await p.screenshot({ path: `${out}/owner-menu-${w}.jpg`, type: "jpeg", quality: 60 });
  await ctx.close();
}
await b.close();

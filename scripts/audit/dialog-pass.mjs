// Dialog pass over the LOCAL app (docs/UI-AUDIT-RULE.md). For each case it opens the page, opens the dialog with the KEYBOARD
// (focus the trigger, press Enter), then checks what every modal needs: a dialog role with a name, focus moved inside, Tab kept
// inside, Escape closes it, focus returns to the trigger, and on a phone that it fits the screen. Screenshots each open dialog.
// Usage: node scripts/audit/dialog-pass.mjs <cases.json> <out dir>
// A case: { "session": "owner" | "none", "path": "/admin/users/..", "trigger": "Set up plan", "role": "button", "width": 390,
//           "before": ["Plan"] (optional: buttons clicked first, by name), "modal": true (false for a popover that may let Tab out),
//           "returnTo": "Plan" (optional: the button focus should land on after closing, when the trigger was a menu item) }
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [casesFile, out] = process.argv.slice(2);
const base = process.env.E2E_BASE_URL ?? "http://localhost:3101";
if (!base.includes("localhost")) { console.error("local only"); process.exit(2); }
mkdirSync(out, { recursive: true });
const cases = JSON.parse(readFileSync(casesFile, "utf8"));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const results = [];

const DIALOG = '[role="dialog"]:visible, [role="alertdialog"]:visible';

for (const c of cases) {
  const width = c.width ?? 1280;
  const ctx = await browser.newContext({
    viewport: { width, height: width < 500 ? 844 : 900 },
    reducedMotion: "reduce",
    ...(width < 500 ? { hasTouch: true, isMobile: true } : {}),
    ...(c.session === "none" ? {} : { storageState: `.auth/${c.session}.json` }),
  });
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem("bnp-add-to-home-seen", "1"); } catch {} });
  const problems = [];
  const label = `${c.path} > ${[...(c.before ?? []), c.trigger].join(" > ")} @${width}`;
  try {
    await page.goto(base + c.path, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(2500);
    for (const b of c.before ?? []) {
      await page.getByRole("button", { name: b, exact: false }).first().click();
      await page.waitForTimeout(400);
    }
    const trigger = page.getByRole(c.role ?? "button", { name: c.trigger, exact: c.exact ?? false }).first();
    if (!(await trigger.count())) throw new Error(`trigger "${c.trigger}" not found`);
    await trigger.scrollIntoViewIfNeeded();
    // Open it from the keyboard, as a keyboard user would. A menu item opened from a menu has focus already.
    await trigger.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(700);
    const dlg = page.locator(DIALOG).last();
    if (!(await dlg.count())) throw new Error("no visible role=dialog after Enter on the trigger");
    const facts = await dlg.evaluate((el) => {
      const labelled = el.getAttribute("aria-labelledby");
      const name = el.getAttribute("aria-label") || (labelled && document.getElementById(labelled)?.textContent?.trim()) || "";
      const r = el.getBoundingClientRect();
      return { name, // Radix leaves out aria-modal and hides the rest of the page from screen readers instead (aria-hidden on every sibling), which does the same job.
      modal: el.getAttribute("aria-modal") === "true" || (el.hasAttribute("data-state") && !!document.querySelector("body > [aria-hidden='true'], body > [data-aria-hidden='true']")), focusInside: el.contains(document.activeElement), w: r.width, h: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight };
    });
    if (!facts.name) problems.push("dialog has no accessible name (aria-label or aria-labelledby)");
    if (c.modal !== false && !facts.modal) problems.push("dialog is not marked aria-modal");
    if (!facts.focusInside) problems.push("focus did not move into the dialog");
    if (facts.left < -1 || facts.right > facts.vw + 1) problems.push(`dialog is wider than the screen (${Math.round(facts.left)}..${Math.round(facts.right)} of ${facts.vw})`);
    await page.screenshot({ path: join(out, `${label.replace(/[^a-z0-9]+/gi, "_").slice(0, 90)}.png`) });
    if (c.modal !== false) {
      let escaped = 0;
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press("Tab");
        if (!(await dlg.evaluate((el) => el.contains(document.activeElement)).catch(() => false))) escaped++;
      }
      if (escaped) problems.push(`Tab left the dialog ${escaped} of 25 presses`);
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    const stillOpen = await page.locator(DIALOG).count();
    if (stillOpen) problems.push("Escape did not close it");
    else {
      const back = await page.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? (a.getAttribute("aria-label") || a.textContent || "").trim().slice(0, 40) : ""; });
      // A dialog opened from a menu item returns focus to the menu's own button (the item is gone): `returnTo` names it.
      const target = c.returnTo ? page.getByRole("button", { name: c.returnTo }).first() : trigger;
      const triggerFocused = await target.evaluate((el) => el === document.activeElement || el.contains(document.activeElement)).catch(() => false);
      if (!triggerFocused) problems.push(`focus did not return to ${c.returnTo ? `"${c.returnTo}"` : "the trigger"} (it is on "${back || "the page"}")`);
    }
  } catch (e) {
    problems.push(`could not run: ${e.message.split("\n")[0]}`);
  }
  results.push({ label, problems });
  console.log(label, problems.length ? `\n  - ${problems.join("\n  - ")}` : "ok");
  await ctx.close();
}
writeFileSync(join(out, "dialogs.json"), JSON.stringify(results, null, 2));
await browser.close();

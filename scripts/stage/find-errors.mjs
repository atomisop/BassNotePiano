// Finds failed page sections ("Try again" regions) on a LOCAL page and prints the text around them and any console errors. Local only.
import { chromium } from "@playwright/test";
const [session, path] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, storageState: `.auth/${session}.json` });
const p = await ctx.newPage();
p.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text().slice(0, 300)); });
await p.goto("http://localhost:3101" + path, { waitUntil: "load" });
await p.waitForTimeout(3500);
console.log(await p.evaluate(() => [...document.querySelectorAll("button")].filter((b) => /try again/i.test(b.textContent || "")).map((b) => {
  const box = b.closest("section, [role=alert], div[class*='rounded']") ?? b.parentElement;
  const r = b.getBoundingClientRect();
  return `at ${Math.round(r.x)},${Math.round(r.y)} visible=${r.width > 0}: ${(box?.textContent || "").replace(/\s+/g, " ").slice(0, 200)}`;
}).join("\n") || "no Try again"));
await b.close();

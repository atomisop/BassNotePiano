// Lists the roles and links on a LOCAL page, to point the Stage screenshot scripts at the right controls. Local only.
import { chromium } from "@playwright/test";
const [session, path, re] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, storageState: `.auth/${session}.json` });
const p = await ctx.newPage();
await p.goto("http://localhost:3101" + path, { waitUntil: "load" });
await p.waitForTimeout(3000);
console.log(await p.evaluate((re) => [...document.querySelectorAll("a,button")].map((e) => `${e.tagName} ${e.getAttribute("href") ?? ""} ${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 50)}`).filter((t) => new RegExp(re, "i").test(t)).slice(0, 12).join("\n"), re));
await b.close();

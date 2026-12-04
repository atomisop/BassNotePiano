// Lists every element on a LOCAL page whose box-shadow, text-shadow or filter carries a colour (a glow), for the elevate skill's
// declutter pass. Usage: PW_CHROMIUM=... node scripts/stage/find-glows.mjs <session|none> <path> [width] [theme]
import { chromium } from "@playwright/test";
const [session, path, wArg, theme = "ink"] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const ctx = await b.newContext({ viewport: { width: Number(wArg ?? 1280), height: 900 }, ...(session !== "none" ? { storageState: `.auth/${session}.json` } : {}) });
await ctx.addInitScript((t) => { try { localStorage.setItem("bnp-theme", t); } catch {} }, theme);
const p = await ctx.newPage();
await p.goto("http://localhost:3101" + path, { waitUntil: "load" });
await p.waitForTimeout(3000);
const found = await p.evaluate(() => {
  const out = [];
  const coloured = (v) => {
    for (const m of v.matchAll(/rgba?\(([^)]+)\)/g)) {
      const [r, g, b, a = "1"] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      if (a < 0.08) continue;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 40) return true; // a hue, not grey
    }
    return false;
  };
  for (const el of document.querySelectorAll("body *")) {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    for (const pseudo of [null, "::before", "::after"]) {
      const st = pseudo ? getComputedStyle(el, pseudo) : s;
      if (pseudo && (st.content === "none" || st.content === "normal")) continue;
      for (const prop of ["boxShadow", "textShadow", "filter", "backgroundImage"]) {
        const v = st[prop];
        if (v && v !== "none" && coloured(v)) out.push(`${prop}${pseudo ?? ""} on <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 90)}"> ${(el.textContent || "").trim().slice(0, 30)} :: ${v.slice(0, 140)}`);
      }
    }
  }
  return out.slice(0, 40);
});
console.log(found.join("\n") || "no coloured glows");
await b.close();

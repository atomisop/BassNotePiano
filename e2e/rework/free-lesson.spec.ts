import { test, expect } from "@playwright/test";

test.describe("free Tizita lesson", () => {
  test("a guest can seek a recording while the practice workspace stays private", async ({ request }) => {
    const workspace = await request.get("/practice", { maxRedirects: 0 });
    expect([302, 307]).toContain(workspace.status());
    expect(workspace.headers().location).toContain("/login");

    const audio = await request.get("/audio/tizita/d-flat/piano-backing.mp3", {
      headers: { Range: "bytes=0-1023" },
      maxRedirects: 0,
    });
    expect(audio.status()).toBe(206);
    expect(audio.headers()["content-type"]).toContain("audio/mpeg");
    expect(audio.headers()["content-range"]).toMatch(/^bytes 0-1023\/\d+$/);
    expect((await audio.body()).subarray(0, 3).toString("ascii")).toBe("ID3");
  });

  test("a browser without Web Audio plays a duet on demand and stops on a key change", async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ["AudioContext", "webkitAudioContext"]) {
        Object.defineProperty(window, name, { value: undefined, configurable: true });
      }
    });
    const recordings: string[] = [];
    page.on("request", (req) => {
      const path = new URL(req.url()).pathname;
      if (path.endsWith(".mp3")) recordings.push(path);
    });
    await page.goto("/?lesson=duet#try-it");
    const duet = page.getByRole("region", { name: "Tizita duet" });
    const key = page.getByRole("combobox", { name: "Key", exact: true });
    await expect(duet.getByText(/on-screen keys and frets are silent/)).toBeVisible();
    await key.selectOption("Db");
    await page.getByRole("group", { name: "Choose an instrument" }).getByRole("button", { name: "Guitar" }).click();
    expect(recordings).toHaveLength(0);
    await duet.getByRole("button", { name: "My turn" }).click();
    await expect(duet.getByRole("status")).toHaveText("Your turn", { timeout: 12000 });
    expect(recordings).toContain("/audio/tizita/d-flat/piano-backing.mp3");
    await expect(duet.locator('[aria-current="step"]')).toHaveCount(1);
    await key.selectOption("C");
    await expect(duet.locator('[aria-current="step"]')).toHaveCount(0);
    await expect(duet.getByRole("button", { name: "Hear both" })).toBeVisible();
  });
});

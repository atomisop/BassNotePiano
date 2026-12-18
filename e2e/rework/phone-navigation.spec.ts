import { test, expect, type Page } from "@playwright/test";
import { signInAs, uniqueEmail } from "../fixtures";

const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";

async function aboveTabs(page: Page, selector: string) {
  const edge = await page.getByRole("navigation", { name: "Tabs" }).boundingBox();
  const keyboard = await page.locator(selector).boundingBox();
  expect(edge).not.toBeNull();
  expect(keyboard).not.toBeNull();
  expect(keyboard!.y + keyboard!.height).toBeLessThanOrEqual(edge!.y);
}

test.describe("Phone navigation", () => {
  test.beforeEach(async ({ page, context }) => {
    test.skip((page.viewportSize()?.width ?? 0) >= 768, "The sidebar replaces the tab bar at tablet widths.");
    await signInAs(context, base, uniqueEmail("phone"), { onboarded: true });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/practice");
    await expect(page.getByRole("combobox", { name: "Exercise", exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
  });

  test("the current section survives a detour through More and the piano", async ({ page }) => {
    const tabs = page.getByRole("navigation", { name: "Tabs" });
    const more = tabs.getByRole("button", { name: "More" });
    await expect(tabs.locator("[aria-current]")).toHaveText("Practice");
    await more.press("Enter");
    await expect(page.getByRole("navigation", { name: "More destinations" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await page.getByRole("link", { name: "Virtual piano" }).click();
    await expect(page.getByRole("group", { name: "Piano keyboard" })).toBeVisible();
    await expect(tabs.locator("[aria-current]")).toHaveText("Practice");
    await tabs.getByRole("link", { name: "Lessons" }).click();
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).locator("[aria-current]")).toHaveText("Lessons");
    await expect(tabs.locator("[aria-current]")).toHaveText("Lessons");
  });

  test("Back moves with the layout and returns to the exercise", async ({ page }) => {
    const size = page.viewportSize()!;
    await page.getByRole("link", { name: /Practice history/ }).click();
    const back = page.getByRole("link", { name: "Back", exact: true });
    await expect(page.locator("[data-topbar]").getByRole("link", { name: "Back" })).toBeVisible();
    await expect(back).toHaveCount(1);
    await page.setViewportSize({ ...size, width: 820 });
    await expect(page.getByRole("main").getByRole("link", { name: "Back" })).toBeVisible();
    await page.setViewportSize(size);
    await expect(page.locator(".toolbar-back")).toBeVisible();
    await back.click();
    await expect(page.getByRole("combobox", { name: "Exercise", exact: true })).toBeVisible();
    await expect(page.locator(".toolbar-back")).toHaveCount(0);
  });

  test("the exercise and duet keyboards clear the tabs on first open", async ({ page }) => {
    await aboveTabs(page, ".score-keys");
    const instrument = page.getByRole("combobox", { name: "Instrument", exact: true });
    for (const value of ["GUITAR", "BASS", "PIANO"]) {
      await instrument.selectOption(value);
      await expect(instrument).toHaveValue(value);
      expect(await page.getByRole("main").evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
    await page.getByRole("link", { name: "Play a Tizita duet" }).click();
    await expect(page.getByRole("heading", { name: "Tizita Major duet" })).toBeVisible();
    await aboveTabs(page, ".duet .piano-frame");
  });
});

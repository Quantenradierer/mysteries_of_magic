import { test, expect, type Page } from "./fixtures";

// T-908: the Cities overview: sortable headers, Grand Vizier toggle and the tax rate in place.

async function startRealGame(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();
  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  const ok = setup.getByRole("button", { name: "Next", exact: true });
  const cards = setup.getByRole("group", { name: "Starting spells" }).locator("label.option-card");
  for (let i = 0; i < 200 && (await ok.isDisabled()); i++) {
    const total = await cards.count();
    let taken = false;
    for (let n = 0; n < total; n++) {
      const card = cards.nth(n);
      const box = card.locator("input[type=checkbox]");
      if ((await box.isEnabled()) && !(await box.isChecked())) {
        await card.click();
        taken = true;
        break;
      }
    }
    if (!taken) break;
  }
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  await setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await ok.click();
  await page.getByRole("region", { name: "Summary", exact: true }).getByRole("button", { name: "Start game", exact: true }).click();
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });
}

test("Cities overview displays Grand Vizier toggle, Tax Rate pill, sortable arrows, and Open row affordance", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);

  await page.locator("#screen .topbar").getByRole("button", { name: "Cities", exact: true }).click();
  const cities = page.locator("#cities-screen");
  await expect(cities).toBeVisible();
  await expect(cities.locator("#cities-vizier-toggle")).toBeVisible();
  const taxPill = cities.locator("#cities-tax-pill");
  await expect(taxPill).toContainText("Tax:");
  // The table opens with idle cities first; a column sorts on a press.
  await cities.locator('[data-sort="id"]').click();
  await expect(cities.locator('th[aria-sort="ascending"] .cities-sort-arrow')).toBeVisible();
  await expect(cities.locator("tbody tr").first().locator(".cities-row-open")).toContainText("Open");

  // Clicking Tax Rate pill opens the rates in place (F7, UX-03)
  await taxPill.click();
  await expect(page.locator("#cities-screen #tax-steps")).toBeVisible();
});

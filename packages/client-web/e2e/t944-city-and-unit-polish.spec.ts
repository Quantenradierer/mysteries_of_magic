import { test, expect, type Page } from "./fixtures";

async function startRealGame(page: Page): Promise<void> {
  await page.goto("/?dev=replays");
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

test("desktop Unit Info Disband/Owner copy (T-944)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);

  await page.keyboard.press("Tab");
  await page.locator(".stack-slots .unit-card-info").first().click();
  const unitWindow = page.locator("#unit-window");
  await expect(unitWindow).toBeVisible();
  await unitWindow.locator(".unit-more > summary").click();
  await expect(unitWindow.locator(".unit-disband-btn")).toHaveText("Disband");
  await expect(unitWindow.getByRole("button", { name: "Dismiss" })).toHaveCount(0);
  await expect(unitWindow.locator("#unit-owner")).toHaveCount(0); // named only for a foreign unit
  expect(await unitWindow.innerText()).not.toContain("No help text for this yet.");
});

test("phone Cities Overview cells show mobile labels and the Treasury table fits (T-944)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startRealGame(page);

  await page.locator(".phone-action-bar").getByRole("button", { name: "Cities", exact: true }).click();
  const citiesRow = page.locator("#cities-screen tbody tr").first();
  await expect(citiesRow).toBeVisible();
  for (const col of ["population", "food", "production", "gold", "garrison", "unrest", "build"]) {
    const cell = citiesRow.locator(`td[data-col="${col}"]`);
    const beforeContent = await cell.evaluate((el) => getComputedStyle(el, "::before").content);
    expect(beforeContent).not.toBe("none");
    expect(beforeContent.length).toBeGreaterThan(2);
  }
  await page.locator("#cities .panel-close").click();

  await page.locator("#totals-gold button").click();
  await page.locator(".treasury-cities summary").click();
  const taxRow = page.locator("#tax-cities tbody tr").first();
  await expect(taxRow).toBeVisible();
  await expect(page.locator("#tax-cities thead")).toContainText("Production");
  expect(await page.locator("#treasury-screen .panel-body").evaluate((el) => el.scrollWidth <= el.clientWidth + 2)).toBe(true);
});

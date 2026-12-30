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

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`Armies screen shows two tabs, full upkeep, unit pictures with orders, and one tab for heroes and items at ${viewport.width}x${viewport.height} (T-910)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await startRealGame(page);

    const openArmies = page.locator("#screen").getByRole("button", { name: "Armies", exact: true });
    await openArmies.click();
    const screen = page.locator("#armies-screen");
    await expect(screen).toBeVisible();

    // No duplicate Items toggle or second OK button.
    await expect(screen.getByRole("button", { name: "Items", exact: true })).toHaveCount(0);
    await expect(screen.getByRole("button", { name: "OK", exact: true })).toHaveCount(1);

    // Combined upkeep summary covers Gold, Food, and Mana.
    await expect(screen.locator("#armies-upkeep")).toContainText(/Upkeep:\s*\d+\s*gold\s*·\s*\d+\s*food\s*·\s*\d+\s*mana/i);

    // Unit rows include the unit picture and Go to without horizontal overflow.
    const firstRow = screen.locator(".army-unit-row").first();
    await expect(firstRow.locator(".army-unit-icon")).toBeVisible();
    await expect(firstRow.locator(".army-goto-btn")).toBeVisible();
    const overflow = await screen.locator(".panel-body").evaluate((el) => el.scrollWidth > el.clientWidth + 2);
    expect(overflow).toBe(false);

    // Heroes, vault and item designer share one tab (UX-19); without the spell it says how to get the designer.
    await expect(screen.getByRole("tab")).toHaveCount(2);
    await screen.getByRole("tab", { name: /^Heroes & items/ }).click();
    await expect(screen.getByRole("heading", { name: "Heroes" })).toBeVisible();
    await expect(screen.getByRole("heading", { name: "Vault" })).toBeVisible();
    await expect(screen).toContainText("Learn Enchant Item or Forge Relic to design your own items.");

    // A press on the unit opens the unit window from Units tab.
    await screen.getByRole("tab", { name: /^Units/ }).click();
    await screen.locator(".army-unit-row").first().locator(".army-unit-main").click();
    await expect(page.locator("#unit-window")).toBeVisible();
  });
}

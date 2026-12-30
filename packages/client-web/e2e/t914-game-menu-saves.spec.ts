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

async function openGameMenu(page: Page, isPhone: boolean): Promise<void> {
  if (isPhone) {
    await page.locator(".phone-overflow-btn").click();
    await page.locator(".phone-overflow-menu").getByRole("menuitem", { name: "Game", exact: true }).click();
  } else {
    await page.locator("#screen .topbar").getByRole("button", { name: "Game", exact: true }).click();
  }
}

for (const vp of [
  { width: 1280, height: 800, phone: false },
  { width: 390, height: 844, phone: true },
]) {
  test(`Game menu shows 'Return to main menu', full-width save cards, overwrite confirm, and themed Import in Load Game at ${vp.width}x${vp.height} (T-914)`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await startRealGame(page);

    await openGameMenu(page, vp.phone);
    const panel = page.locator("#game-menu [data-panel]");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("button", { name: "Return to main menu", exact: true })).toBeVisible();

    // Save Game: full-width structured slot cards and no file input
    await panel.getByRole("button", { name: "Save Game", exact: true }).click();
    const slot1 = panel.locator('.game-menu-slot-card[data-slot="1"]');
    await expect(slot1).toBeVisible();
    await expect(panel.locator('.game-menu-import')).toHaveCount(0);
    const metrics = await panel.evaluate((el) => {
      const body = el.querySelector<HTMLElement>(".panel-body")!;
      const card = el.querySelector<HTMLElement>('.game-menu-slot-card[data-slot="1"]')!;
      return {
        cardWidth: card.getBoundingClientRect().width,
        overflow: body.scrollWidth > body.clientWidth + 2,
      };
    });
    expect(metrics.cardWidth).toBeGreaterThanOrEqual(260);
    expect(metrics.overflow).toBe(false);

    // Save into Slot 1, then re-open Save Game and verify overwriting Slot 1 triggers ConfirmDialog
    await slot1.locator('[data-slot-action="save"]').click();
    await expect(panel).toBeHidden();
    await openGameMenu(page, vp.phone);
    await expect(panel).toBeVisible();
    await panel.getByRole("button", { name: "Save Game", exact: true }).click();
    await panel.locator('.game-menu-slot-card[data-slot="1"] [data-slot-action="save"]').click();
    await expect(panel.locator('[data-confirm="overwrite-slot"]')).toBeVisible();
    await panel.locator('[data-confirm="overwrite-slot"]').getByRole("button", { name: "No", exact: true }).click();

    // Load Game exposes themed Import save (.myst) button
    await panel.getByRole("button", { name: "Back", exact: true }).click();
    await panel.getByRole("button", { name: "Load Game", exact: true }).click();
    await expect(panel.locator(".game-menu-import-btn")).toBeVisible();
    await expect(panel.locator(".game-menu-import-btn")).toContainText("Import save (.myst)");
  });
}

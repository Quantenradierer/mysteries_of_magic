import { test, expect, type Page } from "./fixtures";
import { endTurn } from "./turn-flow";
import type { SaveStore } from "client-sdk";

async function startCoreFromRoot(page: Page): Promise<void> {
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

test("Core game from '/': Save & Load in Game Menu, Return to main menu, and Main Menu Continue (T-919)", async ({ page }) => {
  await startCoreFromRoot(page);

  const hashOf = () => page.evaluate(() => (window as unknown as { mystGame: { hash(): Promise<string> } }).mystGame.hash());
  const startHash = await hashOf();

  // Advance one turn so state diverges from Turn 1, handle any prompts, then capture hash before saving.
  await endTurn(page);
  await expect.poll(hashOf).not.toBe(startHash);

  // Pick initial research.
  for (let i = 0; i < 6; i++) {
    const researchBtn = page.getByRole("dialog", { name: "Choose a spell to research" }).getByRole("button", { name: "Research", exact: true }).first();
    if ((await researchBtn.count()) > 0 && (await researchBtn.isVisible().catch(() => false))) {
      await researchBtn.click({ timeout: 2_000 }).catch(() => {});
    }
    await page.waitForTimeout(150);
  }

  // Wait for research/prompt command to settle, then record the hash we will save and restore.
  await page.waitForTimeout(300);
  const turn2Hash = await hashOf();

  await page.locator("#screen .topbar").getByRole("button", { name: "Game", exact: true }).click();
  const menu = page.locator("#game-menu [data-panel]");
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Save Game", exact: true }).click();
  await menu.locator('.game-menu-slot-card[data-slot="1"] [data-slot-action="save"]').click();
  await expect(menu).toBeHidden();

  // Write Continue save (slot 9) as well, just like F10 / autosave.
  await page.evaluate(async () => {
    const bytes = await (window as unknown as { mystGame: { bytes(): Promise<Uint8Array> } }).mystGame.bytes();
    await (window as unknown as { mystStorage: SaveStore }).mystStorage.write(9, bytes);
  });

  // Open Game -> Load Game and verify formatted timestamp (no raw ...T...Z ISO string) and clean Slot 1 load.
  await page.locator("#screen .topbar").getByRole("button", { name: "Game", exact: true }).click();
  await menu.getByRole("button", { name: "Load Game", exact: true }).click();
  const metaText = await menu.locator('.game-menu-slot-card[data-slot="1"] .slot-card-meta').textContent();
  expect(metaText).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  await menu.locator('.game-menu-slot-card[data-slot="1"] [data-slot-action="load"]').click();
  await expect(menu).toBeHidden();
  await expect(page.locator("#game-menu")).toContainText("Loaded slot 1.");
  expect(await hashOf()).toBe(turn2Hash);

  // Return to main menu -> Yes goes directly to #main-menu (never #farewell).
  await page.locator("#screen .topbar").getByRole("button", { name: "Game", exact: true }).click();
  await menu.getByRole("button", { name: "Return to main menu", exact: true }).click();
  await menu.locator('[data-confirm="quit"]').getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "main-menu");
  await expect(page.locator("#farewell")).toBeHidden();

  // Continue from Main Menu restores the Core Continue save cleanly.
  const continueBtn = page.getByRole("region", { name: "Mysteries of Magic", exact: true }).getByRole("button", { name: /Continue/ });
  await expect(continueBtn).toBeVisible();
  expect(await continueBtn.textContent()).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
  await continueBtn.click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "playing", { timeout: 30_000 });
  expect(await hashOf()).toBe(turn2Hash);
});

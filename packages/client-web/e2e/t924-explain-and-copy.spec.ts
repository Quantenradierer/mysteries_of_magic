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

test("Unit Explain table has padded aligned cells without raw Rule IDs and Spellbook has real descriptions (T-924)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);

  await page.keyboard.press("Tab");
  await page.locator(".stack-slots .unit-card-info").first().click();
  const unitWindow = page.locator("#unit-window");
  await expect(unitWindow).toBeVisible();
  await unitWindow.locator("#unit-stats button").first().click();

  const explainTable = unitWindow.locator(".explain-table table");
  await expect(explainTable).toBeVisible();
  const tableText = await explainTable.innerText();
  expect(tableText).not.toMatch(/\bRule \d+\b/);

  const cellStyle = await explainTable.locator("td").last().evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      paddingLeft: Number.parseFloat(cs.paddingLeft),
      paddingTop: Number.parseFloat(cs.paddingTop),
      textAlign: cs.textAlign,
    };
  });
  expect(cellStyle.paddingLeft).toBeGreaterThanOrEqual(4);
  expect(cellStyle.paddingTop).toBeGreaterThanOrEqual(2);
  expect(cellStyle.textAlign).toBe("right");
  await unitWindow.locator(".panel-close").click();

  await page.locator("#screen .topbar").getByRole("button", { name: "Spells", exact: true }).click();
  const spellsText = await page.locator("#spells-screen").innerText();
  expect(spellsText).not.toContain("Core spell:");
  expect(spellsText).not.toContain("1 turns");
});

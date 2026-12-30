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

test("desktop Lobby spacing, Wizard parchment/Summary layout, Surveyor highlight (T-945)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?dev=replays");

  // 1. Lobby Sign in fits cleanly inside 800px viewport
  await page.getByRole("button", { name: "Multiplayer", exact: true }).click();
  await expect(page.locator("#lobby-screen")).toBeVisible();
  const signInBox = await page.locator("#lobby-save-name").boundingBox();
  expect(signInBox).not.toBeNull();
  expect(signInBox!.y + signInBox!.height).toBeLessThanOrEqual(800);
  await page.locator("#lobby-back").click();

  // 2. Wizard Builder Premade detail placeholder, Custom parchment theme & single Picks left, Summary portrait alignment
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await expect(wizard.locator(".wizard-detail-card")).toContainText("Select a wizard to inspect its books and wizardTraits.");

  await wizard.getByRole("button", { name: "Custom wizard", exact: true }).click();
  const customBg = await wizard.locator(".custom-wizard").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(customBg).not.toBe("rgb(36, 26, 16)");
  expect(await wizard.getByText(/Picks left:/).count()).toBe(1);
  await wizard.getByRole("button", { name: "Back", exact: true }).click();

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

  const summary = page.getByRole("region", { name: "Summary", exact: true });
  const summaryAligned = await summary.locator(".summary-wizard-body").evaluate((el) => {
    const hero = el.querySelector(".summary-wizard-hero")?.getBoundingClientRect();
    const list = el.querySelector(".summary-list")?.getBoundingClientRect();
    return Boolean(hero && list && hero.right <= list.left + 4);
  });
  expect(summaryAligned).toBe(true);

  await summary.getByRole("button", { name: "Start game", exact: true }).click();
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });

  // 4. The Surveyor (F1; it has no button since ) asks once for a tile
  await page.keyboard.press("F1");
  await expect(page.locator("#surveyor-pick")).toHaveCount(1);
});

test("phone 390x844 sticky Wizard footers and >= 36px touch targets without horizontal overflow (T-945)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?dev=replays");

  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });

  // Premade footer is sticky on phone
  const premadeFooter = wizard.locator('.setup-actions[data-premade="true"]');
  expect(await premadeFooter.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");

  // Custom wizard sticky footer keeps Back & Next on one row; steppers/pips >= 36px
  await wizard.getByRole("button", { name: "Custom wizard", exact: true }).click();
  const customMetrics = await wizard.evaluate((root) => {
    const back = root.querySelector(".setup-actions-sticky > button:first-of-type")?.getBoundingClientRect();
    const next = root.querySelector(".setup-actions-sticky > button:last-of-type")?.getBoundingClientRect();
    const stepperBtn = root.querySelector(".shelf-stepper button")?.getBoundingClientRect();
    const pip = root.querySelector(".bookshelf .pips .pip")?.getBoundingClientRect();
    return {
      sameRow: Boolean(back && next && Math.abs(back.top - next.top) <= 8),
      stepperH: stepperBtn?.height ?? 0,
      pipH: pip?.height ?? 0,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  expect(customMetrics.sameRow).toBe(true);
  expect(customMetrics.stepperH).toBeGreaterThanOrEqual(35.5);
  expect(customMetrics.pipH).toBeGreaterThanOrEqual(35.5);
  expect(customMetrics.overflow).toBe(false);

  // Check Summary Edit button, City build filters, Info icon, Spell fav, and Controls Rebind on 390x844
  await startRealGame(page);

  await page.locator(".phone-action-bar").getByRole("button", { name: "Spells", exact: true }).click();
  await expect(page.locator("#spells-screen")).toBeVisible();
  const favBtn = page.locator("button.spell-fav-btn").first();
  if ((await favBtn.count()) > 0) {
    expect((await favBtn.boundingBox())!.height).toBeGreaterThanOrEqual(35.5);
  }
  await page.locator("#spells .panel-close").click();

  await page.evaluate(async () => {
    const dbg = (window as unknown as { mystMap: { pieces(): { cities: { x: number; y: number; mine: boolean }[] }; pick(x: number, y: number): Promise<void> } }).mystMap;
    const cap = dbg.pieces().cities.find((c) => c.mine)!;
    await dbg.pick(cap.x, cap.y);
  });
  await expect(page.locator("#city-modal")).toBeVisible();
  expect((await page.locator("#city-modal button[data-stat]").first().boundingBox())!.height).toBeGreaterThanOrEqual(35.5);
  await page.keyboard.press("c");
  for (const target of [".town-part", ".town-row", ".town-add"]) expect((await page.locator(`#town-book ${target}`).first().boundingBox())!.height).toBeGreaterThanOrEqual(35.5);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page.locator(".phone-overflow-btn").click();
  await page.locator(".phone-overflow-menu").getByRole("menuitem", { name: "Game", exact: true }).click();
  await page.locator("#game-menu").getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Controls", exact: true }).click();
  await expect(page.locator("table.controls-table").first()).toBeVisible();
  expect((await page.locator(".controls-table .controls-action-cell button").first().boundingBox())!.height).toBeGreaterThanOrEqual(35.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

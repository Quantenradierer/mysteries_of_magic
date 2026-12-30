import { test, expect, type Page } from "./fixtures";

// T-909: Spellbook and Research UX polish at 1280x800 and 390x844:
// - Balanced two-column Spellbook layout on desktop (no empty right-half void) and single column on phone
// - Every spell card displays an inline description
// - Combat-only spells format cleanly without "Mana: Combat: ... · Turns: In battle"
// - Legible 0-mana gauge indicator
// - Research tab displays current research points/turn context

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

test("Spellbook distributes cards across two balanced columns at 1280x800, shows descriptions, and exposes Research rate", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);

  await page.locator("#screen .topbar").getByRole("button", { name: "Spells", exact: true }).click();
  const tome = page.locator("#spells-screen");
  await expect(tome).toBeVisible();

  // Check two balanced side-by-side columns when >= 2 spells are known
  const pages = tome.locator("#tome-spread .tome-page");
  await expect(pages).toHaveCount(2);
  const leftCards = pages.nth(0).locator(".spell-card");
  const rightCards = pages.nth(1).locator(".spell-card");
  expect(await leftCards.count()).toBeGreaterThanOrEqual(1);
  expect(await rightCards.count()).toBeGreaterThanOrEqual(1);

  const leftBox = (await pages.nth(0).boundingBox())!;
  const rightBox = (await pages.nth(1).boundingBox())!;
  expect(rightBox.x).toBeGreaterThan(leftBox.x + leftBox.width * 0.8);

  // Descriptions and legible mana gauge
  await expect(leftCards.first().locator(".spell-card-desc")).not.toBeEmpty();
  await expect(tome.locator(".mana-gauge-value")).toContainText("mana");
  expect(await tome.textContent()).not.toContain("Mana: Combat:");

  // Research tab displays research rate context
  await tome.getByRole("tab", { name: "Research", exact: true }).click();
  await expect(tome.locator("#research-section")).toBeVisible();
  const researchCards = tome.locator(".research-rate-context");
  if ((await tome.locator("#research-offers .research-option").count()) > 0) {
    await expect(researchCards).toContainText("Research rate:");
  }
});

test("Spellbook stacks in 1 clean column with zero overflow on phone (390x844)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startRealGame(page);

  await page.locator("#screen").getByRole("button", { name: "Spells", exact: true }).click();
  const tome = page.locator("#spells-screen");
  await expect(tome).toBeVisible();

  const layout = await tome.evaluate((panel) => {
    const pages = Array.from(panel.querySelectorAll<HTMLElement>(".tome-page"));
    const body = panel.querySelector<HTMLElement>(".panel-body")!;
    return {
      firstX: pages[0]?.getBoundingClientRect().x ?? 0,
      secondX: pages[1]?.getBoundingClientRect().x ?? 0,
      overflowX: body.scrollWidth > body.clientWidth + 1,
    };
  });
  expect(layout.overflowX).toBe(false);
  expect(Math.abs(layout.firstX - layout.secondX)).toBeLessThan(4);
});

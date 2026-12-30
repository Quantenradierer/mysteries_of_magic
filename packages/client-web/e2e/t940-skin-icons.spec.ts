import { test, expect } from "./fixtures";

for (const vp of [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "390x844", width: 390, height: 844 },
] as const) {
  test(`skin icons (wizardTraits, races, resources, buildings) load with naturalWidth > 0 at ${vp.name} (T-940)`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/?dev=replays");
    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();

    // Step 2: WizardTrait icons on Custom Wizard
    const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
    await wizard.getByRole("button", { name: "Custom wizard", exact: true }).click();
    const wizardTraitImg = wizard.locator(".wizard-trait-card img.wizard-trait-icon").first();
    await expect(wizardTraitImg).toBeVisible();
    expect(await wizardTraitImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    await wizard.getByRole("button", { name: "Back", exact: true }).click();

    // Pick premade wizard and verify Premade wizardTrait icon if present, then advance to Step 3
    await wizard.getByRole("radio").first().check();
    await wizard.getByRole("button", { name: "Next", exact: true }).click();

    // Step 3: Race emblems load cleanly
    const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
    const raceImg = setup.locator(".race-card img.race-card-emblem").first();
    await expect(raceImg).toBeVisible();
    expect(await raceImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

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

    if (vp.width >= 900) {
      const resImg = page.locator("#totals img.totals-resource-icon").first();
      await expect(resImg).toBeVisible();
      expect(await resImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    }

    // Open capital city and verify resource icons and build-list building icon
    await page.evaluate(async () => {
      const dbg = (window as unknown as { mystMap: { pieces(): { cities: { x: number; y: number; mine: boolean }[] }; pick(x: number, y: number): Promise<void> } }).mystMap;
      const cap = dbg.pieces().cities.find((c) => c.mine)!;
      await dbg.pick(cap.x, cap.y);
    });
    const city = page.locator("#city-modal");
    await expect(city).toBeVisible();
    const chipIcon = city.locator(".town-numbers img").first();
    await expect(chipIcon).toBeVisible();
    expect(await chipIcon.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

    await page.keyboard.press("c");
    const buildImg = city.locator("#city-builds img").first();
    await expect(buildImg).toBeVisible();
    expect(await buildImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(city).toHaveCount(0);

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
}

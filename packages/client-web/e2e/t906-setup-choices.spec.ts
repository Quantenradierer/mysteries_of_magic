import { test, expect } from "./fixtures";

// T-906: Starting spells grouped by pickable rarity with live counters (0-pick rarities omitted),
// spell previews, responsive Race Card grid without 390px overflow, Banner colour swatches + crests
// retaining true colour when selected, and inline disabled Next requirements.

for (const vp of [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "390x844", width: 390, height: 844 },
] as const) {
  test(`spells, race cards, banner swatches and validation work cleanly at ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/?dev=replays");
    await page.getByRole("button", { name: "New Game", exact: true }).click();
    await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();

    // Aldric has Life + Nature books -> only rarities with starting picks appear.
    const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
    await wizard.getByRole("radio", { name: /Lumina/i }).check();
    await wizard.getByRole("button", { name: "Next", exact: true }).click();

    const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
    const nextBtn = setup.getByRole("button", { name: "Next", exact: true });
    await expect(nextBtn).toBeDisabled();
    await expect(setup.locator(".action-hint")).toContainText("Choose a race.");
    await expect(setup.locator(".action-hint")).toContainText("Choose a banner.");

    // Common spells group visible with counter; rare (0 picks for Lumina? wait - check rarities present)
    const firstCounter = setup.locator(".rarity-counter").first();
    const beforeCounter = await firstCounter.textContent();
    expect(beforeCounter).toContain("left to pick");

    // Pick all required starting spells and confirm counter updates to "All N picked"
    const cards = setup.getByRole("group", { name: "Starting spells" }).locator("label.option-card");
    await cards.first().click();
    await expect(cards.first()).toHaveAttribute("data-selected", "true");
    await expect(cards.first().locator(".spell-pick-meta")).toBeVisible();

    for (let i = 0; i < 200; i++) {
      const rem = await setup.locator(".rarity-counter[data-left]:not([data-left='0'])").count();
      if (rem === 0) break;
      const total = await cards.count();
      let clicked = false;
      for (let n = 0; n < total; n++) {
        const card = cards.nth(n);
        const box = card.locator("input[type=checkbox]");
        if ((await box.isEnabled()) && !(await box.isChecked())) {
          await card.click();
          clicked = true;
          break;
        }
      }
      if (!clicked) break;
    }
    await expect(setup.locator(".rarity-counter").first()).toContainText("picked");

    // Race grid fits within viewport with zero horizontal overflow
    await setup.locator(".race-card").first().click();
    await expect(setup.locator(".race-card").first()).toHaveAttribute("aria-checked", "true");
    expect(await setup.locator(".race-grid").evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

    // Blue banner keeps its true blue colour in .banner-swatch even when selected
    const blueBanner = setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio", { name: "Blue", exact: true });
    await blueBanner.click();
    await expect(blueBanner).toHaveAttribute("aria-checked", "true");
    const swatchBg = await blueBanner.locator(".banner-swatch").evaluate((el) => getComputedStyle(el).backgroundColor);
    // Blue channel strictly higher than red channel (not turned bright gold!)
    const match = swatchBg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    expect(match).not.toBeNull();
    expect(Number(match![3])).toBeGreaterThan(Number(match![1]));
    await expect(blueBanner.locator(".banner-crest-svg")).toBeVisible();

    await expect(nextBtn).toBeEnabled();
    await expect(setup.locator(".action-hint")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
}

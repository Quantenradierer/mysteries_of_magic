import { test, expect } from "./fixtures";

// T-905: Premade Wizard Detail Card + disabled Next hint, and Custom Wizard builder overhaul
// (realm-coloured vs empty book pips, [-] count [+] stepper order, illustrated portraits,
// unclipped legend, real wizardTrait copy, collapsed Rarity reach, and sticky footer).

for (const vp of [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "390x844", width: 390, height: 844 },
] as const) {
  test(`wizard select detail card and custom wizard builder work cleanly at ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/?dev=replays");
    await page.getByRole("button", { name: "New Game", exact: true }).click();

    const step1 = page.getByRole("region", { name: "New game", exact: true });
    await step1.getByRole("button", { name: "Next", exact: true }).click();

    const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
    const nextBtn = wizard.getByRole("button", { name: "Next", exact: true });
    await expect(nextBtn).toBeDisabled();
    await expect(wizard.locator(".setup-actions .action-hint")).toContainText("Select a wizard above to continue.");

    // Select Lumina: detail card populates with Spellbooks, WizardTraits, and real wizardTrait copy
    await wizard.getByRole("radio", { name: /Lumina/i }).check();
    const detail = wizard.locator(".wizard-detail-card");
    await expect(detail).toBeVisible();
    await expect(detail).toContainText("Life");
    await expect(detail).toContainText("Charismatic");
    await expect(detail).not.toContainText("Core wizardTrait:");
    await expect(nextBtn).toBeEnabled();

    // Enter Custom wizard
    await wizard.getByRole("button", { name: "Custom wizard", exact: true }).click();

    // Unclipped Custom wizard legend
    const legendBox = await wizard.locator(".custom-wizard > legend").boundingBox();
    expect(legendBox).not.toBeNull();
    expect(legendBox!.height).toBeGreaterThanOrEqual(16);
    expect(legendBox!.y).toBeGreaterThanOrEqual(0);

    // Real wizardTrait descriptions (no placeholder text)
    await expect(wizard.locator(".wizard-trait-plaque")).not.toContainText("Core wizardTrait:");

    // [-] [count] [+] stepper order
    const firstStepper = wizard.locator(".shelf-stepper").first();
    const stepperOrder = await firstStepper.evaluate((el) => {
      const minus = el.children[0]?.getBoundingClientRect();
      const count = el.children[1]?.getBoundingClientRect();
      const plus = el.children[2]?.getBoundingClientRect();
      return Boolean(minus && count && plus && minus.left < count.left && count.left < plus.left);
    });
    expect(stepperOrder).toBe(true);

    // Distinct filled vs unfilled book pips after adding 1 book
    const firstRow = wizard.locator(".shelf-row").first();
    await firstRow.locator(".shelf-stepper button").last().click();
    const pipCompare = await firstRow.evaluate((row) => {
      const filled = row.querySelector<HTMLElement>('.pip[data-filled="true"]');
      const empty = row.querySelector<HTMLElement>('.pip[data-filled="false"]');
      if (!filled || !empty) return null;
      const f = getComputedStyle(filled);
      const e = getComputedStyle(empty);
      return {
        differentBg: f.backgroundImage !== e.backgroundImage || f.backgroundColor !== e.backgroundColor,
        differentBorder: f.borderStyle !== e.borderStyle,
        differentPicture: filled.innerHTML !== empty.innerHTML,
      };
    });
    expect(pipCompare).not.toBeNull();
    expect(pipCompare!.differentBg || pipCompare!.differentBorder || pipCompare!.differentPicture).toBe(true);

    // Rarity reach reference table starts collapsed and expands on click
    const disclosure = wizard.locator(".rarity-reach-disclosure");
    await expect(disclosure).not.toHaveAttribute("open", "");
    await disclosure.locator("summary").click();
    await expect(disclosure).toHaveAttribute("open", "");

    // Sticky footer remains within viewport
    const footer = wizard.locator(".setup-actions-sticky");
    await expect(footer).toBeVisible();
    const footerBox = await footer.boundingBox();
    expect(footerBox).not.toBeNull();
    expect(footerBox!.y + footerBox!.height).toBeLessThanOrEqual(vp.height + 1);
    await expect(footer.locator(".sticky-picks")).toContainText("Picks left: 10");

    // Zero horizontal overflow
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
}

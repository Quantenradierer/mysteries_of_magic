import { test, expect } from "./fixtures";

// T-930: New Game setup spell rarity filter (no veryRare spells), custom map minimum bounds (60x40)
// and input spacing, wizard hint / disabled custom-wizard tooltip, and banner + wizardTrait persistence.

test("T-930: custom map bounds, wizard hints, spell rarity, wizardTraits and banner persistence", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();

  const step1 = page.getByRole("region", { name: "New game", exact: true });
  const next1 = step1.getByRole("button", { name: "Next", exact: true });

  // Custom map size: inputs have horizontal spacing and reject < 60x40.
  await step1.locator("details.advanced > summary").click();
  await step1.getByRole("radio", { name: "Custom" }).check();
  const widthInput = step1.getByRole("spinbutton", { name: "Width" });
  const heightInput = step1.getByRole("spinbutton", { name: "Height" });
  const wBox = await widthInput.boundingBox();
  const hBox = await heightInput.boundingBox();
  expect(wBox && hBox && hBox.x - (wBox.x + wBox.width) >= 12).toBe(true);

  await widthInput.fill("36");
  await heightInput.fill("24");
  await expect(step1.getByRole("alert")).toContainText("Minimum map size is 60 × 40.");
  await expect(next1).toBeDisabled();

  await widthInput.fill("60");
  await heightInput.fill("40");
  await expect(next1).toBeEnabled();

  // On Intro difficulty, Custom wizard is disabled with inline note & tooltip, and select hint isn't duplicated.
  await step1.getByRole("radio", { name: "Intro" }).check();
  await next1.click();

  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  const customBtn = wizard.getByRole("button", { name: "Custom wizard", exact: true });
  await expect(customBtn).toBeDisabled();
  await expect(customBtn).toHaveAttribute("title", "Custom wizards need a difficulty above the lowest.");
  await expect(wizard.locator("#custom-unavailable-note")).toContainText("Custom wizards need a difficulty above the lowest.");
  await expect(wizard.getByText("Select a wizard above to continue.")).toHaveCount(1);

  // Switch back to Normal difficulty and configure a Custom wizard with Alchemy + Renowned and Red banner.
  await wizard.getByRole("button", { name: "Back", exact: true }).click();
  await step1.getByRole("radiogroup", { name: "Difficulty" }).getByRole("radio", { name: "Normal" }).check();
  await next1.click();

  await wizard.getByRole("button", { name: "Custom wizard", exact: true }).click();
  await wizard.getByRole("textbox", { name: "Name" }).fill("T930");
  await wizard.getByRole("checkbox", { name: /Alchemy/i }).check();
  await wizard.getByRole("checkbox", { name: /Renowned/i }).check();
  const firstPlus = wizard.locator(".shelf-row").first().locator(".shelf-stepper button").last();
  while ((await wizard.locator(".sticky-picks").textContent())?.includes("Picks left: 0") === false) {
    await firstPlus.click();
  }
  await wizard.getByRole("button", { name: "Next", exact: true }).click();

  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  // Very Rare spells (e.g. Spell of Dominion) must NOT appear as Common / starting spell picks.
  await expect(setup.getByRole("group", { name: "Starting spells" })).not.toContainText("Spell of Dominion");

  const cards = setup.getByRole("group", { name: "Starting spells" }).locator("label.option-card");
  for (let i = 0; i < 100; i++) {
    const rem = await setup.locator(".rarity-counter[data-left]:not([data-left='0'])").count();
    if (rem === 0) break;
    const total = await cards.count();
    for (let n = 0; n < total; n++) {
      const box = cards.nth(n).locator("input[type=checkbox]");
      if ((await box.isEnabled()) && !(await box.isChecked())) {
        await cards.nth(n).click();
        break;
      }
    }
  }
  await setup.locator(".race-card").first().click();
  const redBanner = setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio", { name: "Red", exact: true });
  await redBanner.click();
  await setup.getByRole("button", { name: "Next", exact: true }).click();

  const summary = page.getByRole("region", { name: "Summary", exact: true });
  await summary.getByRole("button", { name: "Start game", exact: true }).click();
  await expect(page.locator("#map canvas")).toBeVisible({ timeout: 15_000 });

  // The Wizards screen shows the chosen wizardTraits (Alchemy, Renowned) and the Red banner's crest (data-banner="3").
  await page.keyboard.press("F9");
  const own = page.locator("#wizards-screen .wizard-row").first();
  await expect(own).toContainText("Alchemy");
  await expect(own).toContainText("Renowned");
  await expect(own.locator("[data-banner]").first()).toHaveAttribute("data-banner", "3");
});

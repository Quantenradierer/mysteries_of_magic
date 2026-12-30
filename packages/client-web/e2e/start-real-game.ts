import { expect, type Page } from "./fixtures";

/** Starts a real single-player Core game from New Game and waits for the map (shared by the specs that need one). */
export async function startRealGame(page: Page, from = "/?dev=replays") {
  await page.goto(from);
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();
  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  const ok = setup.getByRole("button", { name: "Next", exact: true });
  // T-876: spell checkboxes are hidden inside option cards (display: none), so click the card label
  // instead of calling .check() on the hidden input.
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
  // T-876: race and banner are segmented controls (radiogroups of radio buttons), so they are
  // clicked, not checked: `.check()` only selects real input elements.
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  await setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await ok.click();
  // T-877: the summary step comes before the start.
  await page.getByRole("region", { name: "Summary", exact: true }).getByRole("button", { name: "Start game", exact: true }).click();
  await expect(page.locator("#menu-notice")).toHaveText("");
  // The core start and the first map draw take longer than 5s under a loaded run. window.mystMap exists from page load
  // (the demo map), so it is no start signal; the router showing the playing screen is.
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await expect(page.locator("#map canvas")).toBeVisible();
}

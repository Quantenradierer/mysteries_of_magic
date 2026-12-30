import { test, expect } from "./fixtures";

// SET-11, SET-13, SET-14 (T-340): new game, single player, a premade wizard, then the starting
// spells, race and banner screen: what can be chosen, and that OK stays off until the spells are done.
// The second test (T-430) takes the spells until OK enables and reaches the game with them. The start
// request's contents are unit tested (test/new-game-lists.test.ts).
test("a premade wizard leads to the spells, race and banner screen; OK waits for the spells", async ({ page }) => {
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();

  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();

  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  await expect(setup).toBeVisible();
  await expect(setup.getByRole("group", { name: "Starting spells" })).toBeVisible();
  // T-876: race and banner are segmented controls (radiogroups of radio buttons), so they are
  // clicked, not checked: `.check()` only selects real input elements.
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  const banner = setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1);
  await banner.click();
  await expect(banner).toHaveAttribute("aria-checked", "true");
  // The spells are not all picked, so Next is off; Back returns to the wizard.
  await expect(setup.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await setup.getByRole("button", { name: "Back", exact: true }).click();
  await expect(wizard).toBeVisible();
});

// T-430: the full flow. The premade wizard's starting spells are taken until OK enables, a race and a
// banner are picked, and the game starts: no error notice, back at the game menu, and the core started
// with the choices (the `window.mystStartRequest` debug hook of main.ts holds what the start sent).
test("the starting spells, race and banner reach the game", async ({ page }) => {
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();

  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();

  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  const ok = setup.getByRole("button", { name: "Next", exact: true });
  // Take the first spell the screen still allows until the counts are met.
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
  // The last pick folds the spells away and says how many were chosen.
  const chosen = setup.locator("details.setup-spells-details > summary");
  await expect(chosen).toContainText(/[1-9]\d* starting spells chosen/);
  const picked = Number.parseInt((await chosen.textContent()) ?? "", 10);
  // T-876: race and banner are segmented controls (radiogroups of radio buttons), so they are
  // clicked, not checked: `.check()` only selects real input elements.
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  await setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await expect(ok).toBeEnabled();
  await ok.click();
  // T-877: the summary step comes before the start.
  await page.getByRole("region", { name: "Summary", exact: true }).getByRole("button", { name: "Start game", exact: true }).click();

  // The game started: no notice, the playing screen is up, and the core got the choices.
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await expect(page.locator("#menu-notice")).toHaveText("");
  await expect(page.locator("#map canvas")).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { mystStartRequest?: { picks: string[]; books: Record<string, number>; races: string[]; banner: string } }).mystStartRequest);
  expect(sent?.picks).toHaveLength(picked);
  expect(Object.keys(sent?.books ?? {}).length).toBeGreaterThan(0);
  expect(sent?.races?.[0]).toBeTruthy();
  expect(sent?.banner).toBeTruthy();
});

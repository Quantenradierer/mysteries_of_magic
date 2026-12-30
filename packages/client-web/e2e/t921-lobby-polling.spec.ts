import { test, expect } from "./fixtures";

// T-921: Lobby polling runs only while Route.Lobby is active and stops cleanly on Back.
test("T-921: zero lobby polling or console errors outside Lobby; polling runs while Lobby is open", async ({ page }) => {
  const lobbyRequests: string[] = [];
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("request", (req) => {
    if (req.url().includes("/lobby/games")) lobbyRequests.push(req.url());
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto("/");
  await expect(page.locator("#app")).toHaveAttribute("data-route", "main-menu");

  // Visit Settings -> Back -> New Game -> Playing and advance turns with zero Lobby polling.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "settings");
  await page.locator("#settings").getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "main-menu");

  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();
  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  const nextSetup = setup.getByRole("button", { name: "Next", exact: true });
  const cards = setup.getByRole("group", { name: "Starting spells" }).locator("label.option-card");
  for (let i = 0; i < 200 && (await nextSetup.isDisabled()); i++) {
    const total = await cards.count();
    let taken = false;
    for (let n = 0; n < total; n++) {
      const box = cards.nth(n).locator("input[type=checkbox]");
      if ((await box.isEnabled()) && !(await box.isChecked())) {
        await cards.nth(n).click();
        taken = true;
        break;
      }
    }
    if (!taken) break;
  }
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  await setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await nextSetup.click();
  await page.getByRole("region", { name: "Summary", exact: true }).getByRole("button", { name: "Start game", exact: true }).click();
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await page.waitForTimeout(1500);

  expect(lobbyRequests).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);

  // Return to Main Menu and enter Multiplayer Lobby: polling begins immediately.
  await page.locator("#screen .topbar").getByRole("button", { name: "Game", exact: true }).click();
  const menu = page.locator("#game-menu [data-panel]");
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Return to main menu", exact: true }).click();
  await menu.locator('[data-confirm="quit"]').getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "main-menu");

  await page.getByRole("button", { name: "Multiplayer", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "lobby");
  await expect.poll(() => lobbyRequests.length, { timeout: 4000 }).toBeGreaterThanOrEqual(1);

  // Leave Lobby via Back: polling stops cleanly.
  await page.locator("#lobby").getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "main-menu");
  const countAtLeave = lobbyRequests.length;
  await page.waitForTimeout(1600);
  expect(lobbyRequests.length).toBe(countAtLeave);
});

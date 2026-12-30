import { test, expect, type Page } from "./fixtures";

// T-931: Cities list Units (Spearmen/Swordsmen/Settlers/Engineers) & Special (Housing/Trade Goods),
// disable unaffordable Buy with reason, and dismiss shortfall modals cleanly.

interface Piece {
  id: number;
  x: number;
  y: number;
  mine: boolean;
  plane: number;
}
interface Debug {
  pieces(): { units: Piece[]; cities: Piece[] };
  pick(x: number, y: number): Promise<void>;
}

async function startWithRace(page: Page, raceIndex: number): Promise<void> {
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
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").nth(raceIndex).click();
  await setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await ok.click();
  await page.getByRole("region", { name: "Summary", exact: true }).getByRole("button", { name: "Start game", exact: true }).click();
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await expect(page.locator("#map canvas")).toBeVisible();
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });
}

test("T-931: city Units/Special build lists, unaffordable Buy disabled", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startWithRace(page, 0);

  await expect(page.locator("#access-list")).not.toContainText("()");

  await page.evaluate(async () => {
    const dbg = (window as unknown as { mystMap: Debug }).mystMap;
    const cap = dbg.pieces().cities.find((c) => c.mine)!;
    await dbg.pick(cap.x, cap.y);
  });

  const city = page.locator("#city-modal");
  await expect(city).toBeVisible();
  await expect(city.locator("#city-owner")).not.toContainText("()");

  // Units and endless projects.
  await page.keyboard.press("c");
  await expect(city.locator("#city-builds")).toContainText("Spearmen");
  await expect(city.locator("#city-builds")).toContainText("Settlers");
  await expect(city.locator("#city-builds")).toContainText("Housing");
  await expect(city.locator("#city-builds")).toContainText("Trade Goods");

  // A building that costs more gold than there is: Buy says so.
  await city.locator('[data-item="core:building/granary"] .town-add').click();
  const buy = city.locator(".town-buy");
  await expect(buy).toBeDisabled();
  await expect(buy).toHaveAttribute("title", /Need/);
});

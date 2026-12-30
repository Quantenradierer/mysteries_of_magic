import { test, expect, type Page } from "./fixtures";

// The map scrolls without steps: held keys glide, and the minimap follows the pointer between whole tiles.

type Origin = { x: number; y: number };
const origin = (page: Page): Promise<Origin> => page.evaluate(() => ({ ...(window as unknown as { mystMap: { origin(): Origin } }).mystMap.origin() }));
/** Where the view is once it has stood still for half a second. */
const resting = async (page: Page): Promise<Origin> => {
  for (let last = await origin(page); ; ) {
    await page.waitForTimeout(500);
    const now = await origin(page);
    if (now.x === last.x && now.y === last.y) return now;
    last = now;
  }
};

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
  await expect(page.locator("#map canvas")).toBeVisible();
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });
}

test("held WASD keys glide the map and the minimap centres on the exact point", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);
  const start = await resting(page);

  await page.keyboard.down("d");
  const seen = await page.evaluate(async () => {
    const xs: number[] = [];
    for (let i = 0; i < 20; i++) {
      await new Promise(requestAnimationFrame);
      xs.push((window as unknown as { mystMap: { origin(): Origin } }).mystMap.origin().x);
    }
    return xs;
  });
  await page.keyboard.up("d");
  // One key press without a repeat keeps the map going, through places between the tiles.
  expect(new Set(seen).size).toBeGreaterThan(5);
  expect(seen.some((x) => Math.abs(x - Math.round(x)) > 0.05)).toBe(true);
  const after = await resting(page);
  expect(after.x).toBeGreaterThan(start.x + 1);
  expect(after.y).toBeCloseTo(start.y);

  // Turning 45 degrees left via Alt-drag: up the screen is then north-east.
  const mapBox = (await page.locator("#map canvas").boundingBox())!;
  const cx = mapBox.x + mapBox.width * 0.5;
  const cy = mapBox.y + mapBox.height * 0.5;
  await page.keyboard.down("Alt");
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 131, cy, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Alt");
  await page.keyboard.press("w", { delay: 300 });
  const up = await resting(page);
  expect(up.y).toBeLessThan(after.y - 0.3);
  expect(up.x - after.x).toBeCloseTo(after.y - up.y, 1);

  const canvas = page.getByRole("img", { name: "Minimap of explored territory" });
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  const first = await resting(page);
  // Two pixels are less than a tile, and still move the map.
  await page.mouse.move(box.x + box.width * 0.5 + 2, box.y + box.height * 0.5);
  const second = await resting(page);
  await page.mouse.up();
  const { width } = await page.evaluate(() => (window as unknown as { mystMap: { size(): { width: number } } }).mystMap.size());
  expect(second.x - first.x).toBeCloseTo((2 / box.width) * width, 1);
  expect((await resting(page)).x).toBeCloseTo(second.x, 1);
  await page.screenshot({ path: test.info().outputPath("scrolled.png") });
});

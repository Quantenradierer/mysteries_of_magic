import { test, expect, type Page } from "./fixtures";

// The town window in the real game: the town's scroll and the building list, at a desktop and at a phone size.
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

for (const vp of [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "390x844", width: 390, height: 844 },
] as const) {
  test(`the town and its building list fit, and one press orders all missing steps, at ${vp.name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await startRealGame(page);
    await page.evaluate(async () => {
      const dbg = (window as unknown as { mystMap: Debug }).mystMap;
      const cap = dbg.pieces().cities.find((c) => c.mine)!;
      await dbg.pick(cap.x, cap.y);
    });
    const city = page.locator("#city-modal");
    const book = page.locator("#town-book");
    await expect(city).toBeVisible();
    // The town and the units in it are on screen together, and neither covers the other.
    const units = page.locator(vp.width < 900 ? ".phone-stack-sheet" : ".sidebar .stack-box");
    await expect(units).toBeVisible();
    await expect(units.locator("[data-order]").first()).toBeVisible();
    await expect.poll(async () => {
      const [town, stack] = [(await page.locator(".town-scroll").boundingBox())!, (await units.boundingBox())!];
      return town.y + town.height <= stack.y + 1;
    }).toBe(true);
    const inView = (selector: string): Promise<boolean> =>
      page.locator(selector).first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && el.scrollWidth <= el.clientWidth + 1;
      });

    // Something in work: a press on the first + starts it at once, and no row moves.
    await page.keyboard.press("c");
    await expect(book).toBeVisible();
    expect(await inView("#town-book")).toBe(true);
    // The list stands in the middle of the map.
    if (vp.width >= 900) {
      const [box, side] = [(await book.boundingBox())!, (await page.locator(".sidebar").boundingBox())!];
      expect(Math.abs(box.x + box.width / 2 - side.x / 2)).toBeLessThan(3);
    }
    const second = book.locator(".town-item").nth(1);
    const place = (await second.boundingBox())!.y;
    await book.locator(".town-add").first().click();
    await expect(city.locator("[data-work]")).toHaveCount(1);
    expect((await second.boundingBox())!.y).toBe(place);

    // The Farmers' Market needs several steps: unfolded in its place it shows each, the queue shows what comes, and + adds all.
    await book.locator('[data-part="later"]').click();
    const market = book.locator('[data-item="core:building/farmers-market"]');
    await market.locator(".town-row").click();
    await expect(market.locator(".town-detail")).toBeVisible();
    expect(await inView(".town-detail")).toBe(true);
    const missing = await book.locator("#city-queue [data-new]").count();
    expect(missing).toBeGreaterThan(1);
    await expect(market.locator(".town-add")).toHaveText(`+${missing}`);
    await market.locator(".town-add").click();
    await expect(city.locator("[data-queued]")).toHaveCount(missing);
    await expect(market.locator(".town-add")).toHaveText(String(missing));

    // The game's buttons turn light under the pointer; on parchment that would wipe out the text.
    const ink = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).color);
    for (const button of [".town-row:visible", ".town-add:not([data-ordered]):visible", ".town-orders button:visible"]) {
      await page.mouse.move(0, 0);
      const rest = await ink(button);
      await page.locator(button).first().hover();
      expect(await ink(button), button).toBe(rest);
    }

    // Escape closes the list, not the town. Buy is there without scrolling.
    await page.keyboard.press("Escape");
    await expect(book).toHaveCount(0);
    await expect(city).toBeVisible();
    expect(await inView("#city-modal")).toBe(true);
    expect(await inView("#city-work .town-buy")).toBe(true);
    await expect(page.locator("#city-queue")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

    // Pressing a number opens how it adds up.
    await city.getByRole("button", { name: /^Production: .*How it adds up/ }).click();
    const explained = page.getByRole("dialog", { name: "Production", exact: true });
    await expect(explained).toContainText("Total:");
    await explained.getByRole("button", { name: "Close", exact: true }).click();
    await expect(explained).toHaveCount(0);

    if (vp.width >= 1000) await page.locator("#map").click({ position: { x: 200, y: 200 } });
    else await page.keyboard.press("Escape");
    await expect(city).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

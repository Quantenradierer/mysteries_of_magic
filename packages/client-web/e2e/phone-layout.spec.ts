import { test, expect, type Page } from "./fixtures";
import { walkToNextTurn } from "./turn-flow";

// T-874: Phone layout for the Playing screen (portrait 390x844, landscape 844x390, desktop 1280x800).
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

test.describe("phone playing layout (touch)", () => {
  test.use({ hasTouch: true });

  for (const vp of [
    { name: "portrait 390x844", width: 390, height: 844, landscape: false },
    { name: "landscape 844x390", width: 844, height: 390, landscape: true },
  ] as const) {
    test(`map fills >= 60%, no page scroll, orders and the turn button reachable in one tap at ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await startRealGame(page);

      // No duplicate Game button under the map.
      await expect(page.locator("#game-menu button")).toHaveCount(0);

      // Wait one animation frame for ResizeObserver + MapRenderer fitToHost.
      const areaRatio = await page.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const canvas = document.querySelector("#map canvas")!;
        const r = canvas.getBoundingClientRect();
        return (r.width * r.height) / (window.innerWidth * window.innerHeight);
      });
      expect(areaRatio).toBeGreaterThanOrEqual(0.6);

      // Zero page scroll.
      const checkNoScroll = async () =>
        page.evaluate(() => ({
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          scrollH: document.documentElement.scrollHeight,
          innerH: window.innerHeight,
        }));
      expect(await checkNoScroll()).toEqual({ scrollW: vp.width, innerW: vp.width, scrollH: vp.height, innerH: vp.height });

      // Action bar placement: bottom bar on portrait, side rail on landscape.
      const mapBox = (await page.locator("#map canvas").boundingBox())!;
      const barBox = (await page.locator("#screen .phone-action-bar").boundingBox())!;
      if (vp.landscape) expect(barBox.x).toBeGreaterThanOrEqual(mapBox.x + mapBox.width - 2);
      else expect(barBox.y).toBeGreaterThanOrEqual(mapBox.y + mapBox.height - 2);

      // All visible touch targets >= 44px.
      const undersized = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>("#screen button"))
          .filter((b) => b.offsetParent !== null)
          .map((b) => b.getBoundingClientRect())
          .filter((r) => r.width < 43.5 || r.height < 43.5).length,
      );
      expect(undersized).toBe(0);

      // Minimap corner toggle opens and closes without page scroll.
      await page.locator(".phone-minimap-toggle").tap();
      await expect(page.locator(".phone-minimap-popover canvas")).toBeVisible();
      await page.locator(".phone-minimap-toggle").tap();
      await expect(page.locator(".phone-minimap-popover")).toHaveCount(0);

      // Selecting the capital unit opens the bottom stack sheet with Done and Wait reachable in one tap.
      await page.keyboard.press("Tab"); // Next unit
      const sheet = page.locator(".phone-stack-sheet");
      await expect(sheet).toBeVisible();
      const doneBtn = sheet.getByRole("button", { name: "Done", exact: true });
      const waitBtn = sheet.getByRole("button", { name: "Wait", exact: true });
      await expect(doneBtn).toBeEnabled();
      await expect(waitBtn).toBeEnabled();
      const inViewport = await page.evaluate(() => {
        const check = (sel: string) => {
          const r = document.querySelector(sel)!.getBoundingClientRect();
          return r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1;
        };
        return {
          done: check(".phone-stack-sheet .order-buttons button"),
          nextTurn: check(".phone-next-turn"),
        };
      });
      expect(inViewport).toEqual({ done: true, nextTurn: true });

      // Tapping handle expands details, then Done sends the order and updates without scroll.
      await sheet.locator(".phone-sheet-handle").tap();
      await expect(sheet.locator(".phone-sheet-details .stack-slots")).toBeVisible();
      await doneBtn.tap();
      expect(await checkNoScroll()).toEqual({ scrollW: vp.width, innerW: vp.width, scrollH: vp.height, innerH: vp.height });

      // Overflow menu reaches Game & Wizards; close Wizards before Next turn.
      await page.locator(".phone-overflow-btn").tap();
      await page.locator(".phone-overflow-menu").getByRole("menuitem", { name: "Wizards", exact: true }).tap();
      await expect(page.locator("#wizards-screen")).toBeVisible();
      await page.locator("#wizards-screen .panel-close").tap();
      await expect(page.locator("#wizards-screen")).toBeHidden();

      // The turn button in the bar walks through what is open and advances the turn cleanly.
      await (await walkToNextTurn(page)).tap();
      await expect(page.locator("#turn-status")).toContainText("Turn 2", { timeout: 20_000 });
    });
  }
});

test("desktop layout (1280x800) keeps topbar and sidebar with no duplicate Game button", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);
  await expect(page.locator("#screen .topbar")).toBeVisible();
  await expect(page.locator("#screen .sidebar")).toBeVisible();
  await expect(page.locator("#screen .phone-action-bar")).toHaveCount(0);
  await expect(page.locator("#game-menu button")).toHaveCount(0);
});

import { test, expect, type Page } from "./fixtures";

// T-932: Overland units start Turn 1 with full moves, Selected unit cards show actual moves left
// instead of 0, 1-MP units can move 1 tile onto passable terrain at full MP without uncaught errors,
// and 2+ unit stack cards have zero overlap with the action buttons at 1280x800.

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

test("T-932: Turn 1 cards show actual moves left, stack cards do not overlap action buttons at 1280x800, and moves do not throw", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);

  // Pick the starting stack on the capital (contains 2+ units on Turn 1).
  await page.keyboard.press("Tab");
  const unitPos = await page.evaluate(async () => {
    const dbg = (window as unknown as { mystMap: Debug }).mystMap;
    const u = dbg.pieces().units.find((p) => p.mine)!;
    return { x: u.x, y: u.y };
  });

  // Unit cards must show one move left (1/1, not 0/1) on Turn 1.
  const slots = page.locator(".stack-slots");
  await expect(slots.locator(".unit-card").first()).toContainText("1/1");

  // 2+ unit cards must not overlap with .order-buttons at 1280x800.
  const overlap = await page.evaluate(() => {
    const slotsEl = document.querySelector(".stack-slots");
    const ordersEl = document.querySelector(".order-buttons");
    if (!slotsEl || !ordersEl) return "missing";
    const sRect = slotsEl.getBoundingClientRect();
    const oRect = ordersEl.getBoundingClientRect();
    const cards = Array.from(slotsEl.querySelectorAll(".unit-card")).map((c) => c.getBoundingClientRect());
    const cardOverlapsOrders = cards.some((r) => !(r.bottom <= oRect.top + 1 || r.top >= oRect.bottom - 1));
    return oRect.bottom > sRect.top + 1 || cardOverlapsOrders;
  });
  expect(overlap).toBe(false);

  // Try clicking neighboring tiles around the stack: must never trigger an uncaught pageerror.
  await page.evaluate(
    async ({ x, y }) => {
      const dbg = (window as unknown as { mystMap: Debug }).mystMap;
      await dbg.pick(x + 1, y);
      await dbg.pick(x + 1, y);
    },
    unitPos,
  );
  expect(errors).toEqual([]);
});

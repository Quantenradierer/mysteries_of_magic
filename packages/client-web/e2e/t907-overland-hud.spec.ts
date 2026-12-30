import { test, expect, type Page } from "./fixtures";

// T-907: Single-player HUD hides Current mover, phone strip keeps Turn/Gold/Mana/Food/More inside 390px,
// map-hint instruction bar is removed, no plane is named while the other is unseen (UX-32), News stays compact,
// minimap syncs with capital on Turn 1, zoom reset has accessible label, Keys button is removed,
// Done [D] + Next turn stay above 800px when a stack is selected, and unit cards show sprites + info button.

interface Piece {
  id: number;
  x: number;
  y: number;
  mine: boolean;
  plane: number;
}
interface Debug {
  ready: boolean;
  origin(): { x: number; y: number };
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

test("desktop overland HUD hides mover, syncs capital, keeps Done + Next turn above 800px, and exposes Unit Info (1280x800)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);

  const screen = page.locator("#screen");
  // Single-player hides Current mover and removes permanent instruction line & standalone Keys button
  await expect(screen.locator("#mover-status")).toHaveCount(0);
  await expect(page.locator("#map-hint")).toBeHidden();
  await expect(screen.getByRole("button", { name: "Keys", exact: true })).toHaveCount(0);

  // One plane only is known: neither a plane label nor a switch (UX-32). News counts nothing yet.
  await expect(screen).not.toContainText("Solarius");
  await expect(page.locator("#plane-switch")).toHaveCount(0);
  const bell = screen.locator("#notification-bell");
  await expect(bell).toBeVisible();
  expect((await bell.textContent()) ?? "").not.toContain("(0)");

  // 3D camera movement buttons are removed
  await expect(page.locator("[data-zoom]")).toHaveCount(0);

  // Turn-1 minimap viewport / origin centers on the capital
  const aligned = await page.evaluate(() => {
    const dbg = (window as unknown as { mystMap: Debug }).mystMap;
    const cap = dbg.pieces().cities.find((c) => c.mine);
    const origin = dbg.origin();
    if (!cap) return false;
    return origin.x <= cap.x && cap.x <= origin.x + 28 && origin.y <= cap.y && cap.y <= origin.y + 20;
  });
  expect(aligned).toBe(true);

  // Picking capital stack opens Turn-1 unit cards with moves left, Go to / Done, and Unit Info
  await page.keyboard.press("Tab"); // Next unit
  await expect(screen.locator(".unit-card").first()).toBeVisible();
  await expect(screen.locator(".unit-card-sprite").first()).toBeVisible();
  await expect(screen.locator('[data-order="Sentry"]')).toBeVisible();

  const doneBox = await screen.getByRole("button", { name: /^Done \[/ }).boundingBox();
  const nextTurnBox = await screen.locator("button[data-turn-step]").boundingBox();
  expect(doneBox).not.toBeNull();
  expect(nextTurnBox).not.toBeNull();
  expect(doneBox!.y + doneBox!.height).toBeLessThanOrEqual(800);
  expect(nextTurnBox!.y + nextTurnBox!.height).toBeLessThanOrEqual(800);

  // Direct info button opens Unit Info window
  await screen.locator(".unit-card-info").first().click();
  await expect(page.locator("#unit-window")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#unit-window")).toBeHidden();

  // Mark Turn-1 units Done, then Tab explains all units have moved this turn
  for (let i = 0; i < 5; i++) {
    const doneBtn = screen.getByRole("button", { name: /^Done \[/ });
    if ((await doneBtn.count()) > 0 && (await doneBtn.isEnabled())) {
      await doneBtn.click();
    }
    await page.keyboard.press("Tab");
    const toast = await page.locator("#toasts").textContent();
    if (toast?.includes("All units have moved this turn.")) break;
  }
  await expect(page.locator("#toasts")).toContainText("All units have moved this turn.");
  // Nothing idles any more, and "Order accepted." never shows (UX-01, B-12).
  await expect(screen.locator('.waiting-row[data-waiting="units"]')).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Order accepted");
});

test("phone overland top strip shows Turn, Gold, Mana, Food, More with zero clipping and Minimap toggle (390x844)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startRealGame(page);

  const screen = page.locator("#screen");
  await expect(screen.locator("#mover-status")).toHaveCount(0);
  await expect(screen.locator(".phone-minimap-toggle")).toHaveText("Minimap");

  for (const sel of ["#turn-status", "#totals-gold", "#totals-mana", "#totals-food", ".phone-overflow-btn"]) {
    const loc = screen.locator(sel);
    await expect(loc).toBeVisible();
    const box = await loc.boundingBox();
    expect(box, `${sel} bounding box`).not.toBeNull();
    expect(box!.x, `${sel} left edge`).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, `${sel} right edge clipped past 390`).toBeLessThanOrEqual(390.5);
  }
});

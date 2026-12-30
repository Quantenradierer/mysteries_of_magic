import { test, expect, type Page } from "./fixtures";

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
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });
}

test("desktop 1280x800 displays 2-unit stack below the orders (T-923)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);

  await page.keyboard.press("Tab");
  const cards = page.locator(".stack-slots .unit-card");
  await expect(cards).toHaveCount(2);

  const metrics = await page.evaluate(() => {
    const slots = document.querySelector(".stack-slots")!.getBoundingClientRect();
    const orders = document.querySelector(".order-buttons")!.getBoundingClientRect();
    const cardBoxes = Array.from(document.querySelectorAll(".stack-slots .unit-card")).map((c) => c.getBoundingClientRect());
    return { slots, orders, cardBoxes };
  });
  expect(metrics.cardBoxes[1]!.bottom).toBeLessThanOrEqual(metrics.slots.bottom + 1);
  // The orders stand above the list (UX-06).
  expect(metrics.orders.bottom).toBeLessThanOrEqual(metrics.slots.top + 1);
});

test("phone 390x844 labels Cities cells and keeps Surveyor unobstructed (T-923)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startRealGame(page);

  // Cities Overview labelled cells
  await page.locator("#screen").getByRole("button", { name: "Cities", exact: true }).click();
  await expect(page.locator("#cities-screen")).toBeVisible();
  const labels = await page.locator("#cities-screen tbody tr").first().locator("td[data-label]").evaluateAll((tds) =>
    tds.map((td) => ({
      col: td.getAttribute("data-col"),
      label: td.getAttribute("data-label"),
      beforeContent: getComputedStyle(td, "::before").content,
    })),
  );
  for (const col of ["population", "food", "production", "gold", "build"]) {
    const hit = labels.find((l) => l.col === col);
    expect(hit?.label).toBeTruthy();
    expect(hit?.beforeContent).not.toBe("none");
  }
  await page.locator("#cities .panel-close").click();

  // Surveyor leaves phone top strip and More button unobstructed
  await page.keyboard.press("F1");
  await expect(page.locator("#surveyor-overlay")).toBeVisible();
  const survMetrics = await page.evaluate(() => {
    const more = document.querySelector(".phone-overflow-btn")!.getBoundingClientRect();
    const minimapBar = document.querySelector(".phone-minimap-corner")!.getBoundingClientRect();
    const surv = document.getElementById("surveyor-overlay")!.getBoundingClientRect();
    return { more, minimapBar, surv };
  });
  expect(survMetrics.surv.top).toBeGreaterThanOrEqual(survMetrics.more.bottom);
  expect(survMetrics.surv.top).toBeGreaterThanOrEqual(survMetrics.minimapBar.bottom);
});

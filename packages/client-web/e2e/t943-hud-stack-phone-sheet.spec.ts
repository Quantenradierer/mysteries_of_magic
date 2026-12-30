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

for (const vp of [
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
]) {
  test(`desktop ${vp.width}x${vp.height} keeps the orders above the units in sight, also with nine units, and totals inline (T-943)`, async ({ page }) => {
    await page.setViewportSize(vp);
    await startRealGame(page);

    // The four totals are one calm line each: figure and change side by side.
    const totals = await page.locator("#totals li").evaluateAll((lis) => lis.map((li) => li.getBoundingClientRect().height));
    expect(totals).toHaveLength(4);
    for (const height of totals) expect(height).toBeLessThanOrEqual(56);

    // Select 2-unit stack and verify zero overlap between .stack-slots and .order-buttons
    await page.keyboard.press("Tab");
    await expect(page.locator(".stack-slots .unit-card")).toHaveCount(2);
    const boxes = await page.evaluate(() => {
      const slots = document.querySelector(".stack-slots")!.getBoundingClientRect();
      const orders = document.querySelector(".order-buttons")!.getBoundingClientRect();
      return { slots, orders };
    });
    expect(boxes.orders.bottom).toBeLessThanOrEqual(boxes.slots.top + 1);

    // UX-06: nine units scroll in their list; every order, the waiting list and Next turn stay in the window.
    const nine = await page.evaluate(() => {
      const list = document.querySelector(".stack-slots")!;
      while (list.children.length < 9) list.append(list.firstElementChild!.cloneNode(true));
      const shown = (el: Element): boolean => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return r.right <= innerWidth && r.bottom <= innerHeight && (el === hit || el.contains(hit));
      };
      const buttons = Array.from(document.querySelectorAll(".sidebar .order-buttons button, .sidebar .next-turn button"));
      const clipped = Array.from(document.querySelectorAll<HTMLElement>(".sidebar button")).filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent);
      return { count: buttons.length, hidden: buttons.filter((b) => !shown(b)).map((b) => b.textContent), clipped };
    });
    expect(nine.count).toBeGreaterThanOrEqual(5);
    expect(nine.hidden).toEqual([]);
    expect(nine.clipped).toEqual([]);
  });
}

test("phone 390x844 closes More menu on Escape and outside tap, and deduplicates expanded sheet orders (T-943)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startRealGame(page);

  const moreBtn = page.locator(".phone-overflow-btn");
  await moreBtn.click();
  await expect(page.locator(".phone-overflow-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".phone-overflow-menu")).toHaveCount(0);

  await moreBtn.click();
  await expect(page.locator(".phone-overflow-menu")).toBeVisible();
  await page.locator("#map canvas").click({ position: { x: 40, y: 200 } });
  await expect(page.locator(".phone-overflow-menu")).toHaveCount(0);

  // Next unit brings up the phone stack sheet (a tap on the capital opens the town); expand it
  await page.keyboard.press("Tab");
  const sheet = page.locator(".phone-stack-sheet");
  await expect(sheet).toBeVisible();
  await sheet.locator(".phone-sheet-handle").click();
  await expect(sheet.locator(".phone-sheet-details")).toBeVisible();
  const labels = await sheet.locator(".order-buttons button").allInnerTexts();
  expect(labels.length).toBeGreaterThanOrEqual(4);
  expect(new Set(labels).size).toBe(labels.length);
  for (const label of labels) {
    expect(label).not.toMatch(/\[.\]|\(Tab\)/);
  }
});

test("tactical battle hides battle-timer when untimed in demo battle (T-943)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?dev=replays");
  await page.waitForFunction(
    () =>
      (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true &&
      (window as unknown as { mystBattle?: { ready: boolean } }).mystBattle?.ready === true,
    null,
    { timeout: 60_000 },
  );
  await page.evaluate(async () => {
    const m = (window as unknown as { mystMap: { pick(x: number, y: number): Promise<void> } }).mystMap;
    await m.pick(3, 0);
    await m.pick(3, 1);
    await m.pick(3, 1);
  });
  await expect(page.locator("#battle-field canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#battle-panel .battle-commands")).toBeVisible();
  await expect(page.locator("#battle-panel .battle-timer")).toHaveCount(0);
});

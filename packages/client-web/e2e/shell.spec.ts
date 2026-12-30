import { test, expect, type Page } from "./fixtures";

// T-827 / T-828: the game shell. The page opens on the main menu (no toolchain spike page), the
// new game flow leads through the wizard and setup screens to the playing overland screen, and the
// layout holds at desktop, laptop and phone widths.

async function startGame(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();
  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  const ok = setup.getByRole("button", { name: "Next", exact: true });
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
  // T-876: race and banner are segmented controls (radiogroups of radio buttons), so they are
  // clicked, not checked: `.check()` only selects real input elements.
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  await setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await ok.click();
  await page.getByRole("region", { name: "Summary", exact: true }).getByRole("button", { name: "Start game", exact: true }).click();
  await expect(page.locator("#map canvas").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#turn-status")).toContainText("Turn 1");
}

for (const size of [
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
]) {
  test(`opens on the main menu and plays at ${size.width}x${size.height}`, async ({ page }, info) => {
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Toolchain spike" })).toHaveCount(0);
    await expect(page.locator("#out")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "New Game", exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("menu.png") });
    await startGame(page);
    // The five screens and Game; News is the seventh button (UX-03, UX-07).
    await expect(page.locator("#screen .topbar button:not(#notification-bell)")).toHaveCount(6);
    await expect(page.locator("#screen .sidebar")).toBeVisible();
    const box = await page.locator("#map canvas").first().boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: info.outputPath("playing.png") });
  });
}

test("the dev route keeps the replay tools", async ({ page }) => {
  await page.goto("/?dev=replays");
  await expect(page.locator("#out")).toHaveCount(1);
});

test("the layout holds at phone width (390px)", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.documentElement.scrollHeight <= window.innerHeight);
  expect(await noScroll()).toBe(true);
  await startGame(page);
  expect(await noScroll()).toBe(true);
  // T-874: map fills >= 60% of the phone viewport with the bottom action bar beneath it.
  const map = await page.locator("#map canvas").first().boundingBox();
  const bar = await page.locator("#screen .phone-action-bar").boundingBox();
  expect(map && bar && bar.y >= map.y + map.height - 1).toBe(true);
  expect(((map?.width ?? 0) * (map?.height ?? 0)) / (390 * 844)).toBeGreaterThanOrEqual(0.6);
  // Touch targets are at least 44px.
  const small = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("#screen button"))
      .filter((b) => b.offsetParent !== null)
      .map((b) => b.getBoundingClientRect())
      .filter((r) => r.height < 43.5 || r.width < 43.5).length,
  );
  expect(small).toBe(0);
  await page.screenshot({ path: info.outputPath("phone.png"), fullPage: true });
});


// T-847: the Playing route is one fixed frame; the top bar never scrolls off the screen.
for (const size of [
  { width: 1280, height: 720 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
]) {
  test(`the playing screen fits the window at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    await startGame(page);
    const fits = () =>
      page.evaluate(() => ({
        fits: document.documentElement.scrollHeight <= window.innerHeight,
        barTop: document.querySelector("#screen .topbar")!.getBoundingClientRect().top,
      }));
    expect(await fits()).toMatchObject({ fits: true });
    expect((await fits()).barTop).toBeGreaterThanOrEqual(0);
    const box = await page.locator("#map canvas").first().boundingBox();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    expect(await fits()).toMatchObject({ fits: true });
    expect((await fits()).barTop).toBeGreaterThanOrEqual(0);
  });
}

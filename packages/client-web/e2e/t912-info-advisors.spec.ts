// UX-03: the places the nine parts of the Info window moved to, at desktop and phone size (was T-912).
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

async function open(page: Page, name: string, phone: boolean): Promise<void> {
  if (phone) {
    await page.locator(".phone-overflow-btn").click();
    await page.locator(".phone-overflow-menu").getByRole("menuitem", { name, exact: true }).click();
  } else {
    await page.locator("#screen").getByRole("button", { name, exact: true }).first().click();
  }
}
const noOverflow = (page: Page, selector: string) => page.locator(selector).evaluate((el) => el.scrollWidth <= el.clientWidth + 2);

for (const vp of [
  { width: 1280, height: 800, phone: false },
  { width: 390, height: 844, phone: true },
]) {
  test(`the large map, the Treasury, the Wizards and the Surveyor stand in the window at ${vp.width}x${vp.height} (UX-03)`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await startRealGame(page);
    await expect(page.locator("#screen").getByRole("button", { name: "Info", exact: true })).toHaveCount(0);

    // F2: the large map.
    await page.keyboard.press("F2");
    const canvas = page.locator("#atlas-screen .cartographer-canvas");
    await expect(canvas).toBeVisible();
    expect(await canvas.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(200);
    await page.keyboard.press("Escape");
    await expect(canvas).toBeHidden();

    // The totals open the Treasury, with the tax cards and alchemy (UX-20).
    await page.locator("#totals-gold button").click();
    await expect(page.locator("#tax-steps .tax-step-card").first()).toBeVisible();
    await expect(page.locator("#alchemy-convert")).toBeVisible();
    expect(await noOverflow(page, "#treasury-screen .panel-body")).toBe(true);
    await page.keyboard.press("Escape");

    // Wizards: strengths, what is known, and the graph.
    await open(page, "Wizards", vp.phone);
    await expect(page.locator("#wizards-screen .wizard-row").first()).toBeVisible();
    await expect(page.locator("#wizards-screen .wizards-graph")).toBeAttached();
    expect(await noOverflow(page, "#wizards-screen .panel-body")).toBe(true);
    if (!vp.phone) {
      const [top, bar] = [await page.locator("#wizards-screen").boundingBox(), await page.locator("nav.topbar").boundingBox()];
      expect(top!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
    }
    await page.keyboard.press("Escape");

    // The Surveyor leaves the map free for the pointer, and Escape leaves it (B-08).
    await page.keyboard.press("F1");
    await expect(page.locator("#surveyor-overlay")).toBeVisible();
    const box = (await page.locator("#map canvas").boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 3];
    expect(await page.evaluate(([px, py]) => document.elementFromPoint(px!, py!) === document.querySelector("#map canvas"), [x, y])).toBe(true);
    await page.mouse.move(x, y);
    await expect(page.locator("#surveyor-tile")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#surveyor-overlay")).toHaveCount(0);
  });
}

// Layout faults the visual sweep of 2026-12-25 found: each is held here, so it cannot come back unseen.
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures";
import { walkToNextTurn } from "./turn-flow";
import { startRealGame } from "./start-real-game";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mysteries.coach-marks.seen", JSON.stringify(["select-unit", "production", "research", "end-turn"])));
});

/** Whether a press on the middle of the control reaches it: nothing lies over it and it is inside the page. */
const pressable = (control: Locator): Promise<boolean> =>
  control.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return top !== null && el.contains(top);
  });

const openCapital = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    type Debug = { pieces(): { cities: { mine: boolean; x: number; y: number }[] }; pick(x: number, y: number): Promise<void> };
    const map = (window as unknown as { mystMap: Debug }).mystMap;
    const city = map.pieces().cities.find((c) => c.mine)!;
    await map.pick(city.x, city.y);
  });

test("a phone held sideways: every button of the side bar can be pressed", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await startRealGame(page);
  const buttons = page.locator(".phone-action-bar button");
  await expect(buttons).toHaveCount(5);
  for (const button of await buttons.all()) expect(await pressable(button), (await button.textContent()) ?? "").toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight)).toBeLessThanOrEqual(0);
});

test("a phone held sideways: a window leaves most of the height to what it shows", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await startRealGame(page);
  await openCapital(page);
  const body = page.locator("#city-modal .town-scroll");
  await expect(body).toBeVisible();
  expect((await body.boundingBox())!.height).toBeGreaterThan(230);
});

for (const width of [1280, 844]) {
  test(`the cities table fits its window at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 800 });
    await startRealGame(page);
    await page.getByRole("button", { name: "Cities", exact: true }).first().click();
    const body = page.locator("#cities .panel-body");
    await expect(body.locator("tbody tr").first()).toBeVisible();
    expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("Next turn button updates its own text and stays in place without extra text beneath it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);
  const next = await walkToNextTurn(page);
  await expect(next).toHaveText(/Next turn/);
  await expect(page.locator("#turn-progress")).toHaveCount(0);
  const before = (await next.boundingBox())!;
  await next.click();
  await expect(next).toHaveText(/Ending turn…|AI wizards are moving \d+ of \d+/);
  const during = (await next.boundingBox())!;
  expect(Math.abs(during.y - before.y)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(during.height - before.height)).toBeLessThanOrEqual(0.5);
});

test.describe("in German", () => {
  test.use({ locale: "de-DE" });

  test("the longer words stay inside their buttons and the cities table inside its window", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.getByRole("button", { name: "Neues Spiel", exact: true }).click();
    await page.getByRole("button", { name: "Schnellstart", exact: true }).click();
    await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
    const overflow = (button: Locator) => button.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(await overflow(page.locator("#screen .next-turn button"))).toBeLessThanOrEqual(0);
    const next = await walkToNextTurn(page);
    await expect(next).toHaveText(/Nächster Zug/);
    expect(await overflow(next)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Städte", exact: true }).first().click();
    const body = page.locator("#cities .panel-body");
    await expect(body.locator("tbody tr").first()).toBeVisible();
    expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
});

import { test, expect, type Page } from "./fixtures";

// The start screen (docs/ui-visual-guide.md §2): a live 3D scene behind the main menu, with a picture of it as the fallback.
// These browsers draw WebGL on the processor, where the page keeps the picture; `withCard` makes them pass for a graphics
// card, so that the real scene runs (slowly, hence the small window).

interface Hook {
  mystStart: { scene(): { stats(): { frames: number; moving: boolean } } | undefined };
  /** The context of the scene of each visit to the menu. */
  seen: WebGL2RenderingContext[];
}

async function withCard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const UNMASKED_RENDERER = 0x9246;
    const real = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (this: WebGL2RenderingContext, name: number) {
      return name === UNMASKED_RENDERER ? "Test graphics card" : (real.call(this, name) as unknown);
    };
  });
}

/** The ordinary models, as on a phone: these browsers draw on the processor, where three visits with the fine set take too long. */
async function withFinger(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => real(query === "(pointer: coarse)" ? "all" : query);
  });
}

const screen = (page: Page) => page.locator(".screen-menu");
/** Notes the running scene's context (a canvas hands out the same one again); says which of all visits are lost. */
const note = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const hook = window as unknown as Hook;
    (hook.seen ??= []).push(document.querySelector<HTMLCanvasElement>("#start-stage canvas")!.getContext("webgl2")!);
  });
const lost = (page: Page): Promise<boolean[]> => page.evaluate(() => (window as unknown as Hook).seen.map((c) => c.isContextLost()));
const frames = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as Hook).mystStart.scene()?.stats().frames ?? -1);
const SMALL = { width: 420, height: 560 };

test("keeps the picture without a graphics card and never fetches three.js; the menu works", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (r) => scripts.push(r.url()));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "New Game", exact: true })).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(screen(page)).toHaveAttribute("data-scene", "backdrop");
  await expect(page.locator("#start-stage canvas")).toHaveCount(0);
  expect(scripts.filter((u) => /start-scene|three/i.test(u))).toEqual([]);
  expect(await page.locator("#start-stage").evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("backdrop-wide");
  await expect(page.getByRole("heading", { level: 1, name: "Mysteries of Magic", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await expect(page.getByRole("region", { name: "New game", exact: true })).toBeVisible();
});

test("runs the scene on the menu only and gives every context back", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await withCard(page);
  await withFinger(page);
  await page.setViewportSize(SMALL);
  await page.goto("/");
  for (let visit = 0; visit < 3; visit++) {
    await expect(screen(page)).toHaveAttribute("data-scene", "live", { timeout: 60_000 });
    await expect(page.locator("#start-stage canvas")).toHaveCount(1);
    await note(page);
    expect((await lost(page)).at(-1)).toBe(false);
    const before = await frames(page);
    await expect.poll(() => frames(page), { timeout: 30_000 }).toBeGreaterThan(before);
    await page.getByRole("button", { name: "Hall of Fame", exact: true }).click();
    await expect(page.locator("#hall")).toBeVisible();
    await expect(page.locator("#start-stage canvas")).toHaveCount(0);
    expect(await lost(page)).toEqual(Array(visit + 1).fill(true));
    await page.locator("#hall-back").click();
  }
  expect(errors).toEqual([]);
});

test("draws a still scene with reduced motion", async ({ page }) => {
  await withCard(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(SMALL);
  await page.goto("/");
  await expect(screen(page)).toHaveAttribute("data-scene", "live", { timeout: 60_000 });
  // The menu settles once the save list is read; from then on no frame is drawn.
  await page.waitForTimeout(1000);
  const before = await frames(page);
  expect(before).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  expect(await frames(page)).toBe(before);
});

test("goes back to the picture when the context is lost", async ({ page }) => {
  await withCard(page);
  await page.setViewportSize(SMALL);
  await page.goto("/");
  await expect(screen(page)).toHaveAttribute("data-scene", "live", { timeout: 60_000 });
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>("#start-stage canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(screen(page)).toHaveAttribute("data-scene", "failed");
  await expect(page.locator("#start-stage canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "settings");
});

for (const size of [{ width: 390, height: 844 }, { width: 1024, height: 768 }, { width: 1280, height: 720 }, { width: 2560, height: 1440 }]) {
  test(`the menu fits and can be tapped at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(page.getByRole("button", { name: "New Game", exact: true })).toBeVisible();
    const fit = await page.evaluate(() => ({
      over: [document.documentElement.scrollWidth - window.innerWidth, document.documentElement.scrollHeight - window.innerHeight],
      low: Math.min(...Array.from(document.querySelectorAll(".screen-menu button, .screen-menu a")).map((b) => b.getBoundingClientRect().height)),
    }));
    expect(Math.max(...fit.over)).toBeLessThanOrEqual(0);
    expect(fit.low).toBeGreaterThanOrEqual(39.5);
  });
}

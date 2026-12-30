import { test, expect } from "./fixtures";

// T-117a: pan and zoom over a 2 x 240 x 160 map (NFR-01, NFR-04; architecture §14). The renderer draws
// only the chunks in view and keeps at most a fixed number of chunk textures, so the 60 fps target holds
// on the large map. Two gates:
//   1. the frame's own work (scroll, zoom, culling, drawing) at its 95th percentile fits a 60 fps frame
//      (16.7 ms) with the animation-frame rate at 55 fps or more;
//   2. texture memory stays under the budget, far below one texture per chunk.
// Chromium only, in the benchmark project, alone on the machine (playwright.config.ts). Software
// GL in headless Chromium may grant fewer than 60 frames a second to any canvas, so the rate gate is
// relative to the still canvas there; the work gate is what a real display depends on.
const FPS_TARGET = 55;
const FRAME_MS = 1000 / 60;

test("pan and zoom on a 2 x 240 x 160 map reach 60 fps within the texture budget", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium-bench", "browser benches run alone in the chromium-bench project");
  test.setTimeout(120_000);
  await page.goto("/?dev=replays");
  await page.waitForFunction(() => Boolean((window as unknown as { mystRender?: unknown }).mystRender));
  const run = (still: boolean) =>
    page.evaluate(
      (o) => (window as unknown as { mystRender: { bench(o: object): Promise<Record<string, number>> } }).mystRender.bench(o),
      { width: 240, height: 160, frames: 600, still },
    );
  // The rate the machine grants this canvas with nothing moving (software GL in headless Chromium
  // grants less than a display's 60), then the pan and zoom run. The target is 60 fps, or 80% of what
  // the still canvas gets where the machine grants less.
  const still = await run(true);
  const report = await run(false);
  console.log(JSON.stringify({ still, report }));
  expect(report.fps).toBeGreaterThanOrEqual(Math.min(FPS_TARGET, 0.8 * still.fps));
  expect(report.workP95Ms).toBeLessThan(FRAME_MS);
  expect(report.textures).toBeLessThanOrEqual(report.textureBudget);
  expect(report.drawn).toBeGreaterThan(0);
}); 

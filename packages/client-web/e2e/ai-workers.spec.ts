import { test, expect } from "./fixtures";

// T-118a: a local game of 4 AI seats ends its turns with the AIs planning in parallel Workers, the page's
// timer keeps ticking, and the game's hashes equal those of a single Worker. T-118a1: a Core-size
// game (2 x 60 x 40 in the spec; the core game is one plane of 60 x 40, 5 wizards) keeps its AI turn
// under 1 s. Reference machine: see design docs
type Report = { turns: { hash: string; ms: number; workers: number; timedOut: boolean; rounds: number }[]; workers: number; maxGapMs: number };
type Hook = { mystAi: { run(opts: Record<string, unknown>): Promise<Report> } };

/**
 * Opens the page and waits until its own start is over. The page loads its replays and then the 3D demo
 * map, whose first frames compile shaders on the main thread (seconds with software GL). A turn timed
 * during that measures the map, not the AI: the pool's clock runs on the same thread.
 */
async function openSettled(page: import("@playwright/test").Page): Promise<void> {
  await page.goto("/?dev=replays");
  await expect(page.locator("#online-status")).toHaveText("match", { timeout: 30_000 });
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 30_000 });
  // Settled: a 50 ms timer came on time for a whole second.
  await page.evaluate(async () => {
    const giveUp = performance.now() + 30_000;
    for (let onTime = 0; onTime < 20; ) {
      const from = performance.now();
      if (from > giveUp) throw new Error("the page's main thread did not settle in 30 s");
      await new Promise((r) => setTimeout(r, 50));
      onTime = performance.now() - from < 100 ? onTime + 1 : 0;
    }
  });
}

async function play(page: import("@playwright/test").Page, opts: Record<string, unknown>): Promise<Report> {
  return page.evaluate((o) => (window as unknown as Hook).mystAi.run(o), opts);
}

test("4 AI seats end a turn in parallel Workers, equal to one Worker, and the page stays responsive", async ({ page }) => {
  await openSettled(page);
  const parallel = await play(page, { seats: 4, width: 60, height: 40, turns: 3, workers: 4 });
  const single = await play(page, { seats: 4, width: 60, height: 40, turns: 3, workers: 1 });
  expect(parallel.workers).toBeGreaterThan(1);
  expect(single.workers).toBe(1);
  expect(parallel.turns.every((t) => !t.timedOut)).toBe(true);
  expect(parallel.turns.map((t) => t.hash)).toEqual(single.turns.map((t) => t.hash));
  // A blocked main thread shows as a gap of seconds; a loaded machine as a few hundred ms.
  expect(parallel.maxGapMs).toBeLessThan(1500);
});

test("a Core-size game ends an AI turn in under a second", async ({ page }) => {
  await openSettled(page);
  const report = await play(page, { seats: 5, width: 60, height: 40, turns: 3, budgetMs: 1000 });
  for (const turn of report.turns) {
    expect(turn.timedOut).toBe(false);
    expect(turn.ms).toBeLessThan(1000);
  }
});

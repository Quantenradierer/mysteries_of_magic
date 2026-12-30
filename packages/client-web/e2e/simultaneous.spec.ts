import { test, expect, skipIntro, type Browser, type Page } from "./fixtures";

// Two browsers play one simultaneous online game on a local `mysteries-server` (T-049a, LP-10). The
// server runs the turn timer; each page shows the turn, the countdown and each seat's ready
// indicator from the server's Turn messages, and its Ready button sends `Ready`. The timer is short
// so the test can wait for it; the pages load before the game starts so setup fits inside it.
// The setup below is the one online.spec.ts uses.
const SERVER = `http://127.0.0.1:${process.env.MYSTERIES_E2E_SERVER_PORT}`;

const SETUP = {
  seed: 7,
  width: 60,
  height: 40,
  debug: false,
  new_game: {
    seats: 2,
    ocean: 3,
    terrains: [0, 1, 2],
    min_distance: 10,
    map_params: { width: 60, height: 40 },
    capital: {
      population: 4,
      farmers: 3,
      fortress: true,
      buildings: ["test:building/barracks"],
      units: ["test:unit/spearman"],
    },
  },
  online: false,
};

// The turn timer, in seconds. Both joins (mounting renderers/HUD) and setup run inside Turn 1's
// timer under parallel Playwright load, so give them adequate headroom.
const TIMER_SECS = 25;
const CAPITALS = [1, 3];

type JoinState = {
  seat: number;
  batches: number;
  seen: { t: string; [field: string]: unknown }[];
  turn: { turn: number; awaiting: number[] } | null;
} | null;

const state = (page: Page): Promise<JoinState> => page.evaluate(() => window.mystJoin!.state());
const command = (page: Page, cmd: Record<string, unknown>) =>
  page.evaluate((c) => window.mystJoin!.command(c as never), cmd);
const seatRows = (page: Page) => page.locator("#join-turn li");

/** Waits until every page has been sent `n` accepted inputs (batches). */
async function batchesReach(pages: Page[], n: number) {
  for (const page of pages) await expect.poll(async () => (await state(page))?.batches).toBeGreaterThanOrEqual(n);
}

async function openPage(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await skipIntro(page);
  await page.goto(`/?dev=replays&server=${encodeURIComponent(SERVER)}`);
  await page.waitForFunction(() => window.mystJoin?.ready === true, null, { timeout: 30_000 });
  // The page's own startup (replays, demo map) is done before the game's timer starts: it would compete with the join.
  await expect(page.locator("#map-hint")).not.toHaveText("Building the demo map…", { timeout: 60_000 });
  return page;
}

async function joinSeat(page: Page, game: number, token: string): Promise<Page> {
  if (!(await page.locator("#join-game").isVisible())) await page.click("#join-advanced > summary");
  await page.fill("#join-game", String(game));
  await page.fill("#join-token", token);
  await page.click("#join-connect");
  await expect(page.locator("#join-status")).toHaveText("joined");
  await expect.poll(() => state(page)).not.toBeNull();
  return page;
}

test("a simultaneous turn shows the ready indicator and the timer, and ends when the timer runs out", async ({ browser, request }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "two-browser test runs in Chromium (T-049a)");

  // Pages load first (WASM takes seconds), so the game's timer starts only when they can join.
  const [a, b] = await Promise.all([openPage(browser), openPage(browser)]);

  const created = await request.post(`${SERVER}/games`, {
    data: {
      setup: SETUP,
      seats: [
        { seat: 0, kind: "remote" },
        { seat: 1, kind: "remote" },
      ],
      turn: { simultaneous: { timer_secs: TIMER_SECS } },
    },
  });
  expect(created.status()).toBe(201);
  const { game, tokens } = (await created.json()) as { game: number; tokens: { seat: number; token: string }[] };

  await joinSeat(a, game, tokens[0].token);
  await joinSeat(b, game, tokens[1].token);
  const pages = [a, b];

  // Setup: each seat takes its controller and wizard, then owns its capital (setup passes no turn).
  for (const [i, page] of pages.entries()) {
    await command(page, { t: "SetSeat", seat: i, controller: { k: "RemoteHuman" } });
  }
  await batchesReach(pages, 2);
  for (const page of pages) await command(page, { t: "CreateWizard", seat: (await state(page))!.seat });
  await batchesReach(pages, 4);
  for (const [i, page] of pages.entries()) {
    const wizard = (await state(page))!.seen.find((e) => e.t === "WizardCreated" && e.seat === i)!.wizard;
    await command(page, { t: "SetCityOwner", city: CAPITALS[i], wizard });
  }
  await batchesReach(pages, 6);

  // Turn 1: both seats act and both are awaited; the page shows the timer and no seat ready.
  for (const page of pages) {
    await expect(seatRows(page)).toHaveCount(2);
    await expect(page.locator("#join-turn li[data-ready='false']")).toHaveCount(2);
  }
  await expect(a.locator("#join-ready")).toBeEnabled();

  // Seat a presses Ready: seat b sees a ready, and a's own button is spent.
  await a.click("#join-ready");
  await expect(b.locator("#join-turn li[data-ready='true']")).toHaveCount(1);
  await expect(a.locator("#join-turn li[data-ready='true']")).toHaveCount(1);
  // The server's Turn status must have arrived (a no longer awaiting) before the button is spent.
  await expect
    .poll(async () => ((await state(a))!.turn?.awaiting ?? []).includes((await state(a))!.seat), { timeout: 5_000 })
    .toBe(false);
  const turn1 = (await state(a))!.turn!.turn;
  await expect(a.locator("#join-ready")).toBeDisabled();
  await expect(b.locator("#join-ready")).toBeEnabled();
  await expect(b.locator("#join-turn p").first()).toContainText("Time left");

  // The timer runs out: both seats see the next turn, with both awaited again.
  for (const page of pages) {
    await expect
      .poll(async () => (await state(page))!.turn?.turn ?? 0, { timeout: TIMER_SECS * 1000 + 15_000 })
      .toBeGreaterThan(turn1);
    // Small delay to allow the ready state to update after the turn advances
    await page.waitForTimeout(500);
    await expect(page.locator("#join-turn li[data-ready='false']")).toHaveCount(2);
  }
});

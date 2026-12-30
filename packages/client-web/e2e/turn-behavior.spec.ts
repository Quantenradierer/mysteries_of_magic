import { test, expect, skipIntro, type Browser, type Page } from "./fixtures";
import { endTurn } from "./turn-flow";

// T-894, T-895, T-896: Current mover status and sequential vs. concurrent Next Turn UI behavior.
const SERVER = `http://127.0.0.1:${process.env.MYSTERIES_E2E_SERVER_PORT}`;
const CAPITALS = [1, 3];

type TurnModePayload = "sequential" | { simultaneous: { timer_secs: number } };

function baseSetup() {
  return {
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
      unit_profiles: { "test:unit/spearman": { figures: 1, hits: 1, melee: 1, defence: 0 } },
      spawn_unit: "test:unit/spearman",
    },
    online: false,
  };
}

type Event = { t: string; [field: string]: unknown };
type JoinState = { seat: number; batches: number; refused: number; seen: Event[] } | null;
const state = (page: Page): Promise<JoinState> => page.evaluate(() => window.mystJoin!.state());
const command = (page: Page, cmd: Record<string, unknown>) => page.evaluate((c) => window.mystJoin!.command(c as never), cmd);

async function joinSeat(browser: Browser, game: number, token: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await skipIntro(page);
  await page.goto(`/?dev=replays&server=${encodeURIComponent(SERVER)}`);
  await page.waitForFunction(() => window.mystJoin?.ready === true, null, { timeout: 30_000 });
  if (!(await page.locator("#join-game").isVisible())) await page.click("#join-advanced > summary");
  await page.fill("#join-game", String(game));
  await page.fill("#join-token", token);
  await page.click("#join-connect");
  await expect(page.locator("#join-status")).toHaveText("joined");
  await expect.poll(() => state(page)).not.toBeNull();
  return page;
}

async function setupTwoHumans(
  browser: Browser,
  request: Parameters<Parameters<typeof test>[2]>[0]["request"],
  turn?: TurnModePayload,
): Promise<[Page, Page]> {
  const created = await request.post(`${SERVER}/games`, {
    data: { setup: baseSetup(), seats: [{ seat: 0, kind: "remote" }, { seat: 1, kind: "remote" }], ...(turn ? { turn } : {}) },
  });
  expect(created.status()).toBe(201);
  const { game, tokens } = (await created.json()) as { game: number; tokens: { seat: number; token: string }[] };
  const a = await joinSeat(browser, game, tokens[0].token);
  const b = await joinSeat(browser, game, tokens[1].token);
  const pages = [a, b];

  for (const [i, page] of pages.entries()) await command(page, { t: "SetSeat", seat: i, controller: { k: "RemoteHuman" } });
  for (const page of pages) await expect.poll(async () => (await state(page))?.batches).toBe(2);
  for (const page of pages) await command(page, { t: "CreateWizard", seat: (await state(page))!.seat });
  for (const page of pages) await expect.poll(async () => (await state(page))?.batches).toBe(4);
  for (const [i, page] of pages.entries()) {
    const wizard = (await state(page))!.seen.find((e) => e.t === "WizardCreated" && e.seat === i)!.wizard;
    await command(page, { t: "SetCityOwner", city: CAPITALS[i], wizard });
  }
  for (const page of pages) await expect.poll(async () => (await state(page))?.batches).toBe(6);
  return [a, b];
}

test("sequential Next Turn disables UI immediately and advances current mover (T-894, T-895)", async ({ browser, request }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "two-browser test runs in Chromium");
  test.setTimeout(120_000);

  const [a, b] = await setupTwoHumans(browser, request, "sequential");

  await expect(a.locator("#join-hud #mover-status")).toHaveText("Current mover: Seat 1");
  await expect(b.locator("#join-hud #mover-status")).toHaveText("Current mover: Seat 1");

  await expect(a.locator("#join-hud .screen-root")).not.toHaveAttribute("data-ui-disabled", "true");
  await expect(a.locator("#join-hud p.next-turn button")).toBeEnabled();
  await expect(b.locator("#join-hud .screen-root")).toHaveAttribute("data-ui-disabled", "true");
  await expect(b.locator("#join-hud p.next-turn button")).toBeDisabled();
  await expect(b.locator('#join-hud .topbar button:has-text("Spells")')).toBeDisabled();

  await endTurn(a, a.locator("#join-hud"));

  await expect(a.locator("#join-hud .screen-root")).toHaveAttribute("data-ui-disabled", "true");
  await expect(a.locator("#join-hud p.next-turn button")).toBeDisabled();
  await expect(a.locator("#join-hud #mover-status")).toHaveText("Current mover: Seat 2");

  await expect(b.locator("#join-hud .screen-root")).not.toHaveAttribute("data-ui-disabled", "true");
  await expect(b.locator("#join-hud p.next-turn button")).toBeEnabled();
  await expect(b.locator('#join-hud .topbar button:has-text("Spells")')).toBeEnabled();
  await expect(b.locator("#join-hud #mover-status")).toHaveText("Current mover: Seat 2");
});

test("concurrent Next Turn keeps UI active while waiting and advances when all are ready (T-896)", async ({ browser, request }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "two-browser test runs in Chromium");
  test.setTimeout(120_000);

  const [a, b] = await setupTwoHumans(browser, request, { simultaneous: { timer_secs: 60 } });

  await expect(a.locator("#join-hud #turn-status")).toHaveText("Turn 1");
  await expect(b.locator("#join-hud #turn-status")).toHaveText("Turn 1");
  await expect(a.locator("#join-hud #mover-status")).toHaveText("Current mover: All players");
  await expect(b.locator("#join-hud #mover-status")).toHaveText("Current mover: All players");
  await expect(a.locator("#join-hud p.next-turn button")).toBeEnabled();
  await expect(b.locator("#join-hud p.next-turn button")).toBeEnabled();

  await endTurn(a, a.locator("#join-hud"));

  await expect(a.locator("#join-hud p.next-turn button")).toHaveText("Ready (waiting…)");
  await expect(a.locator("#join-hud p.next-turn button")).toBeDisabled();
  await expect(a.locator("#join-hud #mover-status")).toContainText("Waiting for Seat 2");
  // Controls stay active while waiting for other participants.
  await expect(a.locator("#join-hud .screen-root")).not.toHaveAttribute("data-ui-disabled", "true");
  await expect(a.locator('#join-hud .topbar button:has-text("Spells")')).toBeEnabled();

  await endTurn(b, b.locator("#join-hud"));

  await expect(a.locator("#join-hud #turn-status")).toHaveText("Turn 2");
  await expect(b.locator("#join-hud #turn-status")).toHaveText("Turn 2");
  await expect(a.locator("#join-hud #mover-status")).toHaveText("Current mover: All players");
  await expect(b.locator("#join-hud #mover-status")).toHaveText("Current mover: All players");
  await expect(a.locator("#join-hud p.next-turn button")).toHaveText("Next turn");
  await expect(a.locator("#join-hud p.next-turn button")).toBeEnabled();
  await expect(b.locator("#join-hud p.next-turn button")).toBeEnabled();
});

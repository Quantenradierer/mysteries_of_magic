import { test, expect as baseExpect, skipIntro, type Browser, type Page } from "./fixtures";

// T-046g: the battle screen on the online join page, on the seat's own view. Two browsers
// join one game on a local `mysteries-server`; one seat attacks the other's stack. Each page then shows the
// battle screen in place of its map, drawn from its view core. The seat whose side acts gives its
// orders on the screen (a real click on its stack and on Done, then the screen's own act path); the
// acts go to the server, and both screens follow the batches to the results dialog. The setup is the
// one `e2e/online.spec.ts` uses for its battle (T-046f).
const SERVER = `http://127.0.0.1:${process.env.MYSTERIES_E2E_SERVER_PORT}`;
const CAPITALS = [1, 3];

const SETUP = {
  seed: 7,
  width: 60,
  height: 40,
  debug: false,
  new_game: {
    seats: 2,
    // The test counts the frames of both seats, so neither seat may have events hidden from it.
    fog_of_war_off: true,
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

// Two browsers and the server share the machine: a frame can take much longer than the default 5 s.
const expect = baseExpect.configure({ timeout: 30_000 });

type Event = { t: string; [field: string]: unknown };
type Cmd = Record<string, unknown>;
type Act = { k: string; [field: string]: unknown };

type JoinState = { seat: number; batches: number; refused: number; seen: Event[] } | null;
const state = (page: Page): Promise<JoinState> => page.evaluate(() => window.mystJoin!.state());
const command = (page: Page, cmd: Cmd) => page.evaluate((c) => window.mystJoin!.command(c as never), cmd);
const endTurn = (page: Page) => page.evaluate(() => window.mystJoin!.endTurn());
const battleView = (page: Page) => page.evaluate(() => window.mystJoin!.battleView());
/** The battle as the page's screen shows it. */
const screen = (page: Page) => page.evaluate(() => window.mystJoin!.battle!.view());
const screenAct = (page: Page, cmd: Cmd) => page.evaluate((c) => window.mystJoin!.battle!.command(c as never), cmd);
const panel = (page: Page) => page.locator("#join-battle-panel");

async function joinSeat(browser: Browser, game: number, token: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await skipIntro(page);
  await page.goto(`/?dev=replays&server=${encodeURIComponent(SERVER)}`);
  await page.waitForFunction(() => window.mystJoin?.ready === true && window.mystJoin.battle?.ready === true, null, {
    timeout: 30_000,
  });
  if (!(await page.locator("#join-game").isVisible())) await page.click("#join-advanced > summary");
  await page.fill("#join-game", String(game));
  await page.fill("#join-token", token);
  await page.click("#join-connect");
  await expect(page.locator("#join-status")).toHaveText("joined");
  await expect.poll(() => state(page)).not.toBeNull();
  return page;
}

async function batchesReach(pages: Page[], n: number) {
  for (const page of pages) await expect.poll(async () => (await state(page))?.batches).toBe(n);
}

/** Each page's screen shows the battle its view core holds, once the page has taken every frame.
 * A battle that ended has no view any more: its screen keeps the last field, with no stacks on it. */
async function screensFollow(pages: Page[]) {
  for (const page of pages) {
    const held = await battleView(page);
    if (held) await expect.poll(async () => JSON.stringify(await screen(page))).toBe(JSON.stringify(held));
    else await expect.poll(async () => (await screen(page))?.combatants.length).toBe(0);
  }
}

test("the seat in a battle sees the battle screen and plays it through the server", async ({ browser, request }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "two-browser test runs in Chromium (T-046b)");
  test.setTimeout(300_000);

  const created = await request.post(`${SERVER}/games`, {
    data: { setup: SETUP, seats: [{ seat: 0, kind: "remote" }, { seat: 1, kind: "remote" }] },
  });
  expect(created.status()).toBe(201);
  const { game, tokens } = (await created.json()) as { game: number; tokens: { seat: number; token: string }[] };
  const a = await joinSeat(browser, game, tokens[0].token);
  const b = await joinSeat(browser, game, tokens[1].token);
  const pages = [a, b];

  for (const [i, page] of pages.entries()) await command(page, { t: "SetSeat", seat: i, controller: { k: "RemoteHuman" } });
  await batchesReach(pages, 2);
  for (const page of pages) await command(page, { t: "CreateWizard", seat: (await state(page))!.seat });
  await batchesReach(pages, 4);
  for (const [i, page] of pages.entries()) {
    const wizard = (await state(page))!.seen.find((e: Event) => e.t === "WizardCreated" && e.seat === i)!.wizard;
    await command(page, { t: "SetCityOwner", city: CAPITALS[i], wizard });
  }
  await batchesReach(pages, 6);
  const settled = async () => {
    await expect.poll(async () => {
      const counts = await Promise.all(pages.map(async (p) => (await state(p))!.batches));
      return counts[0] === counts[1] ? counts[0] : -1;
    }).toBeGreaterThan(0);
  };
  const spawned = async (page: Page): Promise<number> =>
    (await state(page))!.seen.filter((e: Event) => e.t === "Spawned").at(-1)!.unit as number;

  // No battle yet: the map is up and the screen is empty.
  for (const page of pages) {
    await expect(page.locator("#join-map")).toBeVisible();
    expect(await screen(page)).toBeNull();
  }

  // The attack of online.spec.ts: two spearmen on plain tiles side by side; seat 0's steps onto seat 1's.
  const [sx, sy, tx, ty] = [44, 4, 45, 4];
  await command(a, { t: "Spawn", x: sx, y: sy });
  await settled();
  const attacker = await spawned(a);
  await endTurn(a);
  await settled();
  await command(b, { t: "Spawn", x: tx, y: ty });
  await settled();
  await endTurn(b);
  await settled();
  await command(a, { t: "UnitMove", units: [attacker], path: [{ plane: 0, x: sx, y: sy }, { plane: 0, x: tx, y: ty }] });
  await expect
    .poll(async () => (await state(b))!.seen.some((e: Event) => e.t === "BattleStarted"))
    .toBe(true);
  await settled();

  // Both seats see the battle screen in place of the map, on their own view.
  for (const page of pages) {
    await expect(page.locator("#join-battle-field canvas")).toBeVisible();
    await expect(page.locator("#join-map")).toBeHidden();
    await expect(panel(page).getByRole("heading", { name: "Battle" })).toBeVisible();
  }
  await screensFollow(pages);

  const shown = (await screen(a))!;
  const actor = pages[shown.sides[shown.active].seat];
  const waiter = pages[shown.sides[1 - shown.active].seat];
  const mine = shown.combatants.find((c) => c.side === shown.active)!;
  const theirs = shown.combatants.find((c) => c.side !== shown.active)!;
  const click = async (page: Page, cell: { x: number; y: number }): Promise<void> => {
    // The field may be below the fold, and only a point on the screen can be clicked.
    await page.locator("#join-battle-field canvas").scrollIntoViewIfNeeded();
    const p = await page.evaluate(({ x, y }) => window.mystJoin!.battle!.point(x, y), cell);
    await page.mouse.click(p!.x, p!.y);
  };

  // The seat that waits cannot give orders: clicking its own stack selects nothing.
  await click(waiter, theirs.at);
  expect(await waiter.evaluate(() => window.mystJoin!.battle!.selected())).toBeNull();
  await expect(panel(waiter).getByRole("button", { name: "Done" })).toBeDisabled();
  // An act it sends anyway goes to the server, which refuses it; the screen shows the refusal.
  const refusedBefore = (await state(waiter))!.refused;
  await screenAct(waiter, { t: "BattleAct", battle: shown.battle, act: { k: "Done", unit: theirs.unit } });
  await expect.poll(async () => (await state(waiter))!.refused).toBe(refusedBefore + 1);
  await expect(panel(waiter).locator("#battle-message")).toContainText("Refused");

  // The seat that acts selects its stack with a real click and finishes it with the panel's button.
  const batches = (await state(a))!.batches;
  await click(actor, mine.at);
  expect(await actor.evaluate(() => window.mystJoin!.battle!.selected())).toBe(mine.unit);
  await panel(actor).getByRole("button", { name: "Done" }).click();
  await batchesReach(pages, batches + 1);
  for (const page of pages) {
    expect((await state(page))!.seen.some((e: Event) => e.t === "BattleActed" && e.unit === mine.unit)).toBe(true);
  }
  await screensFollow(pages);

  // The rest of the battle is played through each screen's act path, from the seat's own view, until
  // it ends: strike an adjacent foe once, step toward it while points last, else finish.
  for (let acts = 0; ; acts++) {
    expect(acts).toBeLessThan(500);
    const any = await battleView(a);
    if (!any) break;
    const page = pages[any.sides[any.active].seat];
    const view = (await screen(page))!;
    const me = view.combatants.find((c) => c.side === view.active)!;
    const foe = view.combatants.find((c) => c.side !== view.active)!;
    const [dx, dy] = [foe.at.x - me.at.x, foe.at.y - me.at.y];
    const adjacent = Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
    let act: Act = { k: "Done", unit: me.unit };
    if (adjacent && !me.struck) act = { k: "Melee", unit: me.unit, target: foe.unit };
    else if (!adjacent && me.moves > 0) {
      act = { k: "Move", unit: me.unit, path: [me.at, { x: me.at.x + Math.sign(dx), y: me.at.y + Math.sign(dy) }] };
    }
    const before = (await state(a))!.batches;
    await screenAct(page, { t: "BattleAct", battle: view.battle, act });
    await batchesReach(pages, before + 1);
    await screensFollow(pages);
  }

  // Both screens played the strikes and show the results; Close brings the map back.
  for (const page of pages) {
    expect((await state(page))!.seen.filter((e: Event) => e.t === "BattleEnded")).toHaveLength(1);
    await expect.poll(() => page.evaluate(() => window.mystJoin!.battle!.finished())).toBe(true);
    expect((await page.evaluate(() => window.mystJoin!.battle!.lines())).length).toBeGreaterThan(0);
    const results = panel(page).locator("#battle-results");
    await expect(results).toBeVisible({ timeout: 30_000 });
    await results.getByRole("button").click();
    await expect(page.locator("#join-map")).toBeVisible();
    await expect(page.locator("#join-battle-field canvas")).toBeHidden();
  }
});

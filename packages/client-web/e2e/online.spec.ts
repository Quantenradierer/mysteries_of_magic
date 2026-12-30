import { test, expect, skipIntro, type Browser, type Page } from "./fixtures";

// Two browsers play one online game on a local `mysteries-server` (T-046). The server is started by the
// Playwright config; this test creates the game over HTTP, then each browser joins its seat through
// the join form and sends its commands through `window.mystJoin`. The core runs only on the server
// here: the page checks what the server sends (the batches), and the rules check the moves.
const SERVER = `http://127.0.0.1:${process.env.MYSTERIES_E2E_SERVER_PORT}`;
// A second server that holds the Core content (playwright.config.ts, T-849).
const CORE = `http://127.0.0.1:${process.env.MYSTERIES_E2E_CORE_PORT}`;

// The setup online.rs and ws.rs use: two capitals, each with a spearman, on a 60 by 40 map.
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

type Event = { t: string; [field: string]: unknown };
type JoinState = {
  seat: number;
  units: number[];
  cities: number[];
  batches: number;
  refused: number;
  seen: Event[];
} | null;
type Cmd = Record<string, unknown>;

const CAPITALS = [1, 3];

const state = (page: Page): Promise<JoinState> => page.evaluate(() => window.mystJoin!.state());
const command = (page: Page, cmd: Cmd) => page.evaluate((c) => window.mystJoin!.command(c as never), cmd);
const endTurn = (page: Page) => page.evaluate(() => window.mystJoin!.endTurn());

const openContexts: Awaited<ReturnType<Browser["newContext"]>>[] = [];
test.afterEach(async () => {
  while (openContexts.length > 0) await openContexts.pop()!.close();
});

async function joinSeat(browser: Browser, game: number, token: string, server = SERVER): Promise<Page> {
  const context = await browser.newContext();
  openContexts.push(context);
  const page = await context.newPage();
  await skipIntro(page);
  await page.goto(`/?dev=replays&server=${encodeURIComponent(server)}`);
  await page.waitForFunction(() => window.mystJoin?.ready === true, null, { timeout: 30_000 });
  if (!(await page.locator("#join-game").isVisible())) await page.click("#join-advanced > summary");
  await page.fill("#join-game", String(game));
  await page.fill("#join-token", token);
  await page.click("#join-connect");
  await expect(page.locator("#join-status")).toHaveText("joined");
  await expect.poll(() => state(page)).not.toBeNull();
  return page;
}

/**
 * Waits until both seats have been sent `n` accepted inputs (batches). By default it is a lower
 * bound; with `exact` the count must be `n`, so an extra batch fails the wait.
 */
async function batchesReach(pages: Page[], n: number, exact = false) {
  for (const page of pages) {
    const count = expect.poll(async () => (await state(page))?.batches);
    if (exact) await count.toBe(n);
    else await count.toBeGreaterThanOrEqual(n);
  }
}

/**
 * Waits until the batch count of every seat has stopped changing: three polls in a row read the same
 * counts. Call it after an endTurn, so a late or extra batch is seen before the next step runs.
 */
async function batchesQuiet(pages: Page[]) {
  let previous = "";
  let same = 0;
  await expect
    .poll(async () => {
      const key = (await Promise.all(pages.map(async (p) => (await state(p))?.batches))).join(",");
      same = key === previous ? same + 1 : 0;
      previous = key;
      return same;
    })
    .toBeGreaterThanOrEqual(3);
}

test("two browsers join one game, and both seats play their moves through the server", async ({ browser, request }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "two-browser test runs in Chromium (T-046)");

  const created = await request.post(`${SERVER}/games`, {
    data: { setup: SETUP, seats: [{ seat: 0, kind: "remote" }, { seat: 1, kind: "remote" }] },
  });
  expect(created.status()).toBe(201);
  const { game, tokens } = (await created.json()) as { game: number; tokens: { seat: number; token: string }[] };

  const a = await joinSeat(browser, game, tokens[0].token);
  const b = await joinSeat(browser, game, tokens[1].token);
  const pages = [a, b];

  // T-828b: each seat has the full game screen: the top bar's entries, the turn status in it, and Next Turn.
  // The five screens and Game; News is the seventh button (UX-03, UX-07).
  for (const page of pages) {
    await expect(page.locator("#join-screen .topbar button:not(#notification-bell)")).toHaveCount(6);
    await expect(page.locator("#join-screen .topbar #join-turn")).toHaveCount(1);
  }

  // Setup: each seat takes its controller and its wizard, then owns its capital (no turn passes).
  for (const [i, page] of pages.entries()) {
    await command(page, { t: "SetSeat", seat: i, controller: { k: "RemoteHuman" } });
  }
  await batchesReach(pages, 2);
  for (const page of pages) await command(page, { t: "CreateWizard", seat: (await state(page))!.seat });
  await batchesReach(pages, 4);
  // A seat sees its capital only once it owns it, so the capitals are named by ID: the new game's
  // cities are 1 and 3, seat 0's and seat 1's (the ID order of mysteries-persist's `initial_state`).
  for (const [i, page] of pages.entries()) {
    const wizard = (await state(page))!.seen.find((e) => e.t === "WizardCreated" && e.seat === i)!.wizard;
    await command(page, { t: "SetCityOwner", city: CAPITALS[i], wizard });
  }
  await batchesReach(pages, 6);

  // Each seat spawns a unit on its turn and moves it; seat 0 then ends its turn. The spawned unit's
  // ID comes from the Spawned event the seat is sent, as in online.rs. Every move reaches both seats.
  const spawned = async (page: Page): Promise<number> => {
    const seen = (await state(page))!.seen;
    return seen.filter((e) => e.t === "Spawned").at(-1)!.unit as number;
  };
  await command(a, { t: "Spawn", x: 44, y: 4 });
  await batchesReach(pages, 7);
  const unit0 = await spawned(a);
  await command(a, { t: "Move", unit: unit0, dx: 1, dy: 0 });
  await batchesReach(pages, 8);
  await endTurn(a);
  await batchesQuiet(pages);
  await batchesReach(pages, 9);
  await command(b, { t: "Spawn", x: 10, y: 10 });
  await batchesReach(pages, 10);
  const unit1 = await spawned(b);
  await command(b, { t: "Move", unit: unit1, dx: 1, dy: 0 });
  await batchesReach(pages, 11);
  // Every accepted move is a batch for both seats, and none is refused. The mover's unit leaves its
  // view when it steps out of sight: online games stamp no vision yet (a follow-up in T-046a).
  for (const page of pages) expect((await state(page))!.refused).toBe(0);
  expect((await state(a))!.seen).toContainEqual({ t: "Spawned", unit: unit0, x: 44, y: 4 });
  expect((await state(b))!.seen).toContainEqual({ t: "Spawned", unit: unit1, x: 10, y: 10 });

  // T-046c: each seat's view core (its own Worker, fed the server's frames) answers its map. Seat 0's
  // unit stands at (45, 4) after its move and seat 0 sees it; seat 1 does not see that tile.
  const TILE = (x: number, y: number) => y * 60 + x;
  const mapA = await page_pieces(a);
  const mapB = await page_pieces(b);
  expect(mapA.units).toContainEqual({ id: unit0, x: 45, y: 4, mine: true, plane: 0 });
  expect(mapA.visible).toContain(TILE(45, 4));
  expect(mapB.units.map((u) => u.id)).not.toContain(unit0);
  expect(mapB.visible).not.toContain(TILE(45, 4));
  // A path from seat 0's unit to a tile in its two-tile disc, from the view core: some tile in the
  // disc is open to walking, and the core answers for it (the disc is in seat 0's view).
  const disc = [] as [number, number][];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx || dy) disc.push([45 + dx, 4 + dy]);
  const paths = await Promise.all(disc.map(([x, y]) => pathFrom(a, unit0, x, y)));
  const found = paths.filter((p) => p !== null);
  expect(found.length).toBeGreaterThan(0);
  for (const p of found) {
    expect(p.cost).toBeGreaterThan(0);
    expect(p.path.at(-1)).toMatchObject({ plane: 0 });
  }

  // T-046e: each join page draws its seat's map from the frames and the view core. Seat 0's map
  // shows its unit's tile as visible; seat 1's map does not.
  for (const page of pages) await page.evaluate(() => window.mystJoin!.map.drawn());
  expect((await a.evaluate(() => window.mystJoin!.map.stats()))!.redraws).toBeGreaterThan(0);
  expect(await a.evaluate(() => window.mystJoin!.map.fogAt(45, 4))).toBe("visible");
  expect(await b.evaluate(() => window.mystJoin!.map.fogAt(45, 4))).not.toBe("visible");

  // A click on seat 0's unit selects it; a click on a neighbouring tile it can walk to previews the
  // path with the view core, and the page shows its cost. Real pointer clicks on the canvas.
  const step = disc.find(([x, y], i) => paths[i] !== null && Math.abs(x - 45) <= 1 && Math.abs(y - 4) <= 1)!;
  expect(step).toBeDefined();
  const expected = paths[disc.indexOf(step)]!;
  await clickTile(a, 45, 4);
  await expect.poll(() => a.evaluate(() => window.mystJoin!.map.selected())).toBe(unit0);
  await clickTile(a, step[0], step[1]);
  await expect.poll(() => a.evaluate(() => window.mystJoin!.map.cost())).toBe(expected.cost);
  expect(await a.evaluate(() => window.mystJoin!.map.preview())).toEqual(expected.path.map(({ x, y }) => ({ x, y })));
  await expect(a.locator("#join-path")).toHaveText(
    `Path to (${step[0]}, ${step[1]}): ${expected.path.length - 1} steps, cost ${expected.cost} half points.`,
  );

  // Seat 1 ends its turn, which closes the round (the next turn's start phase reaches both seats).
  // Per T-946 / design, the unit with 2 half points left takes one step onto rough terrain
  // (cost > 2), consuming all remaining points; a target picked with 0 points left is then
  // stored as a Go To order, and the unit walks there at the next turn start.
  await endTurn(b);
  await batchesQuiet(pages);
  for (const page of pages) {
    await expect.poll(async () => (await state(page))!.seen.some((e) => e.t === "PhaseRaised" && e.phase === "turnStart")).toBe(true);
  }
  expect(expected.cost).toBeGreaterThan(2);
  await clickTile(a, step[0], step[1]);
  await expect.poll(async () => (await page_pieces(a)).units).toContainEqual({ id: unit0, x: step[0], y: step[1], mine: true, plane: 0 });
  expect((await state(a))!.refused).toBe(0);

  await clickTile(a, step[0], step[1]);
  await expect.poll(() => a.evaluate(() => window.mystJoin!.map.selected())).toBe(unit0);
  const before = (await state(a))!.batches;
  await clickTile(a, 45, 4);
  await clickTile(a, 45, 4);
  await expect.poll(async () => (await state(a))!.batches).toBeGreaterThan(before);
  expect((await state(a))!.refused).toBe(0);
  expect((await page_pieces(a)).units).toContainEqual({ id: unit0, x: step[0], y: step[1], mine: true, plane: 0 });
  await endTurn(a);
  await endTurn(b);
  await expect.poll(async () => (await page_pieces(a)).units).toContainEqual({ id: unit0, x: 45, y: 4, mine: true, plane: 0 });
  expect((await state(a))!.refused).toBe(0);
});

/** A real pointer click on a map tile of the join page's canvas. */
async function clickTile(page: Page, x: number, y: number) {
  await page.locator("#join-map canvas").scrollIntoViewIfNeeded();
  const point = await page.evaluate(([tx, ty]) => window.mystJoin!.map.point(tx, ty), [x, y] as [number, number]);
  expect(point).not.toBeNull();
  await page.mouse.click(point!.x, point!.y);
}

const page_pieces = (page: Page) => page.evaluate(() => window.mystJoin!.mapPieces());
const pathFrom = (page: Page, unit: number, x: number, y: number) =>
  page.evaluate(([u, tx, ty]) => window.mystJoin!.pathPreview(u, tx, ty), [unit, x, y] as [number, number, number]);

// T-046b, T-046f: one seat's unit attacks the other seat's stack. The battle goes to both seats
// through the server, and each seat's view core answers the battle as the server's state holds it.
// Both seats then play it with `BattleAct` until it ends. The units fight with the spearman's combat
// block, which the setup copies from the test content (`data/test-content/content/units.json`), and
// a spawned unit is a spearman.
const battleView = (page: Page) => page.evaluate(() => window.mystJoin!.battleView());
const BATTLE_SETUP = {
  ...SETUP,
  new_game: {
    ...SETUP.new_game,
    unit_profiles: { "test:unit/spearman": { figures: 1, hits: 1, melee: 1, defence: 0 } },
    spawn_unit: "test:unit/spearman",
  },
};

type Act = { k: string; [field: string]: unknown };

/** The act the side to act sends, read from its own seat's view: strike an adjacent foe once, step
 * toward it while points last, else finish. `null` once the battle is over. */
async function nextAct(pages: Page[]): Promise<{ page: Page; battle: number; act: Act } | null> {
  const any = await battleView(pages[0]);
  if (!any) return null;
  const side = any.active;
  const page = pages[any.sides[side].seat];
  const view = (await battleView(page))!;
  const mine = view.combatants.find((c) => c.side === side)!;
  const foe = view.combatants.find((c) => c.side !== side)!;
  const [dx, dy] = [foe.at.x - mine.at.x, foe.at.y - mine.at.y];
  const adjacent = Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
  let act: Act = { k: "Done", unit: mine.unit };
  if (adjacent && !mine.struck) act = { k: "Melee", unit: mine.unit, target: foe.unit };
  else if (!adjacent && mine.moves > 0) {
    act = { k: "Move", unit: mine.unit, path: [mine.at, { x: mine.at.x + Math.sign(dx), y: mine.at.y + Math.sign(dy) }] };
  }
  return { page, battle: view.battle, act };
}

test("one seat attacks the other's stack, and both seats play the battle to its end", async ({ browser, request }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "two-browser test runs in Chromium (T-046b)");

  const created = await request.post(`${SERVER}/games`, {
    data: { setup: BATTLE_SETUP, seats: [{ seat: 0, kind: "remote" }, { seat: 1, kind: "remote" }] },
  });
  expect(created.status()).toBe(201);
  const { game, tokens } = (await created.json()) as { game: number; tokens: { seat: number; token: string }[] };

  const a = await joinSeat(browser, game, tokens[0].token);
  const b = await joinSeat(browser, game, tokens[1].token);
  const pages = [a, b];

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

  // Runs one input and waits for its batch to reach both pages. The wait ends only when the count
  // passes the one read before the input, so an old count that already matches cannot end it early.
  const settled = async (act: () => Promise<unknown>) => {
    const before = (await state(a))!.batches;
    await act();
    await batchesReach(pages, before + 1);
  };
  const spawned = async (page: Page): Promise<number> => {
    const seen = (await state(page))!.seen;
    return seen.filter((e) => e.t === "Spawned").at(-1)!.unit as number;
  };
  // Seat 0 spawns a spearman and ends its turn; seat 1 spawns one next to it and ends its turn, which
  // closes the round. In the new turn seat 0's spearman steps onto seat 1's: an attack. The battle is
  // fought on the defender's terrain, and a spearman's points enter only plain cells there, so both
  // stand on plain tiles of seed 7's map, (44, 4) and (45, 4): the view's path between them costs the
  // plain step (2 half points).
  const [sx, sy, tx, ty] = [44, 4, 45, 4];
  await settled(() => command(a, { t: "Spawn", x: sx, y: sy }));
  const attacker = await spawned(a);
  expect((await pathFrom(a, attacker, tx, ty))?.cost).toBe(2);
  await settled(() => endTurn(a));
  await batchesQuiet(pages);
  await settled(() => command(b, { t: "Spawn", x: tx, y: ty }));
  const defender = await spawned(b);
  await settled(() => endTurn(b));
  await batchesQuiet(pages);

  await settled(() => command(a, { t: "UnitMove", units: [attacker], path: [{ plane: 0, x: sx, y: sy }, { plane: 0, x: tx, y: ty }] }));
  await expect.poll(async () => (await state(b))!.seen.some((e) => e.t === "BattleStarted")).toBe(true);
  for (const page of pages) {
    expect((await state(page))!.refused).toBe(0);
    expect((await state(page))!.seen.map((e) => e.t)).toContain("BattleStarted");
  }
  // Both seats hold the battle; seat 1 leads the defending side (side 0), seat 0 the attacking one.
  const shown = (await battleView(a))!;
  expect(shown).not.toBeNull();
  expect(shown.sides.map((s) => s.seat)).toEqual([1, 0]);
  expect(shown.sides[0].units).toEqual([defender]);
  expect(shown.sides[1].units).toEqual([attacker]);
  expect(await battleView(b)).toEqual(shown);
  // Both spearmen fight with the record's block, not the empty default (melee 0).
  for (const c of shown.combatants) expect([c.figures, c.hits, c.melee, c.defence]).toEqual([1, 1, 1, 0]);

  // T-046f: each seat plays its side's phases from its own view until the battle is over. Every act
  // is exactly one batch for both seats (exact, so a second batch from one act fails here); none is
  // refused.
  for (let acts = 0; ; acts++) {
    expect(acts).toBeLessThan(500);
    const next = await nextAct(pages);
    if (!next) break;
    const before = (await state(a))!.batches;
    await command(next.page, { t: "BattleAct", battle: next.battle, act: next.act });
    await batchesReach(pages, before + 1, true);
  }
  for (const page of pages) {
    expect((await state(page))!.refused).toBe(0);
    expect((await state(page))!.seen.filter((e) => e.t === "BattleEnded")).toHaveLength(1);
    expect(await battleView(page)).toBeNull();
  }
});

test("two seats of a Core game switch planes and the map follows (T-849)", async ({ browser, request }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "two-browser test runs in Chromium (T-046)");

  const core = {
    ...SETUP,
    new_game: {
      ...SETUP.new_game,
      ocean: 0,
      terrains: [],
      map_params: { landPct: 30 },
      difficulty: 2,
      capital: { ...SETUP.new_game.capital, buildings: [], units: [] },
    },
  };
  const created = await request.post(`${CORE}/games`, {
    data: {
      setup: core,
      seats: [{ seat: 0, kind: "remote" }, { seat: 1, kind: "remote" }],
      ruleset: "core-content",
    },
  });
  expect(created.status()).toBe(201);
  const { game, tokens } = (await created.json()) as { game: number; tokens: { seat: number; token: string }[] };

  const pages = [await joinSeat(browser, game, tokens[0].token, CORE), await joinSeat(browser, game, tokens[1].token, CORE)];
  const model = (page: Page) => page.evaluate(() => window.mystJoin!.map.model());
  for (const page of pages) {
    await expect.poll(async () => (await model(page))?.planes).toBe(2);
    expect((await model(page))!.plane).toBe(0);
    // The plane key shows the other plane; no button offers it while nothing of it is known (UX-32).
    await expect(page.locator("#join-screen #plane-switch")).toHaveCount(0);
    await page.keyboard.press("p");
    await expect.poll(async () => (await model(page))?.plane).toBe(1);
    // The plane key shows the first again.
    await page.keyboard.press("p");
    await expect.poll(async () => (await model(page))?.plane).toBe(0);
  }
});

test("live Core online HUD opens Cities, CityPanel, and Magic screens with zero console errors (T-828b)", async ({ browser, request }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "online Core HUD test runs in Chromium (T-828b)");

  const core = {
    ...SETUP,
    new_game: {
      ...SETUP.new_game,
      ocean: 0,
      terrains: [],
      map_params: { landPct: 20 },
      difficulty: 2,
      capital: { ...SETUP.new_game.capital, buildings: [], units: [] },
    },
  };
  const created = await request.post(`${CORE}/games`, {
    data: {
      setup: core,
      seats: [{ seat: 0, kind: "remote" }, { seat: 1, kind: "remote" }],
      ruleset: "core-content",
      // The server makes the wizards and gives each its capital.
      auto_setup: true,
    },
  });
  expect(created.status()).toBe(201);
  const { game, tokens } = (await created.json()) as { game: number; tokens: { seat: number; token: string }[] };

  const a = await joinSeat(browser, game, tokens[0].token, CORE);
  const errors: string[] = [];
  a.on("console", (msg) => {
    if (msg.type() === "error" && !msg.text().includes("ERR_CONNECTION_REFUSED")) errors.push(msg.text());
  });
  a.on("pageerror", (err) => errors.push(String(err)));

  // The capital's ID follows from the generated world, so it is read, not written down here.
  await expect.poll(async () => (await state(a))!.cities.length).toBe(1);
  const capital = (await state(a))!.cities[0];

  // Open Cities screen via the top bar, click the seat's capital row to open CityPanel, then close it.
  await a.locator("#join-screen .topbar button", { hasText: /cities/i }).click();
  await expect(a.locator("#cities-screen")).toBeVisible();
  await expect(a.locator('#cities-screen tr[data-mine="true"]')).toHaveCount(1);
  await a.locator(`#cities-screen tr[data-city="${capital}"]`).click();
  await expect(a.locator("#join-screen-city .town")).toBeVisible();
  await a.locator("#join-map").click({ position: { x: 200, y: 200 } });
  await expect(a.locator("#join-screen-city .town")).toBeHidden();

  // Open Magic screen via the top bar and verify it renders cleanly.
  await a.locator("#join-screen .topbar button", { hasText: /magic/i }).click();
  await expect(a.locator("#join-screen-magic #magic-screen")).toBeVisible();
  await a.locator("#join-screen-magic #magic-screen").getByRole("button", { name: "OK" }).click();
  await expect(a.locator("#join-screen-magic #magic-screen")).toBeHidden();

  expect(errors).toEqual([]);
});

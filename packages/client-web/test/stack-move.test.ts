// T-842: a stack moves as one. Toggling a unit out of the active stack leaves it behind; the plane step goes
// to the core only for a stack the UI cannot rule out.
import { english } from "i18n";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { configure, fireEvent, getByRole, waitFor } from "@testing-library/dom";
import { afterAll, describe, expect, it } from "vitest";
import { mountDemo, type Demo } from "../src/demo";
import type { MapDebug } from "../src/map";
import { newGameLists, startRequest, type ContentRow, type SetupRow } from "../src/new-game-lists";
import { closeCores, nodeCore, nodeSurfaces } from "./node-core";
import { orderFirstBuild } from "./town";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

const dir = join(import.meta.dirname, "../../../data/core-content");
const files: ContentRow[] = readdirSync(join(dir, "content"))
  .filter((n) => n.endsWith(".json"))
  .sort()
  .flatMap((n) => JSON.parse(readFileSync(join(dir, "content", n), "utf8")) as ContentRow[]);
const lists = newGameLists(JSON.parse(readFileSync(join(dir, "content/setup.json"), "utf8")) as SetupRow[]);
const options = { difficulty: lists.difficulties[2]!.id, wizards: 4, land: lists.lands[1]!.id, magic: lists.magics[1]!.id, width: 80, height: 50 };
const mystMap = (): MapDebug => (window as unknown as { mystMap: MapDebug }).mystMap;

const byId = (id: string): HTMLElement => document.getElementById(id)!;
// A neighbouring tile the stack can walk to this turn.
async function walkable(core: ReturnType<typeof nodeCore>, id: number, x: number, y: number): Promise<{ x: number; y: number }> {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]] as const) {
    const path = await core.pathPreview(0, id, x + dx!, y + dy!);
    if (path && path.path.length > 1 && path.cost <= 2) return { x: x + dx!, y: y + dy! };
  }
  throw new Error("no walkable neighbour");
}
let demo: Demo;
const submits: { cmd: { t: string; [k: string]: unknown } }[] = [];

async function liveGame(): Promise<ReturnType<typeof nodeCore>> {
  document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
    <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
  const core = nodeCore();
  await core.startGame(startRequest(options, "11", files, [], undefined, "", {}, 1));
  const submit = core.submit.bind(core);
  submits.length = 0;
  core.submit = ((seat: number, cmd: { t: string }) => {
    submits.push({ cmd });
    return submit(seat, cmd as never);
  }) as typeof core.submit;
  const hosts = { map: byId("map"), battleField: byId("battle-field"), battlePanel: byId("battle-panel"), screen: byId("screen"), city: byId("city"), help: byId("help"), unitWindow: byId("unit-window") };
  demo = mountDemo(core, { seed: "1", width: 60, height: 40, debug: false, controllers: [] }, hosts, byId("map-hint"), nodeSurfaces);
  await demo.startLive();
  // Choose a build for the starting capital so EndTurn is not blocked by an idle town ().
  await orderFirstBuild(core, demo);
  // Turn 1 leaves the starting units without moves; turn 2 gives them back.
  fireEvent.keyDown(document, { key: "Enter" });
  await waitFor(async () => expect((await core.seatSummary(0)).turn).toBe(2));
  await waitFor(async () => expect((await core.seatSummary(0)).units.every((u) => u.moves_left > 0)).toBe(true));
  await waitFor(() => expect(byId("screen").querySelector('[data-ui-disabled="true"]')).toBeNull());
  return core;
}

const chosenCards = (): HTMLElement[] => Array.from(byId("screen").querySelectorAll<HTMLElement>('.unit-card[aria-pressed="true"]'));
const moves = (): { units: number[] }[] => submits.filter((s) => s.cmd.t === "UnitMove").map((s) => s.cmd as unknown as { units: number[] });

// Both units on one tile next to the capital, `b` without moves: it only just caught up with `a`.
async function mixedStack(): Promise<{ core: ReturnType<typeof nodeCore>; a: number; b: number; tile: { x: number; y: number } }> {
  const core = await liveGame();
  const [a, b] = mystMap().pieces().units.filter((u) => u.mine);
  const from = { x: a!.x, y: a!.y };
  const tile = await walkable(core, a!.id, from.x, from.y);
  const alone = async (id: number): Promise<void> => {
    demo.handle()!.selectUnit(id);
    await waitFor(() => expect(chosenCards().length).toBeGreaterThan(0));
    for (const u of mystMap().pieces().units.filter((p) => p.mine && p.id !== id)) {
      if (chosenCards().length > 1) demo.handle()!.toggleUnit(u.id);
    }
    await waitFor(() => expect(chosenCards()).toHaveLength(1));
    await mystMap().pick(tile.x, tile.y);
    await mystMap().pick(tile.x, tile.y);
    fireEvent.keyDown(document.body, { key: "Escape" });
  };
  await alone(a!.id);
  await endTurn(core);
  await alone(b!.id);
  const rows = (await core.seatSummary(0)).units;
  expect(rows.map((u) => [u.id, u.x, u.y, u.moves_left > 0])).toEqual([[a!.id, tile.x, tile.y, true], [b!.id, tile.x, tile.y, false]]);
  await mystMap().pick(tile.x, tile.y);
  await waitFor(() => expect(byId("screen").querySelectorAll(".unit-card")).toHaveLength(2));
  submits.length = 0;
  return { core, a: a!.id, b: b!.id, tile };
}
async function endTurn(core: ReturnType<typeof nodeCore>): Promise<void> {
  const { turn } = await core.seatSummary(0);
  await demo.handle()!.command({ t: "EndTurn" } as never);
  await waitFor(async () => expect((await core.seatSummary(0)).turn).toBe(turn + 1));
}
/** An enemy on a tile, as the map would report it. */
function foeOn(core: ReturnType<typeof nodeCore>, x: number, y: number): void {
  const real = core.mapPieces.bind(core);
  core.mapPieces = async (seat) => {
    const p = await real(seat);
    return { ...p, units: [...p.units, { ...p.units[0]!, id: 9999, x, y, mine: false }] };
  };
}

describe("a group never splits without a word", () => {
  it("chooses the unit without moves too and lets the whole group set off next turn (case 1)", async () => {
    const { core, a, b, tile } = await mixedStack();
    expect(chosenCards()).toHaveLength(2);
    const next = await walkable(core, a, tile.x, tile.y);
    await mystMap().pick(next.x, next.y);
    await waitFor(() => expect(byId("screen").querySelector(".path-preview-badge")!.textContent).toBe("Arrives next turn"));
    await mystMap().pick(next.x, next.y);
    expect(byId("toasts").textContent).toBe("");
    const here = (await core.seatSummary(0)).units;
    expect(here.map((u) => [u.x, u.y, u.standing_order?.t])).toEqual([[tile.x, tile.y, "GoTo"], [tile.x, tile.y, "GoTo"]]);
    await endTurn(core);
    expect((await core.seatSummary(0)).units.map((u) => [u.id, u.x, u.y])).toEqual([[a, next.x, next.y], [b, next.x, next.y]]);
  });

  it("sends only those who can move when the player chooses that", async () => {
    const { core, a, b, tile } = await mixedStack();
    demo.handle()!.toggleUnit(b);
    await waitFor(() => expect(chosenCards()).toHaveLength(1));
    const next = await walkable(core, a, tile.x, tile.y);
    await mystMap().pick(next.x, next.y);
    await mystMap().pick(next.x, next.y);
    expect(moves().map((m) => m.units)).toEqual([[a]]);
  });

  it("takes everyone again when a stack stays selected over the turn change (case 2)", async () => {
    const { core, a, b, tile } = await mixedStack();
    // Only the unit with moves is chosen when the turn ends.
    demo.handle()!.toggleUnit(b);
    await waitFor(() => expect(chosenCards()).toHaveLength(1));
    await endTurn(core);
    await waitFor(() => expect(chosenCards()).toHaveLength(2));
    const next = await walkable(core, a, tile.x, tile.y);
    foeOn(core, next.x, next.y);
    await demo.handle()!.refresh();
    await mystMap().pick(next.x, next.y);
    await waitFor(() => expect(byId("screen").querySelector(".path-preview-badge")!.textContent).toBe("Attack with 2 of 2"));
    submits.length = 0;
    await mystMap().pick(next.x, next.y);
    expect(moves()[0]!.units).toEqual([a, b]);
  });

  it("does not attack while one of the chosen units has no moves, and keeps the group selected", async () => {
    const { core, a, tile } = await mixedStack();
    const next = await walkable(core, a, tile.x, tile.y);
    foeOn(core, next.x, next.y);
    await demo.handle()!.refresh();
    await mystMap().pick(next.x, next.y);
    await mystMap().pick(next.x, next.y);
    expect(byId("toasts").textContent).toContain(english.t("map/attack-no-moves"));
    expect((await core.seatSummary(0)).units.every((u) => u.x === tile.x && u.y === tile.y && !u.standing_order)).toBe(true);
    expect(chosenCards()).toHaveLength(2);
  });

  it("clears an old GoTo when trying to attack an adjacent enemy with no moves left", async () => {
    const { core, a, b, tile } = await mixedStack();
    const next = await walkable(core, a, tile.x, tile.y);
    let other: { x: number; y: number } | undefined;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]] as const) {
      const cx = tile.x + dx;
      const cy = tile.y + dy;
      if (cx === next.x && cy === next.y) continue;
      const p = await core.pathPreview(0, a, cx, cy);
      if (p && p.path.length > 1 && p.cost <= 2) {
        other = { x: cx, y: cy };
        break;
      }
    }
    expect(other).toBeDefined();
    await core.submit(0, {
      t: "UnitOrder",
      units: [a, b],
      order: { t: "GoTo", path: [{ plane: 0, x: tile.x, y: tile.y }, { plane: 0, x: other!.x, y: other!.y }] },
    } as never);
    foeOn(core, next.x, next.y);
    await demo.handle()!.refresh();
    await mystMap().pick(next.x, next.y);
    await mystMap().pick(next.x, next.y);
    expect((await core.seatSummary(0)).units.every((u) => u.x === tile.x && u.y === tile.y && !u.standing_order)).toBe(true);
    await endTurn(core);
    expect((await core.seatSummary(0)).units.every((u) => u.x === tile.x && u.y === tile.y)).toBe(true);
  });

  it("passes for the whole group, also for a unit that was not chosen, and lets it go (nothing of it comes up again)", async () => {
    const core = await liveGame();
    const [a, b] = mystMap().pieces().units.filter((u) => u.mine);
    demo.handle()!.selectUnit(a!.id);
    await waitFor(() => expect(chosenCards()).toHaveLength(2));
    demo.handle()!.toggleUnit(b!.id);
    await waitFor(() => expect(chosenCards()).toHaveLength(1));
    fireEvent.click(byId("screen").querySelector('[data-order="Done"]')!);
    await waitFor(async () => expect((await core.seatSummary(0)).units.map((u) => u.turn_order?.t)).toEqual(["Done", "Done"]));
    await waitFor(() => expect(mystMap().selected()).toBeUndefined());
    expect(demo.handle()!.idle()).toEqual([]);
    await endTurn(core);
    expect(mystMap().selected()).toBeUndefined();
  });

  it("works out the rest of a long way from where the stack stopped", async () => {
    const core = await liveGame();
    const [a] = mystMap().pieces().units.filter((u) => u.mine);
    const goal = await (async () => {
      for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, -3]] as const) {
        const p = await core.pathPreview(0, a!.id, a!.x + dx, a!.y + dy);
        if (p && p.path.length > 2) return { x: a!.x + dx, y: a!.y + dy, path: p.path };
      }
      throw new Error("no far tile");
    })();
    demo.handle()!.selectUnit(a!.id);
    await mystMap().pick(goal.x, goal.y);
    const real = core.pathPreview.bind(core);
    let asked = 0;
    core.pathPreview = async (...q) => (asked++, real(...q));
    submits.length = 0;
    await mystMap().pick(goal.x, goal.y);
    expect(asked).toBeGreaterThan(0);
    const order = submits.find((s) => s.cmd.t === "UnitOrder")!.cmd as unknown as { order: { t: string; path: { x: number; y: number }[] } };
    const last = order.order.path[order.order.path.length - 1]!;
    expect([order.order.t, last.x, last.y]).toEqual(["GoTo", goal.x, goal.y]);
  });

  it("stops once at each stack, not once for each unit", async () => {
    await liveGame();
    const [a] = mystMap().pieces().units.filter((u) => u.mine);
    await demo.handle()!.nextUnit();
    expect(mystMap().selected()!.id).toBe(a!.id);
    await demo.handle()!.nextUnit();
    expect(mystMap().selected()!.id).toBe(a!.id);
  });
});

describe("a two-unit stack on a live game (T-842)", () => {
  it("moves together: both units end on the target tile", async () => {
    const core = await liveGame();
    const [a, b] = mystMap().pieces().units.filter((u) => u.mine);
    const from = { x: a!.x, y: a!.y };
    const tile = await walkable(core, a!.id, from.x, from.y);
    demo.handle()!.selectUnit(a!.id);
    await mystMap().pick(tile.x, tile.y);
    submits.length = 0;
    await mystMap().pick(tile.x, tile.y);
    const move = submits.find((s) => s.cmd.t === "UnitMove")!.cmd as unknown as { units: number[] };
    expect(move.units).toEqual([a!.id, b!.id].sort((x, y) => x - y));
    const units = (await core.seatSummary(0)).units;
    expect(units.map((u) => [u.x, u.y])).toEqual([[tile.x, tile.y], [tile.x, tile.y]]);
  });

  it("leaves a toggled-off unit behind", async () => {
    const core = await liveGame();
    const [a, b] = mystMap().pieces().units.filter((u) => u.mine);
    const from = { x: a!.x, y: a!.y };
    const tile = await walkable(core, a!.id, from.x, from.y);
    demo.handle()!.selectUnit(a!.id);
    await waitFor(() => expect(chosenCards()).toHaveLength(2));
    fireEvent.click(chosenCards()[0]!);
    await waitFor(() => expect(chosenCards()).toHaveLength(1));
    await mystMap().pick(tile.x, tile.y);
    submits.length = 0;
    await mystMap().pick(tile.x, tile.y);
    const move = submits.find((s) => s.cmd.t === "UnitMove")!.cmd as unknown as { units: number[] };
    expect(move.units).toHaveLength(1);
    const rows = (await core.seatSummary(0)).units;
    expect(rows.filter((u) => u.x === from.x && u.y === from.y)).toHaveLength(1);
    expect(rows.filter((u) => u.x === tile.x && u.y === tile.y)).toHaveLength(1);
    void b;
  });

  it("switches only the map plane on P or #plane-switch without moving units", async () => {
    await liveGame();
    const [a] = mystMap().pieces().units.filter((u) => u.mine);
    demo.handle()!.selectUnit(a!.id);
    submits.length = 0;
    // Nothing of the other plane is seen yet, so no button offers it (UX-32); the key still works.
    expect(document.getElementById("plane-switch")).toBeNull();
    fireEvent.keyDown(document.body, { key: "p" });
    await waitFor(() => expect(mystMap().plane()).toBe(1));
    expect(submits.filter((s) => s.cmd.t === "UnitMove")).toHaveLength(0);
  });

  it("keeps the plane button available on an unexplored plane so the player can switch back", async () => {
    await liveGame();
    const [a] = mystMap().pieces().units.filter((u) => u.mine);
    demo.handle()!.selectUnit(a!.id);
    fireEvent.keyDown(document.body, { key: "p" });
    await waitFor(() => expect(mystMap().plane()).toBe(1));
    // Picking on Lunarius clears the Solarius selection, yet the plane button stays so the player is not stranded.
    await mystMap().pick(0, 0);
    await waitFor(() => expect(document.getElementById("plane-switch")).not.toBeNull());
    fireEvent.click(document.getElementById("plane-switch")!);
    await waitFor(() => expect(mystMap().plane()).toBe(0));
  });

  it("closes an open town and loses map focus when switching planes", async () => {
    await liveGame();
    const [city] = mystMap().pieces().cities.filter((c) => c.mine);
    expect(city).toBeDefined();
    await demo.handle()!.focus({ city: city!.id, open: true });
    await waitFor(() => expect(document.getElementById("city-modal")).not.toBeNull());

    fireEvent.keyDown(document.body, { key: "p" });
    await waitFor(() => expect(mystMap().plane()).toBe(1));
    await waitFor(() => expect(document.getElementById("city-modal")).toBeNull());
    expect(mystMap().selected()).toBeUndefined();

    // Switching back does not re-open the previously selected town.
    await waitFor(() => expect(document.getElementById("plane-switch")).not.toBeNull());
    fireEvent.click(document.getElementById("plane-switch")!);
    await waitFor(() => expect(mystMap().plane()).toBe(0));
    expect(document.getElementById("city-modal")).toBeNull();

    // Any other plane change (e.g. Atlas / News centring on the other plane) also closes an open town.
    await demo.handle()!.focus({ city: city!.id, open: true });
    await waitFor(() => expect(document.getElementById("city-modal")).not.toBeNull());
    await demo.handle()!.centre(0, 0, 1);
    await waitFor(() => expect(mystMap().plane()).toBe(1));
    await waitFor(() => expect(document.getElementById("city-modal")).toBeNull());
    expect(mystMap().selected()).toBeUndefined();
  });

  it("moves the stack to the other plane only via the unit order button, not the minimap plane switch", async () => {
    const core = await liveGame();
    // A live game has no debug ops to enchant units with, so the core's view & reply stand in for Planar Travel.
    const realSubmit = core.submit.bind(core);
    core.submit = ((seat: number, cmd: { t: string; path?: { plane: number }[] }) => {
      if (cmd.t === "UnitMove" && cmd.path?.[0]?.plane !== cmd.path?.[1]?.plane) {
        submits.push({ cmd });
        return Promise.resolve({ t: "Ok" });
      }
      return realSubmit(seat, cmd as never);
    }) as typeof core.submit;
    const realUnitView = core.unitView.bind(core);
    core.unitView = (async (seat: number, id: number) => {
      const view = await realUnitView(seat, id);
      return view ? { ...view, abilities: [...view.abilities, "core:ability/planar-travel"] } : view;
    }) as typeof core.unitView;

    const [a] = mystMap().pieces().units.filter((u) => u.mine);
    demo.handle()!.selectUnit(a!.id);
    const orderBtn = await waitFor(() => {
      const el = document.querySelector<HTMLButtonElement>('[data-order="Plane"]');
      expect(el).not.toBeNull();
      return el!;
    });

    // Clicking the minimap plane switch only changes the map view and does not move the unit.
    submits.length = 0;
    await waitFor(() => expect(document.getElementById("plane-switch")).not.toBeNull());
    fireEvent.click(document.getElementById("plane-switch")!);
    await waitFor(() => expect(mystMap().plane()).toBe(1));
    expect(submits.filter((s) => s.cmd.t === "UnitMove")).toHaveLength(0);

    // Switch map back to plane 0, then click the unit order button to actually move the stack across planes.
    fireEvent.click(document.getElementById("plane-switch")!);
    await waitFor(() => expect(mystMap().plane()).toBe(0));
    fireEvent.click(orderBtn);
    await waitFor(() => expect(mystMap().plane()).toBe(1));
    const step = submits.find((s) => s.cmd.t === "UnitMove")!.cmd as unknown as { path: { plane: number; x: number; y: number }[] };
    expect(step.path.map((p) => p.plane)).toEqual([0, 1]);
    expect(step.path[0]!.x).toBe(step.path[1]!.x);
    expect(byId("map-hint").textContent).toBe("");
  });

  it("passes walkPaths to the map renderer when a stack moves", async () => {
    document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
      <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
    const core = nodeCore();
    await core.startGame(startRequest(options, "11", files, [], undefined, "", {}, 1));
    const updates: { walkPaths?: ReadonlyMap<number, readonly { plane: number; x: number; y: number }[]> }[] = [];
    const surfaces: typeof nodeSurfaces = {
      ...nodeSurfaces,
      map: async (host) => {
        const m = await nodeSurfaces.map(host);
        const origUpdate = m.update.bind(m);
        m.update = (model) => {
          updates.push(model as { walkPaths?: ReadonlyMap<number, readonly { plane: number; x: number; y: number }[]> });
          origUpdate(model);
        };
        return m;
      },
    };
    const hosts = { map: byId("map"), battleField: byId("battle-field"), battlePanel: byId("battle-panel"), screen: byId("screen"), city: byId("city"), help: byId("help"), unitWindow: byId("unit-window") };
    const demo = mountDemo(core, { seed: "1", width: 60, height: 40, debug: false, controllers: [] }, hosts, byId("map-hint"), surfaces);
    await demo.startLive();
    await orderFirstBuild(core, demo);
    fireEvent.keyDown(document, { key: "Enter" });
    await waitFor(async () => expect((await core.seatSummary(0)).turn).toBe(2));
    await waitFor(async () => expect((await core.seatSummary(0)).units.every((u) => u.moves_left > 0)).toBe(true));

    const [a, b] = mystMap().pieces().units.filter((u) => u.mine);
    const from = { x: a!.x, y: a!.y };
    const tile = await walkable(core, a!.id, from.x, from.y);
    updates.length = 0;
    demo.handle()!.selectUnit(a!.id);
    await mystMap().pick(tile.x, tile.y);
    await mystMap().pick(tile.x, tile.y);
    const withWalk = updates.find((u) => u.walkPaths && u.walkPaths.size > 0);
    expect(withWalk).toBeDefined();
    expect(withWalk!.walkPaths!.get(a!.id)).toEqual([{ plane: 0, x: from.x, y: from.y }, { plane: 0, x: tile.x, y: tile.y }]);
    expect(withWalk!.walkPaths!.get(b!.id)).toEqual([{ plane: 0, x: from.x, y: from.y }, { plane: 0, x: tile.x, y: tile.y }]);
  });
});

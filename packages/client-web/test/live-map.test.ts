// T-828: the map and the main screen run on a game started with `startGame`, not on the demo. The map's
// size and seats come from the game itself (an 80x50 map and four wizards here, not 60x40 and two), the
// sidebar shows the minimap, totals, stack panel and Next turn, and a new game starts every panel over.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { configure, fireEvent, getByRole, queryByRole, waitFor, within } from "@testing-library/dom";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_ZOOM } from "renderer";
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
const byId = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`no element #${id}`);
  return el;
};

let demo: Demo;
let core: ReturnType<typeof nodeCore>;
beforeEach(async () => {
  document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
    <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
  core = nodeCore();
  await core.startGame(startRequest(options, "11", files, [], undefined, "", {}, 1));
  const hosts = { map: byId("map"), battleField: byId("battle-field"), battlePanel: byId("battle-panel"), screen: byId("screen"), city: byId("city"), help: byId("help"), unitWindow: byId("unit-window") };
  demo = mountDemo(core, { seed: "1", width: 60, height: 40, debug: false, controllers: [] }, hosts, byId("map-hint"), nodeSurfaces);
  await demo.startLive();
});

describe("the map on a live game (T-828)", () => {
  it("takes its size and seats from the game, not from constants", async () => {
    expect(mystMap().size()).toEqual({ width: 80, height: 50, seats: [0] });
    expect(mystMap().plane()).toBe(0);
    // The Core world has two planes; the map shows plane 0 until the player switches.
    expect((await core.seatSummary(0)).seats).toBe(4);
  });

  it("has no hard-coded map size or seat list left in the map source", () => {
    const source = readFileSync(join(import.meta.dirname, "../src/map.ts"), "utf8");
    expect(source).not.toMatch(/const (WIDTH|HEIGHT)\s*=/);
    expect(source).not.toMatch(/const SEATS\s*=/);
  });

  it("shows the top bar, the sidebar with its totals and Next turn, and starts on the capital", async () => {
    const screen = byId("screen");
    const bar = within(screen).getByRole("navigation");
    // The five screens of the realm, News and Game (UX-03, UX-07).
    expect(within(bar).getAllByRole("button")).toHaveLength(7);
    expect(screen.querySelector(".sidebar")).not.toBeNull();
    await waitFor(() => expect(byId("totals-gold").textContent).toMatch(/Gold/));
    expect(screen.querySelector("#turn-status")?.textContent).toBe("Turn 1");
    expect(screen.querySelector(".next-turn button")).not.toBeNull();
    // The window opened on the capital the game gave the seat, at full zoom in ().
    const city = mystMap().pieces().cities.find((c) => c.mine)!;
    expect(mystMap().plane()).toBe(city.plane);
    expect(mystMap().zoom()).toBe(MAX_ZOOM);
  });

  it("ends the turn with Next turn: only seat 0 sends it, the AI seats answer for themselves", async () => {
    await orderFirstBuild(core, demo);
    await waitFor(() => expect(document.querySelector(".waiting")).not.toBeNull());
    const btn = byId("screen").querySelector<HTMLButtonElement>(".next-turn button")!;
    for (let i = 0; i < 20 && btn.dataset.turnStep !== "turn"; i++) {
      fireEvent.click(btn);
      await new Promise((r) => setTimeout(r, 0));
    }
    fireEvent.click(btn);
    await waitFor(async () => expect((await core.seatSummary(0)).turn).toBe(2));
  });

  it("starts every panel over for a new game or a load", async () => {
    demo.log.push([], { wizard: 0, seat: 0, city: () => false, unit: () => false });
    fireEvent.click(within(byId("screen")).getAllByRole("button", { name: /Cities|Magic/ })[0]!);
    const town = mystMap().pieces().cities.find((c) => c.mine)!;
    await mystMap().pick(town.x, town.y);
    await mystMap().pick(town.x, town.y);
    await waitFor(() => expect(document.getElementById("city-modal")).not.toBeNull());
    await core.startGame(startRequest(options, "12", files, [], undefined, "", {}, 1));
    await demo.startLive();
    expect(demo.log.entries()).toEqual([]);
    expect(demo.presentation.current()).toBeUndefined();
    // No town of the old game stays open.
    await waitFor(() => expect(document.getElementById("city-modal")).toBeNull());
    expect(mystMap().origin().y).toBeGreaterThanOrEqual(0);
  });
});

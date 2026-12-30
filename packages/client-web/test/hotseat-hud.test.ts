// T-851 / UX-29: a hotseat game has no bar of its own; the session still tells a hook which seat is up and clears it at the handover.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { newGameLists, startRequest, type ContentRow, type SetupRow } from "../src/new-game-lists";
import { HotseatSlot } from "../src/hotseat-start";
import { seatBanners, type SeatHud } from "../src/hotseat-hud";
import { closeCores, nodeCore } from "./node-core";

afterAll(closeCores);

const dir = join(import.meta.dirname, "../../../data/core-content");
const files: ContentRow[] = readdirSync(join(dir, "content"))
  .filter((n) => n.endsWith(".json"))
  .sort()
  .flatMap((n) => JSON.parse(readFileSync(join(dir, "content", n), "utf8")) as ContentRow[]);
const lists = newGameLists(JSON.parse(readFileSync(join(dir, "content/setup.json"), "utf8")) as SetupRow[]);
const options = { difficulty: lists.difficulties[2]!.id, wizards: 2, land: lists.lands[1]!.id, magic: lists.magics[1]!.id, width: 60, height: 40 };

let slot: HotseatSlot | undefined;
afterEach(() => {
  slot?.end();
  slot = undefined;
});

it("seatBanners gives seat 0 the picked banner and the others the free ones in order", () => {
  expect(seatBanners(["a", "b", "c", "d"], "b", 3)).toEqual(["b", "a", "c"]);
  expect(seatBanners(["a"], "a", 2)).toEqual(["a", "a"]);
});

it("tells the hook the seat's numbers on turn and clears them at the handover", async () => {
  document.body.innerHTML = `<div id="handover"></div><div id="map"></div>`;
  const shown: Array<Parameters<SeatHud["show"]>[0]> = [];
  const hud: SeatHud = { show: (h) => void shown.push(h) };
  const core = nodeCore();
  slot = new HotseatSlot();
  const request = startRequest(options, "11", files, [], undefined, "", {}, 1);
  const session = await slot.start(core, { seed: "11", width: 60, height: 40, wizards: 2, auto: [], core: request }, { handover: document.getElementById("handover")!, map: document.getElementById("map")!, hud });
  expect(session.seat).toBe(0);
  expect(shown.at(-1)).not.toBeNull();
  await session.endTurn(0);
  expect(session.seat).toBeNull();
  expect(shown.at(-1)).toBeNull();
  await session.continue();
  expect(session.seat).toBe(1);
  expect(shown.at(-1)).not.toBeNull();
});

it("UX-29: the page has no second bar at the bottom, only the AI watch strip", () => {
  const html = readFileSync(join(import.meta.dirname, "../index.html"), "utf8");
  expect(html).not.toContain('id="hotseat-hud"');
  expect(html).toContain('id="ai-watch-bar"');
});

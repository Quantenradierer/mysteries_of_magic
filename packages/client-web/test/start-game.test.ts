// T-302: the new-game Start path through CoreClient over the shipped game module: the options and the
// Core content files build a game in the core, and a refused option keeps the old game.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, it } from "vitest";
import { newGameLists, startRequest, type ContentRow, type SetupRow } from "../src/new-game-lists";
import { closeCores, nodeCore } from "./node-core";

afterAll(closeCores);

const dir = join(import.meta.dirname, "../../../data/core-content");
const files: ContentRow[] = readdirSync(join(dir, "content"))
  .filter((n) => n.endsWith(".json"))
  .sort()
  .flatMap((n) => JSON.parse(readFileSync(join(dir, "content", n), "utf8")) as ContentRow[]);
const lists = newGameLists(JSON.parse(readFileSync(join(dir, "content/setup.json"), "utf8")) as SetupRow[]);
const options = { difficulty: lists.difficulties[2]!.id, wizards: 3, land: lists.lands[1]!.id, magic: lists.magics[1]!.id, width: 60, height: 40 };

it("Start builds a game from the options, and the same options give the same game", async () => {
  const core = nodeCore();
  await core.startGame(startRequest(options, "11", files, [], undefined, "", {}, 1));
  const hash = await core.hash();
  await core.startGame(startRequest(options, "11", files, [], undefined, "", {}, 1));
  expect(await core.hash()).toBe(hash);
  const view = await core.seatView(0);
  expect(view).toBeTruthy();
});

it("a refused start rejects and keeps the old game", async () => {
  const core = nodeCore();
  await core.startGame(startRequest(options, "11", files, [], undefined, "", {}, 1));
  const hash = await core.hash();
  await expect(core.startGame(startRequest({ ...options, wizards: 99 }, "11", files, [], undefined, "", {}, 1))).rejects.toThrow();
  expect(await core.hash()).toBe(hash);
});

// T-805, T-828: a Lunarias wizard starts on Lunarius, the game reports its own size and seats, and a Lunarias
// race without the Lunarias wizardTrait is refused.
const wizardTraits = ["core:wizardTrait/lunarias"];
const wizard = (held: string[]) => ({ name: "Xaliss", portrait: 11, wizardTraits: held });

it("a Lunarias wizard starts on Lunarius with its units; the summary carries the map size and seats", async () => {
  const core = nodeCore();
  await core.startGame(startRequest(options, "11", files, [], "core:race/dark-elves", "", {}, 1, wizard(wizardTraits)));
  const summary = await core.seatSummary(0);
  expect([summary.width, summary.height, summary.seats, summary.planes]).toEqual([60, 40, 3, 2]);
  const mine = (await core.mapPieces(0)).cities.filter((c) => c.mine);
  expect(mine.map((c) => c.plane)).toEqual([1]);
  // The capital's starting units stand with it on Lunarius (they have no owner yet, so they show as foreign).
  const units = (await core.mapPieces(0)).units.filter((u) => u.x === mine[0]!.x && u.y === mine[0]!.y);
  expect(units.length).toBeGreaterThan(0);
  expect(new Set(units.map((u) => u.plane))).toEqual(new Set([1]));
  // An AI seat draws a premade wizard, who may be Lunarias (AI-10): either plane, with its units there.
  const theirs = await core.mapPieces(1);
  const capitals = theirs.cities.filter((c) => c.mine);
  expect(capitals).toHaveLength(1);
  const garrison = theirs.units.filter((u) => u.x === capitals[0]!.x && u.y === capitals[0]!.y && u.plane === capitals[0]!.plane);
  expect(garrison.length).toBeGreaterThan(0);
});

it("a non-Lunarias wizard starts on Solarius, and a Lunarias race needs the wizardTrait", async () => {
  const core = nodeCore();
  await core.startGame(startRequest(options, "11", files, [], "core:race/human", "", {}, 1, wizard([])));
  expect((await core.mapPieces(0)).cities.filter((c) => c.mine).map((c) => c.plane)).toEqual([0]);
  await expect(core.startGame(startRequest(options, "11", files, [], "core:race/dark-elves", "", {}, 1, wizard([])))).rejects.toThrow(/dark-elves/);
});

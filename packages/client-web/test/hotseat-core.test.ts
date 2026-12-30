// T-851: a hotseat game on Core content, and the disposal of its AI Workers when the page starts or
// loads another game.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, it, vi } from "vitest";
import { newGameLists, startRequest, type ContentRow, type SetupRow } from "../src/new-game-lists";
import { HotseatSlot } from "../src/hotseat-start";
import { closeCores, nodeCore } from "./node-core";

afterAll(closeCores);

const dir = join(import.meta.dirname, "../../../data/core-content");
const files: ContentRow[] = readdirSync(join(dir, "content"))
  .filter((n) => n.endsWith(".json"))
  .sort()
  .flatMap((n) => JSON.parse(readFileSync(join(dir, "content", n), "utf8")) as ContentRow[]);
const lists = newGameLists(JSON.parse(readFileSync(join(dir, "content/setup.json"), "utf8")) as SetupRow[]);
const options = { difficulty: lists.difficulties[2]!.id, wizards: 3, land: lists.lands[1]!.id, magic: lists.magics[1]!.id, width: 60, height: 40 };

const screens = () => {
  document.body.innerHTML = `<div id="handover"></div><div id="map"></div>`;
  return { handover: document.getElementById("handover")!, map: document.getElementById("map")! };
};
const core = () => startRequest(options, "11", files, [], undefined, "", {}, 1);
const start = () => ({ seed: "11", width: 60, height: 40, wizards: 3, auto: [2], core: core() });

it("starts a Core hotseat game: every seat has a wizard and a view of its own", async () => {
  const core = nodeCore();
  const calls = vi.spyOn(core, "hotseatStartCore");
  const slot = new HotseatSlot();
  const session = await slot.start(core, start(), screens());
  expect(calls).toHaveBeenCalledWith(expect.anything(), [0, 1]);
  expect(session.seat).toBe(0);
  for (const seat of [0, 1, 2]) expect((await core.hotseatSeatView(seat))!.entities.length).toBeGreaterThan(0);
  slot.end();
});

it("starting another game or ending the slot stops the AI pool, with no pending promise", async () => {
  const core = nodeCore();
  const pools: { terminate: ReturnType<typeof vi.fn> }[] = [];
  const hosts = () => ({
    ...screens(),
    ai: async () => {
      const pool = { terminate: vi.fn(), playTurn: async () => ({ timedOut: false, hash: "x" }), isDisposed: false };
      pools.push(pool);
      return pool as never;
    },
  });
  const slot = new HotseatSlot();
  await slot.start(core, start(), hosts());
  expect(pools).toHaveLength(1);
  expect(pools[0]!.terminate).not.toHaveBeenCalled();
  await slot.start(core, start(), hosts());
  expect(pools[0]!.terminate).toHaveBeenCalledTimes(1);
  expect(pools[1]!.terminate).not.toHaveBeenCalled();
  slot.end();
  slot.end();
  expect(pools[1]!.terminate).toHaveBeenCalledTimes(1);
  expect(slot.current).toBeUndefined();
});

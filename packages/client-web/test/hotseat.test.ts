// AT-MP-01 wiring (T-048c, design, LP-09): 2 local humans and 1 passive seat in one hotseat game
// through the page's own CoreClient. Human 1 spawns a unit and ends the turn: the handover screen
// goes up for human 2, the store holds no data of human 1, and once human 2 confirms the store shows
// only human 2's own view (its fog, no human 1 unit).
import { afterAll, expect, it, vi } from "vitest";
import { builders, localHuman, SeatStore, type ControllerKind } from "client-sdk";
import { HotseatSession, type HandoverScreen } from "../src/hotseat";
import { closeCores, nodeCore } from "./node-core";

afterAll(closeCores);

const controllers: [number, ControllerKind][] = [
  [0, "local"],
  [1, "local"],
  [2, "passive"],
];

it("AT-MP-01: after human 1 ends the turn, the handover hides the map and human 2 sees only its own fog", async () => {
  const core = nodeCore();
  await core.hotseatInit({ seed: "7", width: 60, height: 40, debug: true, controllers });
  for (const seat of [0, 1]) {
    const set = await core.hotseatSubmit(seat, builders.SetSeat({ seat, controller: localHuman }));
    expect(set.t).toBe("Ok");
    expect((await core.hotseatSubmit(seat, builders.CreateWizard({ seat }))).t).toBe("Ok");
  }

  const store = new SeatStore();
  const shown: ({ seat: number } | null)[] = [];
  const handover: HandoverScreen = { update: (state) => void shown.push(state) };
  const session = new HotseatSession(core, controllers, store, handover);
  const loads = vi.spyOn(store, "load");
  const applied = vi.spyOn(store, "applyView");

  await session.begin();
  expect(session.seat).toBe(0);

  // Human 1 spawns a unit at (10, 10): its own batch reaches the store.
  const spawn = await session.submit(0, builders.Spawn({ x: 10, y: 10 }));
  expect(spawn.t).toBe("Ok");
  expect(JSON.stringify(applied.mock.calls)).toContain('"Units"');

  // Human 1 ends the turn: the store is cleared and the handover screen shows human 2 (map hidden).
  loads.mockClear();
  const ready = await session.endTurn(0);
  expect(ready.t).toBe("Ok");
  expect(session.seat).toBeNull();
  expect(loads).toHaveBeenCalledTimes(1);
  expect(loads.mock.calls[0][0]).toEqual({ entities: [], terrain: [] });
  expect(shown.at(-1)).toEqual({ seat: 1 });

  // Human 2 confirms: the store swaps to seat 1's view, which holds no unit of human 1.
  loads.mockClear();
  await session.continue();
  expect(session.seat).toBe(1);
  expect(shown.at(-1)).toBeNull();
  expect(loads).toHaveBeenCalledTimes(1);
  const seat1View = loads.mock.calls[0][0] as { entities: [string, number[], number[]][] };
  expect(seat1View.entities.some(([table]) => table === "Units")).toBe(false);
  // Its view is the core's own view for seat 1, fog filtered.
  expect(await core.hotseatSeatView(1)).toEqual(seat1View);
});

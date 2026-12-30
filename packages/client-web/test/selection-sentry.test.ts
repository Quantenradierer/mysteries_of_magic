// Regression tests for (friendly city click & double-click unit move) and (sentry in city).
import { configure, fireEvent, queryByRole, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CoreSetup } from "client-sdk";
import { builders } from "client-sdk";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import { mountDemo, type Demo } from "../src/demo";
import type { MapDebug, MapSurface, Surfaces } from "../src/map";
import { closeCores, nodeCore, nodeSurfaces } from "./node-core";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

const mystMap = (): MapDebug => (window as unknown as { mystMap: MapDebug }).mystMap;
function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`no element #${id}`);
  return el;
}

let demo: Demo;
let core: ReturnType<typeof nodeCore>;
let doublePickHandler: ((x: number, y: number) => void) | undefined;
let helpHandler: ((x: number, y: number) => void) | undefined;

beforeEach(async () => {
  document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
    <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
  doublePickHandler = undefined;
  helpHandler = undefined;
  const surfaces: Surfaces = {
    map: async (host): Promise<MapSurface> => {
      const base = await nodeSurfaces.map(host);
      return {
        ...base,
        onDoublePick: (handler) => {
          doublePickHandler = handler;
        },
        onHelp: (handler) => {
          helpHandler = handler;
        },
      };
    },
    battle: nodeSurfaces.battle,
  };
  const setup = {
    seed: session.seed,
    width: session.width,
    height: session.height,
    debug: session.debug,
    controllers: session.controllers as CoreSetup["controllers"],
  };
  const hosts = {
    map: byId("map"),
    battleField: byId("battle-field"),
    battlePanel: byId("battle-panel"),
    screen: byId("screen"),
    city: byId("city"),
    help: byId("help"),
    unitWindow: byId("unit-window"),
  };
  core = nodeCore();
  demo = mountDemo(core, setup, hosts, byId("map-hint"), surfaces);
  await demo.start();
});

afterEach(() => {
  demo.help.dispose();
  demo.screen.dispose();
});

describe("/ friendly city selection, moving onto towns, and patrol preservation", () => {
  it("allows moving a selected active non-patrol unit onto a friendly city via left-click preview + confirm", async () => {
    await mystMap().pick(3, 0);
    expect(mystMap().selected()).toBeDefined();

    // First left-click on the friendly city at (4, 1) previews the move path instead of opening the city modal.
    await mystMap().pick(4, 1);
    expect(mystMap().preview()).not.toBeNull();
    expect(queryByRole(byId("city"), "dialog")).toBeNull();

    // Second left-click on (4, 1) commits the move into the city without opening the city modal.
    await mystMap().pick(4, 1);
    doublePickHandler!(4, 1);
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 4, y: 1 }));
    expect(queryByRole(byId("city"), "dialog")).toBeNull();
  });

  it.each(["Patrol", "Sentry", "Explore"] as const)("moves a chosen unit on %s with the same clicks as any other, which ends the order", async (t) => {
    const unit = mystMap().pieces().units.find((u) => u.mine && u.x === 3 && u.y === 0)!;
    expect((await demo.handle()!.command(builders.UnitOrder({ units: [unit.id], order: { t } }))).t).toBe("Ok");
    await mystMap().pick(3, 0);
    expect(mystMap().selected()?.id).toBe(unit.id);

    helpHandler!(4, 1);
    await waitFor(() => expect(mystMap().preview()).not.toBeNull());
    expect(queryByRole(byId("help"), "dialog")).toBeNull();
    // Looking at the way leaves the order alone.
    expect((await core.seatSummary(0)).units.find((u) => u.id === unit.id)?.standing_order).toEqual({ t });
    await mystMap().pick(4, 1);
    await waitFor(() => expect(mystMap().pieces().units.find((u) => u.id === unit.id)).toMatchObject({ x: 4, y: 1 }));
    expect((await core.seatSummary(0)).units.find((u) => u.id === unit.id)?.standing_order ?? null).toBeNull();
  });

  it("allows moving a selected unit into a friendly city via right-click preview + confirm", async () => {
    await mystMap().pick(3, 0);
    expect(mystMap().selected()).toBeDefined();
    expect(helpHandler).toBeDefined();

    // Right-click the friendly city at (4, 1) to preview a move into it.
    helpHandler!(4, 1);
    await waitFor(() => expect(mystMap().preview()).not.toBeNull());

    // Confirming the previewed target moves the unit into (4, 1).
    await mystMap().pick(4, 1);
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 4, y: 1 }));
  });

  it("does not open the Unit Info dialog when double-clicking another friendly unit's tile to move/merge onto it", async () => {
    // Units are at (3, 0) and (4, 0) in the demo fixture.
    await mystMap().pick(3, 0);
    await mystMap().pick(4, 0);
    await mystMap().pick(4, 0);
    // Simulate the browser dblclick event firing right after the second click.
    doublePickHandler!(4, 0);
    await new Promise((r) => setTimeout(r, 50));

    expect(mystMap().unit()).toEqual({ x: 4, y: 0 });
    expect(queryByRole(byId("unit-window"), "dialog")).toBeNull();
  });

  it("still opens the Unit Info dialog when double-clicking a unit on its own tile", async () => {
    await mystMap().pick(3, 0);
    doublePickHandler!(3, 0);
    await waitFor(() => expect(queryByRole(byId("unit-window"), "dialog")).not.toBeNull());
  });
});

describe("clicking a city with sentry units inside it", () => {
  it("opens the city with the sentry units in it chosen, without waking them", async () => {
    // Move the unit from (3, 0) into the friendly city at (4, 1) and put it on Sentry.
    await mystMap().pick(3, 0);
    helpHandler!(4, 1);
    await waitFor(() => expect(mystMap().preview()).not.toBeNull());
    await mystMap().pick(4, 1);
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 4, y: 1 }));

    const unit = mystMap().pieces().units.find((u) => u.mine && u.x === 4 && u.y === 1)!;
    const reply = await demo.handle()!.command(builders.UnitOrder({ units: [unit.id], order: { t: "Sentry" } }));
    expect(reply.t).toBe("Ok");

    await mystMap().pick(4, 1);
    expect(mystMap().selected()?.id).toBe(unit.id);
    await waitFor(() => expect(queryByRole(byId("city"), "dialog")).not.toBeNull());

    // The sentry unit must still have its Sentry standing order.
    const row = (await core.seatSummary(0)).units.find((u) => u.id === unit.id);
    expect(row?.standing_order).toEqual({ t: "Sentry" });
  });
});

describe("moving garrisoned/built units out of a friendly town", () => {
  it("opens the town with its units chosen on one click; the chosen ones alone move out, also one on Sentry, and the town closes", async () => {
    expect((await demo.handle()!.command(builders.Spawn({ x: 4, y: 1 }))).t).toBe("Ok");
    expect((await demo.handle()!.command(builders.Spawn({ x: 4, y: 1 }))).t).toBe("Ok");
    const inTown = mystMap().pieces().units.filter((u) => u.mine && u.x === 4 && u.y === 1);
    expect(inTown.length).toBeGreaterThanOrEqual(2);
    const guard = inTown[0]!;
    expect((await demo.handle()!.command(builders.UnitOrder({ units: [guard.id], order: { t: "Sentry" } }))).t).toBe("Ok");
    demo.handle()!.letGo();
    const card = (id: number): Element => byId("screen").querySelectorAll(".unit-card")[inTown.findIndex((u) => u.id === id)]!;
    const chosen = (): number => byId("screen").querySelectorAll('.unit-card[aria-pressed="true"]').length;
    const isOpen = (): boolean => queryByRole(byId("city"), "dialog") !== null;

    await mystMap().pick(4, 1);
    await waitFor(() => expect(isOpen()).toBe(true));
    expect(byId("screen").querySelectorAll(".unit-card")).toHaveLength(inTown.length);
    // The guard keeps its order until it is chosen.
    expect(card(guard.id).getAttribute("aria-pressed")).toBe("false");

    // Choosing units leaves the town open.
    demo.handle()!.toggleUnit(guard.id);
    for (const u of inTown.slice(1)) demo.handle()!.toggleUnit(u.id);
    await waitFor(() => expect(chosen()).toBe(1));
    expect(isOpen()).toBe(true);

    // "Go to" and a click on the map: the click is the target and not the way out of the town.
    await demo.handle()!.go();
    await mystMap().pick(3, 0);
    await waitFor(() => expect(mystMap().pieces().units.find((u) => u.id === guard.id)).toMatchObject({ x: 3, y: 0 }));
    expect(isOpen()).toBe(false);
    for (const u of inTown.slice(1)) expect(mystMap().pieces().units.find((p) => p.id === u.id)).toMatchObject({ x: 4, y: 1 });
  });

  it("goes from the open town to a unit elsewhere with one click; a click on empty land only closes the town", async () => {
    const isOpen = (): boolean => queryByRole(byId("city"), "dialog") !== null;
    await mystMap().pick(4, 1);
    await waitFor(() => expect(isOpen()).toBe(true));
    await mystMap().pick(3, 0);
    await waitFor(() => expect(isOpen()).toBe(false));
    expect(mystMap().selected()).toMatchObject({ x: 3, y: 0 });
    demo.handle()!.letGo();
    await mystMap().pick(4, 1);
    await waitFor(() => expect(isOpen()).toBe(true));
    await mystMap().pick(0, 3);
    await waitFor(() => expect(isOpen()).toBe(false));
  });

  it("closes the town when the choice goes to a unit elsewhere", async () => {
    await mystMap().pick(4, 1);
    await waitFor(() => expect(queryByRole(byId("city"), "dialog")).not.toBeNull());
    demo.handle()!.selectUnit(mystMap().pieces().units.find((u) => u.mine && (u.x !== 4 || u.y !== 1))!.id);
    await waitFor(() => expect(queryByRole(byId("city"), "dialog")).toBeNull());
  });

  it("keeps both the town and its units selected when clicking twice on a town, and selects a unit that moves into an open town", async () => {
    const isOpen = (): boolean => queryByRole(byId("city"), "dialog") !== null;
    await mystMap().pick(4, 1);
    await waitFor(() => expect(isOpen()).toBe(true));
    expect(mystMap().selected()).toBeUndefined();

    // Clicking the town a second time keeps it open (never switches to "only units").
    await mystMap().pick(4, 1);
    expect(isOpen()).toBe(true);

    // When a unit moves into the open town, it is selected and shown in the sidebar.
    const outsider = mystMap().pieces().units.find((u) => u.mine && (u.x !== 4 || u.y !== 1))!;
    expect((await demo.handle()!.command(builders.UnitMove({ units: [outsider.id], path: [{ plane: 0, x: outsider.x, y: outsider.y }, { plane: 0, x: 4, y: 1 }] }))).t).toBe("Ok");
    await waitFor(() => expect(mystMap().selected()?.id).toBe(outsider.id));
    expect(isOpen()).toBe(true);
    await waitFor(() => expect(byId("screen").querySelectorAll(".unit-card")).toHaveLength(1));

    // Clicking the town again still keeps both the town and its units selected.
    await mystMap().pick(4, 1);
    expect(isOpen()).toBe(true);
    expect(mystMap().selected()?.id).toBe(outsider.id);
  });
});

describe("/ / consistent right-click movement, town GoTo, and preview cancellation", () => {
  it("previews and commits a move onto terrain on right-click when an active unit is selected, without opening Help", async () => {
    await mystMap().pick(3, 0);
    expect(mystMap().selected()).toBeDefined();

    // First right-click on terrain (2, 0) previews the path instead of opening Help.
    helpHandler!(2, 0);
    await waitFor(() => expect(mystMap().preview()).not.toBeNull());
    expect(queryByRole(byId("help"), "dialog")).toBeNull();

    // Second right-click on (2, 0) commits the move.
    helpHandler!(2, 0);
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 2, y: 0 }));
    expect(queryByRole(byId("help"), "dialog")).toBeNull();
  });

  it("gives no order and opens nothing on a right click on the selected unit's own tile", async () => {
    await mystMap().pick(3, 0);
    expect(mystMap().selected()).toBeDefined();

    helpHandler!(3, 0);
    await new Promise((r) => setTimeout(r, 50));
    expect(queryByRole(byId("unit-window"), "dialog")).toBeNull();
    expect(mystMap().preview()).toBeNull();
  });

  it("commits a move into a friendly town on second right-click", async () => {
    await mystMap().pick(3, 0);
    helpHandler!(4, 1);
    await waitFor(() => expect(mystMap().preview()).not.toBeNull());

    helpHandler!(4, 1);
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 4, y: 1 }));
    expect(queryByRole(byId("city"), "dialog")).toBeNull();
  });

  it("queues a GoTo order into a friendly town when the unit has insufficient moves left (NoMovePoints)", async () => {
    const unit = mystMap().pieces().units.find((u) => u.mine && u.x === 3 && u.y === 0)!;
    // Move to (2, 0) and back or spend moves so moves_left === 0.
    await mystMap().pick(3, 0);
    await mystMap().pick(2, 0);
    await mystMap().pick(2, 0);
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 2, y: 0 }));

    // Force remaining moves to 0 by moving again or check summary; if still > 0, move to (1, 0).
    let row = (await core.seatSummary(0)).units.find((u) => u.id === unit.id)!;
    if (row.moves_left > 0) {
      await mystMap().pick(2, 0);
      await mystMap().pick(1, 0);
      await mystMap().pick(1, 0);
      await waitFor(() => expect(mystMap().unit()).toEqual({ x: 1, y: 0 }));
    }

    const pos = mystMap().unit()!;
    await mystMap().pick(pos.x, pos.y);
    await mystMap().pick(4, 1);
    await waitFor(() => expect(mystMap().preview()).not.toBeNull());
    await mystMap().pick(4, 1);

    await waitFor(async () => {
      const updated = (await core.seatSummary(0)).units.find((u) => u.id === unit.id);
      expect(updated?.standing_order?.t).toBe("GoTo");
    });
  });

  it("cancels path preview on first release() and deselects on second release()", async () => {
    await mystMap().pick(3, 0);
    await mystMap().pick(4, 1);
    expect(mystMap().preview()).not.toBeNull();

    demo.handle()!.release();
    expect(mystMap().preview()).toBeNull();
    expect(mystMap().selected()).toBeDefined();

    demo.handle()!.release();
    expect(mystMap().selected()).toBeUndefined();
  });
});

describe("the mouse: left chooses, right moves", () => {
  beforeEach(() => void byId("map").dispatchEvent(new PointerEvent("pointerdown", { pointerType: "mouse", bubbles: true })));

  it("lets the group go on a left click elsewhere, without moving it or showing a way", async () => {
    await mystMap().pick(3, 0);
    expect(mystMap().selected()).toBeDefined();
    await mystMap().pick(1, 0);
    expect(mystMap().selected()).toBeUndefined();
    expect(mystMap().preview()).toBeNull();
    expect(mystMap().pieces().units.some((u) => u.mine && u.x === 3 && u.y === 0)).toBe(true);
  });

  it("chooses another own unit at once and leaves the first one's Patrol alone", async () => {
    expect((await demo.handle()!.command(builders.Spawn({ x: 1, y: 0 }))).t).toBe("Ok");
    const first = mystMap().pieces().units.find((u) => u.mine && u.x === 3 && u.y === 0)!;
    const other = mystMap().pieces().units.find((u) => u.mine && u.x === 1 && u.y === 0)!;
    expect((await demo.handle()!.command(builders.UnitOrder({ units: [first.id], order: { t: "Patrol" } }))).t).toBe("Ok");
    await mystMap().pick(3, 0);
    await mystMap().pick(1, 0);
    expect(mystMap().selected()?.id).toBe(other.id);
    expect((await core.seatSummary(0)).units.find((u) => u.id === first.id)?.standing_order).toEqual({ t: "Patrol" });
  });

  it("opens a town with one click and chooses the units in it, also from another group", async () => {
    expect((await demo.handle()!.command(builders.Spawn({ x: 4, y: 1 }))).t).toBe("Ok");
    const inside = mystMap().pieces().units.find((u) => u.mine && u.x === 4 && u.y === 1)!;
    await mystMap().pick(3, 0);
    await mystMap().pick(4, 1);
    expect(mystMap().selected()?.id).toBe(inside.id);
    await waitFor(() => expect(queryByRole(byId("city"), "dialog")).not.toBeNull());
  });

  it("keeps the group on a click on its own square, moves at once on the right button, and opens an empty own town", async () => {
    await mystMap().pick(3, 0);
    await mystMap().pick(3, 0);
    expect(mystMap().selected()).toBeDefined();
    helpHandler!(2, 0);
    await waitFor(() => expect(mystMap().pieces().units.some((u) => u.mine && u.x === 2 && u.y === 0)).toBe(true));
    await mystMap().pick(4, 1);
    expect(mystMap().selected()).toBeUndefined();
    await waitFor(() => expect(queryByRole(byId("city"), "dialog")).not.toBeNull());
  });
});

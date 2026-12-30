// The route under the mouse, and the right click that walks it at once.
import { configure, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { builders, type CoreSetup } from "client-sdk";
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
let hover: (x: number, y: number) => void;
let leave: () => void;
let walk = 0;
let drawn: { path?: readonly unknown[]; look?: { turns: readonly number[]; hostile?: boolean; faint?: boolean } };
let helpHandler: ((x: number, y: number) => void) | undefined;

beforeEach(async () => {
  document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
    <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
  drawn = {};
  walk = 0;
  helpHandler = undefined;
  const surfaces: Surfaces = {
    map: async (host): Promise<MapSurface> => {
      const base = await nodeSurfaces.map(host);
      const surface = {
        ...base,
        onHover: (handler: typeof hover, gone: typeof leave) => {
          hover = handler;
          leave = gone;
        },
        walkLeft: () => walk,
        setPath: (path, look) => void (drawn = { path, look }),
        onHelp: (handler) => {
          helpHandler = handler;
        },
      } satisfies MapSurface & { onHover: unknown };
      return surface;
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

const mouse = (pointerType: string): void => {
  byId("map").dispatchEvent(Object.assign(new Event("pointermove", { bubbles: true }), { pointerType }));
};

describe("the route under the mouse", () => {
  it("shows the route while a unit is selected, and takes it away when the mouse leaves", async () => {
    mouse("mouse");
    hover(5, 0);
    expect(drawn.path).toBeUndefined();
    await mystMap().pick(3, 0);
    hover(4, 0);
    await waitFor(() => expect(drawn).toMatchObject({ path: [{ x: 3 }, { x: 4 }], look: { turns: [0, 0], hostile: false, faint: true } }));
    // Nothing is decided yet: Escape and the orders see no target.
    expect(mystMap().preview()).toBeNull();
    leave();
    expect(drawn.path).toBeUndefined();
  });

  it("shows the way a unit is already on like the way of a move, with its turns", async () => {
    mouse("mouse");
    await mystMap().pick(3, 0);
    const id = mystMap().selected()!.id;
    // Two half points buy one plain step a turn.
    helpHandler!(6, 0);
    await waitFor(async () => expect((await core.seatSummary(0)).units.find((u) => u.id === id)?.standing_order?.t).toBe("GoTo"));
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 4, y: 0 }));
    await waitFor(() => expect(mystMap().selected()).toBeUndefined());
    await mystMap().pick(4, 0);
    await waitFor(() => expect(drawn).toMatchObject({ path: [{ x: 4 }, { x: 5 }, { x: 6 }], look: { turns: [0, 1, 2] } }));
  });

  it("walks at once on a right click", async () => {
    mouse("mouse");
    await mystMap().pick(3, 0);
    helpHandler!(4, 0);
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 4, y: 0 }));
  });

  it("attacks at once on a right click on an enemy", async () => {
    mouse("mouse");
    await mystMap().pick(3, 0);
    // The enemy stands on (3, 1).
    helpHandler!(3, 1);
    await waitFor(async () => expect(await core.battleView(0)).not.toBeNull());
  });

  it("shows an enemy's window on one left click and keeps the chosen unit chosen", async () => {
    const dialog = (): Element | null => byId("unit-window").querySelector('[role="dialog"]');
    mouse("mouse");
    await mystMap().pick(3, 1);
    await waitFor(() => expect(dialog()).not.toBeNull());
    // The second half of a double click falls on the backdrop and closes nothing; a click of its own does.
    byId("unit-window").dispatchEvent(new MouseEvent("click", { detail: 2 }));
    expect(dialog()).not.toBeNull();
    byId("unit-window").dispatchEvent(new MouseEvent("click", { detail: 1 }));
    await waitFor(() => expect(dialog()).toBeNull());
    // The right button only orders: with nobody chosen it shows nothing.
    helpHandler!(3, 1);
    await new Promise((r) => setTimeout(r, 50));
    expect(dialog()).toBeNull();

    await mystMap().pick(3, 0);
    await mystMap().pick(3, 1);
    await waitFor(() => expect(dialog()).not.toBeNull());
    expect(mystMap().selected()).toBeDefined();
    expect(await core.battleView(0)).toBeNull();
  });

  it("asks once more before an attack that could break a treaty", async () => {
    const real = core.magicView.bind(core);
    core.magicView = async (seat) => {
      const view = await real(seat);
      return view && { ...view, rivals: [{ ...view.rivals[0]!, id: 99, treaty: 1 }] };
    };
    await demo.handle()!.refresh();
    mouse("mouse");
    await mystMap().pick(3, 0);
    helpHandler!(3, 1);
    await waitFor(() => expect(drawn.look).toMatchObject({ hostile: true, faint: false }));
    expect(await core.battleView(0)).toBeNull();
    helpHandler!(3, 1);
    await waitFor(async () => expect(await core.battleView(0)).not.toBeNull());
  });

  it("gives no order when the held right button comes back to the stack's own square", async () => {
    mouse("mouse");
    await mystMap().pick(3, 0);
    helpHandler!(3, 0);
    await new Promise((r) => setTimeout(r, 50));
    expect(mystMap().unit()).toEqual({ x: 3, y: 0 });
    expect(mystMap().selected()).toBeDefined();
    expect(byId("unit-window").querySelector('[role="dialog"]')).toBeNull();
  });

  it("takes the next click as the target once Go to is pressed; Escape takes that back", async () => {
    mouse("mouse");
    await mystMap().pick(3, 0);
    const go = (): HTMLElement => byId("screen").querySelector<HTMLElement>('[data-order="GoTo"]')!;
    await waitFor(() => expect(go()).not.toBeNull());
    go().click();
    await waitFor(() => expect(go().getAttribute("aria-pressed")).toBe("true"));
    demo.handle()!.release();
    await waitFor(() => expect(go().getAttribute("aria-pressed")).toBe("false"));
    expect(mystMap().selected()).toBeDefined();
    go().click();
    await waitFor(() => expect(go().getAttribute("aria-pressed")).toBe("true"));
    await mystMap().pick(4, 0);
    expect(mystMap().unit()).toEqual({ x: 4, y: 0 });
  });

  it("goes on to the next unit once one has used up its moves, and to the first one when a turn begins", async () => {
    expect((await demo.handle()!.command(builders.Spawn({ x: 1, y: 0 }))).t).toBe("Ok");
    const other = mystMap().pieces().units.find((u) => u.mine && u.x === 1 && u.y === 0)!;
    mouse("mouse");
    await mystMap().pick(3, 0);
    const first = mystMap().selected()!.id;
    helpHandler!(4, 0);
    await waitFor(() => expect(mystMap().selected()?.id).toBe(other.id));
    helpHandler!(2, 0);
    // Nobody is left: nothing is chosen.
    await waitFor(() => expect(mystMap().selected()).toBeUndefined());
    await demo.handle()!.command(builders.EndTurn());
    await waitFor(() => expect([first, other.id]).toContain(mystMap().selected()?.id));
  });

  it("keeps the stack chosen while it walks and while a button aims for it, then goes on", async () => {
    expect((await demo.handle()!.command(builders.Spawn({ x: 1, y: 0 }))).t).toBe("Ok");
    const other = mystMap().pieces().units.find((u) => u.mine && u.x === 1 && u.y === 0)!;
    const button = (type: string, buttons: number): void => void byId("map").dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerType: "mouse", buttons }));
    mouse("mouse");
    await mystMap().pick(3, 0);
    const first = mystMap().selected()!.id;
    walk = 150;
    helpHandler!(4, 0);
    await waitFor(() => expect(mystMap().selected()).toMatchObject({ id: first, x: 4 }));
    button("pointerdown", 2);
    await new Promise((r) => setTimeout(r, 400));
    expect(mystMap().selected()?.id).toBe(first);
    button("pointerup", 0);
    await waitFor(() => expect(mystMap().selected()?.id).toBe(other.id));
  });

  it("shows the route first on a long press, which has no hover", async () => {
    mouse("touch");
    await mystMap().pick(3, 0);
    helpHandler!(4, 0);
    await waitFor(() => expect(mystMap().preview()).not.toBeNull());
    expect(mystMap().unit()).toEqual({ x: 3, y: 0 });
  });
});

describe("the land of a town the chosen settlers could found", () => {
  const land = (): HTMLElement => document.querySelector<HTMLElement>(".site-land")!;
  const site = (x: number, more: object) => ({ plane: 0, x, y: 0, explored: true, terrain: 1, special: 0, can_found: true, max_size: 9, blocker: null, land: [{ dx: 0, dy: 0, terrain: 1, special: 0, excluded: false, food_tenths: 5, production_pct: 3, gold_pct: 0, power: 0 }, { dx: 1, dy: 0, terrain: 1, special: 0, excluded: false, food_tenths: 5, production_pct: 3, gold_pct: 0, power: 0 }], production_pct: 6, gold_pct: 0, ...more });

  it("follows the mouse, says why no town can stand there, and goes with the settlers", async () => {
    const ask = core.seatSummary.bind(core);
    const id = mystMap().pieces().units.find((u) => u.mine && u.x === 3 && u.y === 0)!.id;
    core.seatSummary = async (seat) => {
      const summary = await ask(seat);
      return { ...summary, units: summary.units.map((u) => (u.id === id ? { ...u, actions: [{ t: "Build" }] } : u)) } as typeof summary;
    };
    core.tileInfo = async (_seat, _plane, x) => site(x, x === 5 ? { can_found: false, max_size: null, blocker: { t: "TooCloseToCity", unit: 0 }, land: [], production_pct: 0 } : {}) as unknown as Awaited<ReturnType<typeof core.tileInfo>>;
    await demo.handle()!.refresh();
    expect(land().textContent).toBe("");

    mouse("mouse");
    await mystMap().pick(3, 0);
    await waitFor(() => expect(land().querySelector('[data-site="true"]')?.textContent).toContain("+6%"));
    expect(land().querySelectorAll(".town-land-outer")).toHaveLength(6);
    hover(5, 0);
    await waitFor(() => expect(land().querySelector('[data-site="false"]')).not.toBeNull());
    expect(land().querySelectorAll("polyline")).toHaveLength(0);
    leave();
    await waitFor(() => expect(land().querySelector('[data-site="true"]')).not.toBeNull());
    demo.handle()!.letGo();
    await waitFor(() => expect(land().textContent).toBe(""));
  });

  it("still previews the site when the settlers have zero moves left", async () => {
    const ask = core.seatSummary.bind(core);
    const id = mystMap().pieces().units.find((u) => u.mine && u.x === 3 && u.y === 0)!.id;
    core.seatSummary = async (seat) => {
      const summary = await ask(seat);
      return {
        ...summary,
        units: summary.units.map((u) => (u.id === id ? { ...u, moves_left: 0, actions: [], build_blocker: undefined, founds_city: true } : u)),
      } as typeof summary;
    };
    core.tileInfo = async (_seat, _plane, x) => site(x, {}) as unknown as Awaited<ReturnType<typeof core.tileInfo>>;
    await demo.handle()!.refresh();

    mouse("mouse");
    await mystMap().pick(3, 0);
    await waitFor(() => expect(land().querySelector('[data-site="true"]')?.textContent).toContain("+6%"));
    expect(land().querySelectorAll(".town-land-outer")).toHaveLength(6);
    demo.handle()!.letGo();
    await waitFor(() => expect(land().textContent).toBe(""));
  });
});

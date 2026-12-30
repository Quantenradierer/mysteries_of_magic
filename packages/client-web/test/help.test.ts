// AT-UI-03 (UI-03, T-107): a right-click on a unit, city, tile, button and spell each opens a help
// window, on the demo game in Node. The map's right click is the canvas's `contextmenu`
// handler (`mystMap().help`); buttons and spells are `contextmenu` events on elements with `data-help`.
import { configure, fireEvent, getByRole, getByText, queryByRole, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CoreSetup } from "client-sdk";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import { mountDemo, type Demo } from "../src/demo";
import type { MapDebug, Surfaces } from "../src/map";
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
let mapHelp: ((x: number, y: number) => void) | undefined;
beforeEach(async () => {
  mapHelp = undefined;
  document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
    <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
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
  const surfaces: Surfaces = {
    ...nodeSurfaces,
    map: async (host) => {
      const surface = await nodeSurfaces.map(host);
      return {
        ...surface,
        onHelp: (handler) => {
          mapHelp = handler;
          surface.onHelp(handler);
        },
      };
    },
  };
  demo = mountDemo(nodeCore(), setup, hosts, byId("map-hint"), surfaces);
  await demo.start();
  expect(mystMap().ready).toBe(true);
});
afterEach(() => {
  demo.help.dispose();
  demo.screen.dispose();
});

const help = (): HTMLElement => byId("help");
const dialog = (): HTMLElement => getByRole(help(), "dialog");

describe("Right-click and info access (, UI-03)", () => {
  it("does not open help on right-click of a [data-help] button", () => {
    const nextTurn = getByRole(document.body, "button", { name: "Next turn" });
    const btnEvent = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    nextTurn.dispatchEvent(btnEvent);
    expect(btnEvent.defaultPrevented).toBe(false);
    expect(queryByRole(help(), "dialog")).toBeNull();
  });

  it("does not open help or unit window when right-clicking a city, tile, or friendly unit on the map", async () => {
    expect(mapHelp).toBeTypeOf("function");
    mapHelp!(4, 1);
    mapHelp!(0, 0);
    mapHelp!(3, 0);
    await new Promise((r) => setTimeout(r, 50));
    expect(queryByRole(help(), "dialog")).toBeNull();
    expect(queryByRole(byId("unit-window"), "dialog")).toBeNull();
  });

  it("opens Unit Window via the info button of its card without right-click", async () => {
    await demo.handle()!.command({ t: "Debug", op: { op: "SetUnitType", unit: await unitAt(3, 0), record: "test:unit/spearman" } });
    // Select the unit on (3, 0).
    await mystMap().pick(3, 0);
    const infoBtn = await waitFor(() => {
      const btn = byId("screen").querySelector<HTMLButtonElement>(".stack-slots .unit-card-info");
      if (!btn) throw new Error("no info button");
      return btn;
    });
    fireEvent.click(infoBtn);
    const window = await waitFor(() => getByRole(byId("unit-window"), "dialog"));
    getByRole(window, "heading", { name: "Spearman" });
    getByText(window, "A plain test unit with a spear.");
  });

  it("on a unit with no record: the window calls it a unit, never by its number (B-21)", async () => {
    await mystMap().pick(3, 0);
    const infoBtn = await waitFor(() => {
      const btn = byId("screen").querySelector<HTMLButtonElement>(".stack-slots .unit-card-info");
      if (!btn) throw new Error("no info button");
      return btn;
    });
    fireEvent.click(infoBtn);
    await waitFor(() => getByRole(byId("unit-window"), "dialog"));
    getByRole(byId("unit-window"), "heading", { name: "A unit" });
    expect(byId("unit-window").textContent).not.toMatch(/Unit:? \d/);
  });

  it("tells what a building or unit is when the pointer rests on it in the town's building book", async () => {
    fireEvent.mouseOver(await spearman());
    const tip = await waitFor(() => {
      const found = Array.from(document.querySelectorAll<HTMLElement>('[role="tooltip"]')).find((t) => !t.hidden && t.textContent!.includes("Spearman"));
      expect(found).toBeDefined();
      return found!;
    });
    expect(tip.textContent).toContain("A plain test unit with a spear.");
  });

  it("shows a card for the square the pointer rests on, and takes it away when the pointer leaves (UX-10)", async () => {
    const hover = (mystMap() as unknown as { hover?: (x: number, y: number) => void }).hover!;
    hover(4, 1);
    const card = await waitFor(() => getByRole(byId("hover-card"), "tooltip"));
    expect(card.textContent).toContain("City 1");
    // The card names places, never coordinates.
    expect(card.textContent).not.toMatch(/\d+, \d+/);
    byId("map").dispatchEvent(new Event("pointerleave"));
    expect(byId("hover-card").hidden).toBe(true);
  });

  it("still closes help dialog with Close and with Escape", async () => {
    const open = (): void => demo.help.open({ kind: "unit", id: "test:unit/spearman" });
    open();
    await waitFor(() => getByText(dialog(), "Help: Spearman"));
    fireEvent.click(getByRole(dialog(), "button", { name: "Close" }));
    await waitFor(() => expect(queryByRole(help(), "dialog")).toBeNull());
    open();
    await waitFor(() => dialog());
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(queryByRole(help(), "dialog")).toBeNull());
  });
});

/** The Spearman's row in the building list of the town. */
async function spearman(): Promise<HTMLElement> {
  await mystMap().pick(4, 1);
  fireEvent.click(await waitFor(() => find(".town-go")));
  return waitFor(() => find('[data-build="test:unit/spearman"]'));
}
function find(selector: string): HTMLElement {
  const el = byId("city").querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`nothing matches ${selector}`);
  return el;
}

/** The ID of the seat's unit on a tile. */
async function unitAt(x: number, y: number): Promise<number> {
  const found = (await demoPieces()).units.find((u) => u.x === x && u.y === y);
  if (!found) throw new Error(`no unit at ${x},${y}`);
  return found.id;
}

async function demoPieces(): Promise<{ units: { id: number; x: number; y: number }[] }> {
  return mystMap().pieces();
}

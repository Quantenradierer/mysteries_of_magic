// The main screen on the demo game (AT-UI-01, AT-UI-02, UI-04, UI-07; T-106a, T-106b), in Node
//: the page's own `mountDemo` wiring over the shipped WASM game module. The keys go to
// the screen's own listener, as the page's `keydown` events do.
import { configure, fireEvent, getByRole, queryByRole, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Command, CoreSetup } from "client-sdk";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import { mountScreen } from "ui";
import { mountDemo, type Demo } from "../src/demo";
import type { MapDebug } from "../src/map";
import { closeCores, nodeCore, nodeSurfaces } from "./node-core";
import { orderFirstBuild } from "./town";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

const mystMap = (): MapDebug => (window as unknown as { mystMap: MapDebug }).mystMap;
function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`no element #${id}`);
  return el;
}

let demo: Demo;
let opened = 0;
let saved = 0;
let stored: Record<string, string> = {};

let core: ReturnType<typeof nodeCore>;
beforeEach(async () => {
  document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
    <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
  opened = 0;
  saved = 0;
  stored = {};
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
  demo = mountDemo(core, setup, hosts, byId("map-hint"), nodeSurfaces, {
    onGame: () => void opened++,
    onSave: async () => void saved++,
    onKeys: (overrides) => void (stored = overrides as Record<string, string>),
  });
  await demo.start();
  expect(mystMap().ready).toBe(true);
});
afterEach(() => demo.screen.dispose());

const body = (): HTMLElement => document.body;
const key = (k: string, extra: { altKey?: boolean } = {}): boolean => demo.screen.press({ key: k, ...extra });
// T-882: command replies appear as toasts in the notification region; save status still uses the sidebar line.
const message = (): string => byId("toasts").textContent || document.getElementById("screen-message")?.textContent || "";

const total = (name: string): string => byId(`totals-${name}`).querySelector("button")!.getAttribute("aria-label")!;

describe("AT-UI-01: the main screen shows gold, mana and food totals with their change, and Next turn", () => {
  it("fills the totals from the core and updates them after a turn", async () => {
    await waitFor(() => expect(total("gold")).toMatch(/^Gold: \d+ \([+-]\d+ per turn\)$/));
    expect(total("mana")).toMatch(/^Mana: \d+ \([+-]\d+ per turn\)$/);
    expect(total("food")).toMatch(/^Food: [+-]\d+ per turn$/);
    expect(getByRole(body(), "img", { name: "Minimap of explored territory" })).toBeTruthy();
    const turn = byId("turn-status").textContent;
    await orderFirstBuild(core, demo);
    await waitFor(() => expect(document.querySelector(".waiting")).not.toBeNull());
    const btn = body().querySelector<HTMLButtonElement>(".next-turn button")!;
    for (let i = 0; i < 20 && btn.dataset.turnStep !== "turn"; i++) {
      fireEvent.click(btn);
      await new Promise((r) => setTimeout(r, 0));
    }
    fireEvent.click(btn);
    await waitFor(() => expect(byId("turn-status").textContent).not.toBe(turn));
    expect(message()).toBe("");
    // The turn moved on; the totals are read again from the core.
    await waitFor(() => expect(total("gold")).toMatch(/^Gold: \d+ \([+-]\d+ per turn\)$/));
  });
});

describe("AT-UI-02: each top bar button opens its screen or acts", () => {
  it("opens the Game menu and the realm's screens, and says nothing of a second plane in a world with one (UX-32)", async () => {
    fireEvent.click(getByRole(body(), "button", { name: "Game" }));
    expect(opened).toBe(1);
    for (const name of ["Cities", "Armies", "Spells", "Magic", "Wizards"]) {
      const button = Array.from(body().querySelectorAll<HTMLButtonElement>("nav.topbar button")).find((b) => b.textContent?.trim() === name)!;
      fireEvent.click(button);
      await waitFor(() => expect(button.getAttribute("aria-pressed")).toBe("true"));
    }
    expect(mystMap().plane()).toBe(0);
    expect(document.getElementById("plane-switch")).toBeNull();
    expect(byId("screen").textContent).not.toMatch(/Solarius|Lunarius/);
  });
});

describe("UI-04: the keyboard", () => {
  it("scrolls the map with Arrows and WASD, cycles units with Tab/N, and ends the turn with Enter; Space goes to what waits", async () => {
    expect(mystMap().origin()).toEqual({ x: 0, y: 0 });
    key("ArrowRight");
    key("ArrowDown");
    expect(mystMap().origin()).toEqual({ x: 1, y: 1 });
    key("d");
    key("s");
    expect(mystMap().origin()).toEqual({ x: 2, y: 2 });
    key("a");
    key("w");
    expect(mystMap().origin()).toEqual({ x: 1, y: 1 });
    key("End");
    expect(mystMap().origin().x).toBe(40);
    key("Home");
    key("PageDown");
    expect(mystMap().origin()).toEqual({ x: 0, y: 15 });
    key("PageUp");
    expect(mystMap().origin().y).toBe(1);

    await orderFirstBuild(core, demo);
    const turn = byId("turn-status").textContent;
    key("Enter");
    await waitFor(() => expect(byId("turn-status").textContent).not.toBe(turn));
    // Tab / N cycles to the next idle unit.
    expect(key("n")).toBe(true);
    await waitFor(() => expect(mystMap().selected()).toBeDefined());
    key("c");
    // Centred on the unit at (3, 0): the window's origin is the unit less half the window, y at the edge.
    expect(mystMap().origin()).toEqual({ x: -7, y: 0 });
    // Escape releases the selected unit, then Space goes to what waits (UX-01) instead of ending the turn.
    expect(key("Escape")).toBe(true);
    await waitFor(() => expect(mystMap().selected()).toBeUndefined());
    const turnBeforeSpace = byId("turn-status").textContent;
    expect(key(" ")).toBe(true);
    await waitFor(() => expect(mystMap().selected() !== undefined || byId("city").childElementCount > 0).toBe(true));
    expect(byId("turn-status").textContent).toBe(turnBeforeSpace);
  });

  it("passes for the chosen unit with Space, without ending the turn", async () => {
    await mystMap().pick(3, 0);
    await waitFor(() => expect(body().querySelector(".order-buttons")).not.toBeNull());
    const { id } = mystMap().selected()!;
    const turn = byId("turn-status").textContent;
    expect(key(" ")).toBe(true);
    await waitFor(async () => expect((await core.seatSummary(0)).units.find((u) => u.id === id)?.turn_order?.t).toBe("Done"));
    await waitFor(() => expect(mystMap().selected()?.id).not.toBe(id));
    expect(byId("turn-status").textContent).toBe(turn);
  });

  it("gives orders from the keys Z, F and R to the selected unit, and ignores them with none", async () => {
    expect(key("f")).toBe(false);
    await mystMap().pick(3, 0);
    await waitFor(() => expect(body().querySelector(".order-buttons")).not.toBeNull());
    // The card shows the order; no message says so again (B-12).
    for (const [k, status] of [["z", null], ["r", "Patrol"], ["f", null]] as const) {
      expect(key(k)).toBe(true);
      if (status) await waitFor(() => expect(body().querySelector(`.stack-slots [aria-label="${status}"]`), status).not.toBeNull());
    }
    expect(message()).toBe("");
  });

  it("opens Magic on M, Spells on K, closes screens on Escape, and saves on F10", async () => {
    key("m");
    await waitFor(() => expect(getByRole(body(), "button", { name: "Magic" }).getAttribute("aria-pressed")).toBe("true"));
    key("Escape");
    await waitFor(() => expect(getByRole(body(), "button", { name: "Magic" }).getAttribute("aria-pressed")).toBe("false"));
    key("k");
    await waitFor(() => expect(getByRole(body(), "button", { name: "Spells" }).getAttribute("aria-pressed")).toBe("true"));
    key("F10");
    await waitFor(() => expect(message()).toContain("Saved to the Continue slot."));
    expect(saved).toBe(1);
  });

  it("applies key overrides via setKeys and omits the standalone sidebar Keys button (UI-04, T-907)", async () => {
    expect(body().querySelector('button')).toBeTruthy();
    expect(Array.from(body().querySelectorAll("button")).some((b) => b.textContent?.trim() === "Keys")).toBe(false);
    await orderFirstBuild(core, demo);
    demo.screen.setKeys({ nextTurn: "t" });
    expect(key("Enter")).toBe(false);
    const turn = byId("turn-status").textContent;
    expect(key("t")).toBe(true);
    await waitFor(() => expect(byId("turn-status").textContent).not.toBe(turn));
    // Clearing bindings restores the default Enter hotkey.
    demo.screen.setKeys({});
    expect(key("t")).toBe(false);
    expect(key("Enter")).toBe(true);
  });

  it("leaves keys alone in a text field", async () => {
    const input = document.createElement("input");
    body().append(input);
    expect(demo.screen.press({ key: "n", target: input })).toBe(false);
  });

  it("sends a Debug command for the debug shortcut in a debug game only", async () => {
    if (!session.debug) return;
    await waitFor(() => expect(total("gold")).toMatch(/^Gold: /));
    const gold = (): number => Number(/Gold: ([\d,]+)/.exec(total("gold"))![1]!.replaceAll(",", ""));
    const before = gold();
    expect(key("g", { altKey: true })).toBe(true);
    await waitFor(() => expect(gold()).toBe(before + 10_000));
  });
});

describe("UI-07: the context button", () => {
  it("shows no context button for the demo's plain unit", async () => {
    await mystMap().pick(3, 0);
    await waitFor(() => expect(body().querySelector(".order-buttons")).not.toBeNull());
    expect(queryByRole(byId("screen"), "button", { name: /^Build/ })).toBeNull();
    expect(queryByRole(byId("screen"), "button", { name: /^Meld/ })).toBeNull();
    expect(key("b")).toBe(false);
  });
});

describe("AT-UI-06: the context button follows what the core accepts for the unit", () => {
  // A screen on its own, given the selection the page would pass for settlers and for a melding spirit.
  const withUnit = async (actions: { t: "Build" | "Purify" | "Meld" }[]) => {
    const sent: Command[] = [];
    const host = document.createElement("div");
    body().append(host);
    const screen = mountScreen(host, async (cmd) => (sent.push(cmd), { t: "Ok", events: [], hash: "0" } as never), { keys: document });
    screen.update({ unit: { id: 9, x: 2, y: 2, mine: true, plane: 0 }, actions });
    await waitFor(() => getByRole(host, "button", { name: /^Sentry/ }));
    return { sent, screen, host };
  };

  it("settlers show Build [B]; the button and the key found a city", async () => {
    const { sent, screen, host } = await withUnit([{ t: "Build" }]);
    fireEvent.click(await waitFor(() => getByRole(host, "button", { name: "Build [B]" })));
    expect(screen.press({ key: "b" })).toBe(true);
    expect(sent).toEqual([{ t: "UnitFoundCity", unit: 9 }, { t: "UnitFoundCity", unit: 9 }]);
    expect(screen.press({ key: "e" })).toBe(false);
    screen.dispose();
  });

  it("founding opens the naming dialog with the default; OK sends CityRename (T-844)", async () => {
    const sent: Command[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    const reply = {
      t: "Ok",
      events: [
        { kind: { t: "OutpostFounded", city: 31 }, visibility: "All" },
        { kind: { t: "CityRenamed", city: 31, name: "Aldermoor" }, visibility: "All" },
      ],
      hash: "0",
    };
    const screen = mountScreen(host, async (cmd) => (sent.push(cmd), reply as never), { keys: document });
    screen.update({ unit: { id: 9, x: 2, y: 2, mine: true, plane: 0 }, actions: [{ t: "Build" }] });
    fireEvent.click(await waitFor(() => getByRole(host, "button", { name: "Build [B]" })));
    const input = (await waitFor(() => getByRole(host, "textbox"))) as HTMLInputElement;
    expect(input.value).toBe("Aldermoor");
    expect(input.closest('.sub-layer .sub-dialog[data-sub="naming"]')).not.toBeNull();
    expect(input.closest(".sidebar")).toBeNull();
    fireEvent.change(input, { target: { value: "Zorn" } });
    fireEvent.click(getByRole(host, "button", { name: "OK" }));
    await waitFor(() => expect(queryByRole(host, "textbox")).toBeNull());
    expect(sent).toEqual([{ t: "UnitFoundCity", unit: 9 }, { t: "CityRename", city: 31, name: "Zorn" }]);
    screen.dispose();
    host.remove();
  });

  it("Esc in the naming dialog keeps the default name (T-844)", async () => {
    const sent: Command[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    const reply = {
      t: "Ok",
      events: [
        { kind: { t: "OutpostFounded", city: 32 }, visibility: "All" },
        { kind: { t: "CityRenamed", city: 32, name: "Brinehold" }, visibility: "All" },
      ],
      hash: "0",
    };
    const screen = mountScreen(host, async (cmd) => (sent.push(cmd), reply as never), { keys: document });
    screen.update({ unit: { id: 9, x: 2, y: 2, mine: true, plane: 0 }, actions: [{ t: "Build" }] });
    fireEvent.click(await waitFor(() => getByRole(host, "button", { name: "Build [B]" })));
    const input = await waitFor(() => getByRole(host, "textbox"));
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(queryByRole(host, "textbox")).toBeNull());
    expect(sent).toEqual([{ t: "UnitFoundCity", unit: 9 }]);
    screen.dispose();
    host.remove();
  });

  it("a spirit on a cleared node shows Meld, and a corrupted tile Purify", async () => {
    const meld = await withUnit([{ t: "Meld" }]);
    await waitFor(() => getByRole(meld.host, "button", { name: "Meld [E]" }));
    expect(queryByRole(meld.host, "button", { name: /^Build/ })).toBeNull();
    meld.screen.press({ key: "e" });
    expect(meld.sent).toEqual([{ t: "Meld", unit: 9 }]);
    meld.screen.dispose();
    const purify = await withUnit([{ t: "Purify" }]);
    await waitFor(() => getByRole(purify.host, "button", { name: "Purify [U]" }));
    purify.screen.press({ key: "u" });
    expect(purify.sent).toEqual([{ t: "UnitOrder", units: [9], order: { t: "Purify" } }]);
    purify.screen.dispose();
  });
});

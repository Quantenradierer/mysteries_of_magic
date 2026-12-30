// AT-UNT-02 (UNT-02, LP-05; T-107a): right-click on an enchanted veteran test unit shows its stats
// with their maths, its enchantments, its experience and its abilities, each with help. On the demo
// game in Node: the stats, level and abilities are the core's `UnitView`.
import { configure, fireEvent, getByRole, getByText, queryByRole, queryByText, waitFor, within } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CoreSetup } from "client-sdk";
import { builders, debugOp } from "client-sdk";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import { mountDemo, type Demo } from "../src/demo";
import type { MapDebug } from "../src/map";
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
beforeEach(async () => {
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
  demo = mountDemo(nodeCore(), setup, hosts, byId("map-hint"), nodeSurfaces);
  await demo.start();
  // An enchanted veteran: the Spearman record, 70 experience (Veteran from 60), melee 3, one enchantment.
  const unit = mystMap().pieces().units.find((u) => u.x === 3 && u.y === 0)!.id;
  const command = demo.handle()!.command;
  for (const op of [
    debugOp.setUnitType(unit, "test:unit/spearman"),
    debugOp.setUnitMelee(unit, 3),
    debugOp.setUnitComponent(unit, "core:component/experience", 70),
    debugOp.addUnitEnchantment(unit, mystMap().wizard()!, "core:spell/bless", 1),
  ]) {
    expect((await command(builders.Debug({ op }))).t).toBe("Ok");
  }
});
afterEach(() => {
  demo.help.dispose();
  demo.screen.dispose();
});

const unitWindow = (): HTMLElement => getByRole(byId("unit-window"), "dialog");
const number = (key: string): string | null => unitWindow().querySelector(`[data-number="${key}"] strong`)!.textContent;

const openSelectedUnitWindow = async (): Promise<HTMLElement> => {
  await mystMap().pick(3, 0);
  const infoBtn = await waitFor(() => {
    const btn = byId("screen").querySelector<HTMLButtonElement>(".stack-slots .unit-card-info");
    if (!btn) throw new Error("no info button");
    return btn;
  });
  fireEvent.click(infoBtn);
  return await waitFor(() => unitWindow());
};

describe("AT-UNT-02: the window of an enchanted veteran unit", () => {
  it("shows its stats, experience, enchantments and abilities", async () => {
    const window = await openSelectedUnitWindow();
    getByRole(window, "heading", { name: "Spearman" });
    getByText(window, "Veteran, 70/120 experience");
    expect(number("melee")).toBe("4");
    expect(number("defence")).toBe("3");
    getByText(window, "Bless (upkeep 1 mana)");
    getByText(window, "First Strike");
  });

  it("explains a stat step by step", async () => {
    await openSelectedUnitWindow();
    fireEvent.click(unitWindow().querySelector<HTMLButtonElement>('[data-number="melee"] button')!);
    const table = await waitFor(() => within(unitWindow()).getByRole("table"));
    // The record's 3 points, then the veteran's bonus; the total is the stat.
    getByText(table, "Unit record");
    getByText(table, "Veteran");
    expect(table.textContent).toContain("+3");
    expect(table.textContent).toContain("+1");
    getByText(unitWindow(), "Total: 4");
  });

  it("names the help topic of each ability and enchantment, for the tooltip and the long press", async () => {
    await openSelectedUnitWindow();
    const topic = (text: string) => getByText(unitWindow(), text).closest("[data-help]")?.getAttribute("data-help");
    expect(topic("First Strike")).toContain("first-strike");
    expect(topic("Bless (upkeep 1 mana)")).toContain("bless");
  });

  it("cancels its own enchantment through the core after confirmation, and closes", async () => {
    await openSelectedUnitWindow();
    fireEvent.click(getByRole(unitWindow(), "button", { name: "Cancel" }));
    const confirm = await waitFor(() => getByRole(byId("unit-window"), "dialog", { name: "Confirm" }));
    fireEvent.click(getByRole(confirm, "button", { name: "Yes" }));
    // The core ended it: the refreshed window lists none.
    await waitFor(() => expect(queryByText(unitWindow(), "Bless (upkeep 1 mana)")).toBeNull());
    fireEvent.click(getByRole(unitWindow(), "button", { name: "Close" }));
    await waitFor(() => expect(queryByRole(byId("unit-window"), "dialog")).toBeNull());
  });

  it("shows a hero's item slots when right-clicking a hero and confirms disband (T-115d)", async () => {
    const unit = mystMap().pieces().units.find((u) => u.x === 3 && u.y === 0)!.id;
    const command = demo.handle()!.command;
    await command(builders.Debug({ op: debugOp.setUnitType(unit, "test:unit/hero") }));
    await command(builders.Debug({ op: debugOp.setUnitComponent(unit, "core:component/hero", 1) }));
    await openSelectedUnitWindow();
    await waitFor(() => getByRole(byId("unit-window"), "heading", { name: "Items" }));
    expect(unitWindow().querySelectorAll("#hero-detail-items li").length).toBeGreaterThan(0);

    fireEvent.click(getByRole(unitWindow(), "button", { name: "Disband" }));
    const confirmNo = await waitFor(() => getByRole(byId("unit-window"), "dialog", { name: "Confirm" }));
    fireEvent.click(getByRole(confirmNo, "button", { name: "No" }));
    await waitFor(() => expect(queryByRole(byId("unit-window"), "dialog", { name: "Confirm" })).toBeNull());
    expect(mystMap().pieces().units.some((u) => u.id === unit)).toBe(true);

    fireEvent.click(getByRole(unitWindow(), "button", { name: "Disband" }));
    const confirmYes = await waitFor(() => getByRole(byId("unit-window"), "dialog", { name: "Confirm" }));
    fireEvent.click(getByRole(confirmYes, "button", { name: "Yes" }));
    await waitFor(() => expect(mystMap().pieces().units.some((u) => u.id === unit)).toBe(false));
  });
});

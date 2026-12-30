// The city screen on the demo game (T-108, T-108a, T-108b), in Node: the page's own
// `mountDemo` wiring over the shipped WASM game module. Every number and every refusal is the core's.
import { configure, fireEvent, getByRole, getByText, queryByRole, waitFor, within } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { builders, debugOp, type Command, type CoreSetup } from "client-sdk";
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
  await mystMap().pick(4, 1);
  // T-873: the city panel's heading is the city's own name (the demo capital), never "Selected city".
  await waitFor(() => {
    const heading = getByRole(byId("city"), "heading", { level: 2 });
    expect(heading.textContent).toBeTruthy();
    expect(heading.textContent).not.toBe("Selected city");
  });
});
afterEach(() => {
  demo.help.dispose();
  demo.screen.dispose();
});

const panel = (): HTMLElement => byId("city");
const command = (cmd: Command) => demo.handle()!.command(cmd);
const message = (): string => document.getElementById("city-message")?.textContent ?? "";
/** Presses what `selector` finds in the window, as soon as it is there and free. */
const press = async (selector: string): Promise<void> => {
  const found = await waitFor(() => {
    const el = panel().querySelector<HTMLButtonElement>(selector);
    expect(el, selector).not.toBeNull();
    expect(el!.disabled, selector).not.toBe(true);
    return el!;
  });
  fireEvent.click(found);
};
const answer = async (name: "Yes" | "No"): Promise<void> => {
  const confirm = await waitFor(() => getByRole(panel(), "dialog", { name: "Confirm" }));
  fireEvent.click(getByRole(confirm, "button", { name }));
  await waitFor(() => expect(queryByRole(panel(), "dialog", { name: "Confirm" })).toBeNull());
};
const FEWER = '[aria-label="Fewer farmers"]';
const MORE = '[aria-label="More farmers"]';
/** Opens the building list, and in it a part that is folded up. */
const openList = async (part?: string): Promise<void> => {
  if (!document.getElementById("town-book")) await press(".town-go, [data-work]");
  if (part) await press(`[data-part="${part}"]`);
};
const add = (item: string): Promise<void> => press(`[data-item="${item}"] .town-add`);
const progress = (): string => panel().querySelector("[role=progressbar]")?.getAttribute("aria-label") ?? "";

describe("T-108: citizens, resources and buildings", () => {
  it("shows farmers, workers and rebels, and the resource numbers with their explain", async () => {
    getByText(panel(), "Farmers: 2");
    getByText(panel(), "Workers: 2");
    // Nobody rebels: the row of citizens has no word on it, the number below does.
    expect(document.getElementById("city-rebels")).toBeNull();
    getByRole(panel(), "button", { name: /^Production: \+5/ });
    getByRole(panel(), "button", { name: /^Gold: \+4/ });
    // The rebel count explains like any other number, through the core.
    fireEvent.click(getByRole(panel(), "button", { name: /^Unrest: 0, Everyone works/ }));
    getByText(await waitFor(() => getByRole(panel(), "dialog", { name: "Unrest" })), "Total: 0");
  });

  it("changes the farmers between the minimum and all citizens, and shows the core's reason for a refusal", async () => {
    // The minimum for four citizens that eat one food each is two farmers (food 2 each).
    expect(panel().querySelector<HTMLButtonElement>(FEWER)!.disabled).toBe(true);
    await press(MORE);
    await waitFor(() => getByText(panel(), "Farmers: 3"));
    getByText(panel(), "Workers: 1");
    await press(MORE);
    await waitFor(() => getByText(panel(), "Farmers: 4"));
    expect(panel().querySelector<HTMLButtonElement>(MORE)!.disabled).toBe(true);
    await press(FEWER);
    await waitFor(() => getByText(panel(), "Farmers: 3"));
    expect((await command(builders.CitySetFarmers({ city: 1, farmers: 1 }))).t).toBe("Rejected");
    expect(message()).toBe("");
  });

  it("shows a building with what it does, asks confirmation, and selling it goes through the core", async () => {
    await openList("built");
    await press('[data-build="test:building/shrine"]');
    await press("[data-order=sell]");
    await answer("No");
    expect(panel().querySelector('[data-item="test:building/shrine"]')!.getAttribute("data-state")).toBe("built");
    await press("[data-order=sell]");
    await answer("Yes");
    await waitFor(() => expect(panel().querySelector('[data-item="test:building/shrine"]')?.getAttribute("data-state")).not.toBe("built"));
  });
});

describe("T-108a (AT-UI-04): garrison and enchantments", () => {
  it("shows the units in the town beside it, up to the stack limit of nine", async () => {
    for (let i = 0; i < 9; i++) expect((await command(builders.Spawn({ x: 4, y: 1 }))).t).toBe("Ok");
    // Clicking the open town again keeps it open with its units.
    await mystMap().pick(4, 1);
    expect(queryByRole(panel(), "dialog")).not.toBeNull();
    await waitFor(() => expect(byId("screen").querySelectorAll(".unit-card")).toHaveLength(9));
    expect(document.getElementById("city-garrison")).toBeNull();
  });

  it("lists the city's enchantments and cancels the seat's own through the core", async () => {
    expect(document.getElementById("city-enchantments")).toBeNull();
    await command(builders.Debug({ op: debugOp.addCityEnchantment(1, mystMap().wizard()!, "core:spell/bless", 3) }));
    await waitFor(() => getByRole(byId("city-enchantments"), "button", { name: /Bless \(upkeep 3 mana\)/ }));
    await press("#city-enchantments button");
    await answer("Yes");
    await waitFor(() => expect(document.getElementById("city-enchantments")).toBeNull());
  });
});

describe("T-108b: production, buying and other cities' views", () => {
  const gold = (): number => Number(/Gold: (\d+)/.exec(byId("totals-gold").querySelector("button")?.getAttribute("aria-label") ?? "")?.[1]);

  it("chooses production, shows its cost and turns, and buys it at the core's price", async () => {
    await command(builders.Debug({ op: debugOp.giveGold(mystMap().wizard()!, 100) }));
    await waitFor(() => expect(gold()).toBeGreaterThanOrEqual(100));
    const before = gold();
    await openList();
    await press('[data-build="test:unit/spearman"]');
    // At the city's production of 5.
    expect(panel().querySelector('[data-item="test:unit/spearman"] .town-time')!.textContent).toContain("3 turns");
    expect(panel().querySelector(".town-facts")!.textContent).toContain("12");
    await add("test:unit/spearman");
    await waitFor(() => expect(progress()).toBe("Building Spearman: 0 of 12"));
    expect(byId("city-turns").textContent).toContain("3");
    // Nothing is stored yet, so the core's empty multiple of 4 applies: 4 × 12.
    getByRole(byId("city-work"), "button", { name: "Buy for 48" });
    await press(".town-buy");
    // Paid is not "cannot be bought": the button goes, the city says what happens next (B-22).
    await waitFor(() => expect(panel().querySelector(".town-paid")).not.toBeNull());
    expect(panel().querySelector(".town-buy")).toBeNull();
    await waitFor(() => expect(gold()).toBe(before - 48));
  });

  it("refuses a buy the treasury cannot pay, with the core's reason", async () => {
    await openList();
    await add("test:unit/spearman");
    const buy = await waitFor(() => getByRole(byId("city-work"), "button", { name: "Buy for 48" }) as HTMLButtonElement);
    expect(buy.disabled).toBe(true);
    expect(buy.title).toMatch(/Need 48 gold to buy/);
    expect((await command(builders.CityBuy({ city: 1 }))).t).toBe("Rejected");
  });

  it("shows an enemy city as scouted: its owner and size only", async () => {
    const rival = (await mystMap().rival())!;
    expect((await command(builders.SetCityOwner({ city: 1, wizard: rival }))).t).toBe("Ok");
    await mystMap().pick(4, 1);
    await waitFor(() => getByText(byId("city-owner"), `A city of wizard ${rival}.`));
    getByText(panel(), "Citizens: 4");
    getByText(panel(), "You see only what a scout can: its owner and its size.");
    // None of its economy, buildings or orders are shown, and none can be given.
    for (const gone of ["#city-work", "#city-citizens", "button[data-stat]", "[data-work]", ".town-go"]) expect(panel().querySelector(gone), gone).toBeNull();
  });

  it("shows an outpost with its houses and no economy", async () => {
    await command(builders.Debug({ op: debugOp.setCityInt(1, "core:component/houses", 3) }));
    await waitFor(() => getByText(byId("city-outpost"), "An outpost with 3 houses. It grows into a city by chance each turn."));
    expect(document.getElementById("city-work")).toBeNull();
    expect(document.getElementById("city-citizens")).toBeNull();
  });
});

describe("Town job queue", () => {
  it("queues items, reorders and removes them, and starts the next one when the active build completes", async () => {
    await openList();
    await add("test:unit/spearman");
    await waitFor(() => expect(progress()).toContain("Building Spearman"));
    const waiting = (): (string | null)[] => Array.from(panel().querySelectorAll("[data-queued]")).map((li) => li.getAttribute("data-queued"));

    await add("test:building/granary");
    await waitFor(() => expect(waiting()).toEqual(["test:building/granary"]));
    await add("test:unit/spearman");
    await waitFor(() => expect(waiting()).toEqual(["test:building/granary", "test:unit/spearman"]));

    // Move Spearman forward, then take it out, leaving Test granary. The queue is the core's, so a save keeps it.
    fireEvent.keyDown(panel().querySelector('[data-queued="test:unit/spearman"] .town-chip')!, { key: "ArrowLeft" });
    await waitFor(() => expect(waiting()).toEqual(["test:unit/spearman", "test:building/granary"]));
    await press('[data-queued="test:unit/spearman"] .town-remove');
    await waitFor(() => expect(waiting()).toEqual(["test:building/granary"]));

    // End turns until the Spearman is done and the core starts the next build.
    for (let i = 0; i < 4 && !progress().includes("Test granary"); i++) await command(builders.EndTurn());
    await waitFor(() => expect(progress()).toContain("Building Test granary"));
    expect(waiting()).toEqual([]);
  });

  it("keeps selection on the town tile when units leave to explore and updates when units enter", async () => {
    const town = mystMap().pieces().cities.find((c) => c.mine && c.x === 4 && c.y === 1)!;
    const atTown = () => mystMap().pieces().units.filter((u) => u.mine && u.plane === town.plane && u.x === town.x && u.y === town.y);
    expect(atTown()).toHaveLength(0);

    // Spawn a unit in the open town: selection updates to show the unit on the town tile.
    expect((await command(builders.Spawn({ x: town.x, y: town.y }))).t).toBe("Ok");
    const initial = atTown();
    expect(initial).toHaveLength(1);
    expect(mystMap().selected()?.x).toBe(town.x);
    expect(mystMap().selected()?.y).toBe(town.y);

    // Send the unit in the town to Explore while the town panel is open, then end turn so it leaves.
    const reply = await command(builders.UnitOrder({ units: initial.map((u) => u.id), order: { t: "Explore" } }));
    expect(reply.t).toBe("Ok");
    await command(builders.EndTurn());

    // Town panel stays open, and selection must not point to units elsewhere.
    expect(panel().querySelector(".town-scroll")).not.toBeNull();
    expect(atTown()).toHaveLength(0);
    expect(mystMap().selected()).toBeUndefined();

    // Another unit enters the open town: selection updates to show it on the town tile.
    expect((await command(builders.Spawn({ x: town.x, y: town.y }))).t).toBe("Ok");
    expect(mystMap().selected()?.x).toBe(town.x);
    expect(mystMap().selected()?.y).toBe(town.y);
  });

  it("clears unit selection when leaving a town by left-clicking empty ground or closing it", async () => {
    const town = mystMap().pieces().cities.find((c) => c.mine && c.x === 4 && c.y === 1)!;
    expect((await command(builders.Spawn({ x: town.x, y: town.y }))).t).toBe("Ok");
    await mystMap().pick(town.x, town.y);
    expect(panel().querySelector(".town-scroll")).not.toBeNull();
    expect(mystMap().selected()?.x).toBe(town.x);

    // Left-clicking empty ground closes the town and selects nothing (never only the town's units).
    await mystMap().pick(0, 0);
    await waitFor(() => expect(panel().querySelector(".town-scroll")).toBeNull());
    expect(mystMap().selected()).toBeUndefined();

    // Selecting a unit in an own town opens the town alongside it.
    const unit = mystMap().pieces().units.find((u) => u.mine && u.x === town.x && u.y === town.y)!;
    demo.handle()!.selectUnit(unit.id);
    await waitFor(() => expect(panel().querySelector(".town-scroll")).not.toBeNull());
    expect(mystMap().selected()?.id).toBe(unit.id);

    // Closing the town directly also clears the unit selection.
    fireEvent.click(getByRole(panel(), "button", { name: "Close" }));
    await waitFor(() => expect(panel().querySelector(".town-scroll")).toBeNull());
    expect(mystMap().selected()).toBeUndefined();
  });
});

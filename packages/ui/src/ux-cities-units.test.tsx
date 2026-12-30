// @vitest-environment happy-dom
// The batch "cities and units" of the UX review: the player decides from reasons and complete numbers.
// UX-05 (B-10, B-14), UX-08 (B-18, B-22, B-23), UX-13, UX-16, UX-19 (B-19), B-21.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CitiesOverviewView, CityBuildInfo, CityLedgerRow, CityView, DecisionRow, OfferView, Piece, SpellRow, SpellsView } from "client-sdk";
import { setLocale } from "i18n";
import { ArmiesScreenView, mountArmiesScreen, type ArmiesData } from "./armies-screen";
import { BuildPicker, BuildQueue } from "./build-picker";
import { reasonLine } from "./build-reasons";
import { CitiesScreenView } from "./cities-screen";
import { itemEffects } from "./item-view";
import { HeroDecision, MerchantDecision } from "./offer-dialogs";
import { SpellsScreenView } from "./spells-screen";
import { UnitCard, cardUnit } from "./unit-cards";
import { unitCard } from "./unit-card.test.util";
import { numberTexts, UnitChips, UnitNumbers } from "./unit-numbers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: Root[] = [];
afterEach(async () => {
  setLocale("en");
  await act(async () => {
    while (roots.length > 0) roots.pop()!.unmount();
  });
  document.body.innerHTML = "";
});
async function mount(element: ReactElement): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(element));
  return host;
}
const press = (el: Element | null | undefined): Promise<void> => act(async () => (el as HTMLButtonElement).click());

const info = (id: string, over: Partial<CityBuildInfo> = {}): CityBuildInfo => ({
  id, cost: 40, turns: 8, ongoing: false, now: true, queue: true, built: false, unit: null, citizens: 0, upkeep: 0, effects: [], unlocks: [], leads_to: [], needs: [], barred: null, ...over,
});
const granary = info("core:building/granary", { upkeep: 1, effects: [{ kind: "food", amount: 2 }, { kind: "max_pop", amount: 2 }], leads_to: ["core:building/farmers-market"] });
const housing = info("core:building/housing", { cost: 0, turns: null, ongoing: true });
const city = {
  id: 1, name: "Larkspur", plane: 0, x: 1, y: 1, mine: true, owner: 0, race: null, outpost: false, houses: 0, population: 4, farmers: 3, farmers_min: 3, rebels: 0,
  turns: 4, buy: 80, buildings: [], enchantments: [], garrison: [], garrison_limit: 9, catchment: [], food: 0, production: 5, gold: 4, power: 0, research: 0, reserve: 0, growth: 40,
  max_pop: 8, build: null, build_cost: 0, ongoing: false, queue: [{ id: granary.id, turns: 24, ongoing: false }, { id: "core:building/library", turns: 36, ongoing: false }],
  builds: [{ id: granary.id, cost: 40, unit: false, turns: 8, ongoing: false }, { id: housing.id, cost: 0, unit: false, turns: null, ongoing: true }],
} as unknown as CityView;

describe("UX-05: one set of unit numbers", () => {
  const card = unitCard({ hp: 5, figures: 5, ranged: 2, ammo: 3, max_ammo: 8, abilities: [{ id: "test:ability/thrown", value: 3 }] });

  it("says the same numbers in the small and the full form", async () => {
    const small = await mount(createElement(UnitChips, { card }));
    const full = await mount(createElement(UnitNumbers, { card }));
    const keys = (host: HTMLElement): (string | null)[] => Array.from(host.querySelectorAll("[data-number]")).map((n) => n.getAttribute("data-number"));
    expect(keys(small)).toEqual(["figures", "health", "moves", "melee", "ranged", "defence", "resistance"]);
    expect(keys(full)).toEqual(keys(small));
    expect(numberTexts(card)).toContain("Ranged: 2 (3 of 8 shots)");
  });

  it("shows a health bar on the wounded unit only (B-10)", async () => {
    const of = (id: number, hp: number): ReactElement => createElement(UnitCard, { key: id, unit: cardUnit({ id, x: 0, y: 0, mine: true, record: "test:unit/spearman", card: unitCard({ id, hp }) } as unknown as Piece), active: false, onToggle() {} });
    const host = await mount(createElement("div", {}, of(1, 8), of(2, 5)));
    expect(Array.from(host.querySelectorAll('[role="img"][aria-label^="Health"]')).map((b) => b.getAttribute("aria-label")).filter((l) => l?.includes("of"))).toEqual(["Health 5 of 8"]);
  });
});

describe("UX-08: the build list gives reasons, and a queue", () => {
  it("says what a building does, what it leads to and costs, and calls a project ongoing (B-18)", async () => {
    expect(reasonLine(granary)).toBe("+2 food. Population limit +2. Needed for Farmers' Market. Upkeep 1 gold.");
    const host = await mount(createElement(BuildPicker, { city, infos: [granary, housing], onBuild() {}, onQueue() {} }));
    const project = host.querySelector(`[data-build="${housing.id}"]`)!;
    expect(project.textContent).toContain("ongoing");
    expect(project.textContent).not.toMatch(/\b0\b/);
  });

  it("moves, removes and empties what waits", async () => {
    const onQueue = vi.fn();
    const host = await mount(createElement(BuildQueue, { city, onQueue }));
    const [a, b] = city.queue!.map((q) => q.id);
    await press(host.querySelector('[aria-label="Move Granary down"]'));
    await press(host.querySelector('[aria-label="Take Library out of the queue"]'));
    await press(host.querySelector(".city-queue-clear"));
    expect(onQueue.mock.calls).toEqual([[[b, a]], [[a]], [[]]]);
  });

  it("promotes the first queued item to swap with current production when buildable ()", async () => {
    const onQueue = vi.fn();
    const onSwap = vi.fn();
    const activeCity = { ...city, build: "core:building/sawmill" } as unknown as CityView;
    const host = await mount(createElement(BuildQueue, { city: activeCity, onQueue, onSwap }));
    await press(host.querySelector('[aria-label="Build Granary now"]'));
    expect(onSwap).toHaveBeenCalledTimes(1);

    const blockedCity = {
      ...activeCity,
      queue: [{ id: "core:building/farmers-market", cost: 60, turns: 12, ongoing: false }],
    } as unknown as CityView;
    const blockedHost = await mount(createElement(BuildQueue, { city: blockedCity, onQueue, onSwap }));
    const promoteBtn = blockedHost.querySelector('[aria-label="Build Farmers\' Market now"]') as HTMLButtonElement;
    expect(promoteBtn.disabled).toBe(true);
    expect(promoteBtn.hasAttribute("data-blocked")).toBe(true);
    expect(promoteBtn.getAttribute("title")).toContain("needs the current build first");
  });

  it("shows numbered slots, per-item cost, empty-queue guidance, and queued badges ()", async () => {
    const queuedCity = {
      ...city,
      queue: [
        { id: granary.id, cost: 40, turns: 24, ongoing: false },
        { id: "core:building/library", cost: 60, turns: 36, ongoing: false },
      ],
    } as unknown as CityView;
    const qHost = await mount(createElement(BuildQueue, { city: queuedCity, onQueue() {} }));
    const slots = Array.from(qHost.querySelectorAll(".city-queue-slot")).map((s) => s.textContent);
    expect(slots).toEqual(["1", "2"]);
    expect(qHost.querySelector('[data-queue-slot="1"] .city-queue-cost')?.textContent).toBe("40");
    expect(qHost.querySelector('[data-queue-slot="2"] .city-queue-cost')?.textContent).toBe("60");

    const emptyHost = await mount(createElement(BuildQueue, { city: { ...city, queue: [] } as unknown as CityView, onQueue() {} }));
    expect(emptyHost.querySelector(".city-queue-empty")?.textContent).toContain("Nothing yet");

    const blockedInfo = info("core:building/granary", { queue: false });
    const pickerHost = await mount(
      createElement(BuildPicker, {
        city: { ...city, queue: [{ id: granary.id, cost: 40, turns: 8, ongoing: false }, { id: granary.id, cost: 40, turns: 16, ongoing: false }] } as unknown as CityView,
        infos: [blockedInfo, housing],
        onBuild() {},
        onQueue() {},
      }),
    );
    expect(pickerHost.querySelector(`[data-build="${granary.id}"] .city-build-queued`)?.textContent).toBe("In queue (2)");
    const addBtn = pickerHost.querySelector(`[data-queue-add="${granary.id}"]`) as HTMLButtonElement;
    expect(addBtn.disabled).toBe(true);
    expect(addBtn.hasAttribute("data-blocked")).toBe(true);
  });
});

describe("UX-13: offers with numbers and full cost", () => {
  const offer = (over: Partial<OfferView>): DecisionRow => ({ id: 1, kind: "core:decision/hero", options: ["accept", "decline"], default: "decline", deadline: 2, turn: 1, parts: [["core:offer/price", ["100"]]], offer: { unit: null, count: 1, random_abilities: 0, item: null, price: 100, upkeep: null, treasury: 250, ...over } }) as unknown as DecisionRow;
  const ctx = { run: async () => undefined } as never;

  it("shows a hero's numbers, abilities, upkeep and what is left after paying", async () => {
    const unit = unitCard({ id: 0, hero: true, record: "core:unit/dain", melee: 7, upkeep: { gold: 2, food: 0, mana: 0 }, abilities: [{ id: "core:ability/mountaineer", value: null }] });
    const host = await mount(createElement(HeroDecision, { row: offer({ unit, random_abilities: 1, upkeep: unit.upkeep }), ctx }));
    expect(host.querySelector('[data-number="melee"] strong')?.textContent).toBe("7");
    expect(host.textContent).toContain("Mountaineer");
    expect(host.textContent).toContain("and 1 more ability you learn when it joins");
    expect(host.querySelector('[data-cost="price"]')?.textContent).toContain("100 gold");
    expect(host.querySelector('[data-cost="upkeep"]')?.textContent).toContain("2 gold");
    expect(host.textContent).toContain("250 gold 150 left after paying");
    expect(host.textContent).not.toContain("default");
  });

  it("shows what a merchant's item does", async () => {
    const item = { record: "core:item/sword", kind: "core:slot/sword", powers: ["core:power/flaming"], bonuses: { attack: 2 }, spell: null, charges: 0 } as unknown as OfferView["item"];
    const host = await mount(createElement(MerchantDecision, { row: offer({ item }), ctx }));
    expect(host.textContent).toContain("+2 attack");
    expect(host.textContent).toContain("Flaming");
  });

  it("localizes unit stat bonus keys in itemEffects for English and German", () => {
    const item = {
      powers: [],
      bonuses: {
        unitMelee: 2,
        unitDefence: 3,
        unitRanged: 1,
        unitResistance: 2,
        unitMoves: 1,
        toHit: 1,
        toBlock: 1,
        unitHits: 2,
      },
    };
    expect(itemEffects(item)).toEqual([
      "+2 melee",
      "+3 defence",
      "+1 ranged",
      "+2 resistance",
      "+1 movement",
      "+1 to hit",
      "+1 to block",
      "+2 hits",
    ]);
    setLocale("de");
    expect(itemEffects(item)).toEqual([
      "+2 Nahkampf",
      "+3 Verteidigung",
      "+1 Fernkampf",
      "+2 Widerstand",
      "+1 Bewegung",
      "+1 Trefferchance",
      "+1 Blockchance",
      "+2 Trefferpunkte",
    ]);
  });
});

describe("UX-16: the cities table", () => {
  const row = (id: number, over: Partial<CityLedgerRow>): CityLedgerRow => ({ id, name: `Town ${id}`, plane: 0, x: 0, y: 0, mine: true, owner: 0, race: null, outpost: false, population: 4, max_pop: 9, garrison: 2, garrison_limit: 9, unrest: 1, food: 1, production: 5, gold: 2, build: "core:building/granary", turns: 3, ...over }) as CityLedgerRow;

  it("lists own cities only, idle ones first, and sets the production in the row", async () => {
    const view: CitiesOverviewView = { cities: [row(1, {}), row(2, { mine: false }), row(3, { build: null, turns: null })] };
    const onOpen = vi.fn();
    const send = vi.fn(async () => undefined);
    const production = { run: send, city: async () => ({ ...city, id: 3 }), builds: async () => [granary, housing] };
    const host = await mount(createElement(CitiesScreenView, { view, onOpen, production } as never));
    expect(Array.from(host.querySelectorAll("tbody tr")).map((r) => r.getAttribute("data-city"))).toEqual(["3", "1"]);
    expect(host.querySelector('[data-city="1"] [data-col="garrison"]')?.textContent).toBe("2/9");
    await press(host.querySelector('[data-city="3"] [data-produce]'));
    expect(onOpen).not.toHaveBeenCalled();
    await press(host.querySelector(`[data-build="${granary.id}"]`));
    expect(send).toHaveBeenCalled();
  });
});

describe("UX-19 and B-19: items have one place", () => {
  const data = {
    armies: { overflow: null, upkeep: 0, vault_cap: 4, hero_limit: 6, heroes: [], items: [], units: [] },
    designer: { open: true, spells: [], max_charges: null, icons: null, name_max: 24, mana: 100, max_powers: 4, types: [{ id: "core:item/sword", base: 100, bonus_cost: 0, kind: "core:slot/sword" }], powers: [] },
  } as unknown as ArmiesData;

  it("has two tabs, and the designer in the items tab only", async () => {
    const host = await mount(createElement(ArmiesScreenView, { data, ctx: { run: async () => undefined } as never, quote: async () => null }));
    expect(host.querySelectorAll('[role="tab"]')).toHaveLength(2);
    expect(host.querySelector("#armies-design")).toBeNull();
    await press(host.querySelector('[data-tab="gear"]'));
    await press(host.querySelector("#armies-design"));
    expect(host.querySelector("#item-designer")).not.toBeNull();
  });

  it("calls Enchant Item a maker of items, and leads from it to the designer", async () => {
    const spell = { id: "core:spell/enchant-item", realm: "core:realm/arcane", rarity: 0, category: "item creation (powers ≤ 200)", cost: null, turns: null, combat_cost: null, has_target: false } as unknown as SpellRow;
    const view = { wizard: 0, mana: 0, skill: 0, research_income: 0, offered: [], researching: null, casting: null, known: [spell] } as unknown as SpellsView;
    const onForge = vi.fn();
    const host = await mount(createElement(SpellsScreenView, { view, ctx: { run: async () => undefined } as never, onForge }));
    expect(host.textContent).not.toContain("Combat only");
    expect(host.textContent).toContain("Makes items for heroes");
    await press(host.querySelector("[data-forge]"));
    expect(onForge).toHaveBeenCalled();
    const armies = document.body.appendChild(document.createElement("div"));
    const mounted = mountArmiesScreen(armies, async () => ({ t: "Ok" }) as never, async () => null);
    await act(async () => {
      mounted.openForge();
      mounted.show(data);
    });
    expect(armies.querySelector("#item-designer")).not.toBeNull();
    await act(async () => mounted.dispose());
  });
});

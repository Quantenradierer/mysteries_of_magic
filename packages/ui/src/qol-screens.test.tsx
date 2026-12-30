// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArmiesView, CityLedgerRow, SpellsView } from "client-sdk";
import { english } from "i18n";
import { ArmiesScreenView, filterUnits } from "./armies-screen";
import { CitiesScreenView, filterCities, summarizeCities } from "./cities-screen";
import type { PanelContext } from "./panel";
import { SpellsScreenView } from "./spells-screen";

const noop = () => undefined;
const ctx: PanelContext = {
  run: async () => ({ t: "Ok", events: [] }) as never,
  say: noop,
  message: undefined,
};

function makeCity(id: number, over: Partial<CityLedgerRow> = {}): CityLedgerRow {
  return {
    id,
    name: `City ${id}`,
    plane: 0,
    x: id,
    y: id,
    mine: true,
    owner: 0,
    race: "human",
    outpost: false,
    population: 5,
    food: 3,
    production: 4,
    gold: 6,
    build: "barracks",
    turns: 3,
    ...over,
  };
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  proto?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("QoL screen improvements", () => {
  const hosts: HTMLElement[] = [];
  afterEach(() => {
    while (hosts.length > 0) hosts.pop()!.remove();
  });

  function mount(node: React.ReactElement): HTMLElement {
    const host = document.createElement("div");
    document.body.appendChild(host);
    hosts.push(host);
    act(() => {
      createRoot(host).render(node);
    });
    return host;
  }

  it("filters and summarizes cities by idle, plane, and search query", () => {
    const rows = [
      makeCity(1, { name: "Arcadia", plane: 0, population: 6, food: 4, production: 5, gold: 8, build: null, turns: null }),
      makeCity(2, { name: "Shadowhold", plane: 1, race: "dark_elf", population: 4, food: 2, production: 6, gold: 5, build: "granary" }),
      makeCity(3, { name: "Rivalburg", mine: false, owner: 1, plane: 0, population: 9, food: 0, production: 0, gold: 0 }),
    ];

    expect(filterCities(rows, { filter: "idle" }).map((r) => r.id)).toEqual([1]);
    expect(filterCities(rows, { filter: "solarius" }).map((r) => r.id)).toEqual([1, 3]);
    expect(filterCities(rows, { filter: "lunarius" }).map((r) => r.id)).toEqual([2]);
    expect(filterCities(rows, { query: "dark" }).map((r) => r.id)).toEqual([2]);
    expect(filterCities(rows, { query: "granary" }).map((r) => r.id)).toEqual([2]);

    expect(summarizeCities(rows)).toEqual({
      cities: 2,
      population: 10,
      food: 6,
      production: 11,
      gold: 13,
      idle: 1,
    });
  });

  it("supports interactive filter chips, search, summary, and clear in CitiesScreenView", () => {
    const cities = [
      makeCity(1, { name: "Arcadia", plane: 0, build: null, turns: null }),
      makeCity(2, { name: "Shadowhold", plane: 1, build: "granary" }),
    ];
    const host = mount(<CitiesScreenView view={{ cities }} />);

    expect(host.querySelector("#cities-summary")?.textContent).toContain("2 cities");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(2);

    act(() => {
      host.querySelector<HTMLButtonElement>('[data-filter="idle"]')?.click();
    });
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(host.querySelector("tbody tr")?.getAttribute("data-city")).toBe("1");

    act(() => {
      setInputValue(host.querySelector<HTMLInputElement>("#cities-search")!, "nonexistent");
    });
    expect(host.querySelector("#cities-no-matches")?.textContent).toBe(english.t("ui/cities/no-matches"));

    act(() => {
      host.querySelector<HTMLButtonElement>("#cities-clear-filters")?.click();
    });
    expect(host.querySelectorAll("tbody tr")).toHaveLength(2);
  });

  it("filters units by search query and supports clear filters in ArmiesScreenView", () => {
    const armies: ArmiesView = {
      upkeep: 3,
      hero_limit: 6,
      vault_cap: 4,
      units: [
        {
          id: 10,
          record: "spearmen",
          plane: 0,
          x: 1,
          y: 2,
          city: "Arcadia",
          hero: false,
          hp: 10,
          max_hp: 10,
          moves_left: 4,
          status: "idle",
          upkeep: 1,
          food_upkeep: 1,
          mana_upkeep: 0,
          xp: 0,
          level: 0,
          level_label: null,
        },
        {
          id: 11,
          record: "swordsmen",
          plane: 1,
          x: 3,
          y: 4,
          city: "Shadowhold",
          hero: false,
          hp: 12,
          max_hp: 12,
          moves_left: 0,
          status: "sentry",
          upkeep: 2,
          food_upkeep: 1,
          mana_upkeep: 0,
          xp: 0,
          level: 0,
          level_label: null,
        },
      ],
      heroes: [],
      items: [],
      overflow: null,
    };

    expect(filterUnits(armies.units, { query: "shadow" }).map((u) => u.id)).toEqual([11]);

    const host = mount(<ArmiesScreenView data={{ armies, designer: null }} ctx={ctx} quote={async () => null} />);
    expect(host.querySelectorAll(".army-unit-row")).toHaveLength(2);

    act(() => {
      setInputValue(host.querySelector<HTMLInputElement>("#armies-search")!, "Arcadia");
    });
    expect(host.querySelectorAll(".army-unit-row")).toHaveLength(1);
    expect(host.querySelector("#armies-count")?.textContent).toBe(english.t("ui/armies/showing-count", { shown: 1, total: 2 }));

    act(() => {
      host.querySelector<HTMLButtonElement>("#armies-clear-filters")?.click();
    });
    expect(host.querySelectorAll(".army-unit-row")).toHaveLength(2);
  });

  it("shows filtered spell count and clears spell filters in SpellsScreenView", () => {
    const view: SpellsView = {
      wizard: 0,
      turn: 1,
      mana: 100,
      skill: 20,
      casting: null,
      cast_spent: 0,
      cast_cost: 0,
      cast_turns: null,
      target: null,
      researching: null,
      research_spent: 0,
      research_cost: 0,
      research_income: 10,
      research_turns: null,
      offered: [],
      known: [
        { id: "magic_spirit", realm: "arcane", rarity: 0, category: "summoning", cost: 30, combat_cost: null, turns: 2, has_target: true },
        { id: "fire_bolt", realm: "chaos", rarity: 0, category: "combat", cost: null, combat_cost: 5, turns: null, has_target: true },
      ],
    };

    const host = mount(<SpellsScreenView view={view} ctx={ctx} />);
    act(() => {
      setInputValue(host.querySelector<HTMLInputElement>("#spells-search")!, "spirit");
    });
    expect(host.querySelector("#spells-count")?.textContent).toBe(english.t("ui/spells/showing-count", { shown: 1, total: 2 }));

    act(() => {
      host.querySelector<HTMLButtonElement>("#spells-clear-filters")?.click();
    });
    expect(host.querySelector("#spells-count")).toBeNull();
  });
});

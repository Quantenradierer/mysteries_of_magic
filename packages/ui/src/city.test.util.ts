// A town for the tests of the town window: a small tree of the test ruleset's kind, with one item for each state.
import type { CityBuildInfo, CityView } from "client-sdk";
import { unitCard } from "./unit-card.test.util";

const info = (id: string, more: Partial<CityBuildInfo> = {}): CityBuildInfo => ({
  id, cost: 40, turns: 8, ongoing: false, now: true, queue: true, built: false, unit: null, citizens: 0, upkeep: 1, effects: [], unlocks: [], leads_to: [], needs: [], barred: null, ...more,
});
export const B = (name: string): string => `core:building/${name}`;
export const SPEARMEN = "core:unit/spearmen";

/** Shrine stands, the Smithy is in work, the Marketplace waits. */
export const testBuilds: CityBuildInfo[] = [
  info(B("shrine"), { built: true, now: false, effects: [{ kind: "power", amount: 1 }], leads_to: [B("temple")] }),
  info(B("smithy"), { cost: 60 }),
  info(B("marketplace"), { cost: 100, needs: [B("smithy")], now: false }),
  info(B("granary"), { cost: 40, effects: [{ kind: "food", amount: 2 }] }),
  info(B("farmers-market"), { cost: 100, needs: [B("granary"), B("marketplace")], now: false, queue: false }),
  info(B("bank"), { cost: 250, needs: [B("university"), B("marketplace")], now: false, queue: false }),
  info(B("library"), { cost: 60 }),
  info(B("university"), { cost: 300, needs: [B("library")], now: false, queue: false }),
  info(B("temple"), { cost: 100, needs: [B("shrine")] }),
  info(B("shipwrights-guild"), { cost: 100, now: false, queue: false, barred: { Land: [1] } }),
  info(B("shipyard"), { cost: 200, now: false, queue: false, needs: [B("shipwrights-guild")] }),
  info(B("fantastic-stable"), { cost: 600, now: false, queue: false, barred: "Race" }),
  info(SPEARMEN, { cost: 10, unit: unitCard({ record: SPEARMEN }) }),
  info(B("housing"), { cost: 0, turns: null, ongoing: true, upkeep: 0 }),
];

export const testCity: CityView = {
  id: 1, name: "Yellowby", plane: 0, x: 4, y: 1, mine: true, owner: 0, race: "core:race/human", outpost: false, houses: 0,
  population: 4, farmers: 2, farmers_min: 2, rebels: 0, turns: 5, buy: 48, treasury: 100, reserve: 10,
  buildings: [{ id: B("shrine"), sell: 33 }], enchantments: [], garrison: [], garrison_limit: 9, catchment: [],
  food: 0, production: 10, gold: 4, power: 2, research: 3, growth: 60, max_pop: 9, growth_state: "grows", growth_turns: 7,
  ongoing: false, build: B("smithy"), build_cost: 60, builds: [],
  queue: [{ id: B("marketplace"), cost: 100, turns: 15, ongoing: false }],
};

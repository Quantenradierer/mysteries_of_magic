// What an item of a city's build list does, in words (UX-08): the effects, upkeep and what it opens, from
// the core's `CityBuildInfo`. The words are the only thing made here.
import type { BuildOption, CityBuildInfo } from "client-sdk";
import { english } from "i18n";
import { nameOf } from "./content-names";

const EFFECTS: Record<string, string> = {
  food: "ui/build/food",
  water_food: "ui/build/water-food",
  max_pop: "ui/build/max-pop",
  growth: "ui/build/growth",
  production_pct: "ui/build/production-pct",
  gold_pct: "ui/build/gold-pct",
  minerals_pct: "ui/build/minerals-pct",
  power: "ui/build/power",
  research: "ui/build/research",
  weapons: "ui/build/weapons",
  walls: "ui/build/walls",
  trade_goods: "ui/build/trade-goods",
  housing: "ui/build/housing",
};
const START_RANKS = ["ui/rank/recruit", "core/experience/regular", "core/experience/veteran", "core/experience/elite"] as const;
const UNIT_ID_RE = /:unit\//;
const NAMES_SHOWN = 3;
const BETWEEN = " \u00b7 ";

/** Whether a build ID names a unit (the core tells it for a build option, not for a queued one). */
export const isUnitBuild = (id: string): boolean => UNIT_ID_RE.test(id);

/** The rank new units start with. */
export const rankName = (level: number): string => english.t(START_RANKS[Math.min(START_RANKS.length - 1, Math.max(0, level))]!);

/** One effect in words. */
export function effectText(kind: string, amount: number): string | undefined {
  if (kind === "unrest") {
    if (amount > 0) return english.t("ui/build/unrest-more", { amount });
    return amount === -1 ? english.t("ui/build/unrest-less-one") : english.t("ui/build/unrest-less", { amount: -amount });
  }
  if (kind === "start_level") return english.t("ui/build/start-level", { rank: rankName(amount) });
  if (kind === "water_food") return english.t("ui/build/water-food", { amount: amount / 10 });
  const key = EFFECTS[kind];
  return key ? english.t(key, { amount }) : undefined;
}

/** Up to three names, then how many more there are. */
function nameList(ids: readonly string[]): string {
  const names = ids.slice(0, NAMES_SHOWN).map(nameOf).join(", ");
  const more = ids.length - NAMES_SHOWN;
  return more > 0 ? english.t("ui/build/and-more", { names, count: more }) : names;
}

/** What the item does for the city, as short sentences. A unit's own numbers stand beside them. */
export function buildReasons(info: CityBuildInfo): string[] {
  const out = info.effects.map((e) => effectText(e.kind, e.amount)).filter((t): t is string => t !== undefined);
  const units = info.unlocks.filter((id) => isUnitBuild(id));
  const buildings = info.unlocks.filter((id) => !isUnitBuild(id));
  if (units.length > 0) out.push(english.t("ui/build/train", { names: nameList(units) }));
  if (buildings.length > 0) out.push(english.t("ui/build/build", { names: nameList(buildings) }));
  if (info.unlocks.length === 0 && info.leads_to.length > 0) out.push(english.t("ui/build/needed", { names: nameList(info.leads_to) }));
  if (info.upkeep > 0) out.push(english.t("ui/build/upkeep", { amount: info.upkeep }));
  if (info.citizens > 0) out.push(info.citizens === 1 ? english.t("ui/build/citizens-one") : english.t("ui/build/citizens", { amount: info.citizens }));
  return out;
}

/** What a building or project does, in a few words: "+2 food \u00b7 Growth +20". What it only makes possible stands behind that. */
export function benefitText(info: CityBuildInfo): string {
  const effects = info.effects.map((e) => effectText(e.kind, e.amount)).filter((t): t is string => t !== undefined);
  const units = [...info.unlocks, ...info.leads_to].filter(isUnitBuild);
  if (units.length > 0) effects.push(english.t("ui/town/trains", { names: nameList(units) }));
  return effects.length > 0 ? effects.join(BETWEEN) : english.t("ui/town/no-bonus");
}

/** The sentences as one line: "+50% gold. Lets you build Bank. Upkeep 2 gold." */
export function reasonLine(info: CityBuildInfo): string {
  return buildReasons(info)
    .map((text) => english.t("ui/build/sentence", { text }))
    .join(" ");
}

/** How long a build takes, in words. An endless project says so (B-18). */
export function turnsText(row: Pick<BuildOption, "turns" | "ongoing">): string {
  if (row.ongoing) return english.t("ui/city/ongoing");
  if (row.turns === null) return english.t("ui/city/turn-never");
  return row.turns === 1 ? english.t("ui/city/turn-one") : english.t("ui/city/turn-many", { count: row.turns });
}

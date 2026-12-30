// Every 3D model by group, with its triangle limit (docs/art/models-3d.md): what the developer page shows and the tests count.
import { brokenModel, darknessModel, fireModel, flagModel, pavingModel, propModel, PROPS, shotModel, townModel, wallModel } from "../battle3d/battle-models";
import { CITY_TIERS, FEATURE_KINDS } from "../sprites";
import { horse } from "./figures/horse";
import { finished, MOUNTS, RACE_BODIES, troopOf } from "./figures";
import { type EquipmentSet, soldier } from "./figures/soldier";
import { Kit, type ModelGeometry } from "./kit";
import { lookOf } from "./looks";
import { unitModel } from "./models";
import { cityModel, featureModel, treeModel, TREES } from "./places";

export const LIMIT = { troop: 1500, four: 2500, pair: 3500, single: 5000, scenery: 600, city: 3000 } as const;

/** A stack may cost about as much as eight ordinary soldiers, so a unit of few figures may have finer ones. */
export function limitOf(name: string, figures: number): number {
  if (figures === 1 || finished(name)?.whole) return LIMIT.single;
  if (figures > 4 || RACE_BODIES[troopOf(name)?.race ?? ""]) return LIMIT.troop;
  return figures > 2 ? LIMIT.four : LIMIT.pair;
}

export interface Entry {
  group: string;
  name: string;
  /** False for a stand-in. */
  finished: boolean;
  /** Most triangles it may have; undefined where the list sets none. */
  limit?: number;
  build(banner: number): ModelGeometry;
}

/** A body on its own: bare hands and head, plain clothes. */
export const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

/** `units`: ID and number of figures of each unit of the content. */
export function catalogue(units: readonly { id: string; figures: number }[]): Entry[] {
  const out: Entry[] = [];
  for (const { id, figures } of units) {
    const look = lookOf(id);
    if (look) out.push({ group: "Units", name: id.slice(id.indexOf("/") + 1), finished: look.made !== undefined, limit: limitOf(id.slice(id.indexOf("/") + 1), figures), build: (banner) => unitModel(look, banner, false) });
  }
  for (const [race, body] of Object.entries(RACE_BODIES)) out.push({ group: "Building blocks", name: `body ${race}`, finished: true, limit: LIMIT.troop, build: (banner) => { const k = new Kit(BARE.gait); soldier(k, body, BARE, banner); return k.build(); } });
  for (const [race, mount] of Object.entries(MOUNTS)) out.push({ group: "Building blocks", name: `horse ${race}`, finished: true, limit: LIMIT.troop, build: (banner) => { const k = new Kit({ walk: "ride", strike: "lance" }); horse(k, mount(banner)); return k.build(); } });
  for (const tier of CITY_TIERS) out.push({ group: "Map", name: tier, finished: true, limit: LIMIT.city, build: (banner) => cityModel(tier, banner) });
  for (const tier of ["town", "city"] as const) out.push({ group: "Map", name: `${tier} with walls`, finished: true, limit: LIMIT.city, build: (banner) => cityModel(tier, banner, true) });
  for (const kind of FEATURE_KINDS) if (featureModel(kind)) out.push({ group: "Map", name: kind, finished: kind !== "mineral", limit: LIMIT.scenery, build: () => featureModel(kind)! });
  for (const kind of TREES) out.push({ group: "Map", name: `${kind} tree`, finished: true, limit: LIMIT.scenery, build: () => treeModel(kind) });
  const field: [string, (banner: number) => ModelGeometry][] = [
    ...Object.keys(PROPS).map((name): [string, () => ModelGeometry] => [`scenery ${name}`, () => propModel(name)]),
    ["wall straight", () => wallModel(10, false)],
    ["wall corner", () => wallModel(3, false)],
    ["corner tower", () => wallModel(3, false, false)],
    ["gate", () => wallModel(10, true)],
    ["broken wall", () => brokenModel(10)],
    ["wall of fire", fireModel],
    ["wall of darkness", darknessModel],
    ["paving", pavingModel],
    ...(["house", "temple", "keep"] as const).map((kind): [string, () => ModelGeometry] => [kind, () => townModel(kind)]),
    ...(["arrow", "stone", "boulder", "axe", "spear", "bolt", "hex", "breath", "lightning"] as const).map((kind): [string, () => ModelGeometry] => [`shot ${kind}`, () => shotModel(kind)]),
    ["flag", (banner) => flagModel(0, banner)],
  ];
  for (const [name, build] of field) out.push({ group: "Battlefield", name, finished: true, limit: LIMIT.scenery, build });
  return out;
}

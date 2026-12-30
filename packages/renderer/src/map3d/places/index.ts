// The finished models of the map (docs/art/models-3d.md, G): cities, sites, minerals and trees.
import type { CityTier, FeatureKind } from "../../sprites";
import type { ModelGeometry } from "../kit";
import { buildCity } from "./cities";
import { LODES } from "./lodes";
import { still } from "./parts";
import { SITES } from "./sites";
import { corruptionModel } from "./trees";

export { propModel, PROPS, type PropKind } from "./props";
export { corruptionModel, treeModel, TREES, type TreeDetail, type TreeKind } from "./trees";

/** A settlement of its tier in its owner's colour, with or without city walls. */
export const cityModel = (tier: CityTier, banner: number, walls = false): ModelGeometry => still((k) => buildCity(k, tier, banner, walls));

/** Whether a feature is a mineral or find, which stands in a corner of its tile. */
export const isLode = (kind: FeatureKind): boolean => Object.hasOwn(LODES, kind);
/** Whether a feature is a site, which takes the middle of its tile. */
export const isSite = (kind: FeatureKind): boolean => Object.hasOwn(SITES, kind);

/** The model of a map feature round its own middle, or undefined for roads and rivers, which are drawn on the ground. */
export function featureModel(kind: FeatureKind): ModelGeometry | undefined {
  if (kind === "corruption") return corruptionModel();
  const build = (SITES as Partial<Record<FeatureKind, (typeof SITES)["lair"]>>)[kind] ?? (LODES as Partial<Record<FeatureKind, (typeof LODES)["gold"]>>)[kind];
  return build && still(build);
}

// Which figure a piece or map feature is drawn with, and the owner marks on it (T-830). Pure: no
// PixiJS, so Vitest runs it. The art is the project's own placeholder skin.
import type { Piece } from "client-sdk";

/** The unit categories the skin has a figure for. */
export const UNIT_CATEGORIES = ["infantry", "archer", "cavalry", "flyer", "ship", "hero", "fantastic", "settler"] as const;
export type UnitCategory = (typeof UNIT_CATEGORIES)[number];

/** The city tiers the skin has a figure for, from a founding to a wizard's fortress. */
export const CITY_TIERS = ["outpost", "hamlet", "village", "town", "city", "fortress"] as const;
export type CityTier = (typeof CITY_TIERS)[number];

/** The Core terrain types in numeric tile-code order (T-898). */
export const TERRAIN_KINDS = [
  "desert",
  "forest",
  "grassland",
  "hills",
  "mountains",
  "ocean",
  "river",
  "shore",
  "swamp",
  "tundra",
  "volcano",
] as const;
export type TerrainKind = (typeof TERRAIN_KINDS)[number];

/** The skin key of a terrain tile code, falling back to `terrain/flat/tile` when out of range. */
export function terrainKeyOf(code: number): string {
  const kind = Number.isInteger(code) && code >= 0 && code < TERRAIN_KINDS.length ? TERRAIN_KINDS[code] : undefined;
  return kind === undefined ? "terrain/flat/tile" : `terrain/${kind}/tile`;
}

/** Every terrain tile skin key the map renderer may load. */
export function allTerrainKeys(): string[] {
  return ["terrain/flat/tile", ...TERRAIN_KINDS.map((k) => `terrain/${k}/tile`)];
}

/** The overland features the renderer can draw. */
export const FEATURE_KINDS = [
  "road",
  "road-enchanted",
  "river",
  "node-sorcery",
  "node-nature",
  "node-chaos",
  "tower",
  "lair",
  "ruins",
  "corruption",
  "mineral",
  "adamantium",
  "coal",
  "starquartz",
  "gems",
  "gold",
  "iron-ore",
  "mithril",
  "nightshade",
  "moonstone",
  "silver",
  "wild-game",
] as const;
export type FeatureKind = (typeof FEATURE_KINDS)[number];

/** A unit or city with what the renderer needs to dress it: the owner's banner and its kind. */
export interface MapPiece extends Piece {
  /** The owner's banner colour, "#rrggbb" (from the palette the player chose); absent draws no banner. */
  banner?: string;
  /** The owner's banner order, which picks the colour-blind crest. */
  crest?: number;
  category?: UnitCategory;
  /** The content ID of the unit (`core:unit/human-spearmen`): a skin that has its own figure draws that. */
  unit?: string;
  tier?: CityTier;
  /** The city has walls. Only the 3D map shows them. */
  walls?: boolean;
  /** The city's name, written under it (UX-10). */
  label?: string;
}

/** A map feature on a tile. A node may carry its owner's banner; it is drawn only when node owners are shown. */
export interface MapFeature {
  x: number;
  y: number;
  plane: number;
  kind: FeatureKind;
  banner?: string;
  crest?: number;
}

/** The skin key of a unit's own figure (`unit/human-spearmen/figure`), or undefined when the ID has no usable name. */
export function unitIdKeyOf(unit: string | undefined): string | undefined {
  const name = unit?.slice(unit.indexOf("/") + 1);
  return name !== undefined && /^[a-z0-9-]+$/.test(name) ? `unit/${name}/figure` : undefined;
}

/**
 * The skin key of a unit figure: the unit's own figure when `has` says the skin supplies it, else its category, or the
 * generic spearman when the category is unknown. One image serves map, battle and portrait.
 */
export function unitKeyOf(piece: Pick<MapPiece, "category" | "unit">, has: (key: string) => boolean = () => false): string {
  const own = unitIdKeyOf(piece.unit);
  if (own !== undefined && has(own)) return own;
  return piece.category === undefined ? "unit/spearman/figure" : `unit/${piece.category}/figure`;
}

/** The skin key of a city figure: its tier, or the generic town when the tier is unknown. */
export function cityKeyOf(piece: Pick<MapPiece, "tier">): string {
  return piece.tier === undefined ? "city/town/figure" : `city/${piece.tier}/figure`;
}

/** The skin key of a feature. */
export function featureKeyOf(kind: FeatureKind): string {
  return `feature/${kind}/figure`;
}

/** Every skin key the renderer may ask for. */
export function allFigureKeys(skinKeys: Iterable<string> = []): string[] {
  // Per-unit figures are optional: a skin may supply any of them, and every one it lists is loaded.
  const own = [...skinKeys].filter((k) => /^unit\/[a-z0-9-]+\/figure$/.test(k)).sort();
  return [...new Set([
    "unit/spearman/figure",
    "city/town/figure",
    ...UNIT_CATEGORIES.map((c) => `unit/${c}/figure`),
    ...CITY_TIERS.map((t) => `city/${t}/figure`),
    ...FEATURE_KINDS.map(featureKeyOf),
    ...own,
  ])];
}

/** The pieces to draw for each tile: one unit shown per stack, with the stack size (`×3` when above 1). */
export function stacks(units: readonly MapPiece[]): { piece: MapPiece; count: number }[] {
  const byTile = new Map<string, { piece: MapPiece; count: number }>();
  for (const u of units) {
    const key = `${u.plane}:${u.x}:${u.y}`;
    const found = byTile.get(key);
    if (found) {
      found.count += 1;
      // Own unit first; then a unit whose type is known (a rival stack only carries `unit` on its draw-priority winner); then lowest id.
      const rank = (m: MapPiece) => (m.mine ? 2 : 0) + (m.unit !== undefined ? 1 : 0);
      const ur = rank(u);
      const fr = rank(found.piece);
      if (ur > fr || (ur === fr && u.id < found.piece.id)) found.piece = u;
    } else byTile.set(key, { piece: u, count: 1 });
  }
  return [...byTile.values()];
}

/**
 * The text of the unit count marker, or undefined for none. A plain number, not a word: no player text lives here.
 * On a city the garrison always shows (also one unit); a stack in the open shows from two units.
 */
export function stackBadge(count: number, onCity = false): string | undefined {
  return count >= (onCity ? 1 : 2) ? String(count) : undefined;
}

/** "plane:x:y", the key two pieces share when they stand on one tile. */
export function tileKey(piece: { plane: number | string; x: number; y: number }): string {
  return `${piece.plane}:${piece.x}:${piece.y}`;
}

/** The tiles a city stands on. */
export function cityTiles(cities: readonly MapPiece[]): Set<string> {
  return new Set(cities.map(tileKey));
}

/** The crest ink that contrasts with a banner colour: near black on light colours, white on dark ones. */
export function crestInk(colour: number): number {
  const r = (colour >> 16) & 0xff;
  const g = (colour >> 8) & 0xff;
  const b = colour & 0xff;
  return (299 * r + 587 * g + 114 * b) / 1000 >= 140 ? 0x101018 : 0xffffff;
}

/** The pole flag of an owner, in tile pixels from the tile's top-left corner (48 px tile). */
export interface FlagGeometry {
  poleX: number;
  poleTop: number;
  poleBottom: number;
  /** Pennant width, height; it flies away from the figure's centre. */
  width: number;
  height: number;
  /** +1 flies right, -1 flies left. */
  dir: 1 | -1;
}

/** A settlement's flag stands right of centre and flies outward; a stack's is planted in the ground left of its figure. */
export function flagGeometry(onCity: boolean): FlagGeometry {
  return onCity
    ? { poleX: 32, poleTop: 2, poleBottom: 22, width: 13, height: 10, dir: 1 }
    : { poleX: 7, poleTop: 4, poleBottom: 41, width: 11, height: 8, dir: 1 };
}

/** The count marker's box in tile pixels: the lower right corner, clear of the flags above it. */
export const COUNT_MARKER = { x: 31, y: 30, width: 16, height: 17 } as const;

/** The inset where the selected unit of a garrison shows on a city tile: lower left, clear of the count marker. */
export const SELECTED_INSET = { x: 1, y: 17, size: 30 } as const;

/** The features to draw: nodes lose their owner mark unless `showNodeOwners`. */
export function visibleFeatures(features: readonly MapFeature[], showNodeOwners: boolean): MapFeature[] {
  return features.map((f) => (f.kind.startsWith("node-") && !showNodeOwners ? { ...f, banner: undefined, crest: undefined } : f));
}

/** The crest shapes, one per banner order: a colour-blind player tells banners apart by shape (LP-08). */
export const CREST_SHAPES = ["circle", "square", "triangle", "diamond", "cross", "bar", "ring", "chevron"] as const;
export type CrestShape = (typeof CREST_SHAPES)[number];

/** The crest shape of a banner order. */
export function crestShape(index: number): CrestShape {
  return CREST_SHAPES[((index % CREST_SHAPES.length) + CREST_SHAPES.length) % CREST_SHAPES.length]!;
}

/** "#rrggbb" to a number, or `fallback` when it is not that form. */
export function hexColour(text: string | undefined, fallback: number): number {
  if (text === undefined || !/^#[0-9a-fA-F]{6}$/.test(text)) return fallback;
  return parseInt(text.slice(1), 16);
}

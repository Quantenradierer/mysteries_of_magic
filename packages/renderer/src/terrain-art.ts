// Which atlas frames draw a terrain tile (T-868, spec docs/art/terrain.md section 4). Pure: the frame
// table and the tile states go in, frame keys come out. The drawing order matches the asset pipeline's
// checker (`packages/asset-pipeline/src/checker.ts`). East-west the map wraps; north and south it ends.
import { CORNER_SIDES, edgeShape, shapeKey } from "./edge-shape";
import { wrapX } from "./geometry";
import { terrainOf, UNEXPLORED } from "./tile-state";

/** Terrain ids by value: the core's terrain ids in sorted order. */
export const TERRAIN_IDS = [
  "desert", "forest", "grassland", "hills", "mountains", "ocean", "river", "shore", "swamp", "tundra", "volcano",
] as const;

/** Drawing precedence (spec section 4.1): a higher terrain draws its edge over a lower one. */
const PRECEDENCE: Record<string, number> = {
  ocean: 0, shore: 1, swamp: 2, desert: 3, tundra: 4, grassland: 5, forest: 6, hills: 7, mountains: 8, volcano: 9,
};
const precedence = (id: string): number => PRECEDENCE[id] ?? 5;
const isWater = (id: string): boolean => id === "ocean" || id === "shore";

export type PlaneName = "solarius" | "lunarius";

/** The name of a plane by its number in the core: Lunarius is plane one. */
export const planeNameOf = (plane: number): PlaneName => (plane === 1 ? "lunarius" : "solarius");

/** The terrain id of a tile value, or undefined for a value the renderer has no id for. */
export function terrainId(value: number): string | undefined {
  return TERRAIN_IDS[value];
}

/** A deterministic 32-bit hash of (plane, x, y): the same tile always gets the same variant. */
export function tileHash(plane: PlaneName, x: number, y: number): number {
  let h = (Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b) ^ (plane === "lunarius" ? 0x5bd1e995 : 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

/** The variant (0 .. count-1) of the tile at (x, y). */
export function variantOf(plane: PlaneName, x: number, y: number, count: number): number {
  return count <= 1 ? 0 : (tileHash(plane, x, y) >>> 8) % count;
}

/** The terrain id at (x, y): x wraps, y clamps (the map's north and south ends repeat their row). Undefined if unexplored or without an id. */
export function idAt(states: Float64Array, width: number, height: number, x: number, y: number): string | undefined {
  const state = states[Math.min(height - 1, Math.max(0, y)) * width + wrapX(x, width)]!;
  return state === UNEXPLORED ? undefined : terrainId(terrainOf(state));
}

/** The variants a terrain has in the frame table. */
export function variantCount(frames: ReadonlySet<string>, id: string): number {
  let n = 0;
  while (frames.has(`terrain/${id}/tile/${n}`)) n++;
  return n;
}

/**
 * The frame keys that draw tile (x, y), bottom to top: the base tile, then the edge of each higher
 * terrain around it in precedence order. Empty when the tile has no art (the caller draws a flat colour).
 */
export function tileFrames(
  frames: ReadonlySet<string>,
  plane: PlaneName,
  states: Float64Array,
  width: number,
  height: number,
  x: number,
  y: number,
): string[] {
  const own = idAt(states, width, height, x, y);
  if (own === undefined) return [];
  const n = variantCount(frames, own);
  if (n === 0) return [];
  const out = [`terrain/${own}/tile/${variantOf(plane, x, y, n)}`];
  const around = new Set<string>();
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const t = idAt(states, width, height, x + dx, y + dy);
      // An unexplored neighbour draws nothing over this tile.
      if (t !== undefined && precedence(t) > precedence(own)) around.add(t);
    }
  const higher = [...around].sort((a, b) => precedence(a) - precedence(b));
  const piece = (t: string, set: "coast" | "edge"): string | undefined => {
    const shape = edgeShape((dx, dy) => idAt(states, width, height, x + dx, y + dy) === t);
    if (shape === undefined) return undefined;
    const base = `terrain/${t}/${set}/${shapeKey(shape)}`;
    if (!frames.has(base)) return undefined;
    // Shape variants live under a 4th key segment (1, 2, ...); the plain key is variant 0. A differently
    // shifted hash than the tile variant keeps the two choices independent.
    let n = 1;
    while (frames.has(`${base}/${n}`)) n++;
    const v = n <= 1 ? 0 : (tileHash(plane, x, y) >>> 16) % n;
    return v === 0 ? base : `${base}/${v}`;
  };
  // A coast piece brings its own shallow water and foam, which must not land on another terrain's ground. So where
  // several lands meet in a water tile, the coasts go down highest first (each lower land covers the water of the
  // ones above it), then the higher lands' plain edges put their ground back on top.
  // A land that touches the tile only at corners beside a higher land's side is under that land anyway. It must not
  // count as the lowest coast, or the higher land would lose its beach on this tile.
  const shapes = new Map(higher.map((t) => [t, edgeShape((dx, dy) => idAt(states, width, height, x + dx, y + dy) === t)]));
  const covered = (t: string): boolean => {
    const shape = shapes.get(t);
    if (shape === undefined || shape.sides !== 0) return false;
    const over = higher.filter((o) => !isWater(o) && precedence(o) > precedence(t)).reduce((m, o) => m | (shapes.get(o)?.sides ?? 0), 0);
    return CORNER_SIDES.every((sides, i) => (shape.corners & (1 << i)) === 0 || (sides & over) !== 0);
  };
  const coasts = isWater(own) ? higher.filter((t) => !isWater(t) && !covered(t) && piece(t, "coast") !== undefined) : [];
  for (const t of higher) if (isWater(t)) out.push(...[piece(t, "edge")].filter((k) => k !== undefined));
  for (const t of [...coasts].reverse()) out.push(piece(t, "coast")!);
  for (const t of higher) {
    if (isWater(t) || t === coasts[0] || (isWater(own) && covered(t))) continue;
    const key = piece(t, "edge");
    if (key !== undefined) out.push(key);
  }
  return out;
}

/** How many 1x pixels (48 px tile) a terrain's feature sprite is drawn above its tile (spec section 5.2). */
export const FEATURE_OVERHANG: Readonly<Record<string, number>> = { forest: 4, hills: 4, mountains: 8, volcano: 6 };

/**
 * Where a feature sprite of w x h pixels (at 1x) goes, relative to its tile's top left corner. A sprite of one tile's
 * size stands `overhang` above the tile. A larger one reaches over the neighbouring tiles by the same margin on the left,
 * the right and below; the rest of its height is above the tile.
 */
export function featureOffset(w: number, h: number, tile: number, overhang: number): { x: number; y: number } {
  const margin = (w - tile) / 2;
  return margin <= 0 ? { x: 0, y: -overhang } : { x: -margin, y: tile + margin - h };
}

/** The feature-layer sprites of tile (x, y): the main frame and, for a volcano, its glow. Empty for terrain without any. */
export interface FeatureFrames {
  /** Frame keys, bottom to top. */
  keys: string[];
  /** Pixels (at 1x) to draw the sprites above the tile. */
  overhang: number;
}

/**
 * The feature sprites of tile (x, y) (spec section 5.2): by how many of the eight neighbours share its terrain,
 * `isolated` (none), `edge` (some) or `interior` (all). A missing group falls back to `isolated`. Unexplored
 * neighbours count as other terrain. Pure; the feature layer is drawn above the tiles and below the fog.
 */
export function featureFrames(
  frames: ReadonlySet<string>,
  plane: PlaneName,
  states: Float64Array,
  width: number,
  height: number,
  x: number,
  y: number,
): FeatureFrames | undefined {
  const own = idAt(states, width, height, x, y);
  if (own === undefined || FEATURE_OVERHANG[own] === undefined) return undefined;
  let same = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx !== 0 || dy !== 0) && idAt(states, width, height, x + dx, y + dy) === own) same++;
    }
  const pick = (group: string): string | undefined => {
    let n = 0;
    while (frames.has(`terrain/${own}/feature/${group}/${n}`)) n++;
    return n === 0 ? undefined : `terrain/${own}/feature/${group}/${(tileHash(plane, x, y) >>> 20) % n}`;
  };
  const key = (same === 8 ? pick("interior") : same === 0 ? undefined : pick("edge")) ?? pick("isolated");
  if (key === undefined) return undefined;
  const keys = [key];
  const glow = `terrain/${own}/glow/0`;
  if (frames.has(glow)) keys.push(glow);
  return { keys, overhang: FEATURE_OVERHANG[own]! };
}

/**
 * The joining feature of tile (x, y) and its eastern or southern neighbour, when both share a terrain whose skin has a
 * `join` group: a sprite drawn centred on their border, so a mountain range has no gaps. Pure.
 */
export function joinFrame(
  frames: ReadonlySet<string>,
  plane: PlaneName,
  states: Float64Array,
  width: number,
  height: number,
  x: number,
  y: number,
  side: "east" | "south",
): FeatureFrames | undefined {
  if (y < 0 || (side === "south" && y + 1 >= height)) return undefined;
  const own = idAt(states, width, height, x, y);
  if (own === undefined || FEATURE_OVERHANG[own] === undefined) return undefined;
  if (idAt(states, width, height, side === "east" ? x + 1 : x, side === "south" ? y + 1 : y) !== own) return undefined;
  let n = 0;
  while (frames.has(`terrain/${own}/feature/join/${n}`)) n++;
  if (n === 0) return undefined;
  return { keys: [`terrain/${own}/feature/join/${(tileHash(plane, x, y) >>> (side === "east" ? 16 : 12)) % n}`], overhang: FEATURE_OVERHANG[own]! };
}

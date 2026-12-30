// Terrain and fog on the small maps: the minimap, the Cartographer and the city's catchment. Fog is a black overlay.
import { planeNameOf, type PlaneName, terrainId } from "./terrain-art";

/** One plain colour per terrain, near what the big map shows from above and far enough apart to tell in a small square. */
const TERRAIN_COLOURS: Readonly<Record<PlaneName, Readonly<Record<string, number>>>> = {
  solarius: {
    desert: 0xd8bc74, forest: 0x2f6330, grassland: 0x6fa044, hills: 0x9a8648, mountains: 0x807a76, ocean: 0x24507e,
    river: 0x58a0c0, shore: 0x3f82b0, swamp: 0x4e5a3c, tundra: 0xdde6ec, volcano: 0xa03a24,
  },
  lunarius: {
    desert: 0xd49c86, forest: 0x1f6a5c, grassland: 0x85599a, hills: 0x8a5f56, mountains: 0x6d6788, ocean: 0x17124a,
    river: 0x8f9af0, shore: 0x3a38a0, swamp: 0x27474a, tundra: 0xd0c8e8, volcano: 0xe83c74,
  },
};
const UNKNOWN_TERRAIN = 0x5a5a5a;

/** The small-map colour of a terrain value on a plane (0 Solarius, 1 Lunarius); grey for a value without an id. */
export function terrainColour(value: number, plane = 0): number {
  return TERRAIN_COLOURS[planeNameOf(plane)][terrainId(value) ?? ""] ?? UNKNOWN_TERRAIN;
}

/** The black overlay alpha of a fog level: unexplored is opaque, remembered is dimmed, visible is clear. */
export function fogAlpha(level: number): number {
  return level === 0 ? 1 : level === 1 ? 0.5 : 0;
}

/** The names of fog levels, for the debug hook and tests. */
export const FOG_NAMES = ["unexplored", "remembered", "visible"] as const;

// What the renderer draws per tile: the terrain the seat knows and how much of it the seat sees
// now (architecture §9, WLD-04). Unexplored tiles have no terrain in the seat view.
import { CHUNK, chunkGrid } from "./geometry";

/** The state of a tile the seat has never explored. */
export const UNEXPLORED = -1;

/** Fog levels: remembered (explored, not seen now) and visible (seen now). */
export const REMEMBERED = 1;
export const VISIBLE = 2;

/** One number per tile: terrain × 4 + fog level, or `UNEXPLORED`. Floats keep any terrain value. */
export function tileStates(
  width: number,
  height: number,
  terrain: ReadonlyMap<number, number>,
  visible: readonly number[],
): Float64Array {
  const states = new Float64Array(width * height).fill(UNEXPLORED);
  for (const [index, value] of terrain) states[index] = value * 4 + REMEMBERED;
  for (const index of visible) {
    if (states[index] !== UNEXPLORED) states[index] = Math.floor(states[index] / 4) * 4 + VISIBLE;
  }
  return states;
}

/** The fog level of a tile state: 0 unexplored, 1 remembered, 2 visible. */
export function fogLevel(state: number): number {
  return state === UNEXPLORED ? 0 : state % 4;
}

/** The terrain value of a tile state. */
export function terrainOf(state: number): number {
  return Math.floor(state / 4);
}

/**
 * The keys (`cx,cy`) of the chunks whose tile states differ from `prev`, in row-major order. A changed tile in the
 * outermost two rows or columns of a chunk also dirties the chunk across that border: the art of a tile depends on its
 * neighbours, and large features, river mouths and road arms reach one tile further (x wraps, y ends). A tile that only
 * changed its fog keeps its art, so one row or column is enough.
 */
export function dirtyChunks(
  prev: Float64Array | undefined,
  next: Float64Array,
  width: number,
  height: number,
): string[] {
  const { chunksX, chunksY } = chunkGrid(width, height);
  const dirty = new Set<number>();
  for (let cy = 0; cy < chunksY; cy++) {
    for (let cx = 0; cx < chunksX; cx++) {
      if (prev === undefined) {
        dirty.add(cy * chunksX + cx);
        continue;
      }
      for (let y = cy * CHUNK; y < Math.min(height, (cy + 1) * CHUNK); y++) {
        for (let x = cx * CHUNK; x < Math.min(width, (cx + 1) * CHUNK); x++) {
          if (prev[y * width + x] === next[y * width + x]) continue;
          const reach = terrainOf(prev[y * width + x]) === terrainOf(next[y * width + x]) ? 1 : 2;
          const lx = x - cx * CHUNK;
          const ly = y - cy * CHUNK;
          const west = lx < reach ? -1 : 0;
          const east = x >= Math.min(width, (cx + 1) * CHUNK) - reach ? 1 : 0;
          const north = ly < reach ? -1 : 0;
          const south = y >= Math.min(height, (cy + 1) * CHUNK) - reach ? 1 : 0;
          for (const dy of [0, north, south])
            for (const dx of [0, west, east]) {
              const ny = cy + dy;
              if (ny < 0 || ny >= chunksY) continue;
              dirty.add(ny * chunksX + (((cx + dx) % chunksX) + chunksX) % chunksX);
            }
        }
      }
    }
  }
  return [...dirty].sort((a, b) => a - b).map((i) => `${i % chunksX},${Math.floor(i / chunksX)}`);
}

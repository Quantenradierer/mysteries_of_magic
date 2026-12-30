// Brings fine land up to date at once when the player sees further: its fog, and the shape of tiles that just became known, are
// taken from the ordinary land. The worker builds the real thing a moment later (docs/art/high-detail.md). Pure.
import { CELLS, type ChunkGround } from "./relief";

/** The corners of a chunk's mesh as the graphics card has them; positions are in map tiles. */
export interface LandCorners {
  position: Float32Array;
  normal: Float32Array;
  colour: Float32Array;
  fog: Float32Array;
  /** How far under the sea each corner is. */
  depth: Float32Array;
}

/** The terrain of a chunk's tiles and of one row and column around it; unexplored is -1. */
export function terrainAround(states: ArrayLike<number>, width: number, height: number, x0: number, y0: number, w: number, h: number): Int32Array {
  const out = new Int32Array((w + 2) * (h + 2)).fill(-1);
  for (let y = 0; y < h + 2; y++)
    for (let x = 0; x < w + 2; x++) {
      const row = y0 + y - 1;
      if (row < 0 || row >= height) continue;
      const state = states[row * width + ((((x0 + x - 1) % width) + width) % width)]!;
      out[y * (w + 2) + x] = state < 0 ? -1 : Math.floor(state / 4);
    }
  return out;
}

/** The tiles of a `w` x `h` chunk whose land looks different after `before` became `now`: those that changed and their neighbours. */
export function changedTiles(before: Int32Array, now: Int32Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let i = 0; i < now.length; i++) {
    if (before[i] === now[i]) continue;
    const [cx, cy] = [(i % (w + 2)) - 1, Math.floor(i / (w + 2)) - 1];
    for (let y = Math.max(0, cy - 1); y <= Math.min(h - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(w - 1, cx + 1); x++) out[y * w + x] = 1;
  }
  return out;
}

/** Writes the fog of `from` into the corners and into `ground`, and in `tiles` also its shape and colours. */
export function patchLand(corners: LandCorners, ground: ChunkGround, from: ChunkGround, tiles: Uint8Array, x0: number, y0: number, w: number, h: number): void {
  const sample = (a: Float32Array, size: number, part: number, u: number, v: number): number => {
    const x = Math.min(from.cols - 1.001, Math.max(0, u * CELLS));
    const y = Math.min(from.rows - 1.001, Math.max(0, v * CELLS));
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const k = (j * from.cols + i) * size + part;
    const down = from.cols * size;
    const top = a[k]! + (a[k + size]! - a[k]!) * (x - i);
    return top + (a[k + down]! + (a[k + down + size]! - a[k + down]!) * (x - i) - top) * (y - j);
  };
  const { position, normal, colour, fog, depth } = corners;
  for (let k = 0; k < fog.length; k++) {
    const u = position[k * 3]! - x0;
    const v = position[k * 3 + 2]! - y0;
    fog[k] = sample(from.fog, 1, 0, u, v);
    if (!tiles[Math.min(h - 1, Math.floor(v)) * w + Math.min(w - 1, Math.floor(u))]) continue;
    position[k * 3 + 1] = sample(from.heights, 1, 0, u, v);
    depth[k] = -position[k * 3 + 1]!;
    for (let p = 0; p < 3; p++) {
      normal[k * 3 + p] = sample(from.normals, 3, p, u, v);
      colour[k * 3 + p] = sample(from.colours, 3, p, u, v);
    }
  }
  const cells = ground.cells ?? CELLS;
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      if (!tiles[ty * w + tx]) continue;
      for (let j = ty * cells; j <= (ty + 1) * cells; j++)
        for (let i = tx * cells; i <= (tx + 1) * cells; i++) ground.heights[j * ground.cols + i] = sample(from.heights, 1, 0, i / cells, j / cells);
    }
}

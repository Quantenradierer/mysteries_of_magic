// Atlas packing (T-868): all sprites of one plane and scale in one PNG plus a frame table. Shelf packing in
// a fixed order (height descending, then key), so the same sprites always give the same atlas bytes.
import { blank, blit, type Image } from "./png.ts";
import type { Plane } from "./palette.ts";
import type { Sprite } from "./sprites.ts";

export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Atlas {
  plane: Plane;
  scale: string;
  image: Image;
  /** Logical key to frame, keys sorted. */
  frames: Record<string, Frame>;
}

/**
 * WebGL refuses a texture larger than the GPU's limit, and the terrain then draws black. 4096 is the limit of the
 * weakest devices we serve, so an atlas is as wide as that and never taller.
 */
export const ATLAS_WIDTH = 4096;
export const ATLAS_MAX_HEIGHT = 4096;

/** Places `items` (key, size) on shelves of `width`, each with `pad` empty pixels around it. Returns the frames and the total height. */
export function shelfPack(
  items: { key: string; w: number; h: number; pad?: number }[],
  width = ATLAS_WIDTH,
): { frames: Record<string, Frame>; height: number } {
  const order = [...items].sort((a, b) => b.h - a.h || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const frames: Record<string, Frame> = {};
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const it of order) {
    const pad = it.pad ?? 0;
    const w = it.w + 2 * pad;
    if (w > width) throw new Error(`sprite ${it.key} is wider than the atlas`);
    if (x + w > width) {
      y += shelf;
      x = 0;
      shelf = 0;
    }
    frames[it.key] = { x: x + pad, y: y + pad, w: it.w, h: it.h };
    x += w;
    shelf = Math.max(shelf, it.h + 2 * pad);
  }
  const sorted: Record<string, Frame> = {};
  for (const k of Object.keys(frames).sort()) sorted[k] = frames[k]!;
  return { frames: sorted, height: y + shelf };
}

/** Sprites the renderer turns: they are drawn off the pixel grid, where an atlas neighbour would bleed into their edge. */
const TURNED = /^feature\/(road|road-enchanted|river)\//;

/** One atlas per plane and scale. */
export function packAtlases(sprites: Sprite[]): Atlas[] {
  const groups = new Map<string, Sprite[]>();
  for (const s of sprites) {
    const g = `${s.plane}@${s.scale}`;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(s);
  }
  const out: Atlas[] = [];
  for (const g of [...groups.keys()].sort()) {
    const list = groups.get(g)!;
    const { frames, height } = shelfPack(list.map((s) => ({ key: s.key, w: s.image.width, h: s.image.height, pad: TURNED.test(s.key) ? 1 : 0 })));
    if (height > ATLAS_MAX_HEIGHT) throw new Error(`atlas ${g} is ${height} px tall; the limit is ${ATLAS_MAX_HEIGHT}`);
    const image = blank(ATLAS_WIDTH, Math.max(1, height));
    const byKey = new Map(list.map((s) => [s.key, s.image]));
    for (const [key, f] of Object.entries(frames)) blit(image, byKey.get(key)!, f.x, f.y);
    out.push({ plane: list[0]!.plane, scale: list[0]!.scale, image, frames });
  }
  return out;
}

/** The JSON text of a frame table (stable key order). */
export function frameTableJson(a: Atlas): string {
  return JSON.stringify({ version: 1, size: { w: a.image.width, h: a.image.height }, frames: a.frames }, null, 1) + "\n";
}

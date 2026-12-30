// Contact sheets: PNGs to look at while drawing (T-865).
import { blank, blit, scaleNearest, type Image } from "./png.ts";
import { checkerMap, renderMap } from "./checker.ts";
import { PLANES } from "./palette.ts";
import type { Sprite } from "./sprites.ts";

/** Deterministic variant for a sheet cell (the renderer has its own hash; this one is for sheets only). */
export function cellVariant(x: number, y: number, count: number): number {
  let h = (Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return (h >>> 8) % count;
}

/** A `cols` x `rows` grid of one terrain's variants at scale `zoom` x the sprite size (nearest neighbour). */
export function variantGrid(tiles: Image[], cols: number, rows: number, zoom: number): Image {
  const size = tiles[0]!.width;
  const grid = blank(cols * size, rows * size);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) blit(grid, tiles[cellVariant(x, y, tiles.length)]!, x * size, y * size);
  }
  return zoom === 1 ? grid : scaleNearest(grid, zoom);
}

/** Sheets for every terrain and plane: 4 x 4 grid at 1x and 4x. Keyed by file name without extension. */
export function terrainSheets(sprites: Sprite[]): Map<string, Image> {
  const out = new Map<string, Image>();
  const groups = new Map<string, Image[]>();
  for (const s of sprites) {
    const m = /^terrain\/([a-z0-9-]+)\/tile\/(\d+)$/.exec(s.key);
    if (!m || s.scale !== "1x") continue;
    const k = `${m[1]}@${s.plane}`;
    const list = groups.get(k) ?? [];
    list[Number(m[2])] = s.image;
    groups.set(k, list);
  }
  for (const [k, tiles] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) {
    out.set(`${k}@1x`, variantGrid(tiles, 4, 4, 1));
    out.set(`${k}@4x`, variantGrid(tiles, 4, 4, 4));
  }
  return out;
}

/** The 11 x 11 terrain checker at 1x and 4x per plane: `checker@<plane>@1x`, `checker@<plane>@4x`. */
export function checkerSheets(sprites: Sprite[]): Array<[string, Image]> {
  const ids = [...new Set(sprites.flatMap((s) => /^terrain\/([a-z0-9-]+)\/tile\/0$/.exec(s.key)?.[1] ?? []))].sort();
  const out: Array<[string, Image]> = [];
  if (ids.length === 0) return out;
  const map = checkerMap(ids, 11);
  for (const plane of PLANES) {
    const img = renderMap(sprites, plane, "1x", map);
    out.push([`checker@${plane}@1x`, img], [`checker@${plane}@4x`, scaleNearest(img, 4)]);
  }
  return out;
}

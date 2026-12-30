// Dual-grid map rendering for contact sheets and tests (T-866). The renderer package has its own copy of the
// logic that works on atlas data; this one works on freshly composed sprites.
import { type Plane } from "./palette.ts";
import { blank, blit, overlay, type Image } from "./png.ts";
import { edgeShape, shapeKey } from "../../renderer/src/edge-shape.ts";
import { isWater, precedence } from "./precedence.ts";
import { cellVariant } from "./sheets.ts";
import type { Sprite } from "./sprites.ts";

export type TerrainMap = string[][]; // [y][x] terrain ids

/** Deterministic terrain pattern for the checker: every terrain next to every other. */
export function checkerMap(ids: string[], size: number): TerrainMap {
  const rows: TerrainMap = [];
  for (let y = 0; y < size; y++) {
    const row: string[] = [];
    for (let x = 0; x < size; x++) row.push(ids[(Math.floor(x / 2) + Math.floor(y / 2) * 3 + (x & y & 1)) % ids.length]!);
    rows.push(row);
  }
  return rows;
}

export function renderMap(sprites: Sprite[], plane: Plane, scale: "1x" | "2x", map: TerrainMap): Image {
  const by = new Map<string, Image>();
  for (const s of sprites) if (s.plane === plane && s.scale === scale) by.set(s.key, s.image);
  const size = by.values().next().value!.width;
  const h = map.length;
  const w = map[0]!.length;
  const out = blank(w * size, h * size);
  const at = (x: number, y: number): string => map[Math.min(h - 1, Math.max(0, y))]![Math.min(w - 1, Math.max(0, x))]!;
  const variants = (id: string): number => {
    let n = 0;
    while (by.has(`terrain/${id}/tile/${n}`)) n++;
    return n;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const own = at(x, y);
      const n = variants(own);
      if (n === 0) continue;
      blit(out, by.get(`terrain/${own}/tile/${cellVariant(x, y, n)}`)!, x * size, y * size);
      const around = new Set<string>();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) around.add(at(x + dx, y + dy));
      const higher = [...around].filter((t) => precedence(t) > precedence(own)).sort((a, b) => precedence(a) - precedence(b));
      const draw = (t: string, set: "coast" | "edge"): void => {
        const shape = edgeShape((dx, dy) => at(x + dx, y + dy) === t);
        if (shape === undefined) return;
        const base = `terrain/${t}/${set}/${shapeKey(shape)}`;
        let nv = 1;
        while (by.has(`${base}/${nv}`)) nv++;
        const ev = nv <= 1 ? 0 : (cellVariant(x + 977, y + 331, 1 << 16) % nv);
        const piece = by.get(ev === 0 ? base : `${base}/${ev}`);
        if (piece) overlay(out, piece, x * size, y * size);
      };
      // The same order as the renderer's `tileFrames`: coasts highest first, then the higher lands' ground again.
      const coasts = isWater(own) ? higher.filter((t) => !isWater(t) && by.has(`terrain/${t}/coast/1-0`)) : [];
      for (const t of higher) if (isWater(t)) draw(t, "edge");
      for (const t of [...coasts].reverse()) draw(t, "coast");
      for (const t of higher) if (!isWater(t) && t !== coasts[0]) draw(t, "edge");
    }
  }
  return out;
}


// Walls and roofs with every stone and tile in relief, for the towers and the castle of the start screen, which are seen from
// close by. Pure; the shapes go into a `Kit` like all others.
import { BufferAttribute, BufferGeometry } from "three";
import type { Kit, Paint } from "../map3d/kit";
import { around, blend, block, GOLD, outward, shade, TAU } from "../map3d/places/parts";
import { lathe, sweep, type V3 } from "../map3d/shapes";

/** A fixed "random" number from 0 to 1 for a point of a grid. */
export function hash(x: number, y: number, z = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Radius and height, bottom first. */
export type Line = readonly (readonly [r: number, y: number])[];

const quads = (list: readonly (readonly [V3, V3, V3, V3])[]): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(list.flatMap(([a, b, c, d]) => [...a, ...b, ...c, ...a, ...c, ...d])), 3));
  g.computeVertexNormals();
  return g;
};
const radius = (line: Line, y: number): number => {
  const i = Math.min(line.length - 2, Math.max(0, line.findIndex(([, up], j) => j > 0 && y <= up) - 1));
  const [[r0, y0], [r1, y1]] = [line[i]!, line[i + 1]!];
  return r0 + (r1 - r0) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0 || 1)));
};

/** A round wall of `rows` courses with `n` stones each, every second one shifted by half a stone. 10 triangles a stone. */
export function masonry(line: Line, n: number, rows: number, deep = 0.0016): BufferGeometry {
  const [low, high] = [line[0]![1], line.at(-1)![1]];
  const list: [V3, V3, V3, V3][] = [];
  const tall = (high - low) / rows;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [((i + (j % 2) / 2) / n) * TAU, ((i + 1 + (j % 2) / 2) / n) * TAU];
      const [y0, y1] = [low + j * tall, low + (j + 1) * tall];
      const at = (a: number, y: number, out: number): V3 => { const r = radius(line, y) + out; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
      const out = deep * (0.55 + hash(i, j, n) * 0.9);
      const [g, u] = [(a1 - a0) * 0.07, tall * 0.1];
      const [p, q, r, s] = [at(a0, y0, 0), at(a1, y0, 0), at(a1, y1, 0), at(a0, y1, 0)];
      const [P, Q, R, S] = [at(a0 + g, y0 + u, out), at(a1 - g, y0 + u, out), at(a1 - g, y1 - u, out), at(a0 + g, y1 - u, out)];
      list.push([S, R, Q, P], [P, Q, q, p], [Q, R, r, q], [R, S, s, r], [S, P, p, s]);
    }
  return quads(list);
}
/** Each stone of `masonry` in a tone of its own; use it with `crisp`. */
export const stones = (low: number, high: number, line: Line, n: number, rows: number): Paint => {
  const [from, to] = [line[0]![1], line.at(-1)![1]];
  return (x, y, z) => {
    const t = (y - from) / (to - from);
    const j = Math.floor(t * rows);
    const along = ((Math.atan2(z, x) / TAU + 1) % 1) * n - (j % 2) / 2 + n;
    const [i, u, v] = [Math.floor(along) % n, along % 1, (t * rows) % 1];
    // The joints lie deeper: dark mortar.
    const joint = u < 0.068 || u > 0.932 || v < 0.098 || v > 0.902;
    return shade(blend(low, high, t + 0.12), joint ? 0.68 : 0.9 + hash(i, j, n + 5) * 0.16);
  };
};

/** A pointed roof of overlapping tiles, each lifted at its lower edge. 4 triangles a tile. */
export function shingles(line: Line, n: number, rows: number, lift = 0.0035): BufferGeometry {
  const [low, high] = [line[0]![1], line.at(-1)![1]];
  const list: [V3, V3, V3, V3][] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [((i + (j % 2) / 2) / n) * TAU, ((i + 1 + (j % 2) / 2) / n) * TAU];
      const [y0, y1] = [low + (j / rows) * (high - low), low + ((j + 1) / rows) * (high - low)];
      const at = (a: number, y: number, out: number, down = 0): V3 => { const r = radius(line, y) + out; return [Math.cos(a) * r, y - down, Math.sin(a) * r]; };
      const up = lift * (0.75 + hash(i, j, 3) * 0.5);
      const [P, Q] = [at(a0, y0, up, lift * 0.4), at(a1, y0, up, lift * 0.4)];
      list.push([at(a0, y1, 0), at(a1, y1, 0), Q, P], [P, Q, at(a1, y0, 0), at(a0, y0, 0)]);
    }
  return quads(list);
}

/** A flat wall facing +z from y = 0: a slab with some of its stones standing out. */
export function rubble(k: Kit, w: number, h: number, d: number, stone: readonly [w: number, h: number], low: number, high: number, seed: number, share = 0.45): void {
  k.add(block(w, h, d), (_x, y) => blend(low, high, y / h));
  const [n, rows] = [Math.floor(w / stone[0]), Math.floor(h / stone[1])];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n - (j % 2); i++) {
      if (hash(i, j, seed) > share) continue;
      const tone = shade(blend(low, high, (j + 0.5) / rows), 0.93 + hash(i, j, seed + 1) * 0.18);
      k.add(block(stone[0] * 0.86, stone[1] * 0.8, 0.006), tone, { x: (i + 0.5 + (j % 2) / 2 - n / 2) * stone[0], y: (j + 0.1) * stone[1], z: d / 2 });
    }
}

/** A pointed window with a stone frame, a sill and a bar down the middle, standing on y = 0 and facing +z. */
export function lancet(k: Kit, w: number, h: number, stone: number, light: number): void {
  const d = w * 0.2;
  k.add(sweep([{ at: [0, -h * 0.1, 0], w: w * 0.8, h: d }, { at: [0, h * 0.72, 0], w: w * 0.8, h: d }, { at: [0, h * 0.95, 0], w: w * 0.5, h: d }], { sides: 4, turn: Math.PI / 4, ends: ["open", h * 0.24] }), stone);
  k.add(sweep([{ at: [0, 0, d * 0.75], w: w * 0.52, h: d * 0.5 }, { at: [0, h * 0.68, d * 0.75], w: w * 0.52, h: d * 0.5 }, { at: [0, h * 0.86, d * 0.75], w: w * 0.32, h: d * 0.5 }], { sides: 4, turn: Math.PI / 4, ends: ["open", h * 0.16] }), light, { glow: true });
  k.add(block(w * 0.09, h * 0.95, d * 0.5), shade(stone, 0.8), { z: d * 1.1 });
  k.add(block(w * 0.72, h * 0.05, d * 0.5), shade(stone, 0.8), { y: h * 0.42, z: d * 1.1 });
  k.add(block(w * 1.4, h * 0.1, d * 2.2), shade(stone, 1.06), { y: -h * 0.14, z: d * 0.4 });
}

export interface TowerShape {
  x?: number;
  z?: number;
  y?: number;
  r: number;
  h: number;
  /** Height of the roof; 0 leaves an open top with battlements. */
  peak: number;
  wall: readonly [low: number, high: number];
  roof: readonly [low: number, high: number];
  /** Stones in a course, and courses. */
  n?: number;
  rows?: number;
  /** Directions and heights (0 to 1) of the windows. */
  windows?: readonly (readonly [angle: number, up: number])[];
  light?: number;
}
/** A round tower: battered foot, courses of stone, a gallery on corbels, battlements or a tiled roof with a finial. */
export function roundTower(k: Kit, { x = 0, y = 0, z = 0, r, h, peak, wall, roof, n = 10, rows = Math.round(h / 0.03), windows = [], light = 0xffd27a }: TowerShape): void {
  const line: Line = [[r * 1.16, 0], [r, h * 0.16], [r * 0.95, h * 0.86], [r * 0.98, h * 0.88]];
  k.group({ x, y, z }, () => {
    k.add(masonry(line, n, rows, r * 0.045), stones(...wall, line, n, rows), { crisp: true });
    around(n, r * 1.06, (cx, cz, a) => k.add(block(r * 0.2, r * 0.34, r * 0.3), shade(wall[0], 1.05), { x: cx, y: h * 0.88 - r * 0.24, z: cz, ry: outward(a) }));
    k.add(lathe([[r * 1.2, h * 0.88], [r * 1.24, h * 0.9], [r * 1.22, h]], n * 2, { ends: ["open", 0] }), shade(wall[1], 1.03));
    around(n, r * 1.16, (cx, cz, a) => k.add(block(r * 0.36, r * 0.3, r * 0.18), wall[1], { x: cx, y: h, z: cz, ry: outward(a) }));
    for (const [a, up] of windows) k.group({ x: Math.cos(a) * r * 0.97, y: h * up, z: Math.sin(a) * r * 0.97, ry: outward(a) }, () => lancet(k, r * 0.4, r * 0.95, shade(wall[1], 0.95), light));
    if (!peak) return;
    const top: Line = [[r * 1.4, 0], [r * 0.98, peak * 0.24], [r * 0.56, peak * 0.54], [r * 0.2, peak * 0.84], [r * 0.03, peak]];
    k.group({ y: h + r * 0.24 }, () => {
      const rowsUp = Math.max(6, Math.round(peak / 0.024));
      k.add(shingles(top, n + 2, rowsUp, r * 0.07), (_x, py, _z) => shade(blend(...roof, py / peak), Math.floor((py / peak) * rowsUp) % 2 ? 0.95 : 1.05), { shine: 0.25, crisp: true });
      k.add(lathe(top.map(([w, up]) => [w * 0.985, up]), n + 2, { ends: ["open", "open"] }), blend(...roof, 0.4));
      k.add(lathe([[r * 1.38, -0.001], [r * 0.9, -0.002]], n + 2, { ends: ["open", "open"] }), shade(roof[0], 0.6));
      k.add(lathe([[r * 0.05, peak * 0.96], [r * 0.14, peak + r * 0.08], [r * 0.04, peak + r * 0.2]], 8, { ends: ["open", r * 0.4] }), GOLD, { shine: 0.7 });
    });
  });
}

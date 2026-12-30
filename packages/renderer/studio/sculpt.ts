// Sculpting for the picture studio: a shape is a distance function (negative inside), shapes melt into each other, and
// `carve` turns the result into a smooth mesh with colours and soft shade. For things a kit of parts cannot do: faces.
import { BufferAttribute, BufferGeometry, Color } from "three";
import type { V3 } from "../src/map3d/shapes";

export type Field = (x: number, y: number, z: number) => number;

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export const ball = ([a, b, c]: V3, r: number): Field => (x, y, z) => Math.hypot(x - a, y - b, z - c) - r;
/** An ellipsoid; close to exact near its surface. */
export const egg = ([a, b, c]: V3, [rx, ry, rz]: V3): Field => (x, y, z) => {
  const [p, q, s] = [x - a, y - b, z - c];
  const k = Math.hypot(p / rx, q / ry, s / rz);
  const l = Math.hypot(p / (rx * rx), q / (ry * ry), s / (rz * rz));
  return l < 1e-9 ? -Math.min(rx, ry, rz) : (k * (k - 1)) / l;
};
/** A limb from `a` to `b`, `ra` thick at one end and `rb` at the other. */
export const limb = (a: V3, b: V3, ra: number, rb = ra): Field => {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const [p, q, s] = [x - a[0], y - a[1], z - a[2]];
    const t = clamp((p * dx + q * dy + s * dz) / l, 0, 1);
    return Math.hypot(p - dx * t, q - dy * t, s - dz * t) - (ra + (rb - ra) * t);
  };
};
/** A limb through several points; `radii` for each. */
export const rope = (points: readonly V3[], radii: readonly number[]): Field => melt(0.01, ...points.slice(1).map((p, i) => limb(points[i]!, p, radii[i]!, radii[i + 1]!)));

const soft = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
/** The shapes together, their seams rounded over `k`. */
export function melt(k: number, ...f: Field[]): Field {
  return (x, y, z) => {
    let d = f[0]!(x, y, z);
    for (let i = 1; i < f.length; i++) d = k > 0 ? soft(d, f[i]!(x, y, z), k) : Math.min(d, f[i]!(x, y, z));
    return d;
  };
}
/** `f` without `g`, the edge rounded over `k`. */
export const cut = (k: number, f: Field, g: Field): Field => (x, y, z) => -soft(-f(x, y, z), g(x, y, z), k);
export const both = (f: Field): Field => (x, y, z) => f(Math.abs(x), y, z);
export const shell = (f: Field, thick: number): Field => (x, y, z) => Math.abs(f(x, y, z)) - thick;
/** `f` with a relief on it: `by` is added to the distance (negative raises). */
export const relief = (f: Field, by: Field): Field => (x, y, z) => { const d = f(x, y, z); return d > 0.3 ? d - 0.1 : d + by(x, y, z); };

export interface Carving {
  field: Field;
  min: V3;
  max: V3;
  /** Edge of a cell. */
  cell: number;
  paint: number | ((x: number, y: number, z: number) => number);
  /** 0 matt to 1 polished. */
  gloss?: number | ((x: number, y: number, z: number) => number);
  /** How far the soft shade looks. */
  shade?: number;
}

/** The surface of a field by surface nets: one vertex in each cell the surface passes, moved to the crossing. */
export function carve({ field, min, max, cell, paint, gloss = 0.2, shade = 0.5 }: Carving): BufferGeometry {
  const n = min.map((m, i) => Math.ceil((max[i]! - m) / cell) + 1) as unknown as [number, number, number];
  const [nx, ny, nz] = n;
  const at = (i: number, j: number, k: number): number => (k * ny + j) * nx + i;
  const d = new Float32Array(nx * ny * nz).fill(1e3);
  // Blocks far from the surface are skipped.
  const B = 6;
  const reach = cell * B * 1.9;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const m = field(min[0] + (i + B / 2) * cell, min[1] + (j + B / 2) * cell, min[2] + (k + B / 2) * cell);
    const far = Math.abs(m) > reach;
    for (let c = k; c < Math.min(k + B, nz); c++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++)
      d[at(a, b, c)] = far ? m : field(min[0] + a * cell, min[1] + b * cell, min[2] + c * cell);
  }
  const vertex = new Int32Array(nx * ny * nz).fill(-1);
  const points: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let [inside, sx, sy, sz, c] = [0, 0, 0, 0, 0];
    for (let q = 0; q < 8; q++) if (d[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]! < 0) inside++;
    if (inside === 0 || inside === 8) continue;
    for (let q = 0; q < 8; q++) for (const bit of [1, 2, 4]) {
      if (q & bit) continue;
      const r = q | bit;
      const u = d[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]!;
      const v = d[at(i + (r & 1), j + ((r >> 1) & 1), k + (r >> 2))]!;
      if (u < 0 === v < 0) continue;
      const t = u / (u - v);
      sx += (q & 1) + (bit === 1 ? t : 0);
      sy += ((q >> 1) & 1) + (bit === 2 ? t : 0);
      sz += (q >> 2) + (bit === 4 ? t : 0);
      c++;
    }
    vertex[at(i, j, k)] = points.length / 3;
    points.push(min[0] + (i + sx / c) * cell, min[1] + (j + sy / c) * cell, min[2] + (k + sz / c) * cell);
  }
  const index: number[] = [];
  const quad = (a: number, b: number, c: number, e: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || e < 0) return;
    if (flip) index.push(a, c, b, a, e, c);
    else index.push(a, b, c, a, c, e);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = d[at(i, j, k)]! < 0;
    const V = (a: number, b: number, c: number): number => vertex[at(a, b, c)]!;
    if (here !== d[at(i + 1, j, k)]! < 0) quad(V(i, j - 1, k - 1), V(i, j, k - 1), V(i, j, k), V(i, j - 1, k), !here);
    if (here !== d[at(i, j + 1, k)]! < 0) quad(V(i - 1, j, k - 1), V(i - 1, j, k), V(i, j, k), V(i, j, k - 1), !here);
    if (here !== d[at(i, j, k + 1)]! < 0) quad(V(i - 1, j - 1, k), V(i, j - 1, k), V(i, j, k), V(i - 1, j, k), !here);
  }
  const count = points.length / 3;
  const normals = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  const shines = new Float32Array(count);
  const tint = new Color();
  const e = cell * 0.6;
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!];
    let [a, b, c] = [field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)];
    const l = Math.hypot(a, b, c) || 1;
    [a, b, c] = [a / l, b / l, c / l];
    normals.set([a, b, c], i * 3);
    // Soft shade: a surface that sees other parts of itself nearby gets less light.
    let shut = 0;
    for (const [s, w] of [[0.05, 0.9], [0.12, 0.65], [0.26, 0.4]] as const) shut += w * clamp((s - field(x + a * s, y + b * s, z + c * s)) / s, 0, 1);
    tint.set(typeof paint === "number" ? paint : paint(x, y, z)).multiplyScalar(1 - clamp(shut * shade, 0, 0.72));
    colours.set([tint.r, tint.g, tint.b], i * 3);
    shines[i] = typeof gloss === "number" ? gloss : gloss(x, y, z);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setAttribute("normal", new BufferAttribute(normals, 3));
  g.setAttribute("color", new BufferAttribute(colours, 3));
  g.setAttribute("aGloss", new BufferAttribute(shines, 1));
  g.setIndex(index);
  return g;
}

/** Mixes two colours (0xrrggbb), `t` from 0 to 1. */
export function blend(a: number, b: number, t: number): number {
  const k = clamp(t, 0, 1);
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
}
/** 0 below `a`, 1 above `b`, smooth between. */
export const step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** A smooth bump, 1 at `at` and 0 from `r` on. */
export const spot = (x: number, y: number, at: readonly [number, number], rx: number, ry = rx): number => 1 - step(0, 1, Math.hypot((x - at[0]) / rx, (y - at[1]) / ry));

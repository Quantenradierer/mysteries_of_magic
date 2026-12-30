// The solid things of the start screen (docs/ui-visual-guide.md §2): crags, mountain ranges and the two towers that meet tip
// to tip. Built in code like every model of the game; pure and deterministic, so the tests can count them.
import { BufferAttribute, BufferGeometry, TorusGeometry, Vector3 } from "three";
import type { Kit, ModelGeometry, Paint } from "../map3d/kit";
import { lathe, sheet, sweep, type V3 } from "../map3d/shapes";
import { around, blend, block, crystal, drum, HALF, leafage, outward, panel, shade, spire, still, TAU, WOOD } from "../map3d/places/parts";
import { hash, lancet, type Line, masonry, shingles, stones } from "./stonework";

export { hash };

const soft = (t: number): number => t * t * (3 - 2 * t);
/** Smooth noise from 0 to 1. */
export function noise(x: number, y: number, seed = 0): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [soft(x - i), soft(y - j)];
  const row = (k: number): number => hash(i, j + k, seed) * (1 - u) + hash(i + 1, j + k, seed) * u;
  return row(0) * (1 - v) + row(1) * v;
}
/** Sharp crests: 1 on a ridge, 0 between. */
const ridged = (x: number, y: number, seed: number): number => 1 - Math.abs(noise(x, y, seed) * 2 - 1);

/** Multi-octave smooth noise from 0 to 1. */
const fbm = (x: number, y: number, seed: number, octaves = 4): number => {
  let [sum, amp, norm] = [0, 1, 0];
  for (let o = 0; o < octaves; o++) {
    sum += noise(x, y, seed + o * 7) * amp;
    norm += amp;
    x *= 2.03;
    y *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
};

/** Ridged multifractal: connected mountain spines with sharp crests and smooth valleys. */
const ridges = (x: number, y: number, seed: number, octaves = 4): number => {
  let [sum, amp, weight, norm] = [0, 1, 1, 0];
  for (let o = 0; o < octaves; o++) {
    const r = ridged(x, y, seed + o * 11);
    const s = r * r * weight;
    weight = Math.min(1, Math.max(0, s * 1.8));
    sum += s * amp;
    norm += amp;
    x *= 2.07;
    y *= 2.07;
    amp *= 0.5;
  }
  return sum / norm;
};

/** Rounds the light on a faceted surface: each corner leans towards the mean of the faces that meet there. */
function soften(g: BufferGeometry, by = 0.72): void {
  const [position, normal] = [g.getAttribute("position"), g.getAttribute("normal")];
  const sums = new Map<string, Vector3>();
  const key = (i: number): string => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 1000)).join();
  const n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const at = key(i);
    n.fromBufferAttribute(normal, i);
    const sum = sums.get(at);
    if (sum) sum.add(n);
    else sums.set(at, n.clone());
  }
  for (const sum of sums.values()) sum.normalize();
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(normal, i).lerp(sums.get(key(i))!, by).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

/** What the shared materials expect of every model: a colour, and a shine without joints. */
function finish(points: number[], paint: (p: Vector3, n: Vector3) => number, shine = 0): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.computeVertexNormals();
  soften(g);
  const [position, normal] = [g.getAttribute("position"), g.getAttribute("normal")];
  const colours = new Float32Array(position.count * 3);
  const rig = new Float32Array(position.count * 4);
  const [p, n] = [new Vector3(), new Vector3()];
  for (let i = 0; i < position.count; i++) {
    const c = paint(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i));
    // From sRGB to the linear space of vertex colours.
    colours.set([16, 8, 0].map((s) => (((c >> s) & 255) / 255) ** 2.2), i * 3);
    rig[i * 4 + 3] = shine;
  }
  g.setAttribute("color", new BufferAttribute(colours, 3));
  g.setAttribute("aRig", new BufferAttribute(rig, 4));
  return g;
}

export interface RockLook {
  /** Stone in shade and in light, and what grows on level ground. */
  low: number;
  high: number;
  cover: number;
}
export const SOLARIUS_ROCK: RockLook = { low: 0x4d4350, high: 0xa8968c, cover: 0x6f8a45 };
/** The ledge the wizard stands on: bare, dark stone near the eye. */
export const LEDGE_ROCK: RockLook = { low: 0x2c2536, high: 0x6a5c6c, cover: 0x545048 };
export const LUNARIUS_ROCK: RockLook = { low: 0x2e2a52, high: 0x7a78b8, cover: 0x4a7f92 };

/** A crag with a level top at y = 0, falling to `deep` below. `r` is the radius of the top. */
export function crag(r: number, deep: number, look: RockLook, seed: number, sides = 44, rows = 20, fine = false): BufferGeometry {
  // With `fine` it is the same rock with four times the triangles, and small cracks and ledges to fill them.
  const [top, less] = fine ? [8, 0.5] : [4, 1];
  if (fine) [sides, rows] = [sides * 2, rows * 2];
  const at = (i: number, j: number): V3 => {
    const a = (i / sides) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    if (j < 0) {
      // The level top: a few rings to the middle.
      const k = 1 + j / top;
      const w = r * k * (1 + (noise(c * 2 + 9, s * 2 + 9, seed) - 0.5) * 0.35 * k);
      return [c * w, (noise(c * w * 2.2 + 20, s * w * 2.2 + 20, seed) - 0.55) * 0.16 * r * k * k, s * w];
    }
    const t = j / rows;
    const y = -deep * t ** 1.25;
    // Buttresses run down the whole face; ledges run round it.
    const buttress = ridged(c * 2.4 + 5, s * 2.4 + 5, seed) - 0.5;
    const fold = ridged(c * 5 + y * 0.25 + 30, s * 5 + 30, seed + 1) - 0.5 + (ridged(c * 13 + y * 0.6 + 60, s * 13 + 60, seed + 4) - 0.5) * 0.35 + (fine ? (ridged(c * 27 + y * 1.3 + 90, s * 27 - y * 0.8 + 90, seed + 6) - 0.5) * 0.3 : 0);
    const ledge = noise(a * 1.2, y * 2.6 / Math.max(1, r * 0.5), seed + 2) - 0.5 + (fine ? (ridged(a * 3.1, y * 6.5, seed + 7) - 0.5) * 0.24 : 0);
    const w = r * (1 + (noise(c * 2 + 9, s * 2 + 9, seed) - 0.5) * 0.35) * (1 + t * 0.75 + Math.sin(Math.min(1, t * 5) * Math.PI) * -0.06);
    const out = w * (1 + soft(Math.min(1, t * 4)) * (buttress * 0.46 + fold * 0.24 + ledge * 0.26));
    return [c * out, y + (hash(i % sides, j, seed) - 0.5) * (deep / rows) * 0.7 * Math.min(1, j * less), s * out];
  };
  const points: number[] = [];
  for (let j = -top; j < rows; j++)
    for (let i = 0; i < sides; i++) {
      const [a, b, c, d] = [at(i, j), at((i + 1) % sides, j), at(i, j + 1), at((i + 1) % sides, j + 1)];
      if ((i + j) & 1) points.push(...a, ...b, ...c, ...b, ...d, ...c);
      else points.push(...a, ...d, ...c, ...a, ...b, ...d);
    }
  return finish(points, (p, n) => {
    const grain = 0.86 + hash(Math.round(p.x * 9), Math.round(p.y * 9), Math.round(p.z * 9)) * 0.14;
    if (n.y > 0.62) return shade(look.cover, grain * (0.8 + noise(p.x * 1.5, p.z * 1.5, seed) * 0.4));
    return shade(blend(look.low, look.high, 0.35 + n.y * 0.7 + (noise(p.y * 1.7, p.x + p.z, seed) - 0.5) * 0.5), grain);
  });
}

/** A range of peaks that stand out of the clouds, from `near` to `far` ahead of the camera (-z). Heights are over y = 0. */
export function range(wide: number, near: number, far: number, look: RockLook, snow: number, seed: number, columns = 150, rows = 28, fine = false): BufferGeometry {
  if (fine) [columns, rows] = [columns * 2, rows * 2];
  const height = (x: number, z: number): number => {
    const edge = Math.min(1, Math.max(0, (-z - near) / 14));
    const taper = edge * edge * (3 - 2 * edge);
    const base = fbm(x * 0.022 + 50, z * 0.032 + 50, seed, 3);
    const spine = ridges(x * 0.036 + 80, z * 0.045 + 80, seed + 1, 4);
    const massif = Math.max(0, base - 0.32) / 0.68;
    return -0.4 + taper * (base * 1.4 + massif * (1.8 + spine * 6.8));
  };
  const zAt = (j: number): number => -(near + (far - near) * (j / rows) ** 1.3);
  const wAt = (j: number): number => wide * (0.55 + 0.45 * (j / rows));
  const at = (i: number, j: number): V3 => {
    const dz = Math.abs(zAt(Math.min(rows, j + 1)) - zAt(Math.max(0, j - 1))) * 0.5;
    const dx = wAt(j) / columns;
    const z = zAt(j) + (hash(i, j, seed) - 0.5) * 0.35 * dz;
    // Wider further away, as the view is.
    const x = (i / columns - 0.5) * wAt(j) + (hash(j, i, seed) - 0.5) * 0.35 * dx;
    return [x, height(x, z), z];
  };
  const points: number[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
      if ((i + j) & 1) points.push(...a, ...b, ...c, ...b, ...d, ...c);
      else points.push(...a, ...d, ...c, ...a, ...b, ...d);
    }
  return finish(points, (p, n) => {
    const grain = 0.92 + hash(Math.round(p.x * 3), Math.round(p.y * 3), Math.round(p.z * 3)) * 0.14;
    const slope = 1 - Math.max(0, n.y);
    const coverMix = Math.max(0, Math.min(1, (1 - slope * 2.2) * (1 - (p.y - 0.8) / 2.2)));
    const snowLine = 3.2 + (noise(p.x * 0.12 + 10, p.z * 0.12 + 10, seed + 5) - 0.5) * 1.6;
    const snowMix = Math.max(0, Math.min(1, (p.y - snowLine) * 0.9)) * Math.max(0, Math.min(1, (n.y - 0.38) * 3.5));
    // Bake directional key light and valley AO so both Solarius and inverted Lunarius ridges keep 3D relief.
    const sunDot = Math.max(0, n.x * 0.65 + n.y * 0.55 - n.z * 0.52);
    const ao = 0.5 + 0.5 * Math.min(1, Math.max(0, (p.y + 0.4) / 4.5));
    let base = blend(look.low, look.high, 0.08 + sunDot * 0.8 + n.y * 0.12);
    if (coverMix > 0) base = blend(base, look.cover, coverMix * 0.85);
    if (snowMix > 0) base = blend(base, snow, snowMix);
    return shade(base, grain * ao);
  });
}

export interface TowerLook {
  wall: [low: number, high: number];
  roof: [low: number, high: number];
  metal: number;
  light: number;
}
export const SOLARIUS_TOWER: TowerLook = { wall: [0xb9a897, 0xfbf0dc], roof: [0x4a2aa8, 0x9a74f0], metal: 0xf0bf4a, light: 0xffc766 };
export const LUNARIUS_TOWER: TowerLook = { wall: [0x5c5a9c, 0xb4b8ee], roof: [0x0d5c74, 0x3fd0d8], metal: 0xb8d4f4, light: 0x7af0ff };

/**
 * The Planar Tower of the map (`places/sites.ts`), as seen from close by: one unit high, its tip at y = 1. With
 * `fine` every stone and tile is there: about eight times the triangles.
 */
export function greatTower(look: TowerLook, fine = false): ModelGeometry {
  const { metal, light } = look;
  /** The sides of a round thing. */
  const n = (sides: number): number => (fine ? sides * 3 : sides);
  /** A round wall: smooth, or laid in stones of about one size. */
  const round = (k: Kit, line: Line, sides: number): void => {
    if (!fine) return void k.add(lathe(line, sides, { ends: ["open", 0] }), wall);
    const [r, h] = [line.reduce((sum, [w]) => sum + w, 0) / line.length, line.at(-1)![1] - line[0]![1]];
    const [count, rows] = [Math.max(9, Math.round((r * TAU) / 0.0235)), Math.max(3, Math.round(h / 0.0126))];
    k.add(masonry(line, count, rows), stones(...look.wall, line, count, rows), { crisp: true });
    k.add(lathe([[line.at(-1)![0], line.at(-1)![1] - 0.001], [line.at(-1)![0], line.at(-1)![1]]], n(sides), { ends: ["open", 0] }), look.wall[1]);
  };
  const wall: Paint = (x, y, z) => shade(blend(...look.wall, y / 0.7 + 0.15), 0.93 + hash(Math.floor((Math.atan2(z, x) / TAU + 1) * 18 + (Math.floor(y * 44) % 2) * 0.5), Math.floor(y * 44)) * 0.12);
  const window = (k: Kit, r: number, y: number, a: number, w: number, h: number, lean = 0): void =>
    void k.group({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, ry: outward(a), rx: lean }, () => {
      if (fine) return lancet(k, w, h, shade(look.wall[1], 0.92), light);
      k.add(sweep([{ at: [0, -h * 0.12, 0], w: w * 0.78, h: 0.004 }, { at: [0, h * 0.8, 0], w: w * 0.78, h: 0.004 }], { sides: 4, turn: Math.PI / 4, ends: ["open", h * 0.42] }), shade(look.wall[1], 0.92));
      k.add(sweep([{ at: [0, 0, 0.0035], w: w * 0.5, h: 0.003 }, { at: [0, h * 0.72, 0.0035], w: w * 0.5, h: 0.003 }], { sides: 4, turn: Math.PI / 4, ends: ["open", h * 0.32] }), light, { glow: true });
    });
  /** A pointed roof with ribs and a finial. */
  const roof = (k: Kit, r: number, h: number, sides: number, y: number): void => {
    k.group({ y }, () => {
      const line: [number, number][] = [[r, 0], [r * 0.7, h * 0.2], [r * 0.42, h * 0.46], [r * 0.2, h * 0.74], [r * 0.045, h]];
      if (fine) {
        const rows = Math.round(h / 0.0125);
        k.add(lathe([[r * 0.98, 0], [r * 0.6, 0.001]], n(sides), { ends: ["open", "open"] }), shade(look.roof[0], 0.7));
        // What shows between the tiles.
        k.add(lathe(line.map(([w, up]) => [w * 0.985, up]), n(sides), { ends: ["open", "open"] }), blend(...look.roof, 0.4));
        k.add(shingles(line, Math.max(12, Math.round((r * TAU) / 0.021)), rows, 0.003), (_x, py) => shade(blend(...look.roof, py / h), Math.floor((py / h) * rows) % 2 ? 0.94 : 1.05), { shine: 0.35, crisp: true });
      } else k.add(lathe(line, sides, { ends: [0, 0.004] }), (_x, py) => blend(...look.roof, py / h), { shine: 0.35 });
      k.add(lathe([[r * 1.04, -0.004], [r * 1.04, 0.006]], n(sides), { ends: [0, 0] }), metal, { shine: 0.8 });
      if (sides < 10) return;
      around(8, 1, (x, z) => k.add(sweep(line.map(([w, up]) => ({ at: [x * w * 1.005, up + 0.001, z * w * 1.005] as V3, w: 0.0028 })), { sides: n(3), ends: ["open", "open"], side: [-z, 0, x] }), metal, { shine: 0.8 }));
    });
  };
  /** A small tower that grows out of the side of the great one. */
  const turret = (k: Kit, a: number, from: number, y: number, r: number, h: number): void =>
    void k.group({ x: Math.cos(a) * from, y, z: Math.sin(a) * from }, () => {
      round(k, [[0.002, -r * 2.6], [r * 0.6, -r * 1.2], [r, 0], [r * 0.96, h], [r * 1.2, h + r * 0.35], [r * 1.2, h + r * 0.6]], 10);
      if (fine) around(8, r * 1.04, (x, z, b) => k.add(block(r * 0.18, r * 0.3, r * 0.24), shade(look.wall[1], 0.9), { x, y: h - r * 0.05, z, ry: outward(b) }));
      k.add(lathe([[r * 1.06, -0.002], [r * 1.06, 0.007]], n(10), { ends: [0, 0] }), metal, { shine: 0.8 });
      window(k, r * 0.99, h * 0.35, a, r * 0.7, h * 0.36);
      roof(k, r * 1.42, r * 4.3, 9, h + r * 0.6);
    });

  return still((k) => {
    // Steps, a wide foot with buttresses, and a shaft that narrows to a gallery.
    k.add(lathe([[0.185, -0.03], [0.185, 0.012], [0.168, 0.012], [0.168, 0.024], [0.152, 0.024], [0.152, 0.036]], n(20), { ends: ["open", 0] }), wall, { facet: true });
    round(k, [[0.126, 0.03], [0.108, 0.1], [0.09, 0.2], [0.078, 0.34], [0.072, 0.48], [0.076, 0.53], [0.108, 0.565], [0.108, 0.58]], 20);
    around(6, 1, (x, z, a) => {
      // None before the door.
      if (z > 0.99) return;
      k.add(sweep([{ at: [x * 0.142, 0.03, z * 0.142], w: 0.017, h: 0.02 }, { at: [x * 0.128, 0.11, z * 0.128], w: 0.014, h: 0.016 }, { at: [x * 0.092, 0.22, z * 0.092], w: 0.01, h: 0.01 }], { sides: 4, turn: Math.PI / 4, side: [-z, 0, x], ends: ["open", 0] }), shade(look.wall[1], 0.86));
      k.add(crystal(0.008, 0.036, 4, 0.6), metal, { x: x * 0.126, y: 0.118, z: z * 0.126, ry: a, shine: 0.7 });
    }, TAU / 12);
    for (const y of [0.2, 0.34]) k.add(lathe([[0.094 - (y - 0.2) * 0.093, y], [0.0955 - (y - 0.2) * 0.093, y + 0.012]], n(20), { ends: [0, 0] }), metal, { shine: 0.75 });
    // The band of runes that climbs the shaft: the light inside shows through it.
    const turn = (t: number, up: number): V3 => {
      const [a, y] = [t * TAU * 1.75 + 2.1, 0.215 + t * 0.27 + up];
      const r = 0.0905 - Math.max(0, Math.min(1, (y - 0.2) / 0.14)) * 0.012 - Math.max(0, y - 0.34) * 0.043 + 0.0022;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    };
    const steps = Array.from({ length: n(48) + 1 }, (_, i) => i / n(48));
    k.add(sheet([steps.map((t) => turn(t, 0.013)), steps.map((t) => turn(t, 0))], 0), metal, { shine: 0.8 });
    k.add(sheet([steps.map((t) => turn(t, 0.0085)), steps.map((t) => turn(t, 0.0045))].map((row) => row.map(([x, y, z]): V3 => [x * 1.012, y, z * 1.012])), 0), light, { glow: true });
    for (const [a, y] of [[1.2, 0.15], [1.75, 0.27], [1.35, 0.4], [2.6, 0.18], [0.5, 0.2], [0.75, 0.42], [2.35, 0.44], [3.3, 0.3], [4.4, 0.22], [5.4, 0.36]] as const) window(k, 0.115 - y * 0.09 + (y < 0.2 ? (0.2 - y) * 0.09 : 0), y, a, 0.017, 0.044, -0.05);
    // The door, towards the camera.
    k.group({ z: 0.121 }, () => {
      k.add(block(0.07, 0.1, 0.03), shade(look.wall[1], 0.95), { y: 0.03 });
      k.add(spire(0.05, 0.04, 4), look.roof[1], { y: 0.13, ry: Math.PI / 4, s: [1, 1, 0.55] });
      k.add(sweep([{ at: [0, 0.036, 0.0165], w: 0.028, h: 0.002 }, { at: [0, 0.092, 0.0165], w: 0.028, h: 0.002 }], { sides: 4, turn: Math.PI / 4, ends: ["open", 0.02] }), light, { glow: true });
    });
    if (fine) around(28, 0.099, (x, z, a) => k.add(block(0.009, 0.02, 0.018), shade(look.wall[1], 0.88), { x, y: 0.543, z, ry: outward(a) }));
    // The gallery with its rail, and the round hall of light under the great roof.
    around(20, 0.105, (x, z, a) => k.add(block(0.016, 0.02, 0.006), shade(look.wall[1], 0.95), { x, y: 0.58, z, ry: outward(a) }));
    k.add(lathe([[0.112, 0.6], [0.112, 0.606]], n(20), { ends: [0, 0] }), metal, { shine: 0.8 });
    k.add(drum(0.07, 0.068, 0.115, n(16), true), wall, { y: 0.578 });
    around(10, 0.0695, (_x, _z, a) => window(k, 0.0695, 0.605, a, 0.021, 0.066), HALF);
    k.add(lathe([[0.07, 0.69], [0.094, 0.706], [0.094, 0.715]], n(16), { ends: ["open", 0] }), shade(look.wall[1], 0.95));
    roof(k, 0.108, 0.272, 16, 0.715);
    for (const [a, from, y, r, h] of [[0.35, 0.1, 0.36, 0.03, 0.09], [2.75, 0.098, 0.27, 0.026, 0.075], [4.9, 0.095, 0.42, 0.028, 0.08], [1.95, 0.088, 0.475, 0.0155, 0.045]] as const) turret(k, a, from, y, r, h);
    // Four horns round the roof lean to the point where the magic is.
    around(4, 1, (x, z) => k.add(sweep([{ at: [x * 0.092, 0.706, z * 0.092], w: 0.008 }, { at: [x * 0.112, 0.76, z * 0.112], w: 0.0065 }, { at: [x * 0.1, 0.82, z * 0.1], w: 0.001 }], { sides: n(5), side: [-z, 0, x], ends: ["open", 0.001] }), metal, { shine: 0.8 }), Math.PI / 4);
    k.add(new TorusGeometry(0.02, 0.0028, n(4), n(20)).rotateX(HALF), metal, { y: 0.965, shine: 0.8 });
    k.add(crystal(0.009, 0.03, 5, 0.7), light, { y: 0.972, glow: true });
  });
}

/** Tall crystals in a cluster, the woods of the other world. */
export function crystals(low: number, high: number, seed: number, fine = false): ModelGeometry {
  return still((k) => {
    // Splinters round the foot of the tall ones.
    for (let i = 0; fine && i < 14; i++) {
      const [a, h, r] = [i * 1.7 + seed, 0.05 + hash(i, seed, 4) * 0.12, 0.1 + hash(i, seed, 5) * 0.13];
      k.add(crystal(0.009 + h * 0.08, h, 6, 0.5), (_x, y) => blend(low, high, y / 0.2 + 0.15), { x: Math.cos(a) * r, y: -0.02, z: Math.sin(a) * r, rz: -Math.cos(a) * r * 3.4, rx: Math.sin(a) * r * 3.4, facet: true, shine: 0.5 });
    }
    for (let i = 0; i < 7; i++) {
      const [a, h] = [i * 2.4 + seed, 0.16 + hash(i, seed) * 0.34];
      const r = i === 0 ? 0 : 0.07 + hash(i, seed, 1) * 0.1;
      const w = 0.028 + h * 0.05;
      const cutStone = (): BufferGeometry => sweep([[0, 0.8], [0.2, 0.92], [0.46, 1], [0.62, 0.97], [0.78, 0.6]].map(([t, f]) => ({ at: [0, h * t!, 0] as V3, w: w * f! })), { sides: 6, ends: ["open", h * 0.22] });
      k.add(fine ? cutStone() : crystal(w, h, 6, 0.4), (_x, y) => blend(low, high, y / 0.4), { x: Math.cos(a) * r, y: -0.03, z: Math.sin(a) * r, rz: -Math.cos(a) * r * 2.6, rx: Math.sin(a) * r * 2.6, facet: true, shine: 0.5 });
    }
    k.add(panel(0.001, 0.001), high, { y: 0.05, glow: true });
  });
}

/** The trees near the eye, with about four times the triangles of the map's. */
export function fineTree(kind: "pine" | "broadleaf"): ModelGeometry {
  return still((k) => {
    if (kind === "pine") {
      k.add(sweep([{ at: [0, -0.02, 0], w: 0.03 }, { at: [0, 0.14, 0], w: 0.018 }, { at: [0, 0.5, 0], w: 0.006 }], { sides: 6, ends: ["open", "open"] }), 0x8a6238);
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        const [r, y, tip] = [0.175 - 0.14 * t, 0.12 + 0.42 * t, blend(0x37803f, 0x8ccb78, t)];
        // Boughs: the edge goes out and in, and hangs.
        const sides = 2 * Math.round(9 - t * 3);
        const edge = Array.from({ length: sides }, (_, j): V3 => { const w = r * (j % 2 ? 0.68 : 0.92 + hash(j, i) * 0.16); const a = (j / sides) * TAU + i * 1.1; return [Math.cos(a) * w, (j % 2 ? 0.012 : -0.012), Math.sin(a) * w]; });
        k.add(sheet([[...edge, edge[0]!].map(([x, _y, z]): V3 => [x * 0.08, 0.13 - 0.02 * t, z * 0.08]), [...edge, edge[0]!]], 0), (x, py, z) => (py > 0.05 ? shade(tip, 0.64) : shade(tip, Math.hypot(x, z) > r * 0.8 ? 1.14 : 0.78)), { y });
      }
      return;
    }
    k.add(sweep([{ at: [0, -0.02, 0], w: 0.034 }, { at: [0.004, 0.1, 0], w: 0.02 }, { at: [0, 0.26, 0.004], w: 0.014 }], { sides: 8, ends: ["open", "open"] }), WOOD);
    for (const [x, y, z, r, seed] of [[0, 0.37, 0, 0.13, 1], [0.085, 0.3, 0.03, 0.09, 2], [-0.08, 0.31, 0.04, 0.092, 3], [0.01, 0.29, -0.09, 0.09, 4], [0.03, 0.3, 0.095, 0.082, 5], [-0.05, 0.42, -0.04, 0.08, 6], [0.055, 0.43, 0.02, 0.078, 7]] as const)
      k.add(leafage(r, 9, 4, 40 + seed, 0.17), (_x, py) => blend(0x3f7434, 0x93c45c, (y + py - 0.22) / 0.27), { x, y, z, ry: seed });
  });
}

/** Where things grow on the level top of a crag: `count` places between two radii, none before the door (+z). */
export function places(count: number, from: number, to: number, seed: number): { x: number; z: number; turn: number; size: number }[] {
  const out: { x: number; z: number; turn: number; size: number }[] = [];
  for (let i = 0; out.length < count && i < count * 6; i++) {
    const a = hash(i, seed) * TAU;
    if (Math.abs(a - HALF) < 0.5) continue;
    const r = from + (to - from) * Math.sqrt(hash(i, seed, 7));
    out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, turn: hash(i, seed, 8) * TAU, size: 0.75 + hash(i, seed, 9) * 0.6 });
  }
  return out;
}

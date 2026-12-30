// What the buildings of the picture studio are built of: cut stones, bricks, boards, beams, roof tiles, doors, windows,
// columns. Every stone and every tile is a piece of its own with a cut edge, so that light finds the joints. Walls stand on
// y = 0 and face +z. The buildings themselves are in `buildings.ts`, the things that stand about in `props.ts`.
import { BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, PlaneGeometry, RingGeometry, TorusGeometry } from "three";
import { between, chance, tone } from "../src/battle3d/scenic";
import { type Kit, type Placed, shape } from "../src/map3d/kit";
import { lathe, plate, sheet, sweep, type V3 } from "../src/map3d/shapes";

const { box, cylinder, ball, gem } = shape;
export const HALF = Math.PI / 2;
export const TIMBER = 0x6e4a2c;
export const PLASTER = 0xf0dfbd;
export const STONE = 0xb4ada0;
export const PALE = 0xe8e0d0;
export const MARBLE = 0xf4eee2;
export const BRICK = 0xb4583c;
export const PLANK = 0xa8743f;
export const GOLD = 0xf0b83c;
export const STEEL = 0xc4ccd6;
export const IRON = 0x4a5058;
export const LIT = 0xffc860;
export const RED = 0xc8402c;
export const TILE = 0xc65a3a;
export const SLATE = 0x4f6690;
export const GREEN = 0x4a8a4a;
export const COPPER = 0x4fa890;
export const THATCH = 0xd8a850;
export const both = (f: (s: 1 | -1) => void): void => { f(1); f(-1); };
export const times = (n: number, f: (i: number) => void): void => { for (let i = 0; i < n; i++) f(i); };

type P2 = readonly [number, number];

/** Flat faces from convex outlines, counter-clockwise as seen from outside. */
function faces(polygons: readonly (readonly V3[])[]): BufferGeometry {
  const out: number[] = [];
  for (const p of polygons) for (let i = 2; i < p.length; i++) out.push(...p[0]!, ...p[i - 1]!, ...p[i]!);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(out), 3));
  g.computeVertexNormals();
  return g;
}

/** A piece with a cut edge round its front: from z = 0, where it is open, to z = d. `hidden`: the first side is not seen either. */
export function slab(outline: readonly P2[], d: number, bevel = 0, hidden = false): BufferGeometry {
  const n = outline.length;
  const [cx, cy] = [0, 1].map((a) => outline.reduce((sum, p) => sum + p[a]!, 0) / n) as [number, number];
  const front = outline.map(([x, y]): V3 => { const far = Math.hypot(x - cx, y - cy) || 1; const k = 1 - Math.min(0.45, (bevel * 1.35) / far); return [cx + (x - cx) * k, cy + (y - cy) * k, d]; });
  const all: V3[][] = [front];
  for (let i = hidden ? 1 : 0; i < n; i++) {
    const [a, b] = [outline[i]!, outline[(i + 1) % n]!];
    all.push([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], d - bevel], [a[0], a[1], d - bevel]]);
    if (bevel > 0) all.push([[a[0], a[1], d - bevel], [b[0], b[1], d - bevel], front[(i + 1) % n]!, front[i]!]);
  }
  return faces(all);
}

/** A cut stone, a brick or a board: w by h, its back at z = 0, its face at z = d. */
export function block(w: number, h: number, d: number, bevel = 0.005): BufferGeometry {
  const [x, y] = [w / 2, h / 2];
  const b = Math.min(bevel, x * 0.6, y * 0.6, d * 0.8);
  const ring = (i: number, z: number): V3[] => [[-x + i, -y + i, z], [x - i, -y + i, z], [x - i, y - i, z], [-x + i, y - i, z]];
  const [back, edge, front] = [ring(0, 0), ring(0, d - b), ring(b, d)];
  const all: V3[][] = [front];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; all.push([back[i]!, back[j]!, edge[j]!, edge[i]!], [edge[i]!, edge[j]!, front[j]!, front[i]!]); }
  return faces(all);
}

/** A squared timber or a stone rail: the four long edges are planed off. */
export function beam(x: number, y: number, z: number, bevel = 0.004): BufferGeometry {
  // Drawn along c, then the axes are swapped round.
  const [a, b, c, place]: [number, number, number, (p: V3) => V3] = z >= x && z >= y ? [x, y, z, (p) => p] : x >= y ? [y, z, x, ([u, v, w]) => [w, u, v]] : [z, x, y, ([u, v, w]) => [v, w, u]];
  const [i, j] = [a / 2, b / 2];
  const e = Math.min(bevel, i * 0.6, j * 0.6);
  const outline: P2[] = [[-i + e, -j], [i - e, -j], [i, -j + e], [i, j - e], [i - e, j], [-i + e, j], [-i, j - e], [-i, -j + e]];
  const [near, far] = [c / 2, -c / 2];
  const all: V3[][] = [outline.map(([u, v]): V3 => [u, v, near]), outline.map(([u, v]): V3 => [u, v, far]).reverse()];
  outline.forEach(([u, v], n) => { const [p, q] = outline[(n + 1) % 8]!; all.push([[u, v, far], [p, q, far], [p, q, near], [u, v, near]]); });
  return faces(all.map((f) => f.map(place)));
}

/** A block with every edge cut: the corner stones. */
function cornerStone(x: number, y: number, z: number, b = 0.006): BufferGeometry {
  const [i, j, k] = [x / 2, y / 2, z / 2];
  const all: V3[][] = [];
  const flip = (p: V3[], turn: boolean): void => void all.push(turn ? p.reverse() : p);
  both((s) => {
    flip([[-i + b, -j + b, s * k], [i - b, -j + b, s * k], [i - b, j - b, s * k], [-i + b, j - b, s * k]], s < 0);
    flip([[s * i, -j + b, -k + b], [s * i, j - b, -k + b], [s * i, j - b, k - b], [s * i, -j + b, k - b]], s < 0);
    flip([[-i + b, s * j, -k + b], [-i + b, s * j, k - b], [i - b, s * j, k - b], [i - b, s * j, -k + b]], s < 0);
    both((t) => {
      flip([[-i + b, s * j, t * (k - b)], [i - b, s * j, t * (k - b)], [i - b, s * (j - b), t * k], [-i + b, s * (j - b), t * k]], s * t > 0);
      flip([[s * i, -j + b, t * (k - b)], [s * i, j - b, t * (k - b)], [s * (i - b), j - b, t * k], [s * (i - b), -j + b, t * k]], s * t < 0);
      flip([[s * i, t * (j - b), -k + b], [s * i, t * (j - b), k - b], [s * (i - b), t * j, k - b], [s * (i - b), t * j, -k + b]], s * t < 0);
      both((u) => flip([[s * i, t * (j - b), u * (k - b)], [s * (i - b), t * j, u * (k - b)], [s * (i - b), t * (j - b), u * k]], s * t * u < 0));
    });
  });
  return faces(all);
}

/** A ring as round as it should be when seen close. */
export const hoop = (r: number, tube: number, arc = Math.PI * 2, sides = 6, round = 26): BufferGeometry => new TorusGeometry(r, tube, sides, Math.max(6, Math.round((round * arc) / (Math.PI * 2))), arc);
export const rod = (top: number, bottom: number, h: number, sides = 12): BufferGeometry => cylinder(top, bottom, h, sides);
/** A disc that faces +z. */
export const disc = (r: number, sides = 20): BufferGeometry => new CircleGeometry(r, sides);

/** No two stones have the same colour: lighter or darker, and a little warmer or colder. */
const stony = (c: number, a: number, b: number, much = 1): number => tone(between(c, chance(b, a) > 0.5 ? 0xc8a47c : 0x8c98a8, 0.12 * much * chance(a * 1.7, b)), 1 + (chance(a, b) - 0.5) * 0.22 * much);

export type Wall = "stone" | "pale" | "plaster" | "brick" | "planks" | "logs" | "marble";
const COLOURS: Record<Wall, number> = { stone: STONE, pale: PALE, plaster: PLASTER, brick: BRICK, planks: PLANK, logs: 0x94602f, marble: MARBLE };
/** How long and how high the stones of a wall are. */
const COURSES: Partial<Record<Wall, P2>> = { stone: [0.1, 0.056], pale: [0.115, 0.062], brick: [0.076, 0.037], marble: [0.17, 0.085] };

/** One course of stones from `a` to `b` at height y, their backs at `z`. */
function course(k: Kit, a: number, b: number, y: number, h: number, z: number, long: number, kind: Wall, c: number, seed: number): void {
  const n = Math.max(1, Math.round((b - a) / long));
  const cuts = kind === "stone" || kind === "pale"
    ? Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * (i === 0 || i === n ? i : i + (chance(i, seed) - 0.5) * 0.55)) / n)
    : [a, ...Array.from({ length: n }, (_, i) => a + ((b - a) * (i + (Math.abs(Math.round(seed)) % 2 ? 0.5 : 1))) / n).filter((x) => x > a + 0.01 && x < b - 0.01), b];
  const joint = kind === "marble" ? 0.0025 : kind === "brick" ? 0.005 : 0.006;
  for (let i = 1; i < cuts.length; i++) {
    const w = cuts[i]! - cuts[i - 1]!;
    if (w < joint * 2) continue;
    const luck = chance(i * 3.1, seed);
    k.add(block(w - joint, h - joint, kind === "marble" ? 0.009 : 0.009 + luck * 0.005, kind === "marble" ? 0.0025 : 0.0045), stony(c, i * 1.3, seed, kind === "marble" ? 0.35 : kind === "pale" ? 0.6 : 1), { x: (cuts[i]! + cuts[i - 1]!) / 2, y, z: z - 0.003 });
  }
}

const SIDES = (w: number, d: number): [number, number, number][] => [[w, d / 2, 0], [d, w / 2, HALF], [w, d / 2, Math.PI], [d, w / 2, -HALF]];

/** Four walls of a material, standing on y = 0. */
export function walls(k: Kit, w: number, h: number, d: number, kind: Wall, at: Placed = {}, colour?: number): void {
  k.group(at, () => {
    const c = colour ?? COLOURS[kind];
    const size = COURSES[kind];
    k.add(box(w, h, d), size ? tone(c, kind === "marble" ? 0.86 : kind === "pale" ? 0.82 : kind === "stone" ? 0.77 : 0.68) : kind === "plaster" ? c : tone(c, 0.6), { y: h / 2 });
    if (size) {
      const rows = Math.max(1, Math.round(h / size[1]));
      const high = h / rows;
      // Corner stones, laid lengthwise and crosswise in turn.
      const cornered = kind !== "brick" && Math.min(w, d) > 0.16;
      const [long, short] = kind === "marble" ? [0.05, 0.05] : [0.085, 0.052];
      SIDES(w, d).forEach(([wide, out, turn], s) => k.group({ ry: turn }, () => times(rows, (j) => {
        const end = cornered ? ((j + s) % 2 ? long : short) - 0.01 : s % 2 ? 0 : -0.008;
        course(k, -wide / 2 + end, wide / 2 - end, (j + 0.5) * high, high, out, size[0], kind, c, j * 7 + s * 19 + Math.round(w * 90));
      })));
      if (cornered) both((x) => both((z) => times(rows, (j) => {
        const [a, b] = j % 2 ? [long, short] : [short, long];
        k.add(cornerStone(a, high - 0.005, b, kind === "marble" ? 0.004 : 0.007), stony(tone(c, 1.08), j + x * 3, z * 5 + w, 0.5), { x: x * (w / 2 - a / 2 + 0.012), y: (j + 0.5) * high, z: z * (d / 2 - b / 2 + 0.012) });
      })));
    } else if (kind === "plaster") timbered(k, w, h, d);
    else if (kind === "planks") {
      SIDES(w, d).forEach(([wide, out, turn], s) => k.group({ ry: turn }, () => {
        const n = Math.max(3, Math.round(wide / 0.052));
        times(n, (i) => k.add(block(wide / n - 0.004, h - 0.004 - chance(i, s) * 0.012, 0.009 + chance(i * 2, s) * 0.006, 0.004), tone(c, 0.84 + chance(i, s + w) * 0.3), { x: ((i + 0.5) / n - 0.5) * wide, y: h / 2 + chance(i, s) * 0.004, z: out - 0.003 }));
        for (const y of [0.035, h - 0.035]) {
          k.add(beam(wide + 0.02, 0.026, 0.014, 0.003), tone(c, 0.72), { y, z: out + 0.013 });
          times(Math.ceil(n / 2), (i) => k.add(gem(0.0045), IRON, { x: ((i * 2 + 1) / n - 0.5) * wide, y, z: out + 0.02, shine: 0.6 }));
        }
      }));
      both((x) => both((z) => k.add(beam(0.04, h, 0.04, 0.006), tone(c, 0.68), { x: (x * w) / 2, y: h / 2, z: (z * d) / 2 })));
    } else if (kind === "logs") {
      const n = Math.max(2, Math.round(h / 0.064));
      SIDES(w, d).forEach(([wide, out, turn], s) => k.group({ ry: turn }, () => times(n, (j) => {
        const y = (j + (s % 2 ? 0.75 : 0.25)) * (h / n);
        const r = 0.034 + chance(j, s) * 0.004;
        const long = wide + 0.1 + chance(j, s + 3) * 0.02;
        const bark = tone(c, 0.85 + chance(j, s) * 0.3);
        k.add(new CylinderGeometry(r, r * 0.96, long, 12, 2, true), (x, py, z) => tone(bark, 0.92 + 0.16 * chance(Math.round(Math.atan2(x, z) * 5), Math.round(py * 6))), { y, z: out, rz: HALF });
        both((e) => k.group({ x: (e * long) / 2, y, z: out, ry: e * HALF }, () => k.add(disc(r, 12), 0xe0b878).add(new RingGeometry(r * 0.45, r * 0.6, 9), 0xb8844a, { z: 0.0008 })));
      })));
    }
  });
}

/** The frame of a half-timbered wall: posts, rails, studs and braces with their pegs, and bricks where the plaster fell off. */
function timbered(k: Kit, w: number, h: number, d: number): void {
  const wood = (i: number): number => tone(TIMBER, 0.88 + chance(i, w) * 0.24);
  both((x) => both((z) => k.add(beam(0.05, h, 0.05, 0.007), wood(x + z * 2), { x: (x * w) / 2, y: h / 2, z: (z * d) / 2 })));
  const floors = h > 0.4 ? 2 : 1;
  SIDES(w, d).forEach(([long, out, turn], s) => k.group({ ry: turn }, () => {
    const z = out + 0.004;
    times(floors + 1, (j) => {
      const y = j === 0 ? 0.02 : (j * h) / floors - (j === floors ? 0.02 : 0);
      k.add(beam(long, 0.036, 0.024), wood(j + s * 3), { y, z });
      // The ends of the floor beams look out under the upper floor.
      if (j > 0 && j < floors) times(Math.round(long / 0.09), (i) => k.add(block(0.026, 0.026, 0.024, 0.004), wood(i), { x: ((i + 0.5) / Math.round(long / 0.09) - 0.5) * (long - 0.05), y, z: z + 0.012 }));
    });
    times(floors, (f) => {
      const [low, high] = [(f * h) / floors + 0.03, ((f + 1) * h) / floors - 0.03];
      const n = Math.max(2, Math.round(long / 0.16));
      for (let i = 1; i < n; i++) k.add(beam(0.022, high - low, 0.018, 0.003), wood(i + f * 5 + s), { x: (i / n - 0.5) * long, y: (low + high) / 2, z: z - 0.002 });
      both((e) => {
        const [foot, top] = [e * (long / 2 - 0.018), e * (long / 2 - 0.018 - long / n * 0.9)];
        const line = [0, 0.25, 0.5, 0.75, 1].map((t): V3 => [foot + (top - foot) * t ** 0.75, low + (high - low) * t, z - 0.001]);
        k.add(sweep(line.map((p) => ({ at: p, w: 0.013, h: 0.012 })), { sides: 4, turn: Math.PI / 4 }), wood(f + e * 7), {});
        for (const p of [line[0]!, line[4]!]) k.add(gem(0.006), 0xc8935a, { x: p[0], y: p[1], z: z + 0.013 });
      });
      if ((s + f) % 2 === 0) { const x = (0.5 - 1.5 / n) * long; times(5, (i) => k.add(block(0.032, 0.014, 0.006, 0.002), stony(BRICK, i, s), { x: x + ((i % 2) - 0.5) * 0.034 + (i > 3 ? 0.012 : 0), y: low + 0.012 + Math.floor(i / 2) * 0.016, z: out })); }
    });
  }));
}

/** The foot of a house: big stones, a little wider than the wall. */
export function plinth(k: Kit, w: number, d: number, h = 0.05, colour = tone(STONE, 0.86), at: Placed = {}): void {
  k.group(at, () => {
    k.add(box(w + 0.03, h - 0.004, d + 0.03), tone(colour, 0.75), { y: h / 2 });
    SIDES(w + 0.03, d + 0.03).forEach(([long, out, turn], s) => k.group({ ry: turn }, () => {
      const wide = long + (s % 2 ? 0 : 0.02);
      const n = Math.max(2, Math.round(wide / 0.12));
      times(n, (i) => k.add(block(wide / n - 0.004, h, 0.012, 0.005), stony(colour, i * 2.3, s + w), { x: ((i + 0.5) / n - 0.5) * wide, y: h / 2, z: out - 0.002 }));
    }));
  });
}

export type Cover = "slate" | "round" | "pan" | "thatch";
const COVERS = new Map<number, Cover>([[TILE, "pan"], [0x9a3a2a, "pan"], [THATCH, "thatch"], [RED, "round"], [GREEN, "round"], [0x3f7a3a, "round"], [0x8a4a30, "round"], [0x8a6238, "round"]]);
/** How wide a tile is and how far apart its courses are. */
const TILES: Record<Cover, P2> = { slate: [0.07, 0.05], round: [0.062, 0.05], pan: [0.06, 0.068], thatch: [0.05, 0.08] };

/** One tile that lies on y = 0 with its upper end at z = 0 and runs down to z = long. `head`: how much narrower the upper end is. */
function shingle(k: Kit, cover: Cover, w: number, long: number, head: number, colour: number, at: Placed, luck: number): void {
  k.group(at, () => {
    if (cover === "pan") {
      const [r, up] = [w * 0.46, 0.8];
      k.add(new CylinderGeometry(r, r * Math.max(0.3, head * 0.86), long, 6, 1, true, HALF, Math.PI).rotateX(HALF).scale(1, up, 1), colour, { y: 0.004, z: long / 2 });
      k.add(new RingGeometry(r * 0.74, r, 6, 1, 0, Math.PI).scale(1, up, 1), tone(colour, 1.1), { y: 0.004, z: long + 0.0005 });
      return;
    }
    const [x, t] = [w / 2, w * 0.5 * head];
    if (cover === "thatch") {
      const end = long * (0.93 + luck * 0.16);
      k.add(slab([[t, 0], [-t, 0], [-x, -end * 0.9], [-x * 0.3, -end], [x * 0.45, -end * 0.96], [x, -end * 0.88]], 0.026, 0.007, true).rotateX(-HALF), colour);
      return;
    }
    const outline: P2[] = cover === "slate"
      ? [[t, 0], [-t, 0], [-x, -long * 0.93], [-x * 0.86, -long], [x * (0.8 - luck * 0.3), -long], [x, -long * (0.95 - luck * 0.06)]]
      : [[t, 0], [-t, 0], [-x, -long * 0.72], [-x * 0.62, -long * 0.94], [0, -long], [x * 0.62, -long * 0.94], [x, -long * 0.72]];
    k.add(slab(outline, 0.011, 0, true).rotateX(-HALF), colour);
  });
}

/** Courses of tiles down a slope that lies along +z from y = 0. `width`: how wide the slope is at a distance from its top. */
function courses(k: Kit, cover: Cover, slope: number, width: (z: number) => number, colour: number, seed: number, fine = 1): void {
  const [tw, tl] = TILES[cover].map((v) => v * fine) as [number, number];
  const rows = Math.max(2, Math.round(slope / tl));
  const step = slope / rows;
  times(rows, (i) => {
    const wide = width((i + 0.75) * step);
    const n = Math.max(1, Math.round(wide / tw));
    // Every other course is moved by half a tile and has a half one at each end.
    const shift = cover !== "pan" && i % 2 === 1 && n > 2;
    for (let j = 0; j < n + (shift ? 1 : 0); j++) {
      const half = shift && (j === 0 || j === n);
      const x = shift ? (half ? (j ? 0.5 - 0.25 / n : -0.5 + 0.25 / n) : j / n - 0.5) : (j + 0.5) / n - 0.5;
      const luck = chance(i * 5.3 + j * 3.1, seed);
      const w = (wide / n) * (half ? 0.5 : 1);
      shingle(k, cover, w * (cover === "thatch" ? 1.12 : 0.965), step * (cover === "thatch" ? 1.5 : 1.28), Math.min(1, (width(i * step) / wide) * 1.02), tone(colour, 0.87 + luck * 0.25), { x: x * wide, y: 0.002, z: i * step, rx: (cover === "thatch" ? -0.12 : -0.17) - chance(j, i + seed) * 0.03, ry: (chance(j * 1.9, i + seed) - 0.5) * 0.05 }, luck);
    }
  });
}

/** The wall under the end of a roof, `d` wide and `rise` high, that faces +z. */
function gable(k: Kit, d: number, rise: number, kind: Wall, c: number): void {
  k.add(slab([[-d / 2, 0], [d / 2, 0], [0, rise]], 0.012), COURSES[kind] ? tone(c, kind === "marble" || kind === "pale" ? 0.86 : 0.7) : c, { z: -0.012 });
  const at = (y: number): number => (d / 2) * Math.max(0, 1 - y / rise);
  const size = COURSES[kind];
  if (size) {
    const rows = Math.max(2, Math.round(rise / size[1]));
    times(rows - 1, (j) => { const reach = at(((j + 0.8) * rise) / rows) - 0.004; if (reach > 0.02) course(k, -reach, reach, ((j + 0.5) * rise) / rows, rise / rows, 0, size[0], kind, c, j * 3 + d * 10); });
  } else if (kind === "plaster") {
    k.add(beam(0.026, rise * 0.9, 0.018), TIMBER, { y: rise * 0.45, z: 0.004 }).add(beam(at(rise * 0.42) * 2, 0.024, 0.02), tone(TIMBER, 0.9), { y: rise * 0.42, z: 0.005 });
    both((s) => k.add(beam(0.02, rise * 0.42, 0.016), tone(TIMBER, 1.1), { x: s * d * 0.16, y: rise * 0.2, z: 0.004, rz: s * 0.55 }));
  } else {
    const n = Math.round(d / 0.052);
    times(n, (i) => { const x = ((i + 0.5) / n - 0.5) * d; const y = rise * (1 - (Math.abs(x) + d / n / 2) / (d / 2)); if (y > 0.015) k.add(block(d / n - 0.004, y, 0.01, 0.004), tone(c, 0.86 + chance(i, d) * 0.28), { x, y: y / 2, z: -0.002 }); });
  }
}

interface RoofLook { over?: number; end?: number; wall?: Wall; cover?: Cover; fine?: number; trim?: number; gutter?: boolean; rafters?: boolean; /** Only the end at -x is seen; the other one is inside another roof. */ oneEnd?: boolean }
/** A roof with its ridge along x, in courses of tiles, with closed ends. `d` and `w` are those of the walls. */
export function roof(k: Kit, w: number, d: number, rise: number, colour: number, at: Placed = {}, { over = 0.07, wall = "plaster", end, cover = COVERS.get(colour) ?? "slate", fine = 1, trim = TIMBER, gutter = false, rafters = true, oneEnd = false }: RoofLook = {}): void {
  k.group(at, () => {
    const [long, half] = [w + over * 2, d / 2 + over];
    const turn = Math.atan2(rise, half);
    const slope = Math.hypot(half, rise);
    const inner = rise * (d / 2 / half);
    both((s) => k.group({ x: (s * w) / 2, ry: s * HALF }, () => gable(k, d, inner, wall, end ?? COLOURS[wall])));
    both((s) => k.group({ y: rise, ry: s > 0 ? 0 : Math.PI }, () => k.group({ rx: turn }, () => {
      // The boards under the tiles, and the rafters that look out below them.
      k.add(box(long - 0.012, 0.01, slope), tone(cover === "pan" ? tone(colour, 0.62) : trim, 0.8), { y: -0.004, z: slope / 2 });
      courses(k, cover, slope + 0.006, () => long, colour, s + w * 3, fine);
      if (rafters) { const n = Math.max(3, Math.round(w / 0.1)); times(n, (i) => k.add(beam(0.02, 0.022, over * 1.25, 0.003), tone(trim, 0.86 + chance(i, w) * 0.25), { x: ((i + 0.5) / n - 0.5) * w, y: -0.02, z: slope - over * 0.7 })); }
      // Barge boards at both ends, over the edge of the tiles.
      both((x) => {
        // The two slopes are turned against each other, so the same end is at x and at -x.
        if (oneEnd && x === s) return;
        k.add(beam(0.022, 0.04, slope + 0.02, 0.004), trim, { x: x * (long / 2), y: 0.002, z: slope / 2 }).add(beam(0.03, 0.01, slope + 0.024, 0.003), tone(trim, 1.2), { x: x * (long / 2), y: 0.026, z: slope / 2 });
        k.add(rod(0.012, 0.012, 0.03, 10), tone(trim, 1.2), { x: x * (long / 2), y: 0.002, z: slope - 0.004, rz: HALF });
      });
    })));
    if (gutter) both((s) => {
      k.add(new CylinderGeometry(0.014, 0.014, long - 0.03, 8, 1, true, Math.PI, Math.PI), 0x9a6a48, { y: -0.004, z: s * (half + 0.016), rz: HALF, shine: 0.5 });
    });
    // Ridge tiles, each over the end of the next.
    const n = Math.round(long / (cover === "thatch" ? 0.05 : 0.075));
    times(n, (i) => k.add(new CylinderGeometry(0.028, 0.034, long / n + 0.014, 8, 1, true, 0, Math.PI), tone(colour, 0.78 + chance(i, w) * 0.2), { x: ((i + 0.5) / n - 0.5) * (long - 0.01), y: rise + 0.006, rz: HALF + 0.03 }));
    both((s) => k.group({ x: s * (long / 2 + 0.001), y: rise + 0.006, ry: s * HALF }, () => k.add(disc(0.032, 12), tone(colour, 0.66))));
  });
}

/** A house with a gable roof along x. */
export function hall(k: Kit, w: number, h: number, d: number, kind: Wall, colour: number, at: Placed = {}, { rise = 0.24, ...look }: { rise?: number } & RoofLook = {}): void {
  k.group(at, () => {
    walls(k, w, h, d, kind);
    plinth(k, w, d);
    const wall = kind === "logs" ? "planks" : kind;
    roof(k, w, d, rise, colour, { y: h }, { wall, ...look });
  });
}

/** A small gable over a door that carries the sign of the house; its face is at z = 0 and looks out over the eaves. */
export function gablet(k: Kit, w: number, colour: number, kind: Wall, at: Placed, { h = 0.1, deep = 0.24, rise = 0.11, trim = TIMBER }: { h?: number; deep?: number; rise?: number; trim?: number } = {}): void {
  k.group(at, () => {
    const c = COLOURS[kind];
    k.add(box(w, h, deep), c, { y: h / 2, z: -deep / 2 });
    k.group({ z: -deep / 2, y: h, ry: HALF }, () => roof(k, deep, w, rise, colour, {}, { over: 0.028, wall: kind, fine: 0.82, rafters: false, oneEnd: true, trim }));
    both((s) => {
      k.add(beam(0.024, h, 0.024), trim, { x: s * (w / 2 - 0.01), y: h / 2, z: 0.002 });
      // Brackets carry it.
      k.add(beam(0.022, 0.022, 0.09), trim, { x: s * (w / 2 - 0.012), y: -0.008, z: -0.032 }).add(beam(0.018, 0.1, 0.018), trim, { x: s * (w / 2 - 0.012), y: -0.045, z: -0.036, rx: 0.75 });
    });
    k.add(beam(w + 0.02, 0.026, 0.042), trim, { y: 0.004, z: 0.012 });
  });
}

/** What ends a pointed roof. */
export function finial(k: Kit, y: number, s = 1): void {
  k.group({ y, s }, () => void k.add(lathe([[0.012, -0.02], [0.016, -0.008], [0.008, 0], [0.02, 0.012], [0.022, 0.02], [0.018, 0.031], [0.006, 0.04], [0.001, 0.062]], 14), GOLD, { shine: 0.8 }));
}

/** A pointed roof on a round or square tower: `sides` up to 8 has flat faces with a rib between them. */
export function peak(k: Kit, r: number, h: number, colour: number, at: Placed = {}, sides = 16, cover: Cover = COVERS.get(colour) ?? "round"): void {
  k.group(at, () => {
    const flat = sides <= 8;
    const near = flat ? r * Math.cos(Math.PI / sides) : r;
    const slope = Math.hypot(near, h);
    const turn = Math.atan2(h, near);
    k.add(lathe([[r * 0.5, 0.004], [r, -0.014], [r, -0.002], [0.004, h - 0.01]], flat ? sides : 32, { ends: ["open", 0], turn: sides === 4 ? HALF / 2 : 0 }), tone(cover === "thatch" ? 0x9a7030 : colour, 0.55));
    if (flat) {
      times(sides, (i) => k.group({ y: h, ry: ((i + (sides === 4 ? 0 : 0.5)) / sides) * Math.PI * 2 }, () => {
        k.group({ rx: turn }, () => courses(k, cover, slope + 0.008, (z) => 2 * (z / slope) * near * Math.tan(Math.PI / sides) + 0.004, colour, i + r * 40));
        const a = Math.PI / sides;
        k.add(sweep([{ at: [Math.sin(a) * (r + 0.008), -h - 0.004, Math.cos(a) * (r + 0.008)], w: 0.011 }, { at: [0, 0.008, 0], w: 0.007 }], { sides: 8 }), tone(colour, 0.76));
      }));
    } else {
      const [tw, tl] = TILES[cover];
      const rows = Math.round(slope / tl);
      times(rows, (i) => {
        const [top, low] = [(i / rows) * near, ((i + 1) / rows) * near + 0.004];
        const n = Math.max(7, Math.round((low * Math.PI * 2) / tw));
        times(n, (j) => {
          const luck = chance(i * 5.3 + j * 3.1, r * 50);
          k.group({ ry: ((j + (i % 2) / 2) / n) * Math.PI * 2 }, () => shingle(k, cover, ((low * Math.PI * 2) / n) * (cover === "thatch" ? 1.12 : 0.985), (slope / rows) * (cover === "thatch" ? 1.45 : 1.24), Math.max(0.16, Math.min(1, (top / low) * 1.04)), tone(colour, 0.87 + luck * 0.24), { y: h * (1 - i / rows) + 0.002, z: top, rx: turn - 0.14 - luck * 0.03 }, luck));
        });
      });
    }
    finial(k, h, 0.95);
  });
}

/** A stone of a round wall, its face at radius r. */
function wedge(r: number, h: number, angle: number, d: number, b = 0.005): BufferGeometry {
  const [n, y] = [2, h / 2];
  const at = (i: number, rr: number, yy: number, cut: number): V3 => { const a = (i / n - 0.5) * (angle - (cut * 2) / r); return [Math.sin(a) * rr, yy, Math.cos(a) * rr]; };
  const all: V3[][] = [];
  times(n, (i) => {
    all.push([at(i, r, -y + b, b), at(i + 1, r, -y + b, b), at(i + 1, r, y - b, b), at(i, r, y - b, b)]);
    both((s) => {
      const edge: V3[] = [at(i, r - b, s * y, 0), at(i + 1, r - b, s * y, 0), at(i + 1, r, s * (y - b), b), at(i, r, s * (y - b), b)];
      const side: V3[] = [at(i, r - d, s * y, 0), at(i + 1, r - d, s * y, 0), at(i + 1, r - b, s * y, 0), at(i, r - b, s * y, 0)];
      all.push(s < 0 ? edge : edge.reverse(), s < 0 ? side : side.reverse());
    });
  });
  both((s) => {
    const i = s > 0 ? n : 0;
    const edge: V3[] = [at(i, r - b, -y, 0), at(i, r, -y + b, b), at(i, r, y - b, b), at(i, r - b, y, 0)];
    all.push(s < 0 ? edge : edge.reverse());
  });
  return faces(all);
}

export function roundTower(k: Kit, r: number, h: number, colour: number, at: Placed = {}): void {
  k.group(at, () => {
    k.add(lathe([[r * 1.12, 0], [r * 0.985, 0.08], [r * 0.935, h - 0.09], [r * 1.12, h - 0.034], [r * 1.12, h]], 32, { ends: ["open", 0] }), tone(colour, 0.72));
    const rows = Math.max(3, Math.round((h - 0.08) / 0.066));
    const high = (h - 0.08) / rows;
    const n = Math.max(8, Math.round((r * Math.PI * 2) / 0.1));
    times(rows, (j) => {
      const y = (j + 0.5) * high;
      const wide = y < 0.08 ? r * (1.12 - (y / 0.08) * 0.13) : r * (0.985 - ((y - 0.08) / h) * 0.05);
      times(n, (i) => k.add(wedge(wide + 0.007 + chance(i, j) * 0.004, high - 0.005, ((Math.PI * 2) / n) * 0.96, 0.016), stony(colour, i * 1.7, j + r * 30, 0.8), { y, ry: ((i + (j % 2) / 2) / n) * Math.PI * 2 }));
    });
    // Corbels under the crown, and the crown.
    times(n * 2, (i) => k.add(block(r * 0.14, 0.036, r * 0.17, 0.004), stony(tone(colour, 1.06), i, r, 0.5), { x: Math.sin((i / n) * Math.PI) * r * 0.95, y: h - 0.055, z: Math.cos((i / n) * Math.PI) * r * 0.95, ry: (i / n) * Math.PI }));
    times(n, (i) => k.add(wedge(r * 1.18, 0.036, ((Math.PI * 2) / n) * 0.975, r * 0.2), stony(tone(colour, 1.08), i, r * 7, 0.5), { y: h - 0.018, ry: (i / n) * Math.PI * 2 }));
  });
}

export function battlements(k: Kit, w: number, d: number, y: number, colour: number, at: Placed = {}): void {
  k.group({ ...at, y: (at.y ?? 0) + y }, () => {
    k.add(box(w + 0.05, 0.044, d + 0.05), tone(colour, 0.9));
    SIDES(w, d).forEach(([long, out, turn], s) => k.group({ ry: turn }, () => {
      const wide = long + 0.05 + (s % 2 ? 0 : 0.02);
      const slabs = Math.max(2, Math.round(wide / 0.15));
      times(slabs, (i) => k.add(block(wide / slabs - 0.004, 0.044, 0.012, 0.006), stony(tone(colour, 1.08), i, s + w, 0.6), { x: ((i + 0.5) / slabs - 0.5) * wide, z: out + 0.023 }));
      const corbels = Math.max(2, Math.round(long / 0.075));
      times(corbels, (i) => k.add(block(0.026, 0.03, 0.022, 0.006), stony(tone(colour, 1.02), i, s, 0.6), { x: ((i + 0.5) / corbels - 0.5) * long, y: -0.036, z: out + 0.004 }));
      const n = Math.max(2, Math.round(long / 0.13));
      // The corner merlons belong to two sides: each side leaves out its last one.
      times(n, (i) => {
        const x = (i / n - 0.5) * long;
        const c = stony(tone(colour, 1.08), i + s * 5, out, 0.7);
        k.add(beam(i ? 0.07 : 0.06, 0.066, i ? 0.045 : 0.06, 0.004), c, { x, y: 0.053, z: out });
        k.group({ x, y: 0.084, z: out }, () => {
          const [a, b, t] = [i ? 0.041 : 0.036, i ? 0.028 : 0.036, 0.022];
          k.add(faces([[[-a, 0, b], [a, 0, b], [a, 0.008, b], [-a, 0.008, b]], [[a, 0, -b], [-a, 0, -b], [-a, 0.008, -b], [a, 0.008, -b]], [[a, 0, b], [a, 0, -b], [a, 0.008, -b], [a, 0.008, b]], [[-a, 0, -b], [-a, 0, b], [-a, 0.008, b], [-a, 0.008, -b]], [[-a, 0.008, b], [a, 0.008, b], [a * 0.5, t, 0], [-a * 0.5, t, 0]], [[a, 0.008, -b], [-a, 0.008, -b], [-a * 0.5, t, 0], [a * 0.5, t, 0]], [[a, 0.008, b], [a, 0.008, -b], [a * 0.5, t, 0]], [[-a, 0.008, -b], [-a, 0.008, b], [-a * 0.5, t, 0]]]), tone(c, 1.07));
        });
      });
    }));
  });
}

/** Stones in a half circle over an opening of radius r, the key stone larger. */
export function archStones(k: Kit, r: number, wide: number, deep: number, colour: number, n: number, at: Placed = {}): void {
  k.group(at, () => times(n, (i) => {
    const [a, b] = [(i / n) * Math.PI + 0.02, ((i + 1) / n) * Math.PI - 0.02];
    const key = i === (n - 1) / 2;
    const out = r + wide * (key ? 1.35 : 1);
    k.add(slab([[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a) * out, Math.sin(a) * out], [Math.cos(b) * out, Math.sin(b) * out], [Math.cos(b) * r, Math.sin(b) * r]], deep * (key ? 1.2 : 1), 0.004), stony(tone(colour, key ? 1.08 : 1), i, r * 50, 0.6));
  }));
}

export function door(k: Kit, w: number, h: number, at: Placed, { colour = 0x7a4424, frame = STONE, arch = true } = {}): void {
  k.group(at, () => {
    const wooden = frame === TIMBER;
    // Dark behind the boards, so that the joints show.
    k.add(box(w, h, 0.02), tone(colour, 0.4), { y: h / 2 });
    if (arch) k.add(cylinder(w / 2, w / 2, 0.02, 24), tone(colour, 0.4), { y: h, rx: HALF });
    const n = Math.max(4, Math.round(w / 0.026));
    const top = (x: number): number => h + (arch ? Math.sqrt(Math.max(0, (w / 2) ** 2 - x * x)) : 0) - 0.002;
    times(n, (i) => {
      const [a, b] = [(i / n - 0.5) * w + 0.0012, ((i + 1) / n - 0.5) * w - 0.0012];
      k.add(slab([[a, 0], [b, 0], [b, top(b)], [(a + b) / 2, top((a + b) / 2)], [a, top(a)]], 0.009, 0.002), tone(colour, 0.9 + chance(i, w) * 0.24), { z: 0.008 });
    });
    for (const y of [h * 0.24, h * 0.86]) {
      k.add(slab([[-w * 0.47, -0.007], [w * 0.2, -0.005], [w * 0.32, 0], [w * 0.2, 0.005], [-w * 0.47, 0.007]], 0.005, 0.0015), 0x3a3e46, { y, z: 0.0165, shine: 0.5 });
      times(4, (i) => k.add(gem(0.0042), 0x6a727c, { x: w * (-0.42 + i * 0.17), y, z: 0.022, shine: 0.6 }));
    }
    k.add(disc(0.012, 10), 0x3a3e46, { x: w * 0.31, y: h * 0.52, z: 0.018, shine: 0.5 }).add(hoop(0.011, 0.0028, Math.PI * 2, 5, 14), GOLD, { x: w * 0.31, y: h * 0.52 - 0.008, z: 0.021, shine: 0.8 });
    if (arch) {
      archStones(k, w / 2 + 0.001, 0.036, 0.034, frame, Math.max(7, Math.round((w * Math.PI) / 0.05) | 1), { y: h, z: -0.004 });
      const rows = Math.max(3, Math.round(h / 0.052));
      both((s) => times(rows, (j) => { const wide = j % 2 ? 0.046 : 0.034; k.add(block(wide, h / rows - 0.003, 0.034, 0.005), stony(frame, j, s + w, 0.6), { x: s * (w / 2 + 0.001 + wide / 2), y: ((j + 0.5) * h) / rows, z: -0.004 }); }));
    } else {
      k.add(beam(w + 0.09, 0.034, 0.05, 0.005), tone(frame, 1.06), { y: h + 0.016 }).add(beam(w + 0.11, 0.012, 0.062), tone(frame, 0.9), { y: h + 0.039 });
      both((s) => {
        k.add(beam(0.032, h, 0.048, 0.005), frame, { x: s * (w / 2 + 0.015), y: h / 2 });
        if (wooden) k.add(gem(0.006), 0xc8935a, { x: s * (w / 2 + 0.015), y: h + 0.016, z: 0.026 });
      });
    }
    const stone = wooden ? tone(STONE, 0.95) : frame;
    k.add(beam(w + 0.11, 0.016, 0.085, 0.004), tone(stone, 0.98), { y: 0.018, z: 0.026 }).add(beam(w + 0.15, 0.012, 0.12, 0.004), tone(stone, 0.88), { y: 0.006, z: 0.032 });
  });
}

export function window(k: Kit, w: number, h: number, at: Placed, { frame = TIMBER, arch = false, shutters, flowers = false }: { frame?: number; arch?: boolean; shutters?: number; flowers?: boolean } = {}): void {
  k.group(at, () => {
    // Every pane has its own light.
    const rows = Math.max(2, Math.round(h / Math.max(0.036, w * 0.5)));
    times(rows, (j) => both((s) => k.add(new PlaneGeometry(w / 2, h / rows), tone(LIT, 0.9 + chance(j + s * 3, w * 60 + h * 40) * 0.2), { x: (s * w) / 4, y: ((j + 0.5) / rows - 0.5) * h, z: 0.008, glow: true })));
    k.add(box(0.008, h, 0.014), tone(frame, 0.82), { z: 0.006 });
    for (let j = 1; j < rows; j++) k.add(box(w, 0.007, 0.012), tone(frame, 0.82), { y: (j / rows - 0.5) * h, z: 0.006 });
    if (arch) {
      k.add(new CircleGeometry(w / 2, 16, 0, Math.PI), tone(LIT, 1.02), { y: h / 2, z: 0.008, glow: true });
      k.add(box(w, 0.008, 0.014), tone(frame, 0.86), { y: h / 2, z: 0.006 });
      for (const a of [0.9, HALF, Math.PI - 0.9]) k.add(box(w / 2, 0.006, 0.012), tone(frame, 0.82), { x: (Math.cos(a) * w) / 4, y: h / 2 + (Math.sin(a) * w) / 4, z: 0.006, rz: a });
      archStones(k, w / 2 - 0.001, Math.max(0.018, w * 0.2), 0.026, frame, 7, { y: h / 2, z: -0.006 });
      const n = Math.max(2, Math.round(h / 0.045));
      both((s) => times(n, (j) => { const wide = Math.max(0.018, w * 0.2) + (j % 2 ? 0.006 : 0); k.add(block(wide, h / n - 0.0025, 0.026, 0.004), stony(frame, j, s + h, 0.5), { x: s * (w / 2 - 0.001 + wide / 2), y: ((j + 0.5) / n - 0.5) * h, z: -0.006 }); }));
    } else {
      both((s) => k.add(beam(0.018, h + 0.01, 0.03), frame, { x: s * (w / 2 + 0.006) }));
      k.add(beam(w + 0.05, 0.02, 0.034), tone(frame, 1.08), { y: h / 2 + 0.01 }).add(beam(w + 0.066, 0.008, 0.044, 0.002), tone(frame, 0.9), { y: h / 2 + 0.024 });
    }
    k.add(beam(w + 0.06, 0.016, 0.05), tone(frame, 1.1), { y: -h / 2 - 0.008, z: 0.004 });
    both((s) => k.add(block(0.014, 0.018, 0.022, 0.004), tone(frame, 0.86), { x: s * w * 0.42, y: -h / 2 - 0.024, z: -0.002 }));
    if (shutters !== undefined) both((s) => k.group({ x: s * (w / 2 + 0.015), z: 0.012, ry: s * -0.3 }, () => {
      const wide = w * 0.46;
      times(3, (i) => k.add(block(wide / 3 - 0.002, h, 0.009, 0.002), tone(shutters, 0.9 + chance(i, s) * 0.2), { x: s * ((i + 0.5) / 3) * wide }));
      both((t) => {
        k.add(beam(wide * 0.96, 0.012, 0.007, 0.002), tone(shutters, 0.78), { x: (s * wide) / 2, y: t * h * 0.32, z: 0.011 });
        k.add(box(wide * 0.5, 0.005, 0.004), IRON, { x: s * wide * 0.25, y: t * h * 0.32, z: 0.016, shine: 0.5 });
      });
    }));
    if (flowers) k.group({ y: -h / 2 - 0.014, z: 0.036 }, () => {
      k.add(beam(w + 0.03, 0.026, 0.03), 0x9a6434);
      times(9, (i) => { const x = ((i + 0.5) / 9 - 0.5) * (w + 0.02); k.add(shape.rock(0.013), tone(0x4f9a3a, 0.8 + chance(i, 1) * 0.4), { x, y: 0.017, z: (chance(i, 2) - 0.5) * 0.02 }); k.add(gem(0.0075), [0xf0506a, 0xffd84a, 0xf4f0ff][i % 3]!, { x: x + 0.003, y: 0.027 + chance(i, 3) * 0.006, z: 0.008 + chance(i, 4) * 0.008 }); });
    });
  });
}

/** Smoke that drifts off in puffs. */
function smokeAt(k: Kit, y: number, s = 1): void {
  k.group({ y, s }, () => times(5, (i) => {
    const r = 0.036 + i * 0.013;
    times(2, (j) => k.add(shape.rock(r * (j ? 0.74 : 1), 2), tone(0xd8d4d0, 1.02 - i * 0.03 - j * 0.03), { x: 0.012 * i * i + (j === 1 ? r * 0.62 : j === 2 ? -r * 0.5 : 0), y: 0.05 + i * 0.07 + (j === 1 ? r * 0.35 : j === 2 ? -r * 0.3 : 0), z: -i * 0.01 + (j ? r * 0.35 : 0) }));
  }));
}

export function chimney(k: Kit, at: Placed, h = 0.3, { smoke = true, r = 0.05, colour = BRICK } = {}): void {
  k.group(at, () => {
    const rows = Math.max(4, Math.round(h / 0.034));
    k.add(box(r * 2 - 0.006, h, r * 2 - 0.006), tone(colour, 0.62), { y: h / 2 });
    SIDES(r * 2, r * 2).forEach(([long, out, turn], s) => k.group({ ry: turn }, () => times(rows, (j) => {
      const wide = long + (s % 2 ? -0.004 : 0.004);
      course(k, -wide / 2, wide / 2, ((j + 0.5) * h) / rows, h / rows, out - 0.006, 0.055, "brick", colour, j * 3 + s * 5 + 1);
    })));
    // Two courses that stand out, and a pot.
    k.add(beam(r * 2.5, 0.018, r * 2.5, 0.004), tone(colour, 1.1), { y: h }).add(beam(r * 2.85, 0.018, r * 2.85, 0.004), tone(colour, 1.2), { y: h + 0.018 });
    k.add(lathe([[r * 0.62, 0.02], [r * 0.52, 0.05], [r * 0.66, 0.056], [r * 0.66, 0.066], [r * 0.4, 0.066], [r * 0.4, 0.03]], 14, { ends: ["open", 0] }), tone(TILE, 0.92), { y: h });
    if (smoke) smokeAt(k, h + 0.05, r > 0.045 ? 0.95 : 0.8);
  });
}

export function flag(k: Kit, colour: number, h: number, at: Placed, w = 0.16): void {
  k.group(at, () => {
    k.add(rod(0.0075, 0.011, h, 10), TIMBER, { y: h / 2 }).add(lathe([[0.004, -0.01], [0.012, -0.004], [0.018, 0.009], [0.012, 0.022], [0.002, 0.036]], 12), GOLD, { y: h, shine: 0.8 });
    const at2 = (t: number, u: number): V3 => [0.008 + t * w, h - 0.012 - w * 0.6 * (0.5 + (u - 0.5) * (1 - t * 0.93)) - t * w * 0.05, Math.sin(t * 7 + u * 0.8) * w * 0.1 * Math.min(1, t * 2.5)];
    const cols = Array.from({ length: 13 }, (_, i) => i / 12);
    const strip = (from: number, to: number, rows: number, c: number): void => void k.add(sheet(Array.from({ length: rows + 1 }, (_, j) => cols.map((t) => at2(t, to + (from - to) * (j / rows)))), 0.004), c);
    strip(0, 0.14, 1, GOLD);
    strip(0.14, 0.86, 3, colour);
    strip(0.86, 1, 1, GOLD);
    for (const u of [0.05, 0.95]) k.add(hoop(0.012, 0.003, Math.PI * 2, 5, 12), 0xe8d8b0, { y: h - 0.012 - w * 0.6 * u, rx: HALF });
  });
}

/** A fluted column with a base and a scrolled capital. */
export function column(k: Kit, x: number, z: number, y: number, h: number, r = 0.034, colour = MARBLE): void {
  k.group({ x, y, z }, () => {
    k.add(beam(r * 3, 0.014, r * 3, 0.003), tone(colour, 0.96), { y: 0.007 });
    k.add(lathe([[r * 1.3, 0.014], [r * 1.42, 0.02], [r * 1.3, 0.028], [r * 1.08, 0.031], [r * 1.18, 0.037], [r * 1.05, 0.044], [r, 0.05]], 14, { ends: ["open", "open"] }), colour);
    const [flutes, rings] = [12, 4];
    const rows = Array.from({ length: rings + 1 }, (_, j) => Array.from({ length: flutes * 2 + 1 }, (_, i): V3 => {
      const t = j / rings;
      const [a, rr] = [(i / (flutes * 2)) * Math.PI * 2, r * (1 - 0.15 * t ** 1.6) * (i % 2 ? 0.88 : 1.02)];
      return [Math.sin(a) * rr, 0.05 + (h - 0.098) * t, Math.cos(a) * rr];
    }));
    k.add(sheet(rows, 0), (_x, _y, _z, n) => tone(colour, 0.97 + 0.03 * n.y));
    k.add(lathe([[r * 0.88, h - 0.049], [r * 1.0, h - 0.044], [r * 0.9, h - 0.039], [r * 1.25, h - 0.022]], 14, { ends: ["open", "open"] }), colour);
    both((s) => k.add(rod(r * 0.42, r * 0.42, r * 2.1, 10), tone(colour, 1.03), { x: s * r * 1.15, y: h - 0.026, rx: HALF }).add(rod(r * 0.2, r * 0.2, r * 2.2, 7), tone(colour, 0.86), { x: s * r * 1.15, y: h - 0.026, rx: HALF }));
    k.add(beam(r * 2.9, 0.013, r * 2.5, 0.003), tone(colour, 1.02), { y: h - 0.0135 }).add(beam(r * 3.1, 0.008, r * 2.9, 0.002), colour, { y: h - 0.004 });
  });
}

/** Steps on all sides, made of slabs. */
export function steps(k: Kit, w: number, d: number, n: number, high = 0.04, colour = MARBLE): void {
  times(n, (i) => k.group({ y: i * high }, () => {
    const [a, b] = [w + 0.18 - i * 0.07, d + 0.18 - i * 0.07];
    const c = tone(colour, 0.88 + i * 0.045);
    k.add(box(a - 0.012, high, b - 0.012), c, { y: high / 2 - 0.0005 });
    SIDES(a, b).forEach(([long, out, turn], s) => k.group({ ry: turn }, () => {
      const wide = long - (s % 2 ? 0.02 : 0);
      const m = Math.max(2, Math.round(wide / 0.16));
      times(m, (j) => k.add(block(wide / m - 0.002, high - 0.001, 0.01, 0.003), stony(c, j + i, s, 0.3), { x: ((j + 0.5) / m - 0.5) * wide, y: high / 2, z: out - 0.01 }));
    }));
  }));
}

/** A temple front: steps, columns, a gable. */
export function temple(k: Kit, { w = 0.86, d = 0.6, h = 0.36, front = 4, side = 3, roofed = TILE, mark = GOLD as number | undefined, cover = undefined as Cover | undefined, leaf = tone(MARBLE, 1.02) }): void {
  steps(k, w, d, 3);
  walls(k, w - 0.2, h, d - 0.2, "marble", { y: 0.12 }, tone(MARBLE, 0.95));
  times(front, (i) => both((z) => column(k, (i / (front - 1) - 0.5) * (w - 0.08), z * (d / 2 - 0.04), 0.12, h)));
  for (let i = 1; i < side - 1; i++) both((x) => column(k, x * (w / 2 - 0.04), (i / (side - 1) - 0.5) * (d - 0.08), 0.12, h));
  door(k, 0.13, 0.2, { y: 0.12, z: d / 2 - 0.09 }, { frame: MARBLE, colour: 0x8a5428 });
  // Beam, frieze with its grooved blocks, teeth, cornice.
  k.group({ y: 0.12 + h }, () => {
    k.add(beam(w + 0.02, 0.02, d + 0.02, 0.003), MARBLE, { y: 0.01 }).add(box(w + 0.004, 0.034, d + 0.004), tone(MARBLE, 0.9), { y: 0.036 }).add(beam(w + 0.07, 0.016, d + 0.07, 0.004), tone(MARBLE, 1.04), { y: 0.064 });
    // Not on the back, which no picture shows.
    SIDES(w, d).filter((_, s) => s !== 2).forEach(([long, out, turn]) => k.group({ ry: turn }, () => {
      const n = Math.round(long / 0.1);
      times(n, (i) => both((s) => k.add(block(0.012, 0.03, 0.01, 0.003), MARBLE, { x: ((i + 0.5) / n - 0.5) * long + s * 0.0075, y: 0.036, z: out })));
      const teeth = Math.round(long / 0.036);
      times(teeth, (i) => k.add(block(0.016, 0.01, 0.022, 0.002), tone(MARBLE, 1.02), { x: ((i + 0.5) / teeth - 0.5) * (long + 0.03), y: 0.052, z: out }));
    }));
  });
  k.group({ y: 0.192 + h, ry: HALF }, () => roof(k, d, w, 0.2, roofed, {}, { wall: "marble", over: 0.045, trim: tone(MARBLE, 0.96), rafters: false, cover }));
  // Palm leaves on the corners and the top of the gable.
  for (const [x, y] of [[-w / 2 - 0.03, 0.2], [w / 2 + 0.03, 0.2], [0, 0.41]] as const) k.group({ x, y: y + h, z: d / 2 + 0.06 }, () => { for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) k.add(sweep([{ at: [0, 0, 0], w: 0.005 }, { at: [Math.sin(a) * 0.022, Math.cos(a) * 0.026, 0], w: 0.009, h: 0.005 }, { at: [Math.sin(a) * 0.036, Math.cos(a) * 0.044, 0.004], w: 0.002 }], { sides: 5 }), leaf, { shine: leaf === GOLD ? 0.8 : 0 }); });
  if (mark !== undefined) medal(k, 0.05, mark, { y: 0.262 + h, z: d / 2 + 0.006 });
}

/** A round shield of metal with a rim and rays. */
export function medal(k: Kit, r: number, colour: number, at: Placed, rays = 12): void {
  k.group(at, () => {
    k.add(cylinder(r, r, 0.02, 32), colour, { rx: HALF, z: 0.008, shine: 0.8 }).add(hoop(r, 0.006), tone(colour, 1.1), { z: 0.018, shine: 0.8 }).add(ball(r * 0.3, 14), tone(colour, 1.1), { z: 0.018, s: [1, 1, 0.5], shine: 0.8 });
    times(rays, (i) => k.group({ rz: (i / rays) * Math.PI * 2 }, () => k.add(slab([[-r * 0.08, r * 0.38], [r * 0.08, r * 0.38], [0, r * 0.84]], 0.006, 0.002), tone(colour, 0.86), { z: 0.018, shine: 0.8 })));
  });
}

/** A dome of metal plates between ribs, on a ring of stone. */
export function dome(k: Kit, r: number, colour: number, at: Placed = {}, tall = 1): void {
  k.group(at, () => {
    const curve = Array.from({ length: 13 }, (_, i): P2 => [r * Math.cos((i / 12) * HALF) + 0.002, r * tall * Math.sin((i / 12) * HALF)]);
    k.add(lathe(curve, 40, { ends: ["open", 0] }), (_x, y, _z) => tone(colour, 0.94 + 0.12 * chance(Math.round((y / r) * 7), 3)), { shine: 0.35 });
    const ribs = 12;
    times(ribs, (i) => k.group({ ry: ((i + 0.5) / ribs) * Math.PI * 2 }, () => k.add(sweep(curve.filter((_, j) => j % 2 === 0 && j < 12).map(([u, y]) => ({ at: [0, y, u + 0.002], w: Math.max(0.004, 0.011 * (u / r) ** 0.6), h: 0.007 })), { sides: 5 }), tone(colour, 1.12), { shine: 0.4 })));
    for (const t of [0.3, 0.62]) k.add(hoop(r * Math.cos(t * HALF) + 0.002, 0.004, Math.PI * 2, 4, 34), tone(colour, 0.82), { y: r * tall * Math.sin(t * HALF), rx: HALF, shine: 0.35 });
    k.add(lathe([[r * 1.03, -0.016], [r * 1.09, -0.008], [r * 1.09, 0.006], [r * 1.03, 0.014], [r * 0.98, 0.02]], 34, { ends: ["open", "open"] }), tone(colour, 0.8));
    // The lantern on top.
    k.add(lathe([[r * 0.2, -0.012], [r * 0.2, 0.002], [r * 0.12, 0.008]], 16), tone(colour, 0.85), { y: r * tall });
    finial(k, r * tall + 0.016, 0.7 + r * 1.6);
  });
}

/** A lamp on an iron arm. */
export function lantern(k: Kit, at: Placed): void {
  k.group(at, () => {
    k.add(rod(0.004, 0.004, 0.05, 6), IRON, { z: 0.02, rx: HALF, shine: 0.5 }).add(hoop(0.018, 0.003, HALF, 5, 20), IRON, { y: -0.018, ry: -HALF, shine: 0.5 });
    k.group({ y: -0.04, z: 0.042 }, () => {
      k.add(rod(0.002, 0.002, 0.02, 5), IRON, { y: 0.032 }).add(lathe([[0.02, 0.012], [0.015, 0.018], [0.003, 0.028]], 6), IRON, { shine: 0.5 }).add(lathe([[0.009, -0.024], [0.014, -0.018], [0.014, -0.014]], 6), IRON, { shine: 0.5 });
      k.add(lathe([[0.01, -0.014], [0.015, 0.012]], 6), 0xffd880, { glow: true });
      times(6, (i) => { const a = (i / 6) * Math.PI * 2; k.add(rod(0.0016, 0.0016, 0.028, 4), IRON, { x: Math.cos(a) * 0.0145, y: -0.001, z: Math.sin(a) * 0.0145 }); });
    });
  });
}
export { ball, box, chance, cylinder, gem, lathe, plate, sheet, sweep, tone };

// The Sky Isle (docs/art/models-3d.md, E): a rock torn out of the ground, with a watch tower, trees and a spring on
// its edge. Its front half is a paved landing with a rail, where the units it carries can stand. Loose rocks hang below.
import type { BufferGeometry } from "three";
import { type Kit, shape } from "../kit";
import { add, curve, envelope, TAU } from "../motion";
import type { Gait, PartName, Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { both, GOLD, shade } from "./soldier";
import { blend } from "./sorcery";

const ROCK = 0x9a8d78;
const EARTH = 0x7b6750;
const GRASS = 0x74ad54;
const STONE = 0xd8d2c2;
const WOOD = 0x8f6540;
const WATER = 0x8fd8f2;
/** The height of the ground on top. */
const TOP = 0.55;
const SIDES = 16;

/** A number between 0 and 1 that is always the same for `n`. */
const chance = (n: number): number => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
/** The rim in direction `i` of `SIDES`: not round, but never the same. */
const rim = (i: number): number => 0.5 + (chance(i % SIDES) - 0.5) * 0.09;

const STONES: readonly (readonly [PartName, number, number, number, number])[] = [["x1", 0.36, 0.2, 0.18, 0.062], ["x2", -0.34, 0.13, 0.12, 0.05], ["x3", -0.12, 0.075, -0.3, 0.056], ["x4", 0.26, 0.09, -0.2, 0.042]];
/** The loose rocks bob, each in its own time; the flag flies. */
const adrift = (a: number, k: number): Pose => ({ ...Object.fromEntries(STONES.map(([part], i) => [part, { y: Math.sin(a - i * 1.4) * 0.03 * k, ry: Math.sin(a * 0.5 - i) * 0.5 * k }])), x5: { ry: Math.sin(a * 2) * 0.35 * k } });

const GAIT: Gait = {
  walk: "fly",
  strike: "bite",
  own: {
    walk: (at, cells, offset) => {
      const [k, a] = [envelope(at, cells, 0.4), (at * 0.5 + offset * 0.2) * TAU];
      return add(adrift(a, k), { body: { y: Math.sin(a) * 0.03 * k, rx: 0.05 * k, rz: Math.sin(a * 0.7) * 0.03 * k } });
    },
    // It rises, tips forward and comes down on the foe.
    strike: (p) => add(adrift(p * TAU, envelope(p, 1, 0.3)), { body: { y: curve(p, [[0, 0], [0.38, 0.16], [0.56, -0.02], [0.68, 0], [1, 0]]), z: curve(p, [[0, 0], [0.38, -0.05], [0.56, 0.16], [0.7, 0.12], [1, 0]]), rx: curve(p, [[0, 0], [0.38, -0.12], [0.56, 0.2], [0.7, 0.14], [1, 0]]) } }),
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.25, 1], [1, 0]]);
      return add(adrift(p * TAU, envelope(p, 1, 0.3)), { body: { y: -0.04 * k, z: -0.03 * k, rx: -0.06 * k, rz: Math.sin(p * 18) * 0.04 * k } });
    },
    idle: (p) => add(adrift(p * TAU, envelope(p, 1, 0.3)), { body: { y: Math.sin(p * TAU) * 0.025 * envelope(p, 1, 0.3) } }),
  },
};

/** The broken underside: rings of rock that grow uneven and narrow downwards to a few points. */
function underside(): BufferGeometry {
  const levels: readonly (readonly [number, number])[] = [[0.97, TOP - 0.03], [0.93, 0.44], [0.8, 0.36], [0.58, 0.25], [0.36, 0.15], [0.16, 0.07]];
  const rows = levels.map(([r, y], j) =>
    Array.from({ length: SIDES + 1 }, (_, n): V3 => {
      const i = n % SIDES;
      const [a, rough] = [(i / SIDES) * TAU, (chance(i * 7 + j * 31) - 0.5) * (j === 0 ? 0 : 0.2)];
      const far = rim(i) * r * (1 + rough);
      return [Math.sin(a) * far, y + (j > 1 ? (chance(i * 3 + j * 13) - 0.5) * 0.06 : 0), Math.cos(a) * far];
    }),
  );
  rows.push(rows[0]!.map((): V3 => [0.01, 0.02, 0.01]));
  return sheet(rows.reverse(), 0);
}

function tree(k: Kit, x: number, z: number, s: number, tone: number): void {
  k.group({ x, y: TOP - 0.01, z, s }, () => {
    k.add(sweep([{ at: [0, 0, 0], w: 0.026 }, { at: [0.006, 0.07, 0], w: 0.017 }, { at: [0, 0.15, 0.004], w: 0.015 }], { sides: 6 }), WOOD);
    const leaf = (_x: number, y: number, _z: number, n: { y: number }): number => shade(tone, 0.86 + n.y * 0.2 + y);
    k.add(shape.rock(0.095, 1), leaf, { y: 0.2, s: [1, 0.92, 1], facet: true }).add(shape.rock(0.065, 1), leaf, { x: 0.055, y: 0.165, z: 0.035, facet: true }).add(shape.rock(0.062, 1), leaf, { x: -0.045, y: 0.255, z: -0.012, facet: true });
  });
}

function tower(k: Kit, banner: number): void {
  k.group({ x: -0.17, y: TOP - 0.01, z: -0.2 }, () => {
    k.add(lathe([[0.112, 0], [0.108, 0.03], [0.09, 0.05], [0.082, 0.24], [0.105, 0.265], [0.105, 0.305]], 12, { ends: ["open", 0] }), (_x, y) => (y < 0.04 || y > 0.25 ? shade(STONE, 0.88) : STONE), { facet: true });
    // Single stones, a door towards the landing, lit windows.
    for (let i = 0; i < 11; i++) k.add(shape.box(0.035, 0.018, 0.012), shade(STONE, 0.8 + chance(i) * 0.12), { x: Math.sin(i * 2.1) * 0.0865, y: 0.075 + (i % 5) * 0.036, z: Math.cos(i * 2.1) * 0.0865, ry: i * 2.1 });
    k.group({ ry: 0.55 }, () => {
      k.add(plate([[-0.03, 0], [0.03, 0], [0.03, 0.065], [0, 0.092], [-0.03, 0.065]], 0.02), 0x5c3b22, { z: 0.097, y: 0.012 });
      k.add(sweep([[-0.037, 0.01], [-0.037, 0.072], [0, 0.106], [0.037, 0.072], [0.037, 0.01]].map(([x, y]) => ({ at: [x!, y!, 0.1] as V3, w: 0.01 })), { sides: 4, ends: [0, 0], side: [0, 0, 1] }), shade(STONE, 0.78));
      k.add(shape.box(0.024, 0.044, 0.01), 0xffe08a, { y: 0.18, z: 0.083, glow: true });
    });
    k.add(shape.box(0.024, 0.044, 0.01), 0xffe08a, { x: 0.079, y: 0.16, z: -0.026, ry: 1.9, glow: true });
    for (let i = 0; i < 8; i++) k.add(shape.box(0.03, 0.028, 0.022), STONE, { x: Math.sin(i * 0.785) * 0.094, y: 0.318, z: Math.cos(i * 0.785) * 0.094, ry: i * 0.785 });
    k.add(lathe([[0.1, 0.32], [0.108, 0.326], [0.055, 0.43], [0.006, 0.52]], 12, { ends: ["open", 0.002] }), (_x, y) => (y < 0.335 ? 0x8f3a2a : 0xc4523a));
    k.add(lathe([[0.007, 0.5], [0.006, 0.66]], 5), WOOD).add(shape.rock(0.014), GOLD, { y: 0.665, shine: 0.7 });
    k.part("x5", [0, 0.58, 0], () => k.add(sheet([[[0.006, 0.56, 0], [0.08, 0.575, 0.018], [0.18, 0.6, -0.008]], [[0.006, 0.65, 0], [0.08, 0.64, 0.018], [0.18, 0.605, -0.008]]], 0.004), banner));
  });
}

function build(k: Kit, banner: number): void {
  k.add(underside(), (_x, y, _z, n) => blend(blend(EARTH, ROCK, 0.5 + n.y * 0.6), y > 0.46 ? EARTH : ROCK, y > 0.46 ? 0.8 : 0.4), { facet: true });
  // Ribs of rock, so that the underside is no smooth cone.
  for (const [a, r, y, s] of [[0.3, 0.33, 0.3, 0.11], [1.5, 0.35, 0.33, 0.12], [2.7, 0.3, 0.27, 0.12], [3.9, 0.33, 0.32, 0.11], [5.1, 0.32, 0.29, 0.13], [0.9, 0.15, 0.14, 0.09], [4.4, 0.13, 0.12, 0.08]] as const) k.add(shape.rock(s, 0), (_x, _y, _z, n) => blend(EARTH, ROCK, 0.6 + n.y * 0.6), { x: Math.sin(a) * r, y, z: Math.cos(a) * r, ry: a, s: [0.8, 1.35, 0.8], facet: true });
  // Turf laps over the edge in tongues of different length.
  const lap = (r: number, y: number, hang = 0): V3[] => Array.from({ length: SIDES * 2 + 1 }, (_, n) => { const i = n % (SIDES * 2); const a = (i / (SIDES * 2)) * TAU; const far = ((rim(Math.floor(i / 2)) + rim(Math.ceil(i / 2))) / 2) * r; return [Math.sin(a) * far, y - hang * (i % 2 ? 0.25 + chance(i) * 0.4 : 0.6 + chance(i) * 0.7), Math.cos(a) * far]; });
  k.add(sheet([lap(1.0, TOP - 0.045, 0.09), lap(1.05, TOP - 0.03), lap(0.98, TOP), lap(0.5, TOP + 0.004), lap(0.02, TOP + 0.006)], 0), (x, y, z) => (y < TOP - 0.04 ? shade(GRASS, 0.8) : shade(GRASS, 0.95 + chance(Math.round(x * 20) + Math.round(z * 20) * 9) * 0.12)));
  // The landing: a round pavement of slabs, a step up from the grass, open to the front.
  k.group({ x: 0.06, y: TOP, z: 0.13 }, () => {
    k.add(lathe([[0.275, -0.01], [0.275, 0.014]], 20, { ends: ["open", 0] }), shade(STONE, 0.72));
    k.add(lathe([[0.08, 0.01], [0.08, 0.022]], 10, { ends: ["open", 0] }), STONE);
    for (const [r0, r1, n, off] of [[0.088, 0.17, 8, 0], [0.178, 0.266, 13, 0.2]] as const)
      for (let i = 0; i < n; i++) {
        const [a, b] = [((i + 0.04) / n) * TAU + off, ((i + 0.96) / n) * TAU + off];
        const at = (r: number, t: number): V3 => [Math.sin(t) * r, 0.022, Math.cos(t) * r];
        k.add(sheet([[at(r0, b), at(r0, (a + b) / 2), at(r0, a)], [at(r1, b), at(r1, (a + b) / 2), at(r1, a)]].reverse(), 0), shade(STONE, 0.88 + chance(i + n) * 0.16));
      }
  });
  // Posts and a rope round the front.
  const post = (a: number): V3 => [0.06 + Math.sin(a) * 0.3, TOP, 0.13 + Math.cos(a) * 0.3];
  const posts = [-1.35, -0.8, -0.32, 0.32, 0.85, 1.4].map(post);
  for (const [x, y, z] of posts) k.add(lathe([[0.016, -0.02], [0.013, 0.085], [0.019, 0.09], [0.012, 0.108]], 6), WOOD, { x, y, z });
  posts.slice(1).forEach((b, i) => {
    const a = posts[i]!;
    // The gap in the middle is the gangway.
    if (i !== 2) k.add(sweep([0, 0.33, 0.66, 1].map((t) => ({ at: [a[0] + (b[0] - a[0]) * t, TOP + 0.078 - Math.sin(t * Math.PI) * 0.022, a[2] + (b[2] - a[2]) * t] as V3, w: 0.0065 })), { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), 0xd9c08a);
  });
  tower(k, banner);
  tree(k, 0.2, -0.26, 1.15, 0x4f9444);
  tree(k, 0.37, -0.09, 0.8, 0x69a848);
  tree(k, -0.37, -0.02, 0.72, 0x5b9c46);
  for (const [x, z, r] of [[-0.33, 0.2, 0.035], [0.02, -0.38, 0.04], [0.33, -0.2, 0.026]] as const) k.add(shape.rock(r), ROCK, { x, y: TOP + r * 0.4, z, facet: true });
  // A spring runs over the edge on the right and falls into nothing.
  const fall = ([[0.3, TOP + 0.011, 0.045], [0.4, TOP + 0.012, 0.05], [0.505, TOP + 0.006, 0.05], [0.55, TOP - 0.05, 0.047], [0.562, 0.37, 0.04], [0.562, 0.24, 0.024], [0.56, 0.14, 0.003]] as const).map(([r, y, w]) => [-1, 0, 1].map((e): V3 => { const a = 1.72; return [Math.sin(a) * r - Math.cos(a) * e * w, y + (e === 0 ? 0.006 : 0), Math.cos(a) * r + Math.sin(a) * e * w]; }));
  k.add(sheet(fall.map((r) => [...r].reverse()).reverse(), 0.008), (x, y, z) => (y < 0.42 || Math.abs(Math.sin((x + z) * 60)) > 0.75 ? 0xe8f8ff : WATER), { glow: true });
  for (const [part, x, y, z, r] of STONES) k.part(part, [x, y, z], () => k.add(shape.rock(r, 0), (_x, _y, _z, n) => (n.y > 0.6 ? GRASS : ROCK), { x, y, z, ry: x * 9, rz: 0.3, s: [1, 1.2, 0.9], facet: true }));
  both((s) => k.add(sweep([{ at: [s * 0.3, 0.42, 0.24], w: 0.014 }, { at: [s * 0.33, 0.33, 0.27], w: 0.01 }, { at: [s * 0.29, 0.24, 0.25], w: 0.002 }], { sides: 5, ends: ["open", 0.001] }), WOOD));
}

export const skyIsle: Finished = { gait: GAIT, build, wide: true, lift: 0.18 };

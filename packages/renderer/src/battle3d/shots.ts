// Shots and the side's banner (docs/art/models-3d.md, H). A shot flies towards +z and is larger than life, or nobody would see
// it. Breath and lightning reach from their origin one unit along +z; the renderer stretches them to their target.
import { type ModelGeometry, shape } from "../map3d/kit";
import { boulder, stony } from "../map3d/places/parts";
import { lathe, plate, sheet, sweep, type V3 } from "../map3d/shapes";
import type { ShotKind } from "./field3d";
import { between, chance, scenic } from "./scenic";

const { box, cylinder, cone, ball, rock } = shape;
const HALF = Math.PI / 2;
const STEEL = 0xe2e8ee;
const WOOD = 0xb98650;

/** A bolt of magic: the colours of its shell, of its tail near and far, and of its sparks. */
const magicBolt = (shell: number, near: number, far: number, spark: number): ModelGeometry =>
  scenic((k) => {
    k.add(ball(0.062, 7), 0xffffff, { glow: true, z: 0.045 });
    // A shell of light round the core, a tail in three strands and sparks.
    k.add(lathe([[0.05, -0.09], [0.085, -0.03], [0.09, 0.025]], 8, { ends: [0.02, 0] }), shell, { rx: HALF, z: -0.01, glow: true });
    for (let i = 0; i < 3; i++) {
      const at = (t: number): V3 => [Math.cos(i * 2.1 + t * 3.2) * 0.055 * (1 - t * 0.5), Math.sin(i * 2.1 + t * 3.2) * 0.055 * (1 - t * 0.5), -0.03 - t * 0.36];
      k.add(sweep([0, 0.33, 0.66, 1].map((t) => ({ at: at(t), w: 0.036 * (1 - t * 0.75) })), { sides: 5, ends: ["open", 0.05] }), (_x, _y, z) => between(near, far, -z / 0.38), { glow: true });
    }
    for (let i = 0; i < 6; i++) k.add(rock(0.013), i % 2 ? 0xffffff : spark, { x: Math.cos(i * 1.9) * 0.1, y: Math.sin(i * 1.9) * 0.1, z: -0.06 - i * 0.055, glow: true });
    k.add(rock(0.02), 0xffffff);
  });

const SHOTS: Readonly<Record<ShotKind, () => ModelGeometry>> = {
  arrow: () =>
    scenic((k) => {
      k.add(cylinder(0.013, 0.013, 0.44, 6), WOOD, { rx: HALF });
      k.add(sweep([{ at: [0, 0, 0.2], w: 0.014 }, { at: [0, 0, 0.225], w: 0.042, h: 0.014 }], { sides: 4, ends: [0, 0.095] }), STEEL, { shine: 0.8, facet: true });
      for (let i = 0; i < 3; i++) k.group({ rz: (i * Math.PI * 2) / 3 }, () => k.add(plate([[-0.22, 0.008], [-0.1, 0.008], [-0.145, 0.062], [-0.245, 0.062]].map(([a, b]) => [a!, b!] as const), 0.005), i === 0 ? 0xf0584a : 0xfbf6ea, { ry: -HALF }));
    }),
  stone: () => scenic((k) => k.add(boulder(0.064, 2, 1, { sunk: 9, size: [1, 0.92, 1.12] }), stony(0x8f887e, 0xdfd8cb, 0.064)).add(cone(0.03, 0.2, 6), 0xf2efe6, { z: -0.15, rx: -HALF, glow: true })),
  boulder: () => scenic((k) => k.add(boulder(0.16, 15, 2, { sunk: 9 }), stony(0x6a635c, 0xc6bfb3, 0.155))),
  axe: () =>
    scenic((k) => {
      // It turns over its middle on the way: the handle lies along y.
      k.add(sweep([{ at: [0, -0.17, -0.012], w: 0.019 }, { at: [0, 0, 0.006], w: 0.015 }, { at: [0, 0.14, 0], w: 0.016 }], { sides: 6, ends: [0.012, 0.01] }), WOOD);
      k.add(cylinder(0.021, 0.021, 0.055, 6), 0x7a4b2c, { y: -0.12 });
      k.add(plate([[0, 0.055], [0.05, 0.04], [0.125, -0.012], [0.15, 0.09], [0.13, 0.185], [0.05, 0.135], [0, 0.125]], 0.034, 0.008), (x) => (x > 0.11 ? 0xffffff : 0xb7c0ca), { ry: -HALF, shine: 0.8, crisp: true });
      k.add(box(0.045, 0.085, 0.05), 0x8b949e, { y: 0.09, z: -0.008, shine: 0.6 });
    }),
  spear: () =>
    scenic((k) => {
      k.add(sweep([{ at: [0, 0, -0.32], w: 0.011 }, { at: [0, 0, 0], w: 0.016 }, { at: [0, 0, 0.24], w: 0.013 }], { sides: 7, ends: [0.004, 0] }), WOOD);
      k.add(sweep([{ at: [0, 0, 0.22], w: 0.018 }, { at: [0, 0, 0.27], w: 0.046, h: 0.016 }], { sides: 4, ends: [0, 0.13] }), STEEL, { shine: 0.9, facet: true });
      k.add(cylinder(0.022, 0.022, 0.03, 7), 0xf0c14e, { z: 0.215, rx: HALF, shine: 0.8 });
    }),
  bolt: () => magicBolt(0x7fd6ff, 0x9fe6ff, 0x6a4cf0, 0xb9a4ff),
  hex: () => magicBolt(0xc46bff, 0xe3b0ff, 0x6a22c8, 0xe9c4ff),
  breath: () =>
    scenic((k) => {
      // A cone of flame that rolls up at its end.
      for (let i = 0; i < 11; i++) {
        const t = (i + 0.6) / 11;
        const [r, a] = [0.02 + t * 0.12, i * 2.4];
        const [x, y] = [Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.7];
        k.add(sweep([{ at: [x * 0.3, y * 0.3, t * 0.45], w: 0.018 }, { at: [x * 0.8, y * 0.8, t * 0.7], w: 0.03 + t * 0.045 }, { at: [x, y, t * 0.86], w: 0.02 + t * 0.03 }], { sides: 5, ends: [0.02, 0.06 + t * 0.05] }), (_x, _y, z) => (z < 0.35 ? between(0xfff6c0, 0xffc040, z / 0.35) : between(0xffb030, 0xf0400e, (z - 0.35) / 0.6)), { glow: true });
      }
      for (let i = 0; i < 6; i++) k.add(rock(0.018), i % 2 ? 0xffd860 : 0xff7a20, { x: Math.cos(i * 1.7) * 0.15, y: Math.sin(i * 1.7) * 0.13, z: 0.6 + i * 0.07, glow: true });
      for (let i = 0; i < 3; i++) k.add(rock(0.03), 0x6a5a56, { x: (i - 1) * 0.07, y: 0.13 + (i % 2) * 0.03, z: 0.85 + i * 0.04, facet: true });
    }),
  lightning: () =>
    scenic((k) => {
      const zig = Array.from({ length: 13 }, (_, i): V3 => (i === 0 || i === 12 ? [0, 0, i / 12] : [(chance(i, 1) - 0.5) * 0.2, (chance(i, 2) - 0.5) * 0.2, (i + (chance(i, 3) - 0.5) * 0.5) / 12]));
      const line = (points: readonly V3[], w: number, colour: number): void => void k.add(sweep(points.map((at, i) => ({ at, w: w * (1 - (i / points.length) * 0.4) })), { sides: 4, ends: [0, 0] }), colour, { glow: true });
      line(zig, 0.022, 0xffffff);
      line(zig.map(([x, y, z]) => [x * 1.05 + 0.014, y * 1.05 - 0.02, z]), 0.024, 0x74b4ff);
      // Two forks.
      for (const [from, s] of [[4, 1], [8, -1]] as const) {
        const [x, y, z] = zig[from]!;
        line([[x, y, z], [x + s * 0.12, y - 0.05, z + 0.05], [x + s * 0.13, y - 0.13, z + 0.12], [x + s * 0.22, y - 0.17, z + 0.16]], 0.013, 0xbfe0ff);
      }
      k.add(rock(0.02), 0xffffff);
    }),
};

export const shotModel = (kind: ShotKind): ModelGeometry => SHOTS[kind]();

/** The side's banner beside a stack: a square flag for the defenders, a pointed one for the attackers. */
export const flagModel = (side: number, colour: number): ModelGeometry =>
  scenic((k) => {
    k.add(cylinder(0.012, 0.015, 0.74, 6), 0xc99a62, { y: 0.37 }).add(sweep([{ at: [0, 0.73, 0], w: 0.012 }, { at: [0, 0.75, 0], w: 0.024 }], { sides: 5, ends: [0, 0.045] }), 0xf0c14e, { shine: 0.8 });
    // The cloth waves; its border is pale.
    const wave = (x: number): number => Math.sin(x * 26) * 0.016 * Math.min(1, x * 9);
    const cols = [0, 0.05, 0.1, 0.15, 0.2, 0.25];
    const high = (x: number, t: number): number => (side === 0 ? 0.525 + t * 0.175 : 0.61 + (t - 0.5) * 0.19 * (1 - x / 0.29));
    k.add(sheet([1, 0.86, 0.14, 0].map((t) => cols.map((x): V3 => [x + 0.008, high(x, t), wave(x)])), 0.004), (_x, y, _z) => { const x = Math.max(0, _x - 0.008); const t = side === 0 ? (y - 0.525) / 0.175 : (y - 0.61) / (0.19 * (1 - x / 0.29)) + 0.5; return t > 0.87 || t < 0.13 ? 0xf6ecd2 : colour; }, { crisp: true });
  });

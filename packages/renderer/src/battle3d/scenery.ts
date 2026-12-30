// The scenery of the battlefield (docs/art/models-3d.md, H): what stands on open cells. Each fills about one cell; the
// renderer turns and sizes them. The same model fits its ground: snow lies on it in the tundra, sand and ash colour the stones.
import type { BufferGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../map3d/kit";
import { boulder, faces, leafage, stony } from "../map3d/places/parts";
import { lathe, sheet, smooth, sweep, type V3 } from "../map3d/shapes";
import { between, chance, facets, type Lump, lumps, scenic, tone, topped } from "./scenic";

const { cylinder, cone, rock } = shape;
const TAU = Math.PI * 2;
const SNOW = 0xf3f8fc;
const BARK = 0x8a6242;

/** How the ground of a terrain shows on what stands there. */
export type Cover = "plain" | "snow" | "sand" | "ash";
export const coverOf = (terrain: string): Cover => (terrain === "tundra" ? "snow" : terrain === "desert" ? "sand" : terrain === "volcano" ? "ash" : "plain");

const STONES: Readonly<Record<Cover, readonly [number, number]>> = { plain: [0x7f7b76, 0xb4afa6], snow: [0x747c88, 0xa9b3bf], sand: [0xa9784e, 0xdcb482], ash: [0x4a4244, 0x7d7370] };
const stone = (cover: Cover, from: number, to: number): Paint => {
  const paint = stony(...STONES[cover], to - from);
  return cover === "snow" ? topped(paint, 0xe6eef6, 0.8) : paint;
};
const lump = (x: number, y: number, z: number, r: number, s?: V3, detail?: number): Lump => ({ at: [x, y, z], r, ...(s ? { s } : {}), ...(detail === undefined ? {} : { detail }) });

/** Foliage in light from above, every leaf's worth of it a little different. `y` is where the clump stands. */
const foliage = (low: number, high: number, from: number, to: number, y: number): Paint => (px, py, pz) => tone(between(low, high, (y + py - from) / (to - from)), 0.93 + chance(Math.round(px * 70), Math.round((py + pz) * 70)) * 0.15);

/** A leaning blade of grass or a stem: three-sided and pointed. */
function blade(k: Kit, x: number, z: number, height: number, lean: number, way: number, width: number, colour: Paint): void {
  const [dx, dz] = [Math.cos(way) * lean, Math.sin(way) * lean];
  k.add(sweep([{ at: [x, 0, z], w: width }, { at: [x + dx * 0.35, height * 0.6, z + dz * 0.35], w: width * 0.8 }], { sides: 3, ends: ["open", height * 0.4] }), colour);
}

/** Five petals round a middle, a little cupped, seen from above and below. */
function blossom(r: number): BufferGeometry {
  const rim = Array.from({ length: 11 }, (_, i): V3 => { const [a, w] = [(i / 10) * TAU, i % 2 ? r * 0.7 : r]; return [Math.cos(a) * w, i % 2 ? 0.002 : 0.01, Math.sin(a) * w]; });
  const middle = rim.map((): V3 => [0, 0, 0]);
  return faces(rim.slice(1).flatMap((b, i): V3[][] => [[middle[0]!, b, rim[i]!], [middle[0]!, rim[i]!, b]]));
}

/** A bare branch from `a` to `b` with a bend. */
function branch(k: Kit, a: V3, b: V3, from: number, to: number, colour: Paint, up = 0.04): void {
  const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - up, (a[2] + b[2]) / 2];
  k.add(sweep([{ at: a, w: from }, { at: mid, w: (from + to) / 2 }, { at: b, w: to }], { sides: 5, ends: ["open", to * 2], side: Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? [0, 0, 1] : [1, 0, 0] }), colour);
}

function trunk(k: Kit, height: number, width: number, colour: number, lean = 0.02): void {
  k.add(sweep([{ at: [0, -0.01, 0], w: width * 1.7 }, { at: [0, height * 0.16, 0], w: width }, { at: [lean, height * 0.6, 0], w: width * 0.8 }, { at: [lean * 1.4, height, 0], w: width * 0.7 }], { sides: 7, ends: ["open", "open"], turn: 0.3 }), (x, y, z) => tone(colour, 0.9 + chance(Math.round(x * 60), Math.round(z * 60)) * 0.25));
}

/** The models of `battle/prop/<name>`. */
export const PROPS: Readonly<Record<string, (k: Kit, cover: Cover) => void>> = {
  tree: (k) => {
    trunk(k, 0.42, 0.05, BARK);
    branch(k, [0.02, 0.28, 0], [0.17, 0.44, 0.06], 0.026, 0.016, BARK);
    branch(k, [0.01, 0.24, 0], [-0.16, 0.42, -0.03], 0.022, 0.013, BARK);
    for (const [i, [x, y, z, r, sides, rows]] of ([[0.01, 0.68, 0, 0.225, 9, 4], [0.175, 0.56, 0.08, 0.16, 7, 3], [-0.18, 0.565, -0.03, 0.162, 7, 3], [0.04, 0.545, -0.17, 0.15, 7, 3], [-0.05, 0.54, 0.175, 0.145, 7, 3], [0.12, 0.735, 0.1, 0.12, 6, 3], [-0.1, 0.75, 0.07, 0.115, 6, 3], [0.13, 0.7, -0.12, 0.12, 6, 3]] as const).entries())
      k.add(leafage(r, sides, rows, 20 + i, 0.13), foliage(0x2f6d2e, 0x9bcf60, 0.42, 0.9, y), { x, y, z, ry: i * 1.1, s: [1, 0.92, 1] });
  },
  pine: (k, cover) => {
    trunk(k, 0.24, 0.045, 0x7a5638, 0);
    for (let i = 0; i < 5; i++) {
      const [r, h, y] = [0.295 - i * 0.049, 0.23 - i * 0.008, 0.12 + i * 0.134];
      // Each tier is a star of boughs that hang at their tips, dark where the next tier shades it.
      const sides = 16;
      const rim = (bough: number, f: number): V3 => {
        const a = (bough / sides) * TAU + i * 0.7;
        const long = bough % 2 ? 0.74 : 1.02 + chance(bough, i) * 0.1;
        return [Math.cos(a) * r * (f === 1 ? long : f), f === 1 ? y + (bough % 2 ? 0.04 : -0.012) : y + h * 0.5, Math.sin(a) * r * (f === 1 ? long : f)];
      };
      const tier: V3[][] = [Array.from({ length: sides + 1 }, (): V3 => [0, y + h, 0]), Array.from({ length: sides + 1 }, (_, b) => rim(b % sides, 0.44)), Array.from({ length: sides + 1 }, (_, b) => rim(b % sides, 1))];
      const tip = between(0x3f8a50, 0x82bf70, i / 4);
      k.add(sheet(tier, 0), (x, _y, z) => {
        const out = Math.hypot(x, z) / r;
        if (cover === "snow") return out > 0.88 ? tone(tip, 0.85) : out > 0.6 ? 0xc3d6da : SNOW;
        return out < 0.02 ? (i === 4 ? tone(tip, 1.1) : tone(tip, 0.6)) : out > 0.88 ? tone(tip, 1.1) : tone(tip, 0.7);
      });
      if (i < 4) k.add(cone(r * 0.7, 0.03, 7), 0x2a5a38, { y: y + 0.045, rx: Math.PI });
    }
  },
  bush: (k) => {
    const clumps = [[0, 0.115, 0, 0.155, 9, 4], [0.15, 0.075, 0.05, 0.11, 7, 3], [-0.135, 0.08, 0.075, 0.115, 7, 3], [-0.04, 0.075, -0.14, 0.11, 7, 3], [0.03, 0.065, 0.145, 0.09, 7, 3]] as const;
    clumps.forEach(([x, y, z, r, sides, rows], i) => k.add(leafage(r, sides, rows, 50 + i, 0.13), foliage(0x3a7a32, 0xa6d668, 0, 0.27, y), { x, y, z, ry: i * 1.7 }));
    // Berries sit on the leaves.
    for (let i = 0; i < 13; i++) {
      const [x, y, z, r] = clumps[i % 5]!;
      const [a, up] = [i * 2.4, 0.35 + chance(i, 4) * 0.5];
      k.add(shape.gem(0.017), i % 3 ? 0xe0463c : 0xf06a50, { x: x + Math.cos(a) * r * 0.95 * Math.cos(up), y: y + Math.sin(up) * r * 0.95, z: z + Math.sin(a) * r * 0.95 * Math.cos(up) });
    }
  },
  flowers: (k) => {
    const petals = [0xffd84a, 0xf07a9c, 0xfbf6ea, 0x9a86f0];
    for (let i = 0; i < 11; i++) {
      const [r, a] = [0.055 * Math.sqrt(i) * 1.55, i * 2.4];
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const h = 0.085 + chance(i, 2) * 0.07;
      blade(k, x, z, h, 0.02, a, 0.006, 0x5f9f48);
      const lean = { x: x + Math.cos(a) * 0.012, y: h, z: z + Math.sin(a) * 0.012, rx: Math.sin(a) * 0.35, rz: -Math.cos(a) * 0.35 };
      // Five petals round a yolk.
      k.add(blossom(0.04), (px, _y, pz) => (Math.hypot(px, pz) < 0.01 ? tone(petals[i % 4]!, 0.7) : tone(petals[i % 4]!, 0.94)), { ...lean, glow: true }).add(shape.gem(0.013), i % 4 === 0 ? 0xc8762a : 0xffc93c, { ...lean, y: h + 0.008, s: [1, 0.7, 1] });
    }
    for (let i = 0; i < 12; i++) blade(k, Math.cos(i * 2.1) * (0.06 + (i % 5) * 0.045), Math.sin(i * 2.1) * (0.06 + (i % 5) * 0.045), 0.07 + (i % 3) * 0.02, 0.05, i * 2.1, 0.012, i % 2 ? 0x6bab4c : 0x5a9a42);
  },
  cactus: (k) => {
    // Ribs: the corners of the sweep alternate between a light ridge and a dark groove.
    const green: Paint = (x, _y, z, n) => tone(0x5fa05a, 0.84 + (Math.round((Math.atan2(n.z, n.x) / TAU) * 12) % 2 === 0 ? 0.24 : 0) + (x + z) * 0.1);
    k.add(sweep([{ at: [0, -0.01, 0], w: 0.072 }, { at: [0, 0.2, 0], w: 0.09 }, { at: [0, 0.44, 0], w: 0.083 }, { at: [0, 0.53, 0], w: 0.055 }], { sides: 12, ends: ["open", 0.022] }), green);
    const arm = (s: 1 | -1, y: number, top: number): void =>
      void k.add(sweep([{ at: [s * 0.05, y, 0], w: 0.042 }, { at: [s * 0.15, y + 0.005, 0], w: 0.047 }, { at: [s * 0.195, y + 0.05, 0], w: 0.05 }, { at: [s * 0.2, top - 0.03, 0], w: 0.044 }, { at: [s * 0.2, top, 0], w: 0.026 }], { sides: 8, ends: ["open", 0.014], side: [0, 0, 1] }), green);
    arm(1, 0.25, 0.46);
    arm(-1, 0.17, 0.35);
    // A flower on the top and on one arm; pale thorns.
    for (const [x, y] of [[0, 0.555], [0.2, 0.474]] as const) k.add(cone(0.038, 0.04, 6), 0xf0609a, { x, y: y + 0.012, rx: Math.PI, facet: true }).add(rock(0.014), 0xffe08a, { x, y: y + 0.03 });
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      k.add(cone(0.006, 0.034, 3), 0xf4ecc8, { x: Math.cos(a) * 0.094, y: 0.08 + i * 0.031, z: Math.sin(a) * 0.094, rz: -Math.PI / 2, ry: -a });
    }
  },
  bones: (k) => {
    const [pale, shadowed] = [0xf2ebd8, 0xd9cfb6];
    // The skull of a horned beast, lying on its jaw, and what is left of its ribs.
    k.group({ x: -0.19, z: 0.03, ry: -0.9 }, () => {
      k.add(sweep([{ at: [0, 0.07, -0.05], w: 0.045, h: 0.04 }, { at: [0, 0.075, 0], w: 0.068, h: 0.06 }, { at: [0, 0.055, 0.06], w: 0.045, h: 0.042 }, { at: [0, 0.042, 0.125], w: 0.034, h: 0.03 }], { sides: 8, ends: [0.02, 0.014] }), pale);
      for (const s of [-1, 1]) {
        k.add(rock(0.021), 0x3a322c, { x: s * 0.044, y: 0.09, z: 0.032, s: [0.8, 1, 1] }).add(rock(0.009), 0x3a322c, { x: s * 0.013, y: 0.058, z: 0.135 });
        k.add(sweep([{ at: [s * 0.05, 0.1, -0.015], w: 0.02 }, { at: [s * 0.115, 0.125, -0.03], w: 0.016 }, { at: [s * 0.15, 0.185, 0], w: 0.008 }], { sides: 5, ends: ["open", 0.03], side: [0, 0, 1] }), 0xc9b48a);
      }
    });
    k.add(sweep([{ at: [-0.08, 0.035, -0.03], w: 0.017 }, { at: [0.06, 0.05, -0.02], w: 0.021 }, { at: [0.25, 0.025, 0.03], w: 0.012 }], { sides: 6, ends: [0.01, 0.02], side: [0, 0, 1] }), shadowed);
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1]) {
        const [x, size] = [-0.04 + i * 0.058, 0.125 - Math.abs(i - 1.5) * 0.014];
        if (i === 3 && s > 0) continue;
        k.add(sweep([{ at: [x, 0.05, -0.02], w: 0.013 }, { at: [x + 0.01, 0.055 + size * 0.75, -0.02 + s * size * 0.55], w: 0.012 }, { at: [x + 0.018, size * 0.75, -0.02 + s * size], w: 0.009 }, { at: [x + 0.012, 0.012, -0.02 + s * size * 0.92], w: 0.006 }], { sides: 4, ends: ["open", 0.012] }), pale);
      }
    // A loose bone with knobs.
    k.group({ x: 0.13, z: 0.21, ry: 0.5, y: 0.018 }, () => {
      k.add(cylinder(0.011, 0.011, 0.15, 5), pale, { rz: Math.PI / 2 });
      for (const s of [-1, 1]) for (const z of [-1, 1]) k.add(rock(0.018), pale, { x: s * 0.078, z: z * 0.012 });
    });
  },
  rock: (k, cover) => {
    k.add(boulder(0.18, 3, 2, { sunk: 0.35, size: [1.1, 0.9, 0.92] }), stone(cover, 0, 0.17), { x: -0.03, y: 0.05 });
    k.add(boulder(0.095, 14, 1, { size: [1, 0.9, 1.1] }), stone(cover, 0, 0.1), { x: 0.17, y: 0.03, z: 0.08 });
    k.add(boulder(0.075, 25, 1), stone(cover, 0, 0.08), { x: 0.06, y: 0.02, z: -0.16 });
    tuft(k, cover, -0.17, 0.11);
  },
  boulder: (k, cover) => {
    k.add(boulder(0.285, 7, 2, { sunk: 0.45, size: [1.08, 1, 0.94] }), stone(cover, 0, 0.27), { y: 0.14 });
    k.add(boulder(0.16, 18, 1, { sunk: 0.45, size: [1, 0.95, 1] }), stone(cover, 0, 0.16), { x: -0.17, y: 0.065, z: 0.13 });
    k.add(boulder(0.1, 29, 1), stone(cover, 0, 0.1), { x: 0.25, y: 0.035, z: 0.12 });
    k.add(boulder(0.09, 41, 1), stone(cover, 0, 0.09), { x: 0.17, y: 0.03, z: -0.21 });
    tuft(k, cover, -0.05, 0.27);
    tuft(k, cover, 0.28, -0.04);
  },
  reeds: (k) => {
    for (let i = 0; i < 20; i++) {
      const [a, r] = [i * 2.4, 0.045 * Math.sqrt(i)];
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r * 0.85];
      const h = 0.26 + chance(i, 5) * 0.16;
      blade(k, x, z, h * 0.85, 0.06 + (i % 3) * 0.04, a, 0.013, i % 3 ? 0x86a24c : 0xa6b45c);
      if (i % 3 !== 1) continue;
      k.add(cylinder(0.007, 0.009, h, 4), 0x8f9a54, { x, y: h / 2, z }).add(sweep([{ at: [x, h - 0.05, z], w: 0.018 }, { at: [x, h + 0.045, z], w: 0.018 }], { sides: 6, ends: [0.012, 0.012] }), 0x96613a).add(cone(0.006, 0.05, 3), 0xcabf80, { x, y: h + 0.08, z });
    }
    k.add(lathe([[0.275, -0.02], [0.245, 0.008], [0.16, 0.016]], 16, { ends: ["open", 0] }), (x, _y, z) => between(0x55683c, 0x86834e, Math.hypot(x, z) / 0.26), { s: [1, 1, 0.85] });
  },
  "dead-tree": (k, cover) => {
    const grey: Paint = (x, y, z, n) => (cover === "snow" && n.y > 0.55 ? SNOW : tone(cover === "ash" ? 0x8f7f78 : 0x9a8776, 0.88 + chance(Math.round(n.x * 9), Math.round(n.z * 9 + y * 12)) * 0.26));
    k.add(sweep(smooth([{ at: [0.01, -0.01, 0], w: 0.095 }, { at: [0, 0.07, 0], w: 0.056 }, { at: [-0.02, 0.24, 0.01], w: 0.047 }, { at: [0.025, 0.42, 0], w: 0.034 }, { at: [0.0, 0.58, -0.01], w: 0.018 }], 9), { sides: 7, ends: ["open", 0.05] }), grey);
    for (const a of [0.4, 2.5, 4.4]) k.add(sweep([{ at: [Math.cos(a) * 0.03, 0.045, Math.sin(a) * 0.03], w: 0.03, h: 0.025 }, { at: [Math.cos(a) * 0.15, 0.005, Math.sin(a) * 0.15], w: 0.012, h: 0.01 }], { sides: 5, ends: ["open", 0.02] }), grey);
    branch(k, [-0.01, 0.27, 0.01], [-0.2, 0.43, 0.06], 0.026, 0.012, grey);
    branch(k, [-0.13, 0.355, 0.04], [-0.17, 0.52, -0.02], 0.014, 0.007, grey, -0.01);
    branch(k, [0.02, 0.37, 0], [0.2, 0.5, -0.05], 0.022, 0.01, grey);
    branch(k, [0.12, 0.43, -0.03], [0.24, 0.42, 0.05], 0.012, 0.006, grey, -0.02);
    branch(k, [0.01, 0.47, 0], [-0.05, 0.63, 0.13], 0.017, 0.007, grey);
    // A hollow in the trunk.
    k.add(rock(0.022), 0x3c322c, { x: 0.004, y: 0.17, z: 0.046, s: [0.8, 1.3, 0.5] });
  },
  pool: (k) => {
    // Still water with a muddy, uneven bank, lily pads and a flower.
    const n = 18;
    const bank = (i: number, r: number, y: number): V3 => {
      const a = (i / n) * TAU;
      const w = r * (1 + (chance(i % n, 4) - 0.5) * 0.16);
      return [Math.cos(a) * w * 1.12, y, Math.sin(a) * w * 0.86];
    };
    const row = (r: number, y: number): V3[] => Array.from({ length: n + 1 }, (_, i) => bank(i, r, y));
    k.add(sheet([row(0.29, 0.014), row(0.325, 0.03), row(0.39, 0)], 0), (x, y) => (y > 0.02 ? 0x8b7a52 : 0x6f7a48));
    k.add(sheet([row(0.0001, 0.018), row(0.17, 0.018), row(0.31, 0.018)], 0), (x, _y, z) => between(0x2f6f6a, 0x6fae94, Math.hypot(x, z * 1.3) / 0.33), { shine: 0.3 });
    for (const [x, z, r, a] of [[0.12, 0.05, 0.062, 0.4], [0.02, 0.13, 0.045, 2], [-0.15, -0.05, 0.055, 4]] as const) k.add(cylinder(r, r * 0.94, 0.009, 9), 0x7cb552, { x, y: 0.024, z, ry: a });
    for (let i = 0; i < 6; i++) k.add(cone(0.013, 0.036, 4), 0xffd9ea, { x: 0.12 + Math.cos(i) * 0.014, y: 0.042, z: 0.05 + Math.sin(i) * 0.014, rx: Math.sin(i) * 0.6, rz: -Math.cos(i) * 0.6 });
    k.add(rock(0.011), 0xffcf4a, { x: 0.12, y: 0.047, z: 0.05 });
    for (let i = 0; i < 6; i++) blade(k, -0.27 + i * 0.022, -0.2 + (i % 3) * 0.03, 0.12 + (i % 3) * 0.03, 0.05, i * 1.7, 0.01, i % 2 ? 0x86a24c : 0x6f9244);
  },
  ice: (k) => {
    // Clear crystals on a hump of snow.
    for (const [x, z, r, i] of [[0, 0, 0.27, 0], [0.17, 0.1, 0.13, 1], [-0.17, 0.08, 0.11, 2]] as const) k.add(leafage(r, 12 - i, 3, 60 + i, 0.07), (_x, y) => (y > 0 ? SNOW : 0xc4d6e8), { x, y: 0.004, z, s: [1, 0.24, 0.92] });
    const crystal = (x: number, z: number, h: number, w: number, lean: number, way: number): void => {
      const at = (t: number): V3 => [x + Math.cos(way) * lean * t, h * t, z + Math.sin(way) * lean * t];
      k.add(sweep([{ at: at(0), w: w * 0.8 }, { at: at(0.68), w }], { sides: 6, ends: ["open", h * 0.32], turn: way }), (_x, y, _z, n) => between(0x7fc0ea, 0xeafaff, y / h + n.x * 0.35), { facet: true, shine: 0.8 });
    };
    crystal(0, 0, 0.42, 0.062, 0.04, 1);
    crystal(0.1, 0.03, 0.3, 0.05, 0.1, 0.3);
    crystal(-0.09, 0.05, 0.27, 0.047, 0.11, 2.7);
    crystal(0.0, -0.1, 0.24, 0.044, 0.1, 4.7);
    crystal(0.05, 0.12, 0.17, 0.036, 0.07, 1.2);
    crystal(-0.15, -0.05, 0.14, 0.032, 0.06, 3.5);
  },
  lava: (k) => {
    // A hole in the crust: bright in the middle, red at the rim, black slabs around.
    const n = 14;
    const ringOf = (r: number, y: number): V3[] => Array.from({ length: n + 1 }, (_, i): V3 => { const a = (i / n) * TAU; const w = r * (1 + (chance(i % n, 8) - 0.5) * 0.24); return [Math.cos(a) * w, y, Math.sin(a) * w * 0.88]; });
    k.add(sheet([ringOf(0.0001, 0.022), ringOf(0.13, 0.022), ringOf(0.22, 0.02), ringOf(0.3, 0.016)], 0), (x, _y, z) => { const d = Math.hypot(x, z * 1.14) / 0.29; return d < 0.5 ? between(0xfff0a0, 0xffb030, d * 2) : between(0xffb030, 0xe83a10, d * 2 - 1); }, { glow: true });
    k.add(lumps(Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * TAU; return lump(Math.cos(a) * 0.315, 0.015, Math.sin(a) * 0.275, 0.062 + chance(i, 3) * 0.035, [1.15, 0.75, 1.15], 0); }), 0.2, 9), facets(0x40363a, 0x7a6a66, 0, 0.09));
    // Slabs of cooled crust drift in it, and a bubble.
    for (const [x, z, r] of [[-0.09, 0.06, 0.06], [0.1, 0.09, 0.045], [0.05, -0.12, 0.05]] as const) k.add(cylinder(r, r * 0.8, 0.018, 5), 0x574a4a, { x, y: 0.027, z, ry: x * 20, facet: true });
    k.add(shape.ball(0.03, 6), 0xffe27a, { x: -0.03, y: 0.022, z: -0.05, s: [1, 0.7, 1], glow: true });
  },
};

/** A tuft at the foot of a stone; nothing grows in snow and ash. */
function tuft(k: Kit, cover: Cover, x: number, z: number): void {
  if (cover === "snow" || cover === "ash") return;
  for (let i = 0; i < 5; i++) blade(k, x + (i - 2) * 0.02, z + (i % 2) * 0.02, 0.07 + (i % 3) * 0.02, 0.05, i * 1.3, 0.01, cover === "sand" ? 0xc4b060 : i % 2 ? 0x7db052 : 0x679a44);
}

/** The covers that change how a prop looks; for the others it is one model. */
const CHANGES: Readonly<Record<string, readonly Cover[]>> = { pine: ["snow"], "dead-tree": ["snow", "ash"], rock: ["snow", "sand", "ash"], boulder: ["snow", "sand", "ash"] };
export const coverFor = (name: string, terrain: string): Cover => {
  const cover = coverOf(terrain);
  return CHANGES[name]?.includes(cover) ? cover : "plain";
};

export const propModel = (name: string, cover: Cover = "plain"): ModelGeometry => scenic((k) => (PROPS[name] ?? PROPS.rock!)(k, cover));

/** Props that would hide a stack in the cell behind them; on the field itself they stand small, as young ones. */
export const TALL: ReadonlySet<string> = new Set(["tree", "pine", "dead-tree", "cactus"]);

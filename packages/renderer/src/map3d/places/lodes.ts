// Minerals and finds. Each has an outline of its own, not only its own colour, and pale host rock round it, so that it reads on
// dark ground, on snow and beside a forest. They are built round their own middle; the renderer puts them in a corner of
// the tile (`LODE_AT`), clear of a unit in the middle.
import type { Kit, Paint } from "../kit";
import { shape } from "../kit";
import { lathe, sheet, smooth, sweep, type V3 } from "../shapes";
import { around, blend, block, boulder, crystal, cut, drum, faces, gleam, leafage, outward, rnd, shade, stony, WOOD } from "./parts";

const { rock } = shape;

/** Pale broken rock round a find: `n` stones on a circle, sunk into the ground. */
function bed(k: Kit, n: number, r: number, colour = 0xaaa399, size = 0.075, seed = 1): void {
  around(n, r, (x, z, _a, i) => {
    const s = size * (0.78 + rnd(i, seed) * 0.5);
    k.add(boulder(s, seed * 20 + i, 1, { sunk: 0.3, size: [1.12, 0.92, 1] }), stony(shade(colour, 0.72), shade(colour, 1.18), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, seed);
}

function gold(k: Kit): void {
  bed(k, 5, 0.155, 0xa89c8c, 0.074, 2);
  // Fat round nuggets in a heap, molten smooth, darker underneath.
  for (const [i, [x, y, z, r]] of ([[0, 0.085, -0.01, 0.1], [0.095, 0.05, 0.065, 0.064], [-0.095, 0.05, 0.06, 0.068], [0.035, 0.178, -0.015, 0.058], [-0.045, 0.165, 0.01, 0.038], [0, 0.045, 0.135, 0.05]] as const).entries()) k.add(leafage(r, i ? 7 : 9, i ? 2 : 3, 90 + i, 0.14), (_x, py) => blend(0xd98a16, 0xffe07a, 0.5 + py / r / 1.7), { x, y, z, ry: x * 20, s: [1.1, 0.88, 1], shine: 0.7 });
  for (const [x, y, z] of [[0.05, 0.2, 0.032], [-0.045, 0.118, 0.06]] as const) k.add(shape.gem(0.011), 0xfffbe0, { x, y, z, glow: true });
}

function silver(k: Kit): void {
  bed(k, 4, 0.16, 0x8b8f98, 0.076, 3);
  // Branches of bright native silver: curved blades that spread like a fan and split at their tips.
  for (let i = 0; i < 8; i++) {
    const t = i / 7 - 0.5;
    const [h, z, out] = [0.3 - Math.abs(t) * 0.2 + (i % 2) * 0.035, (i % 2 ? 0.035 : -0.025), t * 0.42];
    const lean = (i % 2 ? 0.05 : -0.05) * (1 - Math.abs(t));
    k.add(sweep(smooth([{ at: [t * 0.16, -0.02, z * 0.6], w: 0.034, h: 0.02 }, { at: [t * 0.22, h * 0.5, z], w: 0.04, h: 0.018 }, { at: [out, h, z + lean], w: 0.012, h: 0.007 }], 4), { sides: 5, ends: ["open", 0.02] }), (_x, y) => blend(0x8e98a8, 0xffffff, y / 0.2), { shine: 0.85 });
  }
  for (const [x, y, z] of [[0.045, 0.27, 0.05], [-0.1, 0.2, 0.05]] as const) k.add(shape.gem(0.012), 0xffffff, { x, y, z, glow: true });
}

function mithril(k: Kit): void {
  bed(k, 5, 0.14, 0x9aa3ad, 0.075, 4);
  // One tall blade with two smaller ones, blue-white and bright.
  for (const [x, z, h, r, rz, rx] of [[0, 0, 0.44, 0.055, 0.1, 0], [0.09, 0.05, 0.27, 0.042, -0.5, 0.2], [-0.1, 0.03, 0.31, 0.044, 0.5, 0.15]] as const) k.add(cut(crystal(r, h, 5, 0.45)), h < 0.3 ? gleam((_x, y) => blend(0x4fb0ff, 0xe4f8ff, y / 0.26)) : (_x, y) => blend(0x2f94ff, 0xe0f7ff, y / 0.38), { x, z, rz, rx, s: [1, 1, 0.6], facet: true, shine: 0.15, glow: h < 0.3 });
  k.add(crystal(0.022, 0.2, 4, 0.5), 0xbdf0ff, { x: 0.02, z: 0.09, rx: 0.35, glow: true });
}

function adamantium(k: Kit): void {
  bed(k, 5, 0.175, 0xb4b0a6, 0.06, 5);
  // Squat black-green columns with six sides and a green gleam between them.
  for (const [x, z, h] of [[0, -0.03, 0.25], [0.1, 0.03, 0.16], [-0.1, 0.01, 0.19], [0.02, 0.09, 0.11]] as const) k.add(lathe([[0.07, 0], [0.067, h - 0.014], [0.052, h]], 6, { ends: ["open", 0] }), (_x, y) => (y > h - 0.02 ? 0x7fb8a4 : blend(0x1f3a34, 0x3f6e60, y / h)), { x, z, ry: x * 3, facet: true, shine: 0.85 });
  for (const [x, z, y] of [[0.055, 0.05, 0.13], [-0.045, 0.055, 0.15], [-0.05, -0.02, 0.215]] as const) k.add(rock(0.022), 0x3effb0, { x, y, z, glow: true });
}

function ironOre(k: Kit): void {
  // Big angular lumps with bands of rust.
  const banded: Paint = (x, y, z, n) => { const band = Math.sin((y + x * 0.35) * 62); return blend(shade(0x7a3c2a, 0.85 + n.y * 0.3), 0xd8703e, band * 0.55 + n.y * 0.3 + z * 0.4); };
  for (const [i, [x, y, z, r, tall]] of ([[0.0, 0.05, -0.02, 0.13, 1.35], [0.12, 0.03, 0.06, 0.08, 1.05], [-0.12, 0.03, 0.045, 0.092, 1.1], [0.015, 0.01, 0.135, 0.066, 0.9]] as const).entries()) k.add(boulder(r, 60 + i, 1, { sunk: 0.6, size: [1, tall, 0.95] }), banded, { x, y, z, ry: i * 1.7, shine: 0.25 });
  // Threads of bare iron.
  for (const [x, y, z, rz] of [[0.045, 0.14, 0.085, 0.7], [-0.115, 0.075, 0.125, -0.5]] as const) k.add(shape.box(0.012, 0.07, 0.012), 0xc4ccd4, { x, y, z, rz, rx: -0.4, shine: 0.8 });
  bed(k, 4, 0.2, 0xb8a898, 0.045, 6);
}

function coal(k: Kit): void {
  // A black heap before a timbered pit mouth.
  for (const [x, y, z, r] of [[0, 0.03, 0.05, 0.1], [0.11, 0.02, 0.08, 0.07], [-0.11, 0.02, 0.09, 0.075], [0.0, 0.115, 0.04, 0.062]] as const) k.add(boulder(r, Math.round(x * 100) + 40, 1, { sunk: 0.5 }), (_x, py, _z, n) => blend(0x24252c, 0x5a5d6a, n.y * 0.6 + py / r / 3), { x, y, z, ry: z * 20, shine: 0.6 });
  bed(k, 2, 0.2, 0xc0b8aa, 0.048, 8);
  for (const s of [-1, 1]) k.add(block(0.034, 0.25, 0.034), WOOD, { x: s * 0.1, z: -0.07, rz: s * 0.1 });
  k.add(block(0.28, 0.036, 0.05), shade(WOOD, 1.2), { y: 0.235, z: -0.07 });
  k.add(block(0.31, 0.014, 0.075), shade(WOOD, 0.85), { y: 0.27, z: -0.075 });
  // The pit runs back into a bank of rock, so it is no board from behind.
  k.add(shape.box(0.18, 0.24, 0.01), 0x17151a, { y: 0.12, z: -0.082 });
  k.add(boulder(0.17, 77, 1, { sunk: 0.2, size: [1.05, 1.85, 0.62] }), stony(0x7d766c, 0xc4bcae, 0.2, 0x8a9a5c), { y: 0.02, z: -0.175 });
}

function gems(k: Kit): void {
  k.add(boulder(0.15, 31, 1, { sunk: 0.2, size: [1.15, 0.82, 1] }), stony(0x8f887e, 0xd2cbbf, 0.15), { y: 0.02 });
  bed(k, 4, 0.17, 0xb7b0a4, 0.055, 8);
  // Cut stones of three colours: the only find that is not of one colour.
  const cut = (x: number, y: number, z: number, r: number, c: number, rz: number): void => void k.add(lathe([[r * 0.2, 0], [r, r * 0.92], [r * 0.94, r * 1.08], [r * 0.58, r * 1.42]], 8, { ends: ["open", 0] }), (px, py, pz) => (py > r * 1.38 ? blend(c, 0xffffff, 0.55) : py > r * 1.1 ? blend(c, 0xffffff, 0.12 + (Math.sin(Math.atan2(pz, px) * 4) > 0 ? 0.2 : 0)) : shade(c, 0.72 + (Math.sin(Math.atan2(pz, px) * 4 + 1) > 0 ? 0.24 : 0))), { x, y, z, rz, rx: 0.35, facet: true, crisp: true, shine: 0.3 });
  cut(0, 0.1, 0.02, 0.075, 0xff2f55, 0.1);
  cut(0.13, 0.03, 0.08, 0.06, 0x2f86ff, -0.5);
  cut(-0.13, 0.03, 0.07, 0.062, 0x28d264, 0.5);
  cut(0.02, 0.01, 0.17, 0.046, 0xffb428, 0);
}

function moonstone(k: Kit): void {
  bed(k, 5, 0.13, 0x9d94a6, 0.07, 9);
  // A bundle of tall violet needles leaning apart.
  for (const [i, [x, z, h, rz, rx]] of ([[0, 0, 0.4, 0.05, 0], [0.06, 0.02, 0.34, -0.3, 0.1], [-0.07, 0.01, 0.33, 0.35, 0], [0.02, 0.07, 0.26, -0.08, 0.45], [0, -0.05, 0.3, 0.1, -0.35], [0.11, 0.05, 0.2, -0.65, 0.3]] as const).entries()) k.add(cut(crystal(0.034, h, 6, 0.25)), i % 2 ? gleam((_x, y) => blend(0x9a4fe8, 0xf0ccff, y / h), 0.36) : (_x, y) => blend(0x8a3fd8, 0xe6b8ff, y / h), { x, z, rz, rx, facet: true, glow: i % 2 === 1, shine: 0.5 });
}

function starquartz(k: Kit): void {
  bed(k, 5, 0.15, 0x93a5a2, 0.07, 10);
  // Wide double pyramids, one balanced on the others.
  const double = (x: number, y: number, z: number, r: number, glow: boolean, rz: number): void => {
    const rim: V3[] = [[r, 0, 0], [0, 0, -r], [-r, 0, 0], [0, 0, r]];
    const all = rim.flatMap((a, i): V3[][] => { const b = rim[(i + 1) % 4]!; return [[a, b, [0, r * 1.15, 0]], [b, a, [0, -r * 1.05, 0]]]; });
    const paint: Paint = (_x, py) => (py > 0.001 ? 0xc8fff4 : py < -0.001 ? 0x159a88 : 0x4fd8c4);
    k.add(faces(all), glow ? gleam(paint, 0.42) : paint, { x, y, z, rz, ry: x * 9, facet: true, glow, shine: 0.6 });
  };
  double(0, 0.25, 0, 0.115, true, 0.12);
  double(0.11, 0.08, 0.05, 0.09, false, -0.3);
  double(-0.1, 0.08, 0.04, 0.095, false, 0.3);
  double(0.01, 0.06, 0.14, 0.066, true, 0);
}

function nightshade(k: Kit): void {
  // A rosette of broad leaves, violet bells on bent stems, black berries.
  around(7, 0.02, (x, z, a, i) => {
    const row = (t: number, w: number, y: number): V3[] => [[w, y + w * 0.35, t], [0, y, t], [-w, y + w * 0.35, t]];
    k.add(sheet([row(0.01, 0.01, 0.02), row(0.09, 0.052, 0.085 + (i % 2) * 0.03), row(0.19, 0.012, 0.03 + (i % 2) * 0.02)], 0), i % 2 ? 0x5a9a4c : 0x468540, { x, z, ry: outward(a) });
  });
  around(4, 0.06, (x, z, a, i) => {
    const h = 0.24 + (i % 2) * 0.08;
    const [ex, ez] = [Math.cos(a) * 0.12, Math.sin(a) * 0.12];
    k.add(sweep(smooth([{ at: [x * 0.3, 0, z * 0.3], w: 0.012 }, { at: [x * 0.8, h * 0.7, z * 0.8], w: 0.009 }, { at: [x * 1.45, h + 0.012, z * 1.45], w: 0.007 }, { at: [ex, h - 0.012, ez], w: 0.006 }], 6), { sides: 3, ends: ["open", "open"] }), 0x5a9a4c);
    k.add(lathe([[0.058, 0], [0.041, 0.018], [0.036, 0.05], [0.022, 0.078]], 8, { ends: ["open", 0.01] }), (_x, y) => (y < 0.01 ? 0xd8a4ff : y < 0.03 ? 0x9a4fe0 : 0x6f2cb4), { x: ex, y: h - 0.085, z: ez });
    k.add(rock(0.014), 0xffe060, { x: ex, y: h - 0.085, z: ez, glow: true });
  }, 0.6);
  for (const [x, z] of [[0.05, 0.12], [-0.08, 0.1], [0.12, 0.03], [-0.02, 0.15]] as const) k.add(rock(0.024), 0x4a3570, { x, y: 0.014, z, shine: 0.7 });
}

/** A deer standing; a stag has antlers and holds its head high. */
function deer(k: Kit, stag: boolean): void {
  const coat: Paint = (_x, y) => (y < 0.2 ? 0xe8cfa4 : 0xc07f42);
  k.add(sweep([{ at: [0, 0.255, -0.15], w: 0.026, h: 0.032 }, { at: [0, 0.252, -0.105], w: 0.054, h: 0.062 }, { at: [0, 0.243, -0.03], w: 0.052, h: 0.054 }, { at: [0, 0.243, 0.05], w: 0.054, h: 0.062 }, { at: [0, 0.262, 0.11], w: 0.042, h: 0.06 }], { sides: 7, ends: [0.02, 0.02] }), coat);
  // Thigh, hock and hoof: a hind leg bends back at the hock, a fore leg is straight under a strong shoulder.
  for (const s of [-1, 1]) for (const hind of [true, false]) {
    const z = hind ? -0.105 : 0.08;
    k.add(sweep([{ at: [s * 0.032, 0.25, z], w: hind ? 0.026 : 0.024, h: hind ? 0.044 : 0.034 }, { at: [s * 0.038, 0.165, z + (hind ? 0.012 : 0.004)], w: 0.018, h: hind ? 0.024 : 0.018 }, { at: [s * 0.037, 0.1, z - (hind ? 0.024 : -0.002)], w: 0.0105, h: 0.0125 }, { at: [s * 0.037, -0.015, z + 0.002], w: 0.0095, h: 0.012 }], { sides: 4, ends: ["open", "open"] }), (_x, y) => (y < 0.02 ? 0x5a3f28 : y < 0.12 ? 0xb98050 : 0xc07f42));
  }
  const head: V3 = stag ? [0, 0.44, 0.17] : [0, 0.09, 0.26];
  k.add(sweep([{ at: [0, 0.27, 0.09], w: 0.036, h: 0.05 }, { at: [0, (head[1] + 0.29) / 2, stag ? 0.135 : 0.2], w: 0.026, h: 0.034 }, { at: [head[0], head[1], head[2] - 0.01], w: 0.024, h: 0.028 }], { sides: 5, ends: ["open", 0] }), 0xc07f42);
  k.group({ x: head[0], y: head[1], z: head[2], rx: stag ? 0 : 0.7 }, () => {
    k.add(sweep([{ at: [0, 0.006, -0.03], w: 0.028 }, { at: [0, 0, 0.03], w: 0.027 }, { at: [0, -0.014, 0.085], w: 0.014 }], { sides: 5, ends: [0.01, 0.006] }), (_x, _y, z) => (z > 0.07 ? 0x4a3020 : 0xc98a4c));
    for (const s of [-1, 1]) {
      k.add(crystal(0.014, 0.06, 3, 0.6), 0xc98a4c, { x: s * 0.022, y: 0.015, z: -0.02, rz: -s * 1.15 });
      if (!stag) continue;
      k.add(sweep([{ at: [s * 0.014, 0.02, -0.01], w: 0.01 }, { at: [s * 0.075, 0.1, -0.045], w: 0.009 }, { at: [s * 0.085, 0.2, -0.01], w: 0.005 }], { sides: 3, ends: ["open", 0.01] }), 0xf4e6c4);
      k.add(crystal(0.008, 0.09, 3, 0.7), 0xf4e6c4, { x: s * 0.05, y: 0.065, z: -0.03, rx: 0.8 });
      k.add(crystal(0.008, 0.085, 3, 0.7), 0xf4e6c4, { x: s * 0.078, y: 0.115, z: -0.042, rz: -s * 0.75 });
    }
  });
  k.add(crystal(0.018, 0.055, 4, 0.5), 0xfff4e0, { y: 0.265, z: -0.15, rx: -0.9 });
}

function wildGame(k: Kit): void {
  k.group({ x: -0.03, z: 0.02, ry: 0.75 }, () => deer(k, true));
  k.group({ x: 0.08, z: -0.13, ry: 1.9, s: 0.78 }, () => deer(k, false));
}

/** Ore nobody has named: what a skin shows for an unknown mineral. */
function mineral(k: Kit): void {
  bed(k, 5, 0.13, 0xa9a49b, 0.08, 11);
  k.add(boulder(0.11, 12, 1), (_x, y, _z, n) => blend(0x8f9cb0, 0xe8eef6, 0.4 + n.y * 0.4 + y), { y: 0.08, shine: 0.5 });
}

export const LODES = { gold, silver, mithril, adamantium, "iron-ore": ironOre, coal, gems, moonstone, starquartz, nightshade, "wild-game": wildGame, mineral } satisfies Record<string, (k: Kit) => void>;

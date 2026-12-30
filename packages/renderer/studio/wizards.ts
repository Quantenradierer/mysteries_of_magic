// The wizards' portraits: the 14 of the game, and 14 strangers for wizards somebody made up. All are our own designs.
import { AdditiveBlending, BufferAttribute, Color, ConeGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, OctahedronGeometry, SphereGeometry, SplineCurve, TorusGeometry, Vector2 } from "three";
import type { V3 } from "../src/map3d/shapes";
import { beard, cloth, cord, type Face, face, GOLD, horn, jewel, joined, locks, MATERIAL, metal, pendant, robe, SILVER, skullOf, tinted } from "./bust";
import { ball, blend, both, carve, cut, egg, type Field, limb, melt, relief, step } from "./sculpt";
import { css, dice, glowAt, put, type Shot, solid } from "./stage";

const SIZE = 320;
const LOOP_SIZE = 256;

export interface Wizard {
  build(): Group;
  /** The light behind: middle and edge, and the two rims. */
  sky: readonly [number, number];
  rims: readonly [number, number];
  /** Motes in the air. */
  motes: number;
  shape?: "spark" | "leaf" | "ember" | "bubble" | "rune";
  theme?: "death" | "sun" | "arcane" | "nature" | "fire" | "water";
  /** Room for a tall hat. */
  far?: number;
  up?: number;
  turn?: number;
}

const group = (...g: Group["children"]): Group => new Group().add(...g);
const lathe = (profile: readonly (readonly [number, number])[], sides = 360): LatheGeometry => new LatheGeometry(new SplineCurve(profile.map(([r, y]) => new Vector2(r, y))).getPoints(60).map((p) => p.set(Math.max(0, p.x), p.y)), sides);
const ring = (r: number, tube: number, at: V3, turn: V3, colour: number, size: V3 = [1, 1, 1]) => put(metal(tinted(new TorusGeometry(r, tube, 14, 90), colour, 0.8)), { at, turn, size });
/** A band round the forehead. */
const circlet = (colour: number, y = 0.5, tube = 0.045, tip = 0.14) => ring(0.86, tube, [0, y, -0.14], [Math.PI / 2 + tip, 0, 0], colour, [0.93, 1.02, 1.5]);

/** A hood round the face, with a dark lining. */
function hood(colour: number, trim: number, { r = 1, peak = 0.2, deep = 0.34 } = {}): Group {
  const outer = melt(0.3, egg([0, 0.3, -0.22], [1.0 * r, 1.05 * r, 1.12]), limb([0, 0.95 * r, -0.4], [0, 1.15 * r + peak, -0.75], 0.36, 0.1), egg([0, -1.05, -0.3], [0.98, 0.75, 0.8]));
  const inner = melt(0.25, egg([0, 0.24, -0.16], [0.88 * r, 0.93 * r, 1.0]), limb([0, 0, 0], [0, -1.5, 0.1], 0.72, 0.62));
  const front: Field = (x, y, z) => deep + 0.16 * step(0, 1, y) - z - 0.12 * Math.abs(x);
  const fold: Field = (x, y, z) => 0.014 * Math.sin(Math.atan2(y - 0.2, z + 0.3) * 13 + x * 4);
  const f = cut(0.04, cut(0.05, relief(outer, fold), inner), front);
  const g = group(cloth(carve({ field: f, min: [-1.3, -1.9, -1.6], max: [1.3, 1.7, 0.9], cell: 0.02, paint: (x, y, z) => (front(x, y, z) < 0.075 ? trim : inner(x, y, z) < 0.06 ? blend(colour, 0x000000, 0.6) : colour), gloss: 0.25, shade: 0.6 })));
  g.name = "hood";
  return g;
}

/** A pointed hat with a wide brim; the point bends. */
function hat(colour: number, band: number, { tall = 1.5, wide = 1.55, bend = 0.5, back = -0.35 } = {}): Group {
  const g = new Group();
  g.name = "hat";
  const cone: Field = (x, y, z) => {
    const t = Math.min(1, Math.max(0, (y - 0.62) / tall));
    const [cx, cz] = [bend * t * t * t, -0.14 + back * t * t];
    const r = 0.84 * (1 - t) ** 0.85 + 0.03;
    const crease = 0.03 * Math.sin(y * 13 + Math.atan2(x - cx, z - cz) * 1.5) * t * (1 - t) * 4;
    return Math.max((Math.hypot((x - cx) / 0.98, (z - cz) / 1.06) - r + crease) * 0.7, 0.56 - y, y - 0.64 - tall);
  };
  const brim: Field = (x, y, z) => { const r = Math.hypot(x, (z + 0.12) * 0.95); const a = Math.atan2(x, z); const h = 0.58 + 0.1 * Math.sin(a * 2 + 0.7) * r + 0.045 * Math.sin(a * 5) * r - 0.09 * r * r + (z > 0 ? 0.1 : 0); return Math.max(Math.abs(y - h) - 0.032, r - wide) * 0.72; };
  const f = melt(0.09, cone, brim);
  g.add(cloth(carve({ field: f, min: [-1.8, 0.1, -1.95], max: [1.8, 2.4, 1.7], cell: 0.0235, paint: (x, y, z) => { const r = Math.hypot(x, (z + 0.12) * 0.95); return r > wide - 0.07 ? band : y < 0.62 + 0.02 && r < wide - 0.1 && y < 0.6 - 0.09 * r * r ? blend(colour, 0x000000, 0.35) : colour; }, gloss: 0.25, shade: 0.6 })));
  return g;
}

const stars = (colour: number, at: readonly (readonly [V3, number])[]): Group => group(...at.map(([p, r]) => put(metal(tinted(joined(Array.from({ length: 5 }, (_, i) => new ConeGeometry(r * 0.34, r, 4).translate(0, r * 0.62, 0).rotateZ((i / 5) * Math.PI * 2))), colour, 0.7)), { at: p, size: [1, 1, 0.5] })));

const FEATHER = (colour: number, tip: number, length: number, wide = 0.12, spine = 0xf6ead0) => {
  const f: Field = (x, y, z) => { const t = Math.min(1, Math.max(0, y / length)); const w = wide * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) ** 0.6; return Math.max(Math.abs(x) - w - 0.008 * Math.sin((y - Math.abs(x) * 0.8) * 70), Math.abs(z + 0.25 * t * t) - 0.022 + Math.abs(x) * 0.08, -y, y - length) * 0.75; };
  const mesh = cloth(carve({ field: f, min: [-0.22, -0.05, -0.4], max: [0.22, length + 0.05, 0.1], cell: 0.013, paint: (x, y) => (Math.abs(x) < 0.013 ? spine : blend(colour, tip, step(length * 0.6, length * 0.72, y))), gloss: 0.45 }));
  mesh.name = "feather";
  return mesh;
};

export const WIZARDS: Record<string, Wizard> = {
  lumina: {
    sky: [0xffefc0, 0xb0761c], rims: [0xfff0b8, 0xffd884], motes: 0xfff6cc, theme: "sun", turn: 0.22,
    build: () => {
      const halo = put(group(
        ring(0.98, 0.03, [0, 0, 0], [0, 0, 0], 0xffe9a0),
        ...Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return metal(cord([[Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0], [Math.cos(a) * (i % 2 ? 1.2 : 1.36), Math.sin(a) * (i % 2 ? 1.2 : 1.36), 0]], (t) => 0.04 * (1 - t * 0.95), 0xffe9a0, { gloss: 0.8, rings: 4 })); }),
      ), { at: [0, 0.75, -1.0] });
      halo.name = "halo";
      return group(
        face({ skin: 0xf6cfae, heavy: 0.05, iris: 0x3f86d8, brows: 0xb07a30, thick: 0.62, stern: 0.05, open: 0.95, nose: 0.6, full: 0.8, lips: 0xd8655e, smile: 0.7, blush: 0.5, lid: 0xe8b890 }),
        locks({ colour: 0xd89a2c, light: 0xffe08a, long: -2.1, wave: 0.07, front: 0.75, seed: 4 }),
        robe({ colour: 0xf4ead6, trim: GOLD, under: 0xd9c49a, collar: 0.95, inside: 0xfff6e0, open: 0.5 }),
        circlet(GOLD, 0.52), jewel([0, 0.61, 0.86], 0.1, 0x4aa8ff, [0.8, 1.15, 0.6]),
        halo,
        pendant(0xfff0b0, "sun"));
    },
  },
  brynhild: {
    sky: [0xc8f09a, 0x1f5a2a], rims: [0xe8ffb0, 0x9adf6a], motes: 0xb8f060, shape: "leaf", turn: -0.24,
    build: () => {
      const d = dice(5);
      const leaves = Array.from({ length: 34 }, (_, i) => {
        const a = -1.75 + (i / 33) * 3.5;
        const f: Field = (x, y, z) => Math.max(Math.hypot(Math.abs(x) + 0.12, y) - 0.2, Math.abs(z - x * x * 2.5) - 0.012) * 0.8;
        const c = [0x4fa03a, 0x7cc04a, 0x2f7a34, 0x9ad05a][i % 4]!;
        return put(cloth(carve({ field: f, min: [-0.12, -0.2, -0.05], max: [0.12, 0.2, 0.08], cell: 0.011, paint: (x) => (Math.abs(x) < 0.012 ? 0xd8f0a0 : c), gloss: 0.5 })), { at: [Math.sin(a) * 0.86, 0.6 + Math.cos(a) * 0.09 + (i % 2) * 0.08, Math.cos(a) * 0.98 - 0.12], turn: [-0.35 + d() * 0.5, a, (i % 2 ? 1 : -1) * (0.7 + d() * 0.5)], size: 1.15 });
      });
      return group(
        face({ skin: 0xf2c49e, heavy: 0.05, iris: 0x3f9a4a, brows: 0x8a3a1c, thick: 0.7, stern: 0.12, open: 0.9, nose: 0.6, full: 0.75, lips: 0xc8574e, smile: 0.5, blush: 0.6, ears: "pointed" }),
        locks({ colour: 0x9a3414, light: 0xf08038, long: -2.2, wave: 0.12, front: 0.8, seed: 9, volume: 1.03 }),
        robe({ colour: 0x2f7a3c, trim: 0xc8d870, under: 0x1c4a28, open: 0.55 }), ...leaves,
        ...[-0.5, 0, 0.5].map((a, i) => jewel([Math.sin(a) * 0.86, 0.72, Math.cos(a) * 0.98 - 0.08], 0.055, [0xe04848, 0xf0b0d0, 0xe04848][i]!, [1, 1, 1])),
        pendant(0x6ad04a, "leaf"));
    },
  },
  "ra-khen": {
    sky: [0xffe6a8, 0x2a5a9a], rims: [0xffe2a0, 0x8ac8ff], motes: 0xffe8a0, turn: 0.18,
    build: () => {
      // A striped head cloth that falls to the shoulders.
      const outer = melt(0.18, egg([0, 0.32, -0.18], [0.9, 0.9, 1.0]), both(limb([0.92, 0.1, -0.2], [0.86, -1.35, 0.12], 0.24, 0.3)), egg([0, -0.4, -0.55], [0.95, 0.95, 0.5]));
      const bare: Field = (x, y, z) => Math.max(y - 0.58 - 0.02 * Math.cos(x * 3), Math.abs(x) - 0.71, -0.1 - z);
      const veil = cut(0.03, cut(0.02, outer, bare), (_x, y) => y + 1.42);
      const stripe = (x: number, y: number, z: number): number => { const v = y > 0.45 ? Math.atan2(x, z + 0.1) * 5.6 + y * 1.4 : y * 6.5 + Math.abs(x) * 1.2; return Math.sin(v * 2.3) > 0 ? 0xf0b838 : 0x1d4a9c; };
      return group(
        face({ skin: 0xc07f4c, heavy: 0.55, iris: 0x6a3a14, brows: 0x1a1210, thick: 0.9, stern: 0.5, open: 0.6, nose: 1.1, hook: 0.35, full: 0.65, smile: 0.1, marks: (c, x, y, z) => (z > 0.2 && Math.abs(x) > 0.42 && Math.abs(x) < 0.68 && Math.abs(y - 0.04 - (Math.abs(x) - 0.42) * 0.25) < 0.022 ? 0x14100e : c), lid: 0x2a6a9a }),
        cloth(carve({ field: veil, min: [-1.3, -1.5, -1.3], max: [1.3, 1.35, 0.95], cell: 0.019, paint: stripe, gloss: 0.5, shade: 0.55 })),
        metal(cord([[-0.72, 0.42, 0.42], [-0.45, 0.62, 0.72], [0, 0.66, 0.84], [0.45, 0.62, 0.72], [0.72, 0.42, 0.42]], 0.065, GOLD, { gloss: 0.8, flat: 0.6 })),
        // The cobra at the brow.
        metal(cord([[0, 0.66, 0.86], [0, 0.82, 0.98], [0, 1.0, 0.92], [0, 1.12, 1.0], [0, 1.1, 1.12]], (t) => 0.06 + 0.075 * Math.sin(Math.min(1, t * 1.25) * Math.PI) - t * 0.02, GOLD, { gloss: 0.85, flat: 0.55 })), jewel([0, 0.98, 1.02], 0.045, 0xe03a3a),
        beard({ colour: 0x1a1210, light: 0x3a2a22, tip: -1.25, cheeks: false, wide: 0.12, moustache: 0 }),
        robe({ colour: 0xeae6da, trim: GOLD, under: 0xb07844, open: 0.45, pattern: (x, y, z) => { const r = Math.hypot(x, (y + 1.2) * 1.15, z * 0.5); return r < 1.24 ? [0x1d4a9c, 0xf0b838, 0x2a9a8a, 0xf0b838, 0xb83a2a, 0xf0b838][Math.floor(r * 13) % 6] : undefined; } }),
        pendant(0x3a8ae8, "eye", { size: 1.1 }));
    },
  },
  qasim: {
    sky: [0x9a8af0, 0x1a1a5a], rims: [0xc8a8ff, 0x7ab8ff], motes: 0xc8b8ff, far: 1.08, up: 0.12, turn: -0.2,
    build: () => {
      const wrap = (y: number, r: number, tilt: number, colour: number) => cloth(cord(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [Math.sin(a) * r * 0.95, y + Math.cos(a) * tilt, Math.cos(a) * r * 1.02 - 0.16] as V3; }), 0.15, (x: number, yy: number, z: number) => blend(colour, blend(colour, 0xffffff, 0.35), 0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 3 + yy * 40)), { rings: 80, sides: 16, gloss: 0.4 }));
      return group(
        face({ skin: 0xc4884e, heavy: 0.4, age: 0.35, iris: 0x4a2a10, brows: 0x14100e, thick: 1.05, stern: 0.95, open: 0.5, nose: 1.2, hook: 0.6, full: 0.4, smile: 0.6 }),
        beard({ colour: 0x14100e, light: 0x443a34, tip: -1.42, cheeks: true, wide: 0.2, moustache: 0.85, droop: 0.05, curl: 0.01 }),
        wrap(0.6, 0.88, 0.06, 0x6a2a9a), wrap(0.8, 0.88, -0.05, 0x7a34ac), wrap(0.98, 0.78, 0.05, 0x6a2a9a), wrap(1.14, 0.6, -0.04, 0x7a34ac), wrap(1.27, 0.38, 0.02, 0x6a2a9a),
        put(cloth(tinted(new SphereGeometry(0.34, 32, 20), 0x5a2288, 0.4)), { at: [0, 1.32, -0.16], size: [1, 0.8, 1] }),
        put(metal(tinted(new TorusGeometry(0.15, 0.035, 12, 40), GOLD, 0.85)), { at: [0, 0.8, 0.88] }), jewel([0, 0.8, 0.88], 0.13, 0xe02a3a),
        put(FEATHER(0x2a6ad8, 0x3ad0c0, 1.0, 0.17), { at: [0, 0.92, 0.84], turn: [-0.12, 0, 0.08] }),
        robe({ colour: 0x24368a, trim: GOLD, under: 0x7a2a48, collar: 1.05, inside: 0x7a2a9a, open: 0.4 }),
        pendant(0x3aa8f8, "eye"));
    },
  },
  shakti: {
    sky: [0xb878e8, 0x240f48], rims: [0xe0a8ff, 0xff6aa8], motes: 0xe0b0ff, shape: "rune", turn: 0.24,
    build: () => group(
      face({ skin: 0x8f9cc8, heavy: 0.05, iris: 0xd04aff, brows: 0x1a1230, thick: 0.6, stern: 0.8, open: 0.75, nose: 0.65, full: 0.75, lips: 0x5a1a58, smile: 0.35, lid: 0x4a2080, blush: 0.12, marks: (c, x, y, z) => (z > 0.3 && Math.hypot(x * 1.5, y - 0.44) < 0.05 ? 0xe02a5a : c) }),
      locks({ colour: 0x120c22, light: 0x4a3a80, long: -2.3, wave: 0.04, front: 0.6, seed: 12 }),
      robe({ colour: 0x4a1f78, trim: SILVER, under: 0x1a0c30, collar: 1.35, inside: 0x7a1f5a, open: 0.62 }),
      circlet(SILVER, 0.55, 0.05),
      ...[-0.62, -0.32, 0, 0.32, 0.62].map((a, i) => metal(cord([[Math.sin(a) * 0.84, 0.66, Math.cos(a) * 0.94 - 0.1], [Math.sin(a) * 0.93, 0.95, Math.cos(a) * 0.98 - 0.12], [Math.sin(a) * 1.0, [1.1, 1.3, 1.62, 1.3, 1.1][i]!, Math.cos(a) * 0.9 - 0.18]], (t) => 0.075 * (1 - t * 0.96), (_x, _y, _z, t) => blend(0xe0e0f4, 0x8a5ad0, t), { gloss: 0.8, flat: 0.5 }))),
      jewel([0, 0.68, 0.9], 0.1, 0xe02a5a, [0.8, 1.25, 0.6]),
      pendant(0xe8e0d0, "skull", { chain: SILVER })),
  },
  "shen-wei": {
    sky: [0xffb870, 0x7a1c14], rims: [0xffd890, 0xff8a5a], motes: 0xffb050, shape: "ember", turn: -0.18, up: 0.05,
    build: () => group(
      face({ skin: 0xe6b27a, heavy: 0.3, age: 1, iris: 0x3a2010, brows: 0xf4f0e8, thick: 1.25, stern: 0.6, open: 0.3, nose: 0.8, full: 0.3, smile: 0.35 }),
      beard({ colour: 0xa8a094, light: 0xf6f2ea, tip: -2.5, cheeks: false, wide: 0.22, moustache: 0.9, droop: 1, curl: 0.02 }),
      locks({ colour: 0xa09888, light: 0xf0ece4, long: 0, line: 0.55, back: true }),
      // The round cap of a scholar, with a coral button.
      put(cloth(tinted(lathe([[0.93, 0], [0.96, 0.16], [0.9, 0.36], [0.7, 0.56], [0.38, 0.68], [0, 0.72]]), (x, y, z) => (y < 0.17 ? (Math.sin(Math.atan2(x, z) * 12) > 0.2 ? GOLD : 0x8a1c18) : 0x201618), 0.55)), { at: [0, 0.62, -0.16], turn: [-0.08, 0, 0], size: [0.9, 1, 1.02] }),
      jewel([0, 1.42, -0.22], 0.14, 0xf0543a, [1, 1, 1]), put(metal(tinted(new TorusGeometry(0.13, 0.03, 10, 30), GOLD, 0.8)), { at: [0, 1.33, -0.22], turn: [Math.PI / 2, 0, 0] }),
      robe({ colour: 0xb02418, trim: GOLD, under: 0xe8d8b0, collar: 0.62, inside: 0xd88a28, open: 0.35, pattern: (x, y, z) => { if (z < 0) return undefined; const [u, v] = [Math.abs(x) - 0.85, y + 2.05]; const r = Math.hypot(u, v); return r < 0.33 && Math.sin(Math.atan2(v, u) * 2 + r * 34) > 0.25 ? GOLD : undefined; } })),
  },
  aldric: {
    sky: [0xa8e0f0, 0x1c4a6a], rims: [0xd8f8ff, 0x8affc8], motes: 0xfff2a8, far: 1.2, up: 0.3, turn: 0.2,
    build: () => group(
      face({ skin: 0xf0c39c, heavy: 0.4, age: 0.9, iris: 0x4a9ad8, brows: 0xf2efe8, thick: 1.5, stern: -0.1, open: 0.62, nose: 1.15, full: 0.4, smile: 0.7, blush: 0.65 }),
      locks({ colour: 0x9aa0a8, light: 0xf0f0f0, long: -1.9, wave: 0.1, front: 0.5, seed: 3, under: true }),
      beard({ colour: 0x9aa0a8, light: 0xf4f4f2, tip: -2.6, wide: 0.52, moustache: 1.35, curl: 0.12 }),
      hat(0x2a5a9a, 0xe8b04a, { bend: 0.55 }),
      ring(0.83, 0.06, [0.0, 0.79, -0.15], [Math.PI / 2 - 0.03, 0, 0], GOLD, [0.98, 1.05, 1.6]),
      stars(0xffdf80, [[[-0.32, 1.12, 0.52], 0.13], [[0.28, 1.36, 0.36], 0.1], [[0.02, 1.6, 0.17], 0.08], [[0.5, 0.98, 0.5], 0.08]]),
      robe({ colour: 0x2a5a9a, trim: GOLD, under: 0x18365e, open: 0.3, pattern: (x, y, z) => (Math.sin(x * 9 + 1) * Math.sin(y * 9) * (z > 0 ? 1 : 0) > 0.93 ? 0xffe08a : undefined) })),
  },
  thornwall: {
    sky: [0xd8e08a, 0x3a4a18], rims: [0xf0ffb0, 0xb8e070], motes: 0xc8e060, shape: "leaf", far: 1.13, up: 0.22, turn: -0.22,
    build: () => {
      const antler = (s: number): Group => group(
        horn([[s * 0.42, 0.95, 0.05], [s * 0.72, 1.28, -0.05], [s * 1.02, 1.6, -0.02], [s * 1.02, 2.06, 0.05]], 0.095, 0xb89868, 0xf4e6c8),
        horn([[s * 0.66, 1.2, -0.03], [s * 0.62, 1.5, 0.16], [s * 0.7, 1.72, 0.22]], 0.065, 0xc0a070, 0xf4e6c8),
        horn([[s * 0.92, 1.48, -0.03], [s * 1.2, 1.62, 0.1], [s * 1.36, 1.86, 0.12]], 0.065, 0xc0a070, 0xf4e6c8));
      return group(
        face({ skin: 0xdca06c, heavy: 0.95, age: 0.35, iris: 0x5a8a2a, brows: 0x8a3014, thick: 1.4, stern: 0.55, open: 0.5, nose: 1.1, full: 0.5, smile: 0.3, blush: 0.55 }),
        locks({ colour: 0x7a2a10, light: 0xe07030, long: -1.7, wave: 0.12, front: 0.35, seed: 6, volume: 1.04 }),
        beard({ colour: 0x8a3010, light: 0xf08a40, tip: -2.15, wide: 0.58, moustache: 1.4, curl: 0.14 }),
        antler(1), antler(-1), circlet(0x8a6a38, 0.56, 0.055), jewel([0, 0.68, 0.92], 0.085, 0x7ad04a),
        robe({ colour: 0x5a5228, trim: 0xb8c860, open: 0.4, fur: 0x8a6440 }));
    },
  },
  corvus: {
    sky: [0x8ae8dc, 0x0f4048], rims: [0xc0fff0, 0x6ac8ff], motes: 0xb0fff0, turn: 0.22,
    build: () => {
      const d = dice(8);
      return group(
        face({ skin: 0xf0c6a8, heavy: 0.1, iris: 0x2ac8b8, brows: 0x14121c, thick: 0.7, stern: 0.55, open: 0.75, nose: 0.75, full: 0.6, lips: 0xb04a58, smile: 0.25, lid: 0x1a6a70 }),
        locks({ colour: 0x0e0e18, light: 0x3a4a70, long: -1.9, wave: 0.03, front: 0.75, seed: 2 }),
        // A mantle of corvus feathers, and three in the hair.
        ...Array.from({ length: 46 }, (_, i) => { const a = -2.3 + ((i % 23) / 22) * 4.6; const o = i >= 23 ? 1 : 0; const m = put(FEATHER(0x161a2a, 0x2a5a78, 0.95 + d() * 0.2, 0.15, 0x3a5a78), { at: [Math.sin(a) * (0.72 + o * 0.1), -1.2 - o * 0.12, Math.cos(a) * 0.72 - 0.18], turn: [Math.PI - 0.75 - o * 0.2, a, (d() - 0.5) * 0.2] }); m.name = "mantle-feather"; return m; }).map((m) => { m.rotation.order = "YXZ"; return m; }),
        ...[0, 1, 2].map((i) => put(FEATHER(0x161a2a, 0x2ac8b8, 0.95 - i * 0.12, 0.12), { at: [0.72, 0.62 - i * 0.1, 0.05 - i * 0.12], turn: [-0.5, 0, -0.55 - i * 0.28] })),
        circlet(SILVER, 0.54, 0.032), jewel([0, 0.63, 0.88], 0.075, 0x3ae0d0, [0.8, 1.3, 0.6]),
        robe({ colour: 0x1a6a72, trim: SILVER, under: 0x0c3a42, open: 0.55 }),
        pendant(0x3ae0d0, "gem", { chain: SILVER, y: -1.86, z: 0.76 }));
    },
  },
  kaelen: {
    sky: [0x8a62c8, 0x120a20], rims: [0xb088ff, 0x5affa0], motes: 0x9affb0, shape: "rune", theme: "death", turn: -0.22,
    build: () => group(skullOf(0xe4dcc6, 0x62ff8a), hood(0x241a34, 0x7a48b8, { peak: 0.1, deep: 0.36 }),
      robe({ colour: 0x241a34, trim: 0x8a5ac8, under: 0x0c0814, open: 0.4 }), pendant(0x62ff8a, "gem", { chain: SILVER }),
      ...[-1, 1].map((s) => { const sk = put(skullOf(0xcfc6ae), { at: [s * 1.2, -1.62, 0.25], size: 0.26, turn: [0, s * 0.4, 0] }); sk.name = "shoulder-skull"; return sk; })),
  },
  zahara: {
    sky: [0xff8a5a, 0x4a0c1c], rims: [0xffb060, 0xff5a4a], motes: 0xffa040, shape: "ember", up: 0.1, far: 1.05, turn: 0.22,
    build: () => group(
      face({ skin: 0x7a4a30, heavy: 0.12, iris: 0xff9a2a, brows: 0x120c10, thick: 0.7, stern: 0.7, open: 0.75, nose: 0.75, full: 1, lips: 0x9a2430, smile: 0.4, lid: 0xb84a20, blush: 0.3, marks: (c, x, y, z) => (z > 0.3 && Math.abs(Math.abs(x) - 0.42) < 0.016 && y < -0.12 && y > -0.34 ? 0xf0b050 : z > 0.3 && Math.hypot(x, y - 0.42) < 0.03 ? 0xf0b050 : c) }),
      locks({ colour: 0x100a10, light: 0x5a2020, long: -2.1, wave: 0.14, front: 0.6, seed: 14, volume: 1.05 }),
      ...[-1, 1].map((s) => horn([[s * 0.42, 0.98, 0.16], [s * 0.68, 1.3, 0.12], [s * 0.72, 1.62, -0.06], [s * 0.5, 1.86, -0.14]], 0.12, 0x3a2428, 0xf0a050)),
      circlet(GOLD, 0.54, 0.045), jewel([0, 0.64, 0.9], 0.095, 0xff5a1a, [0.8, 1.2, 0.6]),
      ...[-1, 1].map((s) => { const er = put(metal(tinted(new TorusGeometry(0.13, 0.024, 10, 40), GOLD, 0.85)), { at: [s * 0.84, -0.36, 0.04], turn: [0, 0.7 * s, 0] }); er.name = "earring"; return er; }),
      robe({ colour: 0x8a1a20, trim: GOLD, under: 0x3a0c14, collar: 1.2, inside: 0xd8541c, open: 0.62 }), pendant(0xff4a1a, "flame", { size: 1.15 })),
  },
  xaliss: {
    sky: [0xe8f08a, 0x2a4a1a], rims: [0xf8ffb0, 0xb0a0ff], motes: 0xf0f080, turn: -0.3, up: 0.02,
    build: () => {
      // A lizard: a broad snout, a crest of spines, scales.
      const scale = (x: number, y: number, z: number): number => { const [u, v] = [Math.atan2(x, z + 0.4) * 13, (y + z * 0.35) * 13]; const o = Math.floor(v) % 2 ? 0.5 : 0; const [p, q] = [u + o - Math.round(u + o), v - Math.floor(v) - 0.5]; return Math.hypot(p, q); };
      let f = melt(0.26, egg([0, 0.24, -0.2], [0.72, 0.66, 0.82]), egg([0, -0.2, 0.46], [0.46, 0.34, 0.66]), egg([0, -0.52, 0.34], [0.38, 0.22, 0.62]), limb([0, -0.4, -0.3], [0, -1.7, -0.3], 0.44, 0.52));
      f = melt(0.12, f, both(limb([0.2, 0.3, 0.62], [0.56, 0.4, 0.1], 0.1, 0.13)), both(egg([0.17, -0.02, 1.0], [0.09, 0.07, 0.1])));
      f = cut(0.05, f, both(egg([0.4, 0.17, 0.52], [0.19, 0.15, 0.19])));
      f = melt(0.05, f, both(ball([0.38, 0.16, 0.42], 0.195)));
      f = cut(0.012, f, both((x, y, z) => Math.max((Math.hypot((x - 0.44) / 0.17, (y - 0.17 - (x - 0.44) * 0.1) / 0.1) - 1) * 0.08, 0.35 - z)));
      const mouth = both((x, y, z) => Math.max(Math.abs(y + 0.4 - 0.13 * step(0.7, 0.05, z) - 0.02 * Math.sin(z * 11)) - 0.014, 0.0 - z));
      f = cut(0.03, f, mouth);
      f = cut(0.025, f, both(ball([0.17, 0.0, 1.09], 0.035)));
      const smooth = f;
      const body: Field = (x, y, z) => { const v = smooth(x, y, z); return Math.abs(v) > 0.06 ? v : v - 0.017 * (1 - step(0.15, 0.55, scale(x, y, z))); };
      const paint = (x: number, y: number, z: number): number => { const belly = step(-0.3, -0.62, y) * step(-0.2, 0.3, z); const c = blend(blend(0x5fa23a, 0x2f6a2a, step(0.1, 0.9, y - z * 0.2)), 0xe0dc98, belly); return Math.abs(mouth(x, y, z)) < 0.012 ? 0x24180f : blend(c, 0x1c3a18, step(0.35, 0.6, scale(x, y, z)) * 0.55); };
      const g = group(solidSkin(carve({ field: body, min: [-1.0, -1.75, -1.2], max: [1.0, 1.1, 1.3], cell: 0.0155, paint, gloss: 0.5, shade: 0.55 })));
      g.name = "lizard-head";
      g.children[0]!.name = "head-skin";
      for (const s of [-1, 1]) {
        const slit = (x: number, y: number, z: number): number => { const a = Math.atan2(x * s, z) - 0.42; const p = y / 0.18; return Math.hypot(a * 3.6, p * 0.7) < 0.32 ? 0x080604 : blend(0xffd83a, 0xe06a14, step(0.1, 0.9, Math.hypot(a * 1.3, p))); };
        const eb = put(eyeball(slit), { at: [s * 0.38, 0.16, 0.42] });
        eb.name = s < 0 ? "eye-left" : "eye-right";
        g.add(eb);
        g.add(horn([[s * 0.5, 0.52, -0.3], [s * 0.72, 0.8, -0.62], [s * 0.74, 1.08, -0.86]], 0.1, 0xd8c890, 0x6a4a20));
      }
      for (let i = 0; i < 6; i++) g.add(horn([[0, 0.86 - i * 0.02, 0.24 - i * 0.18], [0, 1.1 + Math.sin((i / 5) * Math.PI) * 0.14, 0.1 - i * 0.22]], 0.075, 0xe89a3a, 0xc83a24));
      return group(g, circlet(GOLD, 0.5, 0.04, 0.05), robe({ colour: 0x5a2f92, trim: GOLD, under: 0x2c1650, collar: 0.95, inside: 0xd8b84a, open: 0.45 }), pendant(0xffe07a, "sun"));
    },
  },
  pyreus: {
    sky: [0xffa050, 0x6a180c], rims: [0xffd080, 0xff6a30], motes: 0xffa838, shape: "ember", far: 1.12, up: 0.1, turn: 0.2,
    build: () => {
      const dome = cut(0.03, egg([0, 0.36, -0.14], [0.92, 0.92, 1.0]), (x, y, z) => Math.max(y - 0.42 + 0.0 * x, -2 - z));
      const helm = cut(0.02, melt(0.03, dome, limb([0, 0.55, 0.86], [0, -0.1, 1.0], 0.05, 0.045), limb([0, 0.5, 0.84], [0, 1.27, -0.2], 0.05), limb([0, 1.27, -0.2], [0, 0.6, -1.1], 0.05)), egg([0, 0.2, -0.14], [0.84, 0.92, 0.92]));
      return group(
        face({ skin: 0xd8935c, heavy: 1, age: 0.4, iris: 0xe07018, brows: 0xc04010, thick: 1.4, stern: 0.95, open: 0.48, nose: 1.15, full: 0.45, smile: -0.2, blush: 0.6 }),
        beard({ colour: 0xb03008, light: 0xffa030, tip: -2.05, wide: 0.6, moustache: 1.5, curl: 0.1, forks: 2 }),
        locks({ colour: 0xa82c08, light: 0xff9030, long: -1.6, wave: 0.1, front: 0.2, seed: 5, under: true }),
        put(metal(carve({ field: helm, min: [-1.05, -0.2, -1.3], max: [1.05, 1.5, 1.15], cell: 0.018, paint: (x, y, z) => (y < 0.53 || Math.abs(x) < 0.075 ? GOLD : blend(0x9aa4b2, 0x6a7484, step(0.4, 1.2, y + z * 0.2))), gloss: 0.78, shade: 0.4 })), {}),
        ...[-1, 1].map((s) => group(horn([[s * 0.8, 0.66, -0.1], [s * 1.18, 0.78, -0.06], [s * 1.38, 1.14, 0.02], [s * 1.2, 1.56, 0.14]], 0.17, 0xe8dcc0, 0x5a3a24), ring(0.17, 0.04, [s * 0.9, 0.69, -0.09], [0, Math.PI / 2 - s * 0.2, 0], GOLD))),
        robe({ colour: 0x7a2412, trim: GOLD, open: 0.35, fur: 0x5a4438 }), pendant(0xff5a18, "flame", { y: -2.25, z: 0.86 }));
    },
  },
  tezcatl: {
    sky: [0x8af0b8, 0x0f4a3c], rims: [0xffe08a, 0x6affc0], motes: 0xffe07a, far: 1.22, up: 0.3, turn: -0.18,
    build: () => {
      const colours = [0x1f9a6a, 0xd8342a, 0x2a7ad8, 0xf0b02a, 0x1f9a6a, 0xd8342a, 0x2a7ad8, 0x1f9a6a, 0xf0b02a, 0xd8342a, 0x2a7ad8, 0xf0b02a, 0x1f9a6a];
      return group(
        face({ skin: 0x9a5f38, heavy: 0.7, iris: 0x2a160c, brows: 0x140e0c, thick: 0.95, stern: 0.6, open: 0.55, nose: 1.2, hook: 0.45, full: 0.85, smile: 0.05, marks: (c, x, y, z) => (z > 0.1 && y < -0.14 && y > -0.21 ? 0x2ac0a8 : z > 0.1 && y < -0.24 && y > -0.275 && Math.abs(x) > 0.16 ? 0xf0e0b0 : c) }),
        locks({ colour: 0x100c10, light: 0x3a3440, long: -1.6, wave: 0.01, front: 0.3, seed: 8, line: 0.5 }),
        ...[0, 1].flatMap((o) => colours.map((c, i) => { const a = -1.25 + (i / 12) * 2.5 + o * 0.1; return put(FEATHER(blend(c, 0x000000, o * 0.25), [0xffe07a, 0x7affc8][(i + o) % 2]!, 1.25 - Math.abs(a) * 0.22 + o * 0.22, 0.17), { at: [Math.sin(a) * 0.82, 0.68 + Math.cos(a) * 0.16, 0.3 - Math.abs(a) * 0.32 - o * 0.16], turn: [-0.12 - o * 0.1, 0, -a * 0.95] }); })),
        put(metal(tinted(lathe([[0.89, 0], [0.95, 0.03], [0.95, 0.27], [0.89, 0.3]]), (x, y, z) => (y > 0.05 && y < 0.25 && Math.sin(Math.atan2(x, z) * 16) > 0.35 ? 0x1fa88a : GOLD), 0.75)), { at: [0, 0.5, -0.14], size: [0.95, 1, 1.05] }),
        put(skullOf(0x3ac8a8), { at: [0, 0.68, 0.92], size: 0.2 }),
        ...[-1, 1].map((s) => group(put(metal(tinted(new TorusGeometry(0.13, 0.05, 14, 40), GOLD, 0.8)), { at: [s * 0.86, -0.18, 0.02], turn: [0, s * 1.0, 0] }), jewel([s * 0.87, -0.18, 0.04], 0.1, 0x1fb898, [0.8, 1, 0.8]))),
        robe({ colour: 0x1f7a5a, trim: GOLD, under: 0x6a3a20, open: 0.3, pattern: (x, y, z) => { const r = Math.hypot(x, (y + 1.15) * 1.1, z * 0.5); return r < 1.3 ? (r > 1.2 ? GOLD : Math.sin(Math.atan2(x, -(y + 1.15)) * 20) > 0 === Math.floor(r * 9) % 2 > 0 ? 0xd8342a : 0x1fb898) : undefined; } }),
        pendant(0xf0e6c8, "skull", { size: 1.2 }));
    },
  },
};

// The strangers: a hood, a hat or a crown over a face of their own.
const SKINS = [0xf2c8a4, 0x8a5636, 0xdda06a, 0xc48a58, 0x6a4030, 0xf0c09a, 0xa86c44];
const HAIRS = [0x5a3418, 0x16121a, 0xc8c4bc, 0x8a3a18, 0x2a1c14, 0xc89a48, 0x6a6a70];
export const STRANGERS = Array.from({ length: 14 }, (_, i): Wizard => {
  const hue = ((i * 137) % 360) / 360;
  const tone = (h: number, s: number, l: number): number => new Color().setHSL(((h % 1) + 1) % 1, s, l).getHex();
  const [main, pale, dark, trim] = [tone(hue, 0.62, 0.1), tone(hue, 0.6, 0.5), tone(hue + 0.05, 0.5, 0.03), i % 2 ? SILVER : GOLD];
  const woman = i % 3 === 1;
  const old = i % 4 === 2;
  const [skinTone, hairTone] = [SKINS[i % 7]!, old ? 0xd0ccc4 : HAIRS[(i * 3) % 7]!];
  const look: Face = woman
    ? { skin: skinTone, heavy: 0.08, iris: tone(hue + 0.3, 0.6, 0.4), brows: blend(hairTone, 0x000000, 0.2), thick: 0.65, stern: 0.3 + (i % 5) * 0.1, open: 0.8, nose: 0.65, full: 0.8, smile: 0.4 }
    : { skin: skinTone, heavy: 0.35 + (i % 4) * 0.2, age: old ? 0.9 : 0.25, iris: tone(hue + 0.4, 0.5, 0.35), brows: hairTone, thick: 1.15, stern: 0.2 + (i % 5) * 0.16, open: 0.55, nose: 0.9 + (i % 3) * 0.15, hook: (i % 4) * 0.2, full: 0.5, smile: (i % 3) * 0.25 };
  const top = i % 3;
  const shape = (["spark", "leaf", "ember", "bubble", "rune"] as const)[i % 5]!;
  return {
    sky: [pale, dark], rims: [pale, tone(hue + 0.5, 0.6, 0.7)], motes: pale, shape, turn: (i % 2 ? 1 : -1) * 0.2, ...(top === 0 ? { far: 1.18, up: 0.3 } : {}),
    build: () => group(
      face(look),
      locks({ colour: hairTone, long: woman ? -2 : -1.2, wave: 0.05 + (i % 3) * 0.04, front: woman ? 0.7 : 0.1, seed: i + 20, under: top === 0 }),
      ...(woman || i % 5 === 0 ? [] : [beard({ colour: hairTone, tip: old ? -2.2 : -1.25 - (i % 4) * 0.2, wide: 0.3 + (i % 3) * 0.12, moustache: 1.1, seed: i })]),
      top === 0 ? hat(main, trim, { bend: i % 2 ? 0.5 : -0.5, tall: 1.3 + (i % 4) * 0.12 }) : top === 1 && !woman ? hood(main, trim) : group(circlet(trim, 0.54), jewel([0, 0.64, 0.9], 0.09, tone(hue + 0.5, 0.8, 0.5))),
      robe({ colour: main, trim, collar: top === 2 ? 1.1 : 0, open: 0.4 + (i % 3) * 0.1 }),
      pendant(tone(hue + 0.5, 0.8, 0.5), (["gem", "sun", "star", "eye", "leaf"] as const)[i % 5]!, { chain: trim })),
  };
});

const solidSkin = (g: Parameters<typeof solid>[0]) => solid(g, MATERIAL.SKIN);
const eyeball = (paint: (x: number, y: number, z: number) => number) => solid(tinted(new SphereGeometry(0.178, 90, 60), paint, 0.9), MATERIAL.GEM as MeshPhysicalMaterial);

export function portrait(w: Wizard, seed: number): Shot {
  const subject = w.build();
  subject.rotation.y = w.turn ?? 0;
  const [middle, far] = [-0.2 + (w.up ?? 0), 8.3 * (w.far ?? 1)];
  const d = dice(seed + 31);
  return {
    subject, size: [SIZE, SIZE], from: [0, middle + 0.35, far], to: [0, middle, 0], lens: 23, reach: 2.4,
    key: { colour: 0xfff0dd, power: 2.5, at: [-1.15, 1.15, 1.5] }, rims: w.rims, rim: 3, fill: 0.12, room: 0.3, bloom: 0.1, exposure: 0.88,
    behind(c, W, H) {
      const g = c.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.45, W * 0.78);
      g.addColorStop(0, css(w.sky[0]));
      g.addColorStop(0.42, css(blend(w.sky[0], w.sky[1], 0.55)));
      g.addColorStop(1, css(blend(w.sky[1], 0x000000, 0.25)));
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      for (let i = 0; i < 16; i++) glowAt(c, d() * W, d() * H, W * (0.03 + d() * 0.09), css(blend(w.motes, w.sky[0], 0.5)), 0.12 + d() * 0.2);
    },
    before(c, W, H) {
      for (let i = 0; i < 20; i++) {
        const [x, y, r] = [d() * W, d() * H, W * (0.005 + d() * 0.008)];
        if (Math.abs(x / W - 0.5) < 0.34 && y > H * 0.14) continue;
        glowAt(c, x, y, r * 4, css(w.motes), 0.55);
        c.fillStyle = css(blend(w.motes, 0xffffff, 0.5));
        c.globalAlpha = 0.9;
        c.save();
        c.translate(x, y);
        c.rotate(d() * 6);
        c.beginPath();
        if (w.shape === "leaf") c.ellipse(0, 0, r * 2.4, r * 1.05, 0, 0, 7);
        else if (w.shape === "ember") c.ellipse(0, 0, r * 1.5, r * 0.6, 0, 0, 7);
        else c.arc(0, 0, r * 0.8, 0, 7);
        c.fill();
        c.restore();
        c.globalAlpha = 1;
      }
      // The corners go dark, so that the face carries the picture.
      const v = c.createRadialGradient(W / 2, H * 0.45, W * 0.42, W / 2, H * 0.5, W * 0.78);
      v.addColorStop(0, "#00000000");
      v.addColorStop(1, "#00000099");
      c.fillStyle = v;
      c.fillRect(0, 0, W, H);
    },
  };
}

export interface PortraitLoop {
  frame(t: number): Shot;
  dispose(): void;
}

interface JawVertex {
  idx: number;
  x: number;
  y: number;
  z: number;
  jaw: number;
  lipLower: number;
  lipUpper: number;
  corner: number;
}

function buildJawDeform(mesh: Mesh, isSkull: boolean): { attr: BufferAttribute; verts: JawVertex[] } {
  const attr = mesh.geometry.getAttribute("position") as BufferAttribute;
  const verts: JawVertex[] = [];
  const yCut = isSkull ? -0.53 : -0.52;
  for (let i = 0; i < attr.count; i++) {
    const x = attr.getX(i);
    const y = attr.getY(i);
    const z = attr.getZ(i);
    if (z < 0.12 || y > -0.38 || y < -1.08 || Math.abs(x) > 0.56) continue;
    const xFade = Math.max(0, 1 - Math.max(0, Math.abs(x) - 0.18) / 0.36);
    const zFade = Math.min(1, Math.max(0, (z - 0.14) / 0.35));
    let jaw = 0;
    if (y < yCut) {
      const yFade = Math.min(1, (yCut - y) / 0.08) * Math.max(0, 1 - Math.max(0, -0.82 - y) / 0.25);
      jaw = xFade * zFade * yFade;
    }
    let lipLower = 0;
    let lipUpper = 0;
    let corner = 0;
    if (!isSkull && z > 0.55 && Math.abs(x) < 0.32) {
      const lipX = Math.max(0, 1 - Math.abs(x) / 0.26);
      if (y < -0.515 && y > -0.66) lipLower = lipX * Math.sin(Math.min(1, (-0.515 - y) / 0.145) * Math.PI);
      if (y > -0.53 && y < -0.42) lipUpper = lipX * Math.sin(Math.min(1, (y + 0.53) / 0.11) * Math.PI);
      if (Math.abs(x) > 0.12 && y > -0.58 && y < -0.44) {
        corner = Math.sin(Math.min(1, (Math.abs(x) - 0.12) / 0.18) * Math.PI) * Math.sin(Math.min(1, (y + 0.58) / 0.14) * Math.PI);
      }
    }
    if (jaw > 0.01 || lipLower > 0.01 || lipUpper > 0.01 || corner > 0.01) {
      verts.push({ idx: i, x, y, z, jaw, lipLower, lipUpper, corner });
    }
  }
  return { attr, verts };
}

/** Smooth periodic blink envelope: quick close, slightly slower open. */
function blinkAt(t: number, center: number): number {
  const dt = ((t - center + 1.5) % 1) - 0.5;
  if (dt < -0.045 || dt > 0.075) return 0;
  const u = dt < 0 ? 1 + dt / 0.045 : 1 - dt / 0.075;
  return u * u * (3 - 2 * u);
}

/** Builds a seamless periodic 3D animation over `t in [0, 1)` for a wizard portrait. */
export function portraitAnimation(w: Wizard, seed: number): PortraitLoop {
  const bust = w.build();
  const root = new Group();

  // Partition bust children into anatomical torso vs head pivots so shoulders breathe while the head moves naturally.
  const TORSO_PIVOT_Y = -2.0;
  const TORSO_PIVOT_Z = -0.2;
  const HEAD_PIVOT_Y = -1.05;
  const HEAD_PIVOT_Z = -0.15;
  const torsoPivot = new Group();
  torsoPivot.position.set(0, TORSO_PIVOT_Y, TORSO_PIVOT_Z);
  const headPivot = new Group();
  headPivot.position.set(0, HEAD_PIVOT_Y, HEAD_PIVOT_Z);
  root.add(torsoPivot, headPivot);

  const TORSO_NAMES = new Set(["robe", "pendant", "mantle-feather", "shoulder-skull"]);
  for (const child of [...bust.children]) {
    if (TORSO_NAMES.has(child.name)) {
      child.position.y -= TORSO_PIVOT_Y;
      child.position.z -= TORSO_PIVOT_Z;
      torsoPivot.add(child);
    } else {
      child.position.y -= HEAD_PIVOT_Y;
      child.position.z -= HEAD_PIVOT_Z;
      headPivot.add(child);
    }
  }

  // Collect named anatomical sub-parts for independent animation.
  const upperLids: { mesh: Mesh; baseRx: number }[] = [];
  const lowerLids: { mesh: Mesh; baseRx: number }[] = [];
  const eyes: { mesh: Mesh; baseRx: number; baseRy: number }[] = [];
  const skullEyes: Mesh[] = [];
  const brows: { group: Group; side: number; baseY: number }[] = [];
  const hairStrands: { mesh: Mesh; side: number; index: number; layer: number }[] = [];
  const beardStrands: { mesh: Mesh; u: number; index: number; baseY: number }[] = [];
  const moustacheStrands: { mesh: Mesh; side: number; index: number; baseY: number }[] = [];
  const feathers: { mesh: Mesh; baseRz: number; baseRx: number; index: number }[] = [];
  const earrings: { mesh: Mesh; baseRx: number; index: number }[] = [];
  const pendantCharms: { obj: Group; baseY: number }[] = [];
  const halos: Group[] = [];
  const jawDeforms: { attr: BufferAttribute; verts: JawVertex[] }[] = [];

  root.traverse((obj) => {
    const n = obj.name;
    if (n === "lid-upper-left" || n === "lid-upper-right") upperLids.push({ mesh: obj as Mesh, baseRx: obj.rotation.x });
    else if (n === "lid-lower-left" || n === "lid-lower-right") lowerLids.push({ mesh: obj as Mesh, baseRx: obj.rotation.x });
    else if (n === "eye-left" || n === "eye-right") eyes.push({ mesh: obj as Mesh, baseRx: obj.rotation.x, baseRy: obj.rotation.y });
    else if (n === "skull-eye") skullEyes.push(obj as Mesh);
    else if (n === "brow-left" || n === "brow-right") brows.push({ group: obj as Group, side: n === "brow-left" ? -1 : 1, baseY: obj.position.y });
    else if (n === "hair-strand") {
      const { side = 1, index = 0, layer = 0 } = obj.userData as { side?: number; index?: number; layer?: number };
      hairStrands.push({ mesh: obj as Mesh, side, index, layer });
    } else if (n === "beard-strand") {
      const { u = 0, index = 0 } = obj.userData as { u?: number; index?: number };
      beardStrands.push({ mesh: obj as Mesh, u, index, baseY: obj.position.y });
    } else if (n === "moustache-strand") {
      const { side = 1, index = 0 } = obj.userData as { side?: number; index?: number };
      moustacheStrands.push({ mesh: obj as Mesh, side, index, baseY: obj.position.y });
    } else if (n === "feather") {
      feathers.push({ mesh: obj as Mesh, baseRz: obj.rotation.z, baseRx: obj.rotation.x, index: feathers.length });
    } else if (n === "earring") {
      earrings.push({ mesh: obj as Mesh, baseRx: obj.rotation.x, index: earrings.length });
    } else if (n === "pendant-charm") {
      pendantCharms.push({ obj: obj as Group, baseY: obj.position.y });
    } else if (n === "halo") {
      halos.push(obj as Group);
    } else if (n === "head-skin" || n === "skull-bone") {
      jawDeforms.push(buildJawDeform(obj as Mesh, n === "skull-bone"));
    }
  });

  const d = dice(seed + 101);
  const shape = w.shape ?? "spark";
  const isDeath = w.theme === "death";
  const isSun = w.theme === "sun";
  const middle = -0.2 + (w.up ?? 0);
  const far = 8.3 * (w.far ?? 1);
  const phase = ((seed * 1.6180339) % 1) * Math.PI * 2;

  // Distinct wizard-specific 3D effects.
  const moteCol = new Color(w.motes).lerp(new Color(0xffffff), shape === "ember" ? 0.15 : 0.3);
  const moteMat =
    shape === "bubble"
      ? new MeshPhysicalMaterial({
          color: moteCol,
          transparent: true,
          opacity: 0.48,
          roughness: 0.08,
          metalness: 0.1,
          clearcoat: 1,
          clearcoatRoughness: 0.05,
          depthWrite: false,
        })
      : shape === "leaf"
        ? new MeshPhysicalMaterial({
            color: moteCol,
            roughness: 0.55,
            side: DoubleSide,
            transparent: true,
            opacity: 0.92,
          })
        : new MeshBasicMaterial({
            color: moteCol,
            transparent: true,
            opacity: 0.85,
            blending: AdditiveBlending,
            depthWrite: false,
          });

  const moteGeo =
    shape === "bubble"
      ? new SphereGeometry(0.042, 16, 12)
      : shape === "leaf"
        ? new OctahedronGeometry(0.045, 0).scale(1.8, 0.28, 0.75)
        : shape === "ember"
          ? new OctahedronGeometry(0.03, 0).scale(0.6, 1.9, 0.6)
          : shape === "rune"
            ? new OctahedronGeometry(0.036, 0).scale(0.85, 1.45, 0.35)
            : new OctahedronGeometry(0.034, 0);

  const moteCount = shape === "bubble" ? 16 : shape === "ember" ? 22 : 18;
  const motes = Array.from({ length: moteCount }, (_, i) => {
    const mesh = new Mesh(moteGeo, moteMat);
    root.add(mesh);
    const side = i % 2 === 0 ? 1 : -1;
    return {
      mesh,
      baseAngle: side * (0.48 + d() * 1.1) + (d() - 0.5) * 0.35,
      radius: 1.05 + d() * 0.72,
      baseY: -0.6 + d() * 1.5,
      baseZ: -0.45 + d() * 1.4,
      driftCycles: i % 3 === 0 ? 2 : 1,
      driftOffset: d(),
      bobAmp: 0.06 + d() * 0.12,
      phase: d() * Math.PI * 2,
      baseScale: 0.55 + d() * 0.95,
      spinX: (i % 2 === 0 ? 1 : -1) * (1 + (i % 2)),
      spinY: (i % 3 === 0 ? 1 : -1) * (1 + (i % 3)),
    };
  });

  // Orbiting arcane rune rings for `rune` wizards, or rising spectral wisps for `death` wizards.
  const runeGroup = shape === "rune" ? new Group() : undefined;
  const runeMat = shape === "rune" ? new MeshBasicMaterial({ color: w.motes, transparent: true, opacity: 0.42, blending: AdditiveBlending, depthWrite: false }) : undefined;
  const runeRingA = shape === "rune" ? new Mesh(new TorusGeometry(1.42, 0.014, 8, 72), runeMat) : undefined;
  const runeRingB = shape === "rune" ? new Mesh(new TorusGeometry(1.62, 0.01, 8, 72), runeMat) : undefined;
  if (runeGroup && runeRingA && runeRingB) {
    runeGroup.position.set(0, middle - 0.15, -0.1);
    runeRingA.rotation.set(Math.PI * 0.38, 0.25, 0);
    runeRingB.rotation.set(-Math.PI * 0.34, -0.3, 0);
    runeGroup.add(runeRingA, runeRingB);
    root.add(runeGroup);
  }

  const wispMat = isDeath ? new MeshBasicMaterial({ color: w.rims[1], transparent: true, opacity: 0.32, blending: AdditiveBlending, depthWrite: false }) : undefined;
  const wispGeo = isDeath ? new SphereGeometry(0.055, 12, 10) : undefined;
  const wisps = isDeath && wispMat && wispGeo
    ? Array.from({ length: 8 }, (_, i) => {
        const mesh = new Mesh(wispGeo, wispMat);
        root.add(mesh);
        return { mesh, offset: i / 8, side: i % 2 === 0 ? 1 : -1, radius: 1.0 + (i % 3) * 0.28 };
      })
    : [];

  const blinkCenterA = (0.26 + ((seed * 0.17) % 1)) % 1;
  const blinkCenterB = (0.74 + ((seed * 0.17) % 1)) % 1;

  return {
    frame(t: number): Shot {
      const theta = Math.PI * 2 * t;
      const breath = Math.sin(theta * 2 + phase);

      // 1. Torso breathing: subtle chest rise & expansion, minimal yaw.
      torsoPivot.position.y = TORSO_PIVOT_Y + breath * 0.022;
      torsoPivot.scale.set(1 + breath * 0.006, 1 + breath * 0.012, 1 + breath * 0.014);
      torsoPivot.rotation.set(-breath * 0.012, (w.turn ?? 0) * 0.55 + Math.sin(theta + phase) * 0.01, 0);

      // 2. Head & neck: natural phase-offset nod, gentle glance, subtle tilt.
      const headNod = Math.sin(theta + phase * 1.1) * 0.022 + Math.sin(theta * 2 + phase - 0.5) * 0.012;
      const headTurn = (w.turn ?? 0) + Math.sin(theta + phase) * 0.036 + Math.sin(theta * 2 + phase * 1.7) * 0.012;
      const headTilt = Math.sin(theta + phase + 1.1) * 0.02;
      headPivot.position.y = HEAD_PIVOT_Y + Math.sin(theta * 2 + phase - 0.45) * 0.015;
      headPivot.rotation.set(headNod, headTurn, headTilt);

      // 3. Eyes: periodic natural blinking + micro-gaze + eyebrow expression.
      const blink = Math.min(1, blinkAt(t, blinkCenterA) + blinkAt(t, blinkCenterB));
      for (const l of upperLids) l.mesh.rotation.x = l.baseRx + blink * 1.35;
      for (const l of lowerLids) l.mesh.rotation.x = l.baseRx - blink * 0.58;

      const gazeY = Math.sin(theta + phase * 0.8) * 0.036 + Math.sin(theta * 3 + phase) * 0.012;
      const gazeX = Math.sin(theta * 2 + phase * 1.4) * 0.018;
      for (const e of eyes) {
        e.mesh.rotation.y = e.baseRy + gazeY;
        e.mesh.rotation.x = e.baseRx + gazeX;
      }
      for (const b of brows) {
        b.group.position.y = b.baseY + Math.sin(theta + phase + 0.4) * 0.011 - blink * 0.014;
        b.group.rotation.z = b.side * Math.sin(theta + phase) * 0.022;
      }
      for (const se of skullEyes) {
        (se.material as MeshPhysicalMaterial).emissiveIntensity = 0.65 + 0.42 * Math.sin(theta * 2 + phase) + 0.22 * Math.sin(theta * 5 + phase);
      }

      // 4. Mouth, lips & jaw vertex deformation.
      const mouthOpen = 0.22 + 0.24 * Math.sin(theta * 2 + phase - 0.8) + 0.2 * Math.max(0, Math.sin(theta * 3 + phase * 1.5));
      const smileShift = Math.sin(theta + phase * 0.7) * 0.012;
      for (const jd of jawDeforms) {
        const { attr, verts } = jd;
        for (const v of verts) {
          const dy = -v.jaw * mouthOpen * 0.034 - v.lipLower * mouthOpen * 0.012 + v.lipUpper * mouthOpen * 0.008 + v.corner * smileShift;
          const dz = -v.jaw * mouthOpen * 0.008 + v.lipLower * mouthOpen * 0.004;
          attr.setXYZ(v.idx, v.x, v.y + dy, v.z + dz);
        }
        attr.needsUpdate = true;
      }

      // 5. Hair, beard, feathers, pendant, earrings & halo secondary motion.
      for (const h of hairStrands) {
        h.mesh.rotation.z = Math.sin(theta + phase + h.index * 0.45 + h.layer * 0.7) * 0.026 * h.side;
        h.mesh.rotation.x = Math.cos(theta + phase + h.index * 0.35) * 0.02;
      }
      for (const b of beardStrands) {
        b.mesh.position.y = b.baseY - mouthOpen * 0.016 * (1 - Math.abs(b.u) * 0.7);
        b.mesh.rotation.x = Math.sin(theta + phase + b.index * 0.4) * 0.022 + mouthOpen * 0.018;
      }
      for (const m of moustacheStrands) {
        m.mesh.position.y = m.baseY + smileShift * 0.35;
        m.mesh.rotation.z = m.side * smileShift * 1.4;
      }
      for (const f of feathers) {
        f.mesh.rotation.z = f.baseRz + Math.sin(theta * 2 + phase + f.index * 0.5) * 0.032;
        f.mesh.rotation.x = f.baseRx + Math.cos(theta + phase + f.index * 0.4) * 0.018;
      }
      for (const er of earrings) {
        er.mesh.rotation.x = er.baseRx + Math.sin(theta + phase + er.index * 0.6) * 0.055;
      }
      for (const pc of pendantCharms) {
        pc.obj.rotation.z = Math.sin(theta + phase + 0.5) * 0.042;
        pc.obj.rotation.x = breath * 0.028;
      }
      for (const hl of halos) {
        // 8-fold symmetry on alternating rays -> rotating by PI/4 over t in [0, 1) is seamless.
        hl.rotation.z = theta * 0.125;
      }

      // 6. Wizard-specific 3D particle & light effects.
      if (shape === "ember") {
        const flicker = 0.75 + 0.25 * Math.sin(theta * 3 + phase) * Math.cos(theta * 5 + phase);
        moteMat.opacity = 0.72 + flicker * 0.22;
        for (const m of motes) {
          const frac = (((t * m.driftCycles + m.driftOffset) % 1) + 1) % 1;
          const lift = (frac - 0.5) * 2.2;
          const a = m.baseAngle + Math.sin(theta * 2 + m.phase) * 0.22;
          const env = Math.sin(frac * Math.PI);
          m.mesh.position.set(Math.sin(a) * m.radius, middle + m.baseY * 0.25 + lift, m.baseZ + Math.cos(a) * 0.22);
          m.mesh.rotation.set(theta * m.spinX, theta * m.spinY, Math.sin(theta * 2 + m.phase) * 0.3);
          m.mesh.scale.setScalar(m.baseScale * env * (0.75 + 0.35 * Math.sin(theta * 3 + m.phase)));
        }
      } else if (shape === "leaf") {
        moteMat.opacity = 0.9;
        for (const m of motes) {
          const frac = (((t * m.driftCycles + m.driftOffset) % 1) + 1) % 1;
          // Leaves drift gently downward in a figure-8 flutter.
          const fall = (0.5 - frac) * 2.1;
          const a = m.baseAngle + Math.sin(theta + m.phase) * 0.42;
          const env = Math.sin(frac * Math.PI);
          m.mesh.position.set(Math.sin(a) * m.radius + Math.sin(theta * 2 + m.phase) * 0.14, middle + m.baseY * 0.25 + fall, m.baseZ + Math.cos(a) * 0.28);
          m.mesh.rotation.set(theta * m.spinX + Math.sin(theta * 2 + m.phase) * 0.6, theta * m.spinY, Math.cos(theta + m.phase) * 0.8);
          m.mesh.scale.setScalar(m.baseScale * env);
        }
      } else if (shape === "bubble") {
        moteMat.opacity = 0.46 + 0.12 * Math.sin(theta * 2 + phase);
        for (const m of motes) {
          const frac = (((t * m.driftCycles + m.driftOffset) % 1) + 1) % 1;
          const rise = (frac - 0.5) * 2.05;
          const a = m.baseAngle + Math.sin(theta + m.phase) * 0.18;
          const env = Math.sin(frac * Math.PI);
          m.mesh.position.set(Math.sin(a) * m.radius + Math.sin(theta * 2 + m.phase) * 0.08, middle + m.baseY * 0.25 + rise, m.baseZ + Math.cos(a) * 0.2);
          m.mesh.scale.set(m.baseScale * env * (1 + 0.08 * Math.sin(theta * 3 + m.phase)), m.baseScale * env * (1 - 0.06 * Math.sin(theta * 3 + m.phase)), m.baseScale * env);
        }
      } else if (shape === "rune") {
        moteMat.opacity = 0.72 + 0.2 * Math.sin(theta * 2 + phase);
        if (runeGroup && runeRingA && runeRingB && runeMat) {
          runeRingA.rotation.z = theta;
          runeRingB.rotation.z = -theta;
          runeGroup.rotation.y = Math.sin(theta + phase) * 0.15;
          runeMat.opacity = 0.34 + 0.18 * Math.sin(theta * 2 + phase);
        }
        for (const m of motes) {
          const a = m.baseAngle + theta * (m.driftCycles === 2 ? 1 : -1) * 0.5;
          m.mesh.position.set(Math.sin(a) * (m.radius * 0.92), middle + m.baseY * 0.45 + Math.sin(theta + m.phase) * m.bobAmp, m.baseZ + Math.cos(a) * 0.35);
          m.mesh.rotation.set(theta * m.spinX, theta * m.spinY, 0);
          m.mesh.scale.setScalar(m.baseScale * (0.7 + 0.3 * Math.sin(theta * 2 + m.phase)));
        }
      } else {
        // "spark": twinkling golden/starlight sparks.
        moteMat.opacity = 0.75 + 0.2 * Math.sin(theta * 2 + phase);
        for (const m of motes) {
          const frac = (((t * m.driftCycles + m.driftOffset) % 1) + 1) % 1;
          const lift = (frac - 0.5) * 1.65;
          const a = m.baseAngle + Math.sin(theta + m.phase) * 0.26;
          const env = Math.sin(frac * Math.PI);
          const twinkle = 0.45 + 0.55 * Math.max(0, Math.sin(theta * 2 + m.phase * 1.7));
          m.mesh.position.set(Math.sin(a) * m.radius, middle + m.baseY * 0.32 + lift, m.baseZ + Math.cos(a) * 0.25);
          m.mesh.rotation.set(theta * m.spinX, theta * m.spinY, 0);
          m.mesh.scale.setScalar(m.baseScale * env * twinkle);
        }
      }

      if (isDeath && wispMat) {
        wispMat.opacity = 0.28 + 0.14 * Math.sin(theta * 2 + phase);
        for (const wp of wisps) {
          const frac = (((t + wp.offset) % 1) + 1) % 1;
          const a = wp.side * (0.75 + frac * 1.4) + Math.sin(theta + wp.offset * 6) * 0.2;
          const env = Math.sin(frac * Math.PI);
          wp.mesh.position.set(Math.sin(a) * wp.radius, middle - 0.9 + frac * 2.1, -0.3 + Math.cos(a) * 0.4);
          wp.mesh.scale.setScalar(env * (0.7 + 0.4 * Math.sin(theta * 3 + wp.offset * 10)));
        }
      }

      const fireFlicker = shape === "ember" ? 0.4 * Math.sin(theta * 3 + phase) + 0.25 * Math.sin(theta * 5 + phase) : 0;
      const deathFlicker = isDeath ? 0.35 * Math.sin(theta * 3 + phase) : 0;

      return {
        subject: root,
        size: [LOOP_SIZE, LOOP_SIZE],
        scale: 2,
        shadowMapSize: 2048,
        from: [0, middle + 0.35, far],
        to: [0, middle, 0],
        lens: 23,
        reach: 2.4,
        key: { colour: 0xfff0dd, power: 2.45 + Math.sin(theta * 2 + phase) * 0.14 + fireFlicker * 0.25, at: [-1.15, 1.15, 1.5] },
        rims: w.rims,
        rim: 2.85 + Math.sin(theta * 2 + phase) * 0.6 + fireFlicker * 0.6 + deathFlicker * 0.5,
        fill: 0.14,
        room: 0.3,
        bloom: isSun || shape === "rune" ? 0.14 : 0.1,
        exposure: 0.88,
        lamps: [
          {
            at: [Math.sin(theta + phase) * 1.25, middle - 0.3 + Math.cos(theta * 2 + phase) * 0.35, 1.65],
            colour: w.motes,
            power: 2.1 + Math.sin(theta * 2 + phase) * 0.85 + fireFlicker * 1.1,
          },
          ...(shape === "ember"
            ? [{ at: [0, middle - 1.1, 1.2] as [number, number, number], colour: 0xff5a18, power: 1.6 + fireFlicker * 1.2 }]
            : []),
        ],
        behind(c, W, H) {
          const g = c.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.45, W * 0.78);
          g.addColorStop(0, css(w.sky[0]));
          g.addColorStop(0.42, css(blend(w.sky[0], w.sky[1], 0.55)));
          g.addColorStop(1, css(blend(w.sky[1], 0x000000, 0.25)));
          c.fillStyle = g;
          c.fillRect(0, 0, W, H);

          const auraR = W * (0.34 + 0.045 * Math.sin(theta * 2 + phase) + (shape === "ember" ? 0.03 * fireFlicker : 0));
          const aura = c.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, auraR);
          aura.addColorStop(0, css(blend(w.motes, 0xffffff, 0.35)));
          aura.addColorStop(1, "#00000000");
          c.save();
          c.globalAlpha = 0.22 + 0.1 * Math.sin(theta * 2 + phase);
          c.fillStyle = aura;
          c.fillRect(0, 0, W, H);
          if (shape === "leaf") {
            // Dappled forest sunbeams.
            c.globalAlpha = 0.09 + 0.04 * Math.sin(theta * 2 + phase);
            c.fillStyle = css(w.rims[0]);
            for (let i = -1; i <= 1; i++) {
              c.save();
              c.translate(W * (0.5 + i * 0.22 + Math.sin(theta + i) * 0.03), 0);
              c.rotate(0.28 + i * 0.08);
              c.fillRect(-W * 0.04, -H * 0.1, W * 0.08, H * 1.3);
              c.restore();
            }
          } else if (shape === "bubble") {
            // Soft water caustic shimmer bands.
            c.globalAlpha = 0.08 + 0.04 * Math.cos(theta * 2 + phase);
            c.strokeStyle = css(w.rims[1]);
            c.lineWidth = W * 0.015;
            for (let i = 0; i < 3; i++) {
              c.beginPath();
              const y0 = H * (0.25 + i * 0.25) + Math.sin(theta + i) * H * 0.03;
              c.moveTo(0, y0);
              c.bezierCurveTo(W * 0.33, y0 - H * 0.06, W * 0.66, y0 + H * 0.06, W, y0);
              c.stroke();
            }
          }
          c.restore();
        },
        before(c, W, H) {
          const v = c.createRadialGradient(W / 2, H * 0.45, W * 0.42, W / 2, H * 0.5, W * 0.78);
          v.addColorStop(0, "#00000000");
          v.addColorStop(1, "#00000090");
          c.fillStyle = v;
          c.fillRect(0, 0, W, H);
        },
      };
    },
    dispose(): void {
      root.traverse((obj) => {
        const mesh = obj as Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    },
  };
}

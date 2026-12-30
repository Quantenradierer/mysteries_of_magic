// The places of the map that nobody built a city on: magic nodes, the Planar Tower, lairs and ruins. The three nodes
// share a ring of rune stones round a shining pool, so they read as nodes; what grows out of the pool tells the realm:
// upright crystals (Sorcery), a wide old tree (Nature), a burning crag (Chaos).
import { CircleGeometry, TorusGeometry } from "three";
import type { Kit, Paint } from "../kit";
import { shape } from "../kit";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { around, blend, block, boulder, crystal, drum, faces, GOLD, ground, HALF, leafage, outward, panel, rnd, shade, spire, stony, TAU } from "./parts";

const { rock } = shape;

/** The pool and its rune stones; `deep` is the pool's rim, `bright` its middle and the runes. */
function node(k: Kit, deep: number, bright: number, stone: number, earth: number): void {
  ground(k, 0.44, earth, { sides: 16, top: 0.025, wild: 0.02 });
  k.add(new CircleGeometry(0.33, 18).rotateX(-HALF), (x, _y, z) => blend(bright, deep, Math.hypot(x, z) / 0.33), { y: 0.036, glow: true });
  around(7, 0.385, (x, z, a, i) => k.group({ x, z, ry: outward(a), rx: 0 }, () => {
    const h = 0.17 + rnd(i, 21) * 0.09;
    k.add(sweep([{ at: [0, -0.04, 0], w: 0.052, h: 0.036 }, { at: [0, h, -0.012], w: 0.034, h: 0.022 }], { sides: 4, ends: ["open", 0.02], turn: Math.PI / 4 }), (_x, y) => blend(shade(stone, 0.75), shade(stone, 1.15), y / h), { facet: true });
    k.add(panel(0.026, 0.075), bright, { y: h * 0.42, z: 0.0235, rx: -0.1, glow: true });
    k.add(panel(0.026, 0.075), bright, { y: h * 0.42, z: -0.031, rx: 0.1, ry: Math.PI, glow: true });
  }), HALF + TAU / 14);
}

function sorcery(k: Kit): void {
  node(k, 0x1f6fe0, 0xb8f0ff, 0xb4bccb, 0x9a9a92);
  const ice: Paint = (_x, y) => blend(0x0f62f0, 0xb4eeff, (y / 0.6) ** 1.2);
  for (const [x, z, h, r, rz, rx] of [[0, -0.03, 0.72, 0.085, 0, 0], [0.13, 0.02, 0.46, 0.06, -0.24, 0], [-0.13, 0, 0.52, 0.062, 0.22, 0], [0.03, 0.13, 0.34, 0.05, -0.05, 0.3], [-0.05, -0.16, 0.38, 0.05, 0.1, -0.28]] as const) k.add(crystal(r, h, 6, 0.3), ice, { x, z, rz, rx, facet: true, shine: 0.22 });
  // Splinters of light at their feet.
  for (const [i, [x, z, h]] of ([[0.2, -0.1, 0.15], [-0.21, -0.09, 0.13], [-0.13, 0.17, 0.16], [0.19, 0.16, 0.12]] as const).entries()) k.add(crystal(0.024, h, 4, 0.5), (_x, y) => blend(0x6fc8ff, 0xf0fdff, y / h), { x, z, rz: -x * 1.4, rx: z * 1.4, ry: i, glow: true });
  // A ring of light hangs round the tallest crystal, with three shards on it.
  k.group({ y: 0.56, z: -0.03, rx: 0.3, rz: 0.22 }, () => {
    k.add(new TorusGeometry(0.235, 0.011, 3, 18).rotateX(HALF), 0x9fe8ff, { glow: true });
    around(3, 0.235, (x, z, _a, i) => k.add(rock(0.034), 0xe8fbff, { x, z, s: [0.8, 1.5, 0.8], ry: i, glow: true }), 0.4);
  });
}

function nature(k: Kit): void {
  node(k, 0x2fae3a, 0xe4ff8a, 0xb0b89a, 0x7a9a4a);
  const bark: Paint = (_x, y) => blend(0x8a6440, 0xc09a66, y / 0.4);
  k.add(lathe([[0.13, 0], [0.075, 0.09], [0.06, 0.26], [0.085, 0.46]], 7, { ends: ["open", "open"] }), bark);
  around(4, 1, (x, z) => k.add(sweep([{ at: [x * 0.05, 0.12, z * 0.05], w: 0.04 }, { at: [x * 0.17, 0.06, z * 0.17], w: 0.03 }, { at: [x * 0.29, 0.01, z * 0.29], w: 0.012 }], { sides: 4, ends: ["open", "open"], side: [-z, 0, x] }), bark), 0.5);
  // A wide, flat crown in lime green: twice as broad as any tree of the forest.
  const leaves: Paint = (_x, y) => blend(0x3f9a34, 0xc8f05a, (y + 0.08) / 0.22);
  k.add(leafage(0.25, 10, 3, 5, 0.12), leaves, { y: 0.66, s: [1.04, 0.72, 1.04] });
  around(5, 0.235, (x, z, _a, i) => k.add(leafage(0.165, 7, 2, 30 + i, 0.12), leaves, { x, y: 0.545 + rnd(i, 23) * 0.05, z, ry: i * 1.3, s: [1.05, 0.74, 1.05] }), 0.3);
  around(6, 0.34, (x, z, _a, i) => k.add(crystal(0.022, 0.05, 4, 0.5), 0xffffa0, { x, y: 0.41 + rnd(i, 24) * 0.07, z, glow: true }), 0.7);
}

function chaos(k: Kit): void {
  node(k, 0xe8280a, 0xffd24a, 0xa58a80, 0x7a5a4c);
  // The crag: a broken cone with lava in its cracks and fire on top.
  const face: Paint = (x, y, z) => blend(0x6a4a44, 0xb08474, y / 0.42 + Math.sin(Math.atan2(z, x) * 3) * 0.12);
  k.add(lathe([[0.225, 0], [0.16, 0.13], [0.125, 0.28], [0.095, 0.4]], 8, { ends: ["open", "open"], turn: 0.2 }), face, { facet: true });
  k.add(new CircleGeometry(0.095, 8).rotateX(-HALF), 0xffe070, { y: 0.38, glow: true });
  for (const [a, w] of [[1.2, 0.045], [2.75, 0.035], [4.4, 0.04], [5.7, 0.03]] as const) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const row = (r: number, y: number, half: number): V3[] => [[c * r + s * half, y, s * r - c * half], [c * r - s * half, y, s * r + c * half]];
    k.add(sheet([row(0.1, 0.405, w * 0.6), row(0.137, 0.28, w * 0.5), row(0.172, 0.13, w), row(0.245, 0.03, w * 1.4)], 0), (_x, y) => blend(0xff3c0a, 0xffc43a, y / 0.4), { glow: true });
  }
  // Tongues of flame that lick up in curves, bright at their root.
  for (const [i, [x, z, h, r, lean]] of ([[0, 0, 0.44, 0.07, 0.04], [0.05, 0.03, 0.27, 0.046, -0.07], [-0.052, 0.025, 0.31, 0.048, 0.08], [0.005, -0.05, 0.24, 0.044, -0.06]] as const).entries()) {
    const [c, d] = [Math.cos(i * 1.7), Math.sin(i * 1.7)];
    const at = (t: number, out: number): V3 => [x + c * lean * out, 0.37 + h * t, z + d * lean * out];
    k.add(sweep([{ at: at(0, 0), w: r * 0.8 }, { at: at(0.24, 0.5), w: r }, { at: at(0.55, 0), w: r * 0.62 }, { at: at(0.8, -0.8), w: r * 0.26 }], { sides: 6, ends: ["open", h * 0.22] }), (_x, y) => blend(0xfff08a, 0xff4410, (y - 0.37) / (h * 0.85)), { glow: true });
  }
  around(6, 0.27, (x, z, a, i) => k.add(crystal(0.045, 0.2 + rnd(i, 25) * 0.12, 4, 0.7), 0x80605a, { x, y: -0.03, z, rz: -Math.cos(a) * 0.4, rx: Math.sin(a) * 0.4, ry: i, facet: true }), 0.25);
}

/** The Planar Tower: ivory and violet, far taller than anything round it, with a star over its point. */
function wizardTower(k: Kit): void {
  ground(k, 0.34, 0xa9a27c, { sides: 14, top: 0.03, wild: 0.03 });
  // Ivory in courses of stone, each a shade of its own.
  const ivory: Paint = (_x, y) => blend(0xc9bda8, 0xfdf6e6, y / 0.5);
  k.add(lathe([[0.26, 0.0], [0.26, 0.06], [0.215, 0.06], [0.215, 0.11], [0.166, 0.11]], 10, { ends: ["open", "open"] }), ivory, { facet: true });
  k.add(lathe([[0.165, 0.1], [0.126, 0.3], [0.112, 0.56], [0.114, 0.7], [0.17, 0.76], [0.17, 0.8]], 12, { ends: ["open", 0] }), ivory);
  // A gold band climbs round the shaft.
  const radius = (y: number): number => (y < 0.3 ? 0.165 - ((y - 0.1) / 0.2) * 0.039 : 0.126 - ((y - 0.3) / 0.26) * 0.014) + 0.004;
  const turn = (t: number, up: number): V3 => { const a = t * TAU * 1.5 + 2; const y = 0.16 + t * 0.44 + up; return [Math.cos(a) * radius(y), y, Math.sin(a) * radius(y)]; };
  const steps = Array.from({ length: 21 }, (_, i) => i / 20);
  k.add(sheet([steps.map((t) => turn(t, 0.026)), steps.map((t) => turn(t, 0))], 0), GOLD, { shine: 0.6 });
  k.add(drum(0.11, 0.105, 0.15, 12, true), ivory, { y: 0.8 });
  // The roof is broad at its eaves and drawn out to a needle; a hoop of gold holds it.
  k.add(lathe([[0.166, 0], [0.105, 0.09], [0.052, 0.22]], 12, { ends: ["open", 0.17] }), (_x, y) => blend(0x4a279c, 0xb694ff, y / 0.36), { y: 0.935, shine: 0.3 });
  k.add(lathe([[0.169, 0], [0.169, 0.012]], 12, { ends: ["open", "open"] }), GOLD, { y: 0.93, shine: 0.6 });
  around(6, 0.158, (x, z) => k.add(spire(0.016, 0.085, 4), 0xf4ead4, { x, y: 0.8, z }), Math.PI / 6);
  around(6, 0.1115, (x, z, a) => k.add(panel(0.036, 0.085), 0xd4b0ff, { x, y: 0.83, z, ry: outward(a), glow: true }), HALF);
  // Windows up the shaft, and the door in its frame.
  for (const [a, y] of [[1.1, 0.42], [2.3, 0.55], [4.7, 0.36], [5.6, 0.56], [3.6, 0.45]] as const) k.group({ ry: outward(a) }, () => k.add(faces([[[-0.012, 0, 0], [0.012, 0, 0], [0.012, 0.04, 0], [0, 0.058, 0], [-0.012, 0.04, 0]]]), 0xb98aff, { y, z: radius(y) + 0.002, rx: -0.06, glow: true }));
  k.add(block(0.105, 0.15, 0.05), 0xf4ead4, { y: 0.1, z: 0.15 });
  k.add(spire(0.082, 0.055, 4), 0x7a4fd0, { y: 0.248, z: 0.15, ry: Math.PI / 4, s: [1, 1, 0.55] });
  k.add(faces([[[-0.03, 0, 0], [0.03, 0, 0], [0.03, 0.075, 0], [0, 0.115, 0], [-0.03, 0.075, 0]]]), 0xb27aff, { y: 0.112, z: 0.1762, glow: true });
  k.add(shape.gem(0.052), 0xfff2b0, { y: 1.4, s: [1, 1.5, 1], glow: true });
  k.add(new TorusGeometry(0.085, 0.009, 3, 12).rotateX(HALF - 0.35), GOLD, { y: 1.4, glow: true });
}

function lair(k: Kit): void {
  ground(k, 0.42, 0x95866c, { sides: 14, top: 0.02, wild: 0.05 });
  // A hill of cut rock, grown over on top; smaller rocks shoulder it on every side.
  k.add(boulder(0.33, 21, 2, { sunk: 0.25, size: [1.1, 1.24, 0.82] }), stony(0x6f675f, 0xb9ae9f, 0.33, 0x8a9a55), { y: 0.085, z: -0.13 });
  for (const [i, [x, y, z, r]] of ([[0.24, 0.07, 0.05, 0.14], [-0.245, 0.07, 0.04, 0.15], [0.17, 0.3, -0.06, 0.12]] as const).entries()) k.add(boulder(r, 33 + i, 1, { sunk: 0.4, size: [1, 1.1, 1] }), stony(0x6f675f, 0xc2b7a8, r, i === 2 ? 0x8a9a55 : undefined), { x, y, z, ry: i });
  // The mouth: a black hole with teeth of stone and two eyes in it.
  const arch: [number, number][] = [[-0.15, 0], [0.15, 0], [0.155, 0.12], [0.1, 0.225], [0, 0.262], [-0.1, 0.225], [-0.155, 0.12]];
  k.add(plate(arch, 0.05), 0x120c10, { y: 0.01, z: 0.135 });
  for (const [x, y, h, up] of [[-0.09, 0.235, 0.09, -1], [-0.005, 0.27, 0.11, -1], [0.085, 0.24, 0.085, -1], [-0.1, 0.01, 0.07, 1], [0.105, 0.01, 0.075, 1]] as const) k.add(spire(0.026, h, 5), (_x, py) => blend(0xcbb898, 0xfff6e0, py / h), { x, y, z: 0.165, rx: up < 0 ? Math.PI : 0 });
  for (const s of [-1, 1]) k.add(shape.gem(0.022), 0xffc02a, { x: s * 0.045, y: 0.125, z: 0.162, s: [1.4, 0.8, 0.6], rz: s * 0.4, glow: true });
  // What is left of the last visitors.
  k.add(rock(0.045, 0), 0xf6eedc, { x: 0.2, y: 0.05, z: 0.28, s: [0.9, 1, 1.1], ry: 0.7 });
  for (const s of [-1, 1]) k.add(shape.gem(0.013), 0x1a1214, { x: 0.215 + s * 0.017, y: 0.055, z: 0.319 });
  for (const [x, z, a] of [[-0.15, 0.28, 0.5], [-0.09, 0.34, 2], [0.08, 0.33, -0.5]] as const) k.add(sweep([{ at: [-0.065, 0, 0], w: 0.018 }, { at: [-0.04, 0, 0], w: 0.01 }, { at: [0.04, 0, 0], w: 0.01 }, { at: [0.065, 0, 0], w: 0.018 }], { sides: 3, side: [0, 0, 1] }), 0xf6eedc, { x, y: 0.035, z, ry: a });
}

function ruins(k: Kit): void {
  ground(k, 0.44, 0x8f9c62, { sides: 14, top: 0.015, wild: 0.05 });
  const marble: Paint = (_x, y) => blend(0xcfc6b0, 0xfdf7e8, y / 0.4);
  // The cracked floor of a hall: slabs that have sunk apart, no two of one shade.
  for (const [i, [x, z, w, d, a]] of ([[-0.2, -0.17, 0.22, 0.22, 0.02], [0.03, -0.18, 0.2, 0.2, -0.04], [0.23, -0.14, 0.17, 0.26, 0.05], [0.02, 0.05, 0.2, 0.22, 0.03], [0.24, 0.08, 0.18, 0.17, -0.08], [-0.12, 0.24, 0.24, 0.15, 0.09]] as const).entries()) k.add(block(w, 0.034 + (i % 3) * 0.006, d), [0xd2cab6, 0xbfb7a4, 0xcac0aa][i % 3]!, { x, z, ry: a, rx: (i % 2 ? 1 : -1) * 0.02 });
  const column = (x: number, z: number, h: number, whole: boolean): void => {
    k.add(block(0.115, 0.032, 0.115), 0xd8d2c0, { x, y: 0.035, z });
    // The shaft swells a little, and its flutes are painted in light and shade.
    k.add(sweep([{ at: [0, 0, 0], w: 0.05 }, { at: [0, h, 0], w: 0.039 }], { sides: 8, ends: ["open", whole ? "open" : 0.024] }), (px, y, pz, n) => shade(marble(px, y, pz, n) , Math.round(((Math.atan2(pz, px) / TAU) * 8 + 8)) % 2 ? 0.88 : 1.04), { x, y: 0.06, z, ...(whole ? {} : { rz: 0.02 }) });
    if (!whole) return;
    k.add(lathe([[0.04, 0], [0.062, 0.022]], 8, { ends: ["open", "open"] }), 0xf2ecda, { x, y: h + 0.045, z });
    k.add(block(0.125, 0.024, 0.125), 0xf7f1e1, { x, y: h + 0.066, z });
  };
  column(-0.27, -0.2, 0.49, true);
  column(-0.06, -0.21, 0.49, true);
  column(0.15, -0.2, 0.31, false);
  column(0.29, 0.02, 0.41, true);
  column(-0.27, 0.1, 0.2, false);
  // Two columns still carry their beam and a piece of the gable.
  k.add(block(0.37, 0.05, 0.1), 0xf2ecda, { x: -0.165, y: 0.58, z: -0.205 });
  k.add(plate([[-0.19, 0], [0.08, 0], [0.02, 0.06], [-0.03, 0.05], [-0.09, 0.075]], 0.07), 0xe6dfcc, { x: -0.13, y: 0.63, z: -0.205 });
  // One lies in three pieces.
  for (const [x, z, a] of [[0.05, 0.13, 0.35], [0.19, 0.2, 0.5], [-0.09, 0.09, 0.3]] as const) k.add(sweep([{ at: [-0.062, 0, 0], w: 0.046 }, { at: [0.062, 0, 0], w: 0.044 }], { sides: 8, side: [0, 0, 1] }), (_x, y) => (y > 0 ? 0xf4edda : 0xcfc6b0), { x, y: 0.078, z, ry: -a });
  // The green comes back: bushes, and ivy that climbs a broken shaft.
  const green: Paint = (_x, py) => blend(0x4f8a38, 0xa4d060, 0.5 + py * 9);
  for (const [i, [x, y, z, r, tall]] of ([[-0.275, 0.25, 0.1, 0.052, 0.9], [-0.25, 0.13, 0.135, 0.042, 1.5], [0.34, 0.03, -0.2, 0.07, 0.8], [-0.375, 0.03, -0.05, 0.06, 0.8], [0.15, 0.37, -0.2, 0.05, 0.8], [0.31, 0.035, 0.24, 0.056, 0.85]] as const).entries()) k.add(leafage(r, 5, 2, 80 + i, 0.16), green, { x, y, z, s: [1, tall, 1], ry: x * 20 });
}

export const SITES = { "node-sorcery": sorcery, "node-nature": nature, "node-chaos": chaos, tower: wizardTower, lair, ruins } satisfies Record<string, (k: Kit) => void>;

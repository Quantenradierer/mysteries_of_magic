// Thorne, the druid (docs/art/models-3d.md, F): an old bent man in moss and leaves, a grey beard down to his belt, and
// a staff that ends in a stag's antlers.
import { shape } from "../kit";
import { lathe, sweep, type V3 } from "../shapes";
import { belt, inHead } from "./body";
import type { Finished } from "./finished";
import { CREST } from "./hero-form";
import { flowing } from "./hero-kit-14";
import { cape, cloak, face, gown, hood, leaf, person, sleeve, strand } from "./persons";
import { both, DARK_LEATHER, type EquipmentSet, fist, GOLD, LEATHER, type Race, shade, soldier, WOOD } from "./soldier";

const SKIN = 0xd6a988;
const BEARD = 0xc4c7c4;
const MOSS = 0x7d9a4c;
const DEEP = 0x5c7a40;
const LEAVES = [0x8fb24a, 0x6c9440, 0xa9b84c, 0xc98f3a, 0x7ba348];
const ANTLER = 0xe9dcbc;

const BODY: Race = {
  m: person(1.17, { shoulder: { x: 0.098, y: 0.362 }, lean: 0.022, head: { y: 0.458, z: 0.052, r: 0.069 }, chest: { w: 0.094, h: 0.07 }, waist: { w: 0.08, h: 0.064 } }),
  skin: SKIN,
  cloth: { legs: DEEP, boots: LEATHER, belt: LEATHER },
  head(k, m) {
    inHead(k, m, () => {
      face(k, SKIN, { brows: BEARD, tilt: 0.05, thick: 1.7, nose: 1.45, eyes: 0x2c3a22 });
      // The beard: long locks that taper to the belt, and a moustache over them.
      const lock = (x: number, w: number, end: number, out: number, c: number): void =>
        strand(k, [[x * 0.8, -0.028, 0.052 - Math.abs(x) * 0.5], [x, -0.075, 0.068 - Math.abs(x) * 0.3], [x * 1.05, -0.12 + end * 0.2, 0.082 + out], [x * 0.7, end * 0.8, 0.076 + out], [x * 0.35, end, 0.066 + out]], [w * 0.7, w, w, w * 0.62, 0.003], c, { flat: 0.75, sides: 7 });
      lock(0, 0.031, -0.27, 0.004, shade(BEARD, 1.05));
      both((s) => {
        lock(s * 0.032, 0.025, -0.225, 0, s > 0 ? BEARD : shade(BEARD, 0.94));
        lock(s * 0.056, 0.019, -0.165, -0.014, shade(BEARD, 0.9));
        strand(k, [[s * 0.003, -0.034, 0.073], [s * 0.03, -0.042, 0.072], [s * 0.056, -0.072, 0.06], [s * 0.064, -0.11, 0.058]], [0.01, 0.012, 0.009, 0.002], shade(BEARD, 1.14), { flat: 0.8, side: [0, 1, 0] });
        strand(k, [[s * 0.06, 0.03, 0.03], [s * 0.074, -0.03, 0.026], [s * 0.078, -0.1, 0.03]], [0.014, 0.016, 0.004], BEARD, { side: [0, 0, 1] });
      });
      hood(k, DEEP, shade(MOSS, 1.15), { w: 0.088, h: 0.098, deep: 0.165, front: 0.05, droop: 0.05 });
      // A wreath of leaves and red berries.
      for (let i = 0; i < 11; i++) {
        const a = (i - 5) * 0.32;
        k.group({ x: Math.sin(a) * 0.092, y: 0.038 + Math.cos(a) * 0.028, z: 0.012 + Math.cos(a) * 0.058, ry: a, rz: Math.PI + (i % 2 ? 0.5 : -0.5), rx: -0.35 }, () => leaf(k, 0.052, 0.015, LEAVES[i % 5]!));
        if (i % 3 === 1) k.add(shape.ball(0.0095, 6), 0xd6402f, { x: Math.sin(a) * 0.094, y: 0.042 + Math.cos(a) * 0.028, z: 0.02 + Math.cos(a) * 0.062, shine: 0.3 });
      }
    });
  },
  trunk(k, m, dress) {
    const { waist, chest, shoulder, unit: u, lean = 0 } = m;
    k.add(sweep([{ at: [0, waist.y - 0.02, 0], w: waist.w * 1.02, h: waist.h * 1.02 }, { at: [0, waist.y + 0.02, 0], w: waist.w * 1.03, h: waist.h * 1.03 }, { at: [0, chest.y, lean], w: chest.w, h: chest.h }, { at: [0, shoulder.y, lean], w: chest.w * 0.95, h: chest.h * 0.9 }, { at: [0, shoulder.y + 0.036 * u, lean * 1.3], w: 0.045 * u, h: 0.04 * u }], { sides: 14, ends: ["open", "open"], square: 2.3 }), MOSS);
    belt(k, m, dress.belt, 14);
    // A pouch, a horn of herbs and the rope's end.
    k.add(shape.ball(0.026, 8), LEATHER, { x: -waist.w * 0.95, y: waist.y - 0.034, z: 0.045, s: [0.9, 1.15, 0.8] });
    k.add(lathe([[0.012, 0.012], [0.016, 0.02]], 7), GOLD, { x: -waist.w * 0.95, y: waist.y - 0.024, z: 0.046, shine: 0.7 });
    for (const x of [0.012, 0.03]) strand(k, [[x, waist.y, waist.h * 1.1], [x + 0.008, waist.y - 0.06, waist.h * 1.42], [x + 0.004, waist.y - 0.115, waist.h * 1.62]], [0.0065, 0.0055, 0.009], 0xd9c08a, { flat: 1, sides: 5 });
  },
  hand(k, m, at, from) {
    sleeve(k, m, at, from, MOSS, shade(DEEP, 0.85), { wide: 0.056, drop: 0.07 });
    fist(k, SKIN, 0.031 * m.unit, at, 8);
  },
  foot(k, _m, [x, y, z]) {
    k.add(sweep([{ at: [x, y - 0.026, z - 0.01], w: 0.03, h: 0.022 }, { at: [x * 1.05, y - 0.026, z + 0.05], w: 0.034, h: 0.022 }, { at: [x * 1.1, y - 0.034, z + 0.095], w: 0.024, h: 0.014 }], { sides: 8, ends: [0.01, 0.012] }), shade(LEATHER, 0.95));
  },
};

const KIT: EquipmentSet = {
  gait: { walk: "march", strike: "chop", shoot: "cast", stride: 0.5 },
  stance: { twist: -0.1, handR: [-0.42, -0.36, 0.58], handL: [0.14, -0.42, 0.56], elbowR: [-0.8, -0.5, -0.5], elbowL: [1, -0.5, -0.3], feet: { left: 0.03, right: -0.02 } },
  dress: () => ({ sleeve: MOSS, cuff: MOSS }),
  covers: "hair",
  robe: true,
  wide: true,
  chest(k, f) {
    const { m, banner } = f;
    cloak(k, m, { colour: banner, trim: LEAVES[2], edge: 0.09, lining: DEEP, crest: { outline: CREST.tree, colour: GOLD, at: 0.55, size: 0.062 }, wide: 1.7, foot: 0.06, out: 0.125, torn: 0.03 });
    cape(k, m, DEEP, DEEP, { low: 0.035, torn: 0.012 });
    // Two rows of leaves over the shoulders, gold where they are tied.
    const [w, d, y] = [m.shoulder.x + 0.04 * m.arm, m.chest.h, m.shoulder.y];
    for (const [n, r, up, long] of [[16, 1.02, -0.012, 0.075], [13, 0.78, 0.026, 0.062]] as const) for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      k.group({ x: Math.sin(a) * w * r, y: y + up * m.unit, z: Math.cos(a) * d * 1.42 * r, ry: a, rx: -0.3, rz: i % 2 ? 0.16 : -0.12 }, () => leaf(k, long, 0.023, LEAVES[(i * 3 + n) % 5]!));
    }
    k.add(lathe([[0.022, 0], [0.018, 0.012], [0.006, 0.018]], 10, { ends: ["open", 0.002] }), GOLD, { x: 0.072, y: y + 0.004, z: d * 1.32, rx: Math.PI / 2, shine: 0.85 });
  },
  leg: (k, f, side) => gown(k, f, side, { wide: 1.8, deep: 1.85, hem: (a) => (Math.round(a * 5) % 2 ? 0.012 : 0), colour: (t, a) => (t > 0.94 ? shade(DEEP, 0.85) : a < 0.36 ? shade(MOSS, 1.2) : MOSS) }),
  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.014;
    // A gnarled shaft with a vine round it.
    strand(k, [[0.006, foot, 0.004], [-0.007, foot * 0.55, 0], [0.004, -0.02, 0], [-0.005, 0.12, 0.005], [0.003, 0.25, 0], [0, 0.32, 0]], [0.012, 0.0145, 0.013, 0.0155, 0.0135, 0.018], WOOD, { flat: 1, sides: 7 });
    const vine = Array.from({ length: 15 }, (_, i): V3 => { const t = i / 14; const a = t * 11; return [Math.sin(a) * 0.018, 0.05 + t * 0.25, Math.cos(a) * 0.018]; });
    strand(k, vine, vine.map(() => 0.0042), DEEP, { flat: 1, sides: 4, side: [0, 1, 0] });
    for (const i of [2, 6, 10]) k.group({ x: vine[i]![0], y: vine[i]![1], z: vine[i]![2], ry: i * 0.8, rz: 0.9 }, () => leaf(k, 0.045, 0.014, LEAVES[i % 5]!));
    k.add(lathe([[0.02, -0.014], [0.023, 0], [0.02, 0.014]], 8, { ends: ["open", "open"] }), GOLD, { y: 0.318, shine: 0.85 });
    k.group({ y: 0.33 }, () => {
      both((s) => {
        // One beam that sweeps out and up, and three points on it.
        const beam: V3[] = [[s * 0.004, -0.01, 0], [s * 0.05, 0.022, -0.012], [s * 0.112, 0.07, -0.01], [s * 0.135, 0.15, 0.002], [s * 0.105, 0.222, 0.016]];
        strand(k, beam, [0.016, 0.016, 0.0135, 0.0105, 0.003], ANTLER, { flat: 0.9, side: [0, 0, 1], shine: 0.15 });
        for (const [i, to, w] of [[1, [s * 0.052, 0.098, 0.03], 0.0105], [2, [s * 0.178, 0.098, 0.018], 0.01], [3, [s * 0.186, 0.198, 0.014], 0.0085], [3, [s * 0.075, 0.172, 0.022], 0.008]] as const) {
          const [a, b] = [beam[i]!, to as unknown as V3];
          strand(k, [a, [(a[0] + b[0]) / 2 + s * 0.008, (a[1] + b[1]) / 2 - 0.008, (a[2] + b[2]) / 2], b], [w, w * 0.85, 0.002], ANTLER, { flat: 0.9, side: [0, 0, 1], shine: 0.15 });
        }
      });
      k.part("spark", [0, 0.082, 0], () => k.add(shape.rock(0.03, 1), 0xa6ff6a, { y: 0.082, glow: true }));
      k.add(shape.cone(0.012, 0.05, 6), DARK_LEATHER, { y: 0.028 });
    });
  },
};

export const thorne: Finished = { gait: { ...KIT.gait, own: { walk: flowing(KIT.gait, 0.2) } }, build: (k, banner) => soldier(k, BODY, KIT, banner) };

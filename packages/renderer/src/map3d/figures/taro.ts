// Taro, the assassin (docs/art/models-3d.md, F): a lean lizard man in black leather, hood and mask over his face, a wavy blade
// wet with green poison, and a long scarf in the owner's colour.
import { type Kit, shape } from "../kit";
import { lathe, plate, type Ring, sheet, sweep, type V3 } from "../shapes";
import { bareFoot, belt, eye, inHead, mix, tail } from "./body";
import type { Finished } from "./finished";
import { hood, person, strand } from "./persons";
import { both, type EquipmentSet, fist, GOLD, limb, type Race, shade, soldier } from "./soldier";

const SCALE = 0x7cc05a;
const BELLY = 0xc9cf8c;
const BLACK = 0x5d5674;
const DEEP = 0x494460;
const STRAP = 0x93683f;
const POISON = 0x9dff3c;
const HALF = Math.PI / 2;

export const BODY: Race = {
  m: person(1.14, { hip: { x: 0.052, y: 0.206 }, shoulder: { x: 0.098, y: 0.37 }, lean: 0.034, reach: 0.186, chest: { y: 0.33, w: 0.09, h: 0.068 }, waist: { y: 0.252, w: 0.064, h: 0.052 }, head: { y: 0.452, z: 0.08, r: 0.064 }, arm: 1, leg: 1.05 }),
  skin: SCALE,
  cloth: { legs: BLACK, boots: DEEP, belt: STRAP },
  head(k, m) {
    inHead(k, m, () => {
      k.add(sweep([{ at: [0, -0.06, -0.01], w: 0.044, h: 0.044 }, { at: [0, -0.02, 0], w: 0.06, h: 0.06 }, { at: [0, 0.022, 0], w: 0.06, h: 0.06 }, { at: [0, 0.05, -0.004], w: 0.044, h: 0.046 }], { sides: 10, ends: [0.004, 0.01] }), SCALE);
      k.group({ rx: 0.5 }, () => k.add(sweep([{ at: [0, -0.15, -0.02], w: 0.05 }, { at: [0, -0.03, -0.008], w: 0.044 }], { sides: 8, ends: ["open", "open"] }), BLACK));
      // A black cloth over the whole snout, tied behind; the nose shows as a ridge.
      k.add(sweep([{ at: [0, -0.026, 0.02], w: 0.062, h: 0.046 }, { at: [0, -0.028, 0.078], w: 0.045, h: 0.036 }, { at: [0, -0.031, 0.132], w: 0.032, h: 0.027 }], { sides: 10, ends: ["open", 0.014], square: 2.5 }), DEEP);
      k.add(sweep([{ at: [0, 0.004, 0.058], w: 0.05, h: 0.012 }, { at: [0, 0.0, 0.1], w: 0.034, h: 0.011 }], { sides: 8, ends: ["open", 0.004] }), (_x, _y, z) => (z > 0.09 ? shade(DEEP, 1.4) : SCALE));
      both((s) => {
        eye(k, s, [0.04, 0.02, 0.052], 0xffdf3a, 0.0175);
        k.add(shape.box(0.005, 0.026, 0.01), 0x17150f, { x: s * 0.042, y: 0.02, z: 0.067, ry: s * 0.2 });
        strand(k, [[s * 0.014, 0.034, 0.075], [s * 0.04, 0.044, 0.062], [s * 0.062, 0.036, 0.036]], [0.006, 0.009, 0.004], shade(SCALE, 0.8), { flat: 1, side: [0, 1, 0] });
      });
      hood(k, BLACK, GOLD, { w: 0.081, h: 0.084, front: 0.03, deep: 0.13, peak: 0.03, droop: 0.05 });
      // Gold-tipped spines break through the hood.
      for (const [y, z, h] of [[0.096, 0.014, 0.062], [0.09, -0.034, 0.075], [0.058, -0.078, 0.064]] as const) k.add(shape.cone(0.019, h, 5), (_x, py) => (py > 0 ? GOLD : 0xc7b756), { y, z, rx: -0.35 - (0.03 - z) * 8, s: [0.45, 1, 1.2], shine: 0.4 });
    });
  },
  trunk(k, m, dress) {
    const { waist, chest, shoulder, unit: u, lean = 0 } = m;
    k.add(sweep([{ at: [0, waist.y - 0.024, 0], w: waist.w * 1.1, h: waist.h * 1.1 }, { at: [0, waist.y, 0], w: waist.w, h: waist.h }, { at: [0, waist.y + 0.045, lean * 0.6], w: waist.w * 1.14, h: waist.h * 1.12 }, { at: [0, chest.y, lean], w: chest.w, h: chest.h }, { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.94, h: chest.h * 0.86 }, { at: [0, shoulder.y + 0.034 * u, lean * 1.4], w: 0.044 * u, h: 0.042 * u }], { sides: 14, ends: ["open", "open"], square: 2.3 }), BLACK, { shine: 0.3 });
    // Leather plates down the front, laced in brown.
    for (let i = 0; i < 3; i++) {
      const y = chest.y + 0.03 - i * 0.038;
      const h = (i === 2 ? waist.h * 1.2 : chest.h * 1.03) + lean * (1 - i * 0.22) + 0.012;
      k.add(sheet([[[-0.052 + i * 0.006, y + 0.016, h - 0.012], [0, y + 0.02, h + 0.006], [0.052 - i * 0.006, y + 0.016, h - 0.012]], [[-0.046 + i * 0.006, y - 0.018, h - 0.008], [0, y - 0.027, h + 0.012], [0.046 - i * 0.006, y - 0.018, h - 0.008]]].reverse() as unknown as V3[][], 0.007), shade(BLACK, 1.28), { shine: 0.35 });
    }
    belt(k, m, dress.belt, 14, GOLD);
    // Two bottles of poison shine at the belt, and gold-tipped spines go down the back.
    both((s) => {
      k.add(sweep([{ at: [s * waist.w * 0.62, waist.y - 0.064, waist.h * 1.02], w: 0.017 }, { at: [s * waist.w * 0.62, waist.y - 0.034, waist.h * 1.0], w: 0.0185 }, { at: [s * waist.w * 0.62, waist.y - 0.022, waist.h * 0.98], w: 0.008 }], { sides: 7, ends: [0.007, 0] }), POISON, { glow: true });
      k.add(lathe([[0.0105, -0.008], [0.0105, 0.008]], 6), GOLD, { x: s * waist.w * 0.62, y: waist.y - 0.016, z: waist.h * 0.98, shine: 0.7 });
    });
    for (const [y, z, h] of [[shoulder.y + 0.0, -chest.h * 0.72 + lean, 0.07], [chest.y - 0.002, -chest.h * 0.92 + lean, 0.078], [waist.y + 0.042, -waist.h * 1.02 + lean * 0.5, 0.068]] as const) k.add(shape.cone(0.021, h, 5), (_x, py) => (py > 0 ? GOLD : SCALE), { y, z, rx: -1.15, s: [0.5, 1, 1.15], shine: 0.35 });
    both((s) => k.add(sweep([{ at: [s * waist.w * 1.0, waist.y - 0.056, 0.034], w: 0.018, h: 0.014 }, { at: [s * waist.w * 0.98, waist.y - 0.016, 0.03], w: 0.022, h: 0.017 }], { sides: 7, ends: [0.004, 0.004] }), STRAP));
  },
  hand(k, m, at, from) {
    limb(k, from, at, [[0.1, 0.033 * m.arm], [0.35, 0.037 * m.arm], [0.8, 0.028 * m.arm]], DEEP, 0.3, 9);
    for (const t of [0.28, 0.68]) k.add(sweep([{ at: mix(from, at, t - 0.05), w: (0.041 - t * 0.012) * m.arm }, { at: mix(from, at, t + 0.05), w: (0.041 - t * 0.012) * m.arm }], { sides: 9, ends: [0, 0] }), STRAP);
    fist(k, SCALE, 0.031 * m.unit, at, 8);
    // Claws of the free hand.
    if (at[0] > 0) for (let i = 0; i < 3; i++) k.add(shape.cone(0.0085, 0.036, 4), 0xefe5cb, { x: at[0] + (i - 1) * 0.02, y: at[1] + 0.002, z: at[2] + 0.044, rx: HALF + 0.3, ry: (i - 1) * 0.25 });
  },
  foot(k, m, ankle, knee) {
    bareFoot(k, m, ankle, knee, SCALE, { claw: 0xefe5cb, wide: 1.15, long: 1.15 });
    k.add(sweep([{ at: mix(ankle, knee, 0.3), w: 0.034 * m.leg }, { at: mix(ankle, knee, 0.65), w: 0.037 * m.leg }, { at: mix(ankle, knee, 1.02), w: 0.037 * m.leg }], { sides: 9, ends: [0.002, 0.012] }), DEEP, { shine: 0.3 });
    k.add(sweep([{ at: mix(ankle, knee, 0.44), w: 0.0385 * m.leg }, { at: mix(ankle, knee, 0.56), w: 0.0395 * m.leg }], { sides: 9, ends: [0, 0] }), STRAP);
  },
  extra(k, m) {
    const u = m.unit;
    tail(k, [[0, m.hip.y + 0.012, -0.034], [0, 0.155 * u, -0.11], [-0.004, 0.09 * u, -0.18], [-0.016, 0.055 * u, -0.255], [-0.036, 0.06 * u, -0.325], [-0.06, 0.09 * u, -0.38], [-0.07, 0.135 * u, -0.41]], 0.046 * u, (_x, _y, z, n) => (Math.floor(z * 26) % 3 === 0 ? BLACK : n.y < -0.5 ? BELLY : SCALE), 8);
  },
};

/** The scarf: wound round the neck, both ends flying behind. */
function scarf(k: Kit, m: Race["m"], banner: number): void {
  const u = m.unit;
  const [y, z] = [m.shoulder.y + 0.028 * u, 0.012];
  k.add(sweep(Array.from({ length: 15 }, (_, i): Ring => { const a = (i / 14) * Math.PI * 2; return { at: [Math.sin(a) * 0.07 * u, y + Math.cos(a) * -0.012 + Math.sin(a * 2) * 0.004, z + Math.cos(a) * 0.066 * u], w: 0.024 * u, h: 0.02 * u }; }), { sides: 7, ends: ["open", "open"], side: [0, 1, 0] }), banner);
  for (const [s, long, up] of [[1, 0.25, 0.034], [-1, 0.2, -0.03]] as const) {
    const at = (t: number, v: number): V3 => [s * (0.018 + t * 0.075) + Math.sin(t * 6 + s) * 0.012, y + up * t - t * t * 0.05 + Math.sin(t * 7.5 + s) * 0.016 + v * (0.02 + t * 0.026), z - 0.066 * u - t * long + v * 0.004];
    k.add(sheet([-1, 0, 1].map((v) => [0, 0.2, 0.4, 0.6, 0.8, 0.94, v === 0 ? 0.93 : 1].map((t) => at(t, v))), 0.006), banner);
  }
}

export const KIT: EquipmentSet = {
  gait: { walk: "march", strike: "thrust", level: 1 },
  stance: { twist: 0.3, handR: [-0.34, -0.4, 0.68], handL: [0.5, -0.5, 0.42], elbowR: [-1, -0.4, -0.3], elbowL: [1, -0.2, -0.5], feet: { left: -0.06, right: 0.07 } },
  dress: () => ({ sleeve: BLACK, cuff: BLACK }),
  covers: "hair",
  chest(k, f) {
    const { m, banner } = f;
    scarf(k, m, banner);
    // A strap across the breast with three throwing knives.
    const [h, y0, y1] = [m.chest.h * 1.12, m.shoulder.y + 0.012, m.waist.y + 0.018];
    const at = (t: number): V3 => [-0.082 + t * 0.15, y0 + (y1 - y0) * t, h * (0.55 + 0.5 * Math.sin(Math.min(1, t * 1.25) * HALF)) - t * t * 0.022 + 0.004];
    k.add(sheet([[-0.014, 0], [0.014, 0]].map(([d]) => [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): V3 => { const p = at(t); return [p[0] + d! * 0.7, p[1] + d!, p[2] + 0.004]; })), 0.006), STRAP);
    for (const t of [0.34, 0.54, 0.74]) {
      const p = at(t);
      k.group({ x: p[0], y: p[1], z: p[2] + 0.009, rz: 0.75 }, () => {
        k.add(plate([[-0.007, -0.03], [0, -0.042], [0.007, -0.03], [0.007, 0.006], [-0.007, 0.006]], 0.005), 0xc6cfd8, { shine: 0.9 });
        k.add(lathe([[0.005, 0.006], [0.0055, 0.03]], 5), GOLD, { shine: 0.8 });
      });
    }
    both((s) => k.add(sweep([{ at: [0, -0.026, 0], w: 0.048, h: 0.05 }, { at: [0, 0.004, 0], w: 0.046, h: 0.048 }, { at: [0, 0.028, 0], w: 0.026, h: 0.028 }], { sides: 9, ends: ["open", 0.008] }), DEEP, { x: s * m.shoulder.x * 1.04, y: m.shoulder.y + 0.006, rz: -s * 0.4, shine: 0.35 }));
    // Scales of leather with gold edges over both shoulders, a spine on each.
    both((s) => k.group({ x: s * m.shoulder.x * 1.06, y: m.shoulder.y + 0.012, z: m.shoulder.z ?? 0, rz: -s * 0.42 }, () => {
      for (let i = 1; i >= 0; i--) k.add(sweep([{ at: [0, -0.034 - i * 0.026, 0], w: 0.057, h: 0.061 }, { at: [0, -0.025 - i * 0.026, 0], w: 0.057, h: 0.061 }, { at: [0, 0.002 - i * 0.024, 0], w: 0.053, h: 0.057 }, { at: [0, 0.028 - i * 0.02, 0], w: 0.028, h: 0.031 }], { sides: 10, ends: ["open", 0.008] }), (_x, y) => (y < -0.0245 - i * 0.026 ? GOLD : i ? BLACK : shade(BLACK, 1.2)), { shine: 0.35, crisp: true });
      k.add(shape.cone(0.0165, 0.07, 6), GOLD, { x: s * 0.012, y: 0.058, rz: -s * 0.3, shine: 0.7 });
    }));
  },
  leg(k, f, side) {
    // Torn strips of leather from the belt, the owner's cloth among them.
    const { waist, unit: u } = f.m;
    k.soft((_x, y) => Math.min(1, Math.max(0, (waist.y - y) / 0.09)) * 0.85, () => {
      for (const [a0, a1, long, c] of [[0.05, 0.62, 0.125, f.banner], [0.6, 1.3, 0.09, BLACK], [1.28, 2.05, 0.1, DEEP], [2.05, 2.75, 0.115, BLACK]] as const) {
        const row = (t: number): V3[] => [a0, (a0 + a1) / 2, a1].map((a, i): V3 => [side * Math.sin(a) * waist.w * (1.08 + t * 0.3), waist.y - 0.004 - t * long * u * (i === 1 ? 1.14 : 0.9), Math.cos(a) * waist.h * (1.1 + t * 0.46)]);
        const rows = [1, 0.5, 0].map(row);
        k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.005), c);
      }
    });
  },
  weapon(k) {
    // A blade like a flame, its edges dripping.
    k.group({ rx: 0.42, rz: 0.34, ry: 0.35 }, () => {
      const n = 11;
      const wave = (t: number): number => Math.sin(t * 11) * 0.0125 * (1 - t * 0.5);
      const side = (s: number, w: number): V3[] => Array.from({ length: n }, (_, i): V3 => { const t = i / (n - 1); return [wave(t) + s * w * (1 - t ** 2.5), 0.045 + t * 0.27, 0]; });
      k.add(sweep(Array.from({ length: n }, (_, i): Ring => { const t = i / (n - 1); return { at: [wave(t), 0.045 + t * 0.27, 0], w: 0.023 * (1 - t ** 2.5) + 0.001, h: 0.0075 * (1 - t ** 3) + 0.001 }; }), { sides: 4 }), 0x9fb0a8, { facet: true, shine: 0.9 });
      for (const s of [-1, 1]) k.add(sweep(side(s, 0.0225).slice(1).map((at): Ring => ({ at, w: 0.0052 })), { sides: 4, ends: [0.002, 0.003] }), POISON, { glow: true });
      k.add(shape.ball(0.0095, 6), POISON, { x: 0.012, y: 0.085, z: 0.006, s: [0.8, 1.6, 0.8], glow: true });
      k.add(shape.ball(0.007, 6), POISON, { x: -0.022, y: 0.142, s: [0.8, 1.7, 0.8], glow: true });
      strand(k, [[-0.045, 0.058, 0], [-0.024, 0.04, 0], [0.024, 0.04, 0], [0.045, 0.022, 0]], [0.005, 0.0105, 0.0105, 0.005], GOLD, { flat: 1, side: [0, 1, 0], shine: 0.85 });
      k.add(lathe([[0.0115, -0.04], [0.0125, 0.034]], 7), STRAP);
      k.add(shape.ball(0.0165, 7), GOLD, { y: -0.05, shine: 0.85 });
    });
  },
};

export const taro: Finished = { gait: KIT.gait, build: (k, banner) => soldier(k, BODY, KIT, banner) };

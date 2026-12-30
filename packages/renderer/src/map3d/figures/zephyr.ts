// Zephyr, the warrior mage (docs/art/models-3d.md, F): steel on the right side, a robe on the left; a sword in the right
// hand and a spell in the left one, which casts by a motion of its own.
import { shape } from "../kit";
import { curve, LOOSE } from "../motion";
import type { Pose } from "../rig";
import { lathe, type Ring, sheet, sweep, type V3 } from "../shapes";
import { belt, inHead, mix } from "./body";
import type { Finished } from "./finished";
import { CREST, hair } from "./hero-form";
import { flowing } from "./hero-kit-14";
import { cloak, face, gown, openHand, person, sleeve, strand } from "./persons";
import { both, cap, DARK_LEATHER, DARK_STEEL, type EquipmentSet, fist, GOLD, LEATHER, type Measures, type Race, shade, soldier, STEEL } from "./soldier";

const SKIN = 0xe2b48c;
const HAIR = 0x5a4038;
const TEAL = 0x4f97a8;
const PALE = 0xb4d6de;
const PLATE = 0xb4bfca;
const SPELL = 0x9fe8ff;
const HALF = Math.PI / 2;

/** A piece of the trunk's surface, `out` larger, from angle `a0` to `a1` (0 in front, less than 0 to the right). */
const shell = (m: Measures, out: number, a0: number, a1: number, cols: number, low = 0): V3[][] => {
  const { waist: w, chest: c, shoulder: s } = m;
  const rings: [number, number, number][] = [[w.y + low, w.w * 1.04, w.h * 1.04], [w.y + 0.04, w.w * 1.06, w.h * 1.1], [c.y, c.w, c.h * 1.06], [c.y + 0.03, c.w * 1.01, c.h * 1.03], [s.y + 0.012, c.w * 0.9, c.h * 0.82]];
  return rings.map(([y, rw, rh]) => Array.from({ length: cols }, (_, i): V3 => { const a = a0 + ((a1 - a0) * i) / Math.max(1, cols - 1); return [Math.sin(a) * rw * out, y, Math.cos(a) * rh * out + 0.002]; }));
};

const BODY: Race = {
  m: person(1.21, { shoulder: { x: 0.1 }, head: { y: 0.476, z: 0.014, r: 0.067 }, chest: { w: 0.092, h: 0.066 }, waist: { w: 0.07, h: 0.054 } }),
  skin: SKIN,
  cloth: { legs: DARK_STEEL, boots: LEATHER, belt: DARK_LEATHER },
  head(k, m) {
    inHead(k, m, () => {
      face(k, SKIN, { jaw: 1.15, brows: HAIR, tilt: -0.1, thick: 1.2, eyes: 0x23506a, ears: "round", lips: 0xa8664e });
      // A short pointed beard; hair swept up and back, a white lock in it.
      strand(k, [[0, -0.058, 0.05], [0, -0.084, 0.058], [0, -0.112, 0.056]], [0.02, 0.018, 0.003], HAIR, { flat: 0.7 });
      hair(k, [{ at: [0, -0.12, -0.05], w: 0.045, h: 0.022 }, { at: [0, -0.07, -0.04], w: 0.06, h: 0.036 }, { at: [0, -0.01, -0.024], w: 0.069, h: 0.051 }, { at: [0, 0.036, -0.014], w: 0.0725, h: 0.063 }, { at: [0, 0.07, -0.012], w: 0.062, h: 0.066 }, { at: [0, 0.092, -0.014], w: 0.034, h: 0.042 }], HAIR, { sides: 18, steps: 7, depth: 0.09, tips: 0.024 });
      for (let i = 0; i < 7; i++) {
        const x = (i - 3) * 0.018;
        const c = i === 4 ? 0xeef2f4 : i % 2 ? HAIR : shade(HAIR, 1.22);
        strand(k, [[x, 0.052, 0.052 - Math.abs(x) * 0.3], [x * 1.15, 0.094 - Math.abs(x) * 0.25, 0.034], [x * 1.25, 0.112 - Math.abs(x) * 0.45, -0.014], [x * 1.3, 0.09 - Math.abs(x) * 0.3, -0.068], [x * 1.25, 0.046 - (i % 2) * 0.014, -0.104]], [0.009, 0.0165, 0.018, 0.0145, 0.002], c, { flat: 0.8 });
      }
      k.add(sweep(Array.from({ length: 17 }, (_, i): Ring => { const a = (i / 16) * Math.PI * 2; return { at: [Math.sin(a) * 0.0765, 0.037 - Math.cos(a) * 0.002, Math.cos(a) * 0.0725 - 0.006], w: 0.0065 }; }), { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
      k.add(shape.gem(0.012), SPELL, { y: 0.039, z: 0.071, s: [0.8, 1.2, 0.6], glow: true });
    });
  },
  trunk(k, m, dress) {
    const { waist, shoulder, unit: u, chest } = m;
    k.add(sweep([{ at: [0, waist.y - 0.02, 0], w: waist.w, h: waist.h }, { at: [0, waist.y + 0.03, 0], w: waist.w, h: waist.h * 1.03 }, { at: [0, chest.y, 0.003], w: chest.w * 0.97, h: chest.h }, { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.93, h: chest.h * 0.86 }, { at: [0, shoulder.y + 0.04 * u, 0], w: 0.044 * u, h: 0.042 * u }], { sides: 14, ends: ["open", "open"], square: 2.2 }), TEAL);
    // Half a breastplate, its edges gold.
    k.add(sheet(shell(m, 1.09, -Math.PI, 0.16, 11), 0.008), PLATE, { shine: 0.95 });
    for (const a of [0.16, -Math.PI]) k.add(sweep(shell(m, 1.1, a, a, 1).map((r): Ring => ({ at: r[0]!, w: 0.008 })), { sides: 5, ends: [0.003, 0.003] }), GOLD, { shine: 0.85 });
    k.add(sweep(shell(m, 1.1, -Math.PI, 0.16, 11)[4]!.map((at): Ring => ({ at, w: 0.007 })), { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
    // The collar of the robe, folded over on the left.
    k.add(sheet([[[0.012, shoulder.y + 0.044, 0.046], [0.05, shoulder.y + 0.05, 0.02], [0.052, shoulder.y + 0.054, -0.024]], [[0.03, chest.y + 0.012, 0.078], [0.078, shoulder.y + 0.018, 0.04], [0.082, shoulder.y + 0.022, -0.03]]].reverse() as unknown as V3[][], 0.006), PALE);
    belt(k, m, dress.belt, 14, GOLD);
  },
  hand(k, m, at, from) {
    if (at[0] > 0) {
      sleeve(k, m, at, from, TEAL, PALE, { wide: 0.066, drop: 0.075, to: 0.8 });
      openHand(k, SKIN, 0.03 * m.unit, at, 1, 0.35);
      return;
    }
    k.add(sweep([{ at: mix(from, at, 0.05), w: 0.034 * m.arm }, { at: mix(from, at, 0.3), w: 0.041 * m.arm }, { at: mix(from, at, 0.74), w: 0.031 * m.arm }, { at: mix(from, at, 0.8), w: 0.039 * m.arm }], { sides: 10, ends: ["open", 0] }), PLATE, { shine: 0.95 });
    k.add(sweep([{ at: mix(from, at, 0.24), w: 0.043 * m.arm }, { at: mix(from, at, 0.32), w: 0.0435 * m.arm }], { sides: 10, ends: [0, 0] }), GOLD, { shine: 0.85 });
    fist(k, shade(PLATE, 0.8), 0.033 * m.unit, at, 8);
  },
  foot(k, m, ankle, knee) {
    const [x, y, z] = ankle;
    const steel = x < 0;
    // The robe hides the left knee, which would come through it in a lunge.
    k.add(sweep([{ at: [x, y - 0.014, z], w: 0.03 * m.leg }, { at: mix(ankle, knee, steel ? 0.55 : 0.25), w: (steel ? 0.036 : 0.032) * m.leg }, { at: mix(ankle, knee, steel ? 0.98 : 0.4), w: (steel ? 0.036 : 0.03) * m.leg }], { sides: 9, ends: ["open", 0.01] }), steel ? PLATE : LEATHER, { shine: steel ? 0.95 : 0 });
    if (steel) k.add(cap(0.034, 0.034, 9), GOLD, { x: knee[0], y: knee[1], z: knee[2] + 0.028, rx: HALF, shine: 0.85 });
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => k.add(sweep([{ at: [0, 0.024, -0.034], w: 0.025, h: 0.023 }, { at: [0, 0.028, 0.004], w: 0.032, h: 0.028 }, { at: [0, 0.019, 0.045], w: 0.031, h: 0.019 }, { at: [0, 0.013, 0.07], w: 0.018, h: 0.012 }], { sides: 8, ends: [0.008, 0.008], square: 2.6 }), steel ? shade(PLATE, 0.88) : shade(LEATHER, 0.88), { shine: steel ? 0.9 : 0 }));
  },
};

/** The left hand gathers the light at the hip, then throws it. */
const shoot = (p: number): Pose => {
  const arm = curve(p, [[0, 0], [LOOSE * 0.75, 0.62], [LOOSE + 0.04, -0.5], [0.64, -0.45], [1, 0]]);
  const turn = curve(p, [[0, 0], [LOOSE * 0.75, 0.42], [LOOSE + 0.04, -0.5], [0.64, -0.44], [1, 0]]);
  const lean = curve(p, [[0, 0], [LOOSE * 0.75, -0.1], [LOOSE + 0.04, 0.17], [0.64, 0.14], [1, 0]]);
  return {
    body: { rx: lean },
    chest: { ry: turn },
    head: { ry: -turn * 0.8, rx: -lean * 0.6 },
    armL: { rx: arm, ry: -turn * 0.4 },
    foreL: { rx: curve(p, [[0, 0], [LOOSE * 0.75, -0.4], [LOOSE + 0.04, 0.3], [0.64, 0.28], [1, 0]]) },
    armR: { rx: lean * 1.6, rz: curve(p, [[0, 0], [LOOSE, -0.25], [1, 0]]) },
    spark: { s: curve(p, [[0, 1], [LOOSE * 0.9, 1.9], [LOOSE + 0.03, 0.3], [0.66, 0.3], [1, 1]]) },
    legL: { rx: -lean * 2 },
    legR: { rx: lean * 1.8 },
  };
};

const KIT: EquipmentSet = {
  gait: { walk: "march", strike: "slash", shoot: "cast", stride: 0.55, own: { shoot } },
  stance: { twist: 0.08, handR: [-0.5, -0.5, 0.42], handL: [0.3, -0.22, 0.68], elbowR: [-0.8, -0.5, -0.5], elbowL: [0.8, -1, -0.2], feet: { left: 0.03, right: -0.03 } },
  dress: () => ({ sleeve: TEAL, cuff: STEEL }),
  covers: "none",
  chest(k, f) {
    const { m, banner } = f;
    // A cloak over the left shoulder only.
    cloak(k, m, { colour: banner, trim: GOLD, lining: TEAL, crest: { outline: CREST.star, colour: PALE, at: 0.42, size: 0.075 }, top: 1.12, wide: 1.55, foot: 0.075, out: 0.1, blow: (t, a) => [0.032 * (1 - Math.abs(a)) + 0.02 * t, 0, -0.02] });
    k.add(sweep([{ at: [0.088, m.shoulder.y - 0.018, 0.05], w: 0.034, h: 0.018 }, { at: [0.118, m.shoulder.y + 0.012, 0.034], w: 0.05, h: 0.026 }, { at: [0.118, m.shoulder.y + 0.026, -0.024], w: 0.055, h: 0.024 }, { at: [0.09, m.shoulder.y + 0.018, -0.074], w: 0.045, h: 0.016 }], { sides: 9, ends: [0.01, 0.01] }), banner);
    k.add(lathe([[0.019, 0], [0.016, 0.01], [0.005, 0.015]], 10, { ends: ["open", 0.002] }), GOLD, { x: 0.074, y: m.shoulder.y - 0.02, z: m.chest.h * 1.08, rx: HALF, shine: 0.85 });
    // Three great plates on the right shoulder.
    k.group({ x: -m.shoulder.x * 1.08, y: m.shoulder.y + 0.014, rz: 0.42 }, () => {
      for (let i = 2; i >= 0; i--) k.add(sweep([{ at: [-i * 0.004, -0.024 - i * 0.026, 0], w: 0.064 - i * 0.004, h: 0.068 - i * 0.005 }, { at: [-i * 0.004, 0 - i * 0.022, 0], w: 0.061 - i * 0.004, h: 0.065 - i * 0.005 }, { at: [-i * 0.004, 0.028 - i * 0.022, 0], w: 0.04, h: 0.043 }], { sides: 12, ends: ["open", 0.012] }), i % 2 ? shade(PLATE, 0.86) : PLATE, { shine: 0.95 });
      k.add(sweep([{ at: [0, -0.029, 0], w: 0.067, h: 0.071 }, { at: [0, -0.018, 0], w: 0.068, h: 0.072 }], { sides: 12, ends: ["open", "open"] }), GOLD, { shine: 0.85 });
    });
  },
  leg(k, f, side) {
    const { m, banner } = f;
    if (side > 0) {
      gown(k, f, 1, { wide: 1.75, deep: 1.7, colour: (t, a) => (t > 0.94 ? PALE : a < 0.36 ? PALE : TEAL) });
      return;
    }
    // Plates over the thigh, cloth in the owner's colour beside them.
    const { waist } = m;
    k.soft((_x, y) => Math.min(1, Math.max(0, (waist.y - y) / 0.1)) * 0.9, () => {
      for (let i = 2; i >= 0; i--) {
        const row = (t: number): V3[] => [-0.15, 0.35, 0.85, 1.35, 1.85].map((a): V3 => [-Math.sin(a) * waist.w * (1.1 + t * 0.32 - i * 0.02), waist.y - 0.006 - t * 0.115 * m.unit, Math.cos(a) * waist.h * (1.14 + t * 0.42 - i * 0.02)]);
        k.add(sheet([row(0.3 * i), row(0.3 * i + 0.42)], 0.007), i % 2 ? shade(PLATE, 0.86) : PLATE, { shine: 0.95 });
      }
      const flap = (t: number): V3[] => [0, 0.5, 1].map((a): V3 => [-0.03 + a * 0.052, waist.y - t * 0.215 * m.unit, waist.h * (1.2 + t * 0.72) + (a === 0.5 ? 0.008 : 0)]);
      k.add(sheet([1, 0.88, 0.5, 0].map(flap), 0.006), (_x, y) => (y < waist.y - 0.19 * m.unit ? GOLD : banner), { crisp: true });
    });
  },
  weapon(k) {
    // A long fine blade with signs that shine.
    k.group({ rx: 0.24, rz: 0.24, ry: -0.35 }, () => {
      k.add(sweep([{ at: [0, 0.045, 0], w: 0.0235, h: 0.0085 }, { at: [0, 0.3, 0], w: 0.0195, h: 0.007 }, { at: [0, 0.385, 0], w: 0.002, h: 0.002 }], { sides: 4 }), 0xd4dee6, { facet: true, shine: 0.95 });
      for (const y of [0.095, 0.145, 0.195, 0.245]) k.add(shape.gem(0.0115), SPELL, { y, s: [0.8, 1.6, 1.25], glow: true });
      strand(k, [[-0.072, 0.066, 0], [-0.04, 0.042, 0], [0, 0.036, 0], [0.04, 0.042, 0], [0.072, 0.066, 0]], [0.007, 0.0105, 0.0135, 0.0105, 0.007], GOLD, { flat: 1, side: [0, 1, 0], shine: 0.85 });
      k.add(lathe([[0.0115, -0.05], [0.0125, 0.034]], 7), DARK_LEATHER);
      k.add(shape.ball(0.018, 8), GOLD, { y: -0.06, shine: 0.85 });
    });
  },
  left(k) {
    k.part("spark", [0.004, 0.066, 0.02], () => k.group({ x: 0.004, y: 0.066, z: 0.02 }, () => {
      k.add(shape.rock(0.034, 1), SPELL, { glow: true });
      both((s) => k.add(sheet([Array.from({ length: 11 }, (_, i): V3 => { const a = (i / 10) * 4.6; return [Math.cos(a) * 0.056, Math.sin(a) * 0.02 * s, Math.sin(a) * 0.052]; }), Array.from({ length: 11 }, (_, i): V3 => { const a = (i / 10) * 4.6; return [Math.cos(a) * 0.05, Math.sin(a) * 0.02 * s + 0.008, Math.sin(a) * 0.047]; })], 0.002), 0xd8f6ff, { glow: true, rz: s * 0.4 }));
    }));
  },
};

export const zephyr: Finished = { gait: { ...KIT.gait, own: { shoot, walk: flowing(KIT.gait, 0.25) } }, build: (k, banner) => soldier(k, BODY, KIT, banner) };

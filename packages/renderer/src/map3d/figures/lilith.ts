// Lilith, the witch (docs/art/models-3d.md, F): wild long hair, a spiked collar, a tight bodice over a very wide torn skirt in
// black and red, a crooked staff with a lantern, a raven on her shoulder.
import { type Kit, shape } from "../kit";
import { lathe, plate, type Ring, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import type { Finished } from "./finished";
import { hair } from "./hero-form";
import { flowing } from "./hero-kit-14";
import { cloak, face, gown, hoop, person, sleeve, strand } from "./persons";
import { both, type EquipmentSet, fist, type Fit, GOLD, type Race, shade, soldier } from "./soldier";

const SKIN = 0xecd2c6;
const HAIR = 0x7a3a68;
const BLACK = 0x453b50;
const RED = 0xc02c44;
const PINK = 0xff6ac8;
const BARK = 0x7d5d4e;
const HALF = Math.PI / 2;

const BODY: Race = {
  m: person(1.17, { hip: { y: 0.21 }, shoulder: { x: 0.08, y: 0.37 }, chest: { y: 0.334, w: 0.07, h: 0.058 }, waist: { y: 0.268, w: 0.047, h: 0.041 }, head: { y: 0.476, z: 0.014, r: 0.066 }, reach: 0.176, arm: 0.84 }),
  skin: SKIN,
  cloth: { legs: BLACK, boots: BLACK, belt: RED },
  head(k, m) {
    inHead(k, m, () => {
      face(k, SKIN, { jaw: 0.85, brows: 0x3a2434, tilt: -0.3, thick: 1.05, nose: 0.95, eyes: 0x3a1030, lips: 0xb01c3c, shadow: 0xa86a92 });
      // Hair parted in the middle that stands out wide and falls to the waist, one white lock in it.
      hair(k, [{ at: [0, -0.27, -0.125], w: 0.09, h: 0.026 }, { at: [0, -0.17, -0.105], w: 0.118, h: 0.044 }, { at: [0, -0.08, -0.084], w: 0.106, h: 0.064 }, { at: [0, -0.01, -0.056], w: 0.09, h: 0.078 }, { at: [0, 0.046, -0.016], w: 0.079, h: 0.072 }, { at: [0, 0.098, -0.014], w: 0.032, h: 0.038 }], HAIR, { sides: 22, steps: 8, depth: 0.17, tips: 0.05, light: 1.2 });
      both((s) => {
        strand(k, [[s * 0.006, 0.096, 0.022], [s * 0.046, 0.07, 0.04], [s * 0.077, 0.02, 0.026], [s * 0.09, -0.05, 0.022], [s * 0.112, -0.12, 0.036], [s * 0.106, -0.19, 0.06]], [0.013, 0.02, 0.02, 0.022, 0.02, 0.003], s > 0 ? 0xe6d6e4 : shade(HAIR, 1.2), { flat: 0.6 });
        for (let i = 0; i < 3; i++) {
          const a = 0.6 + i * 0.5;
          const [x, z] = [Math.sin(a), Math.cos(a)];
          const out = 0.15 + (i % 2) * 0.03;
          strand(k, [[s * x * 0.05, 0.068, z * 0.04 - 0.014], [s * x * 0.092, 0.016, z * 0.07 - 0.024], [s * x * out * 0.8, -0.07, z * 0.075 - 0.05], [s * x * out, -0.15 - i * 0.012, z * 0.07 - 0.07], [s * x * (out + 0.026), -0.215 - i * 0.02 + (i % 2) * 0.03, z * 0.09 - 0.088]], [0.024, 0.031, 0.033, 0.024, 0.003], i % 2 ? HAIR : shade(HAIR, 1.2), { flat: 0.6, side: [z, 0, -s * x] });
        }
      });
      // A thin crown of gold thorns.
      k.add(sweep(Array.from({ length: 13 }, (_, i): Ring => { const a = ((i / 12) * 2 - 1) * 1.9; return { at: [Math.sin(a) * 0.082, 0.05 + Math.cos(a) * 0.006, Math.cos(a) * 0.075 - 0.006], w: 0.006 }; }), { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
      for (let i = -2; i <= 2; i++) k.add(shape.cone(0.0085, i === 0 ? 0.06 : 0.042, 5), GOLD, { x: Math.sin(i * 0.42) * 0.082, y: i === 0 ? 0.084 : 0.074, z: Math.cos(i * 0.42) * 0.075 - 0.006, rx: 0.1, rz: -i * 0.14, shine: 0.85 });
      k.add(shape.gem(0.0115), RED, { y: 0.056, z: 0.076, s: [0.8, 1.2, 0.6], shine: 0.6 });
    });
  },
  trunk(k, m) {
    const { waist, chest, shoulder, unit: u } = m;
    k.add(sweep([{ at: [0, waist.y - 0.03, 0], w: waist.w * 1.2, h: waist.h * 1.2 }, { at: [0, waist.y, 0], w: waist.w, h: waist.h }, { at: [0, waist.y + 0.04, 0.002], w: waist.w * 1.12, h: waist.h * 1.12 }, { at: [0, chest.y, 0.006], w: chest.w * 0.98, h: chest.h * 1.08 }, { at: [0, chest.y + 0.018, 0.004], w: chest.w, h: chest.h * 1.02 }], { sides: 14, ends: ["open", 0.004], square: 2.1 }), (x, _y, z) => (z > 0 && Math.abs(x) < 0.022 ? RED : BLACK), { crisp: true });
    both((s) => k.add(shape.ball(0.034, 9), BLACK, { x: s * 0.03, y: chest.y + 0.006, z: chest.h * 0.66, s: [1, 0.9, 0.95] }));
    k.add(sweep([{ at: [0, chest.y + 0.012, 0.002], w: chest.w * 0.96, h: chest.h * 0.92 }, { at: [0, shoulder.y + 0.006, 0], w: chest.w * 0.94, h: chest.h * 0.78 }, { at: [0, shoulder.y + 0.034 * u, 0], w: 0.034 * u, h: 0.032 * u }], { sides: 12, ends: ["open", "open"] }), SKIN);
    // Gold lacing, and a belt to a point.
    for (let i = 0; i < 3; i++) both((s) => strand(k, [[-s * 0.018, waist.y + 0.016 + i * 0.02, waist.h * (1.1 + i * 0.14)], [s * 0.018, waist.y + 0.03 + i * 0.02, waist.h * (1.14 + i * 0.14)]], [0.0036, 0.0036], GOLD, { flat: 1, sides: 4, side: [0, 1, 0], shine: 0.6 }));
    k.add(sweep(Array.from({ length: 15 }, (_, i): Ring => { const a = (i / 14) * Math.PI * 2; return { at: [Math.sin(a) * waist.w * 1.14, waist.y + 0.003 - Math.max(0, Math.cos(a)) ** 4 * 0.024, Math.cos(a) * waist.h * (1.16 + Math.max(0, Math.cos(a)) ** 4 * 0.62)], w: 0.0085, h: 0.006 }; }), { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
  },
  hand(k, m, at, from) {
    sleeve(k, m, at, from, BLACK, RED, { wide: 0.068, drop: 0.15, to: 0.74, sides: 12 });
    fist(k, SKIN, 0.027 * m.unit, at, 8);
    // Long red nails on the free hand.
    if (at[0] > 0) for (let i = 0; i < 4; i++) strand(k, [[at[0] + (i - 1.5) * 0.013, at[1] + 0.006, at[2] + 0.02], [at[0] + (i - 1.5) * 0.02, at[1] + 0.02, at[2] + 0.052], [at[0] + (i - 1.5) * 0.022, at[1] + 0.012, at[2] + 0.076]], [0.0085, 0.007, 0.002], (_x, _y, z) => (z > at[2] + 0.055 ? RED : SKIN), { flat: 1, sides: 5 });
  },
  foot(k, _m, [x, y, z]) {
    k.add(sweep([{ at: [x, y - 0.024, z], w: 0.022, h: 0.02 }, { at: [x * 1.08, y - 0.028, z + 0.055], w: 0.023, h: 0.016 }, { at: [x * 1.12, y - 0.034, z + 0.11], w: 0.004, h: 0.005 }], { sides: 7, ends: [0.008, 0.006] }), RED);
  },
};

/** A raven, looking ahead from her left shoulder. */
function raven(k: Kit, { m }: Fit): void {
  const c = 0x4a4658;
  k.group({ x: m.shoulder.x * 1.75, y: m.shoulder.y + 0.056, z: 0.03, ry: 0.35, s: 1.4 }, () => {
    k.add(sweep([{ at: [0, 0.004, -0.05], w: 0.016, h: 0.013 }, { at: [0, 0.012, -0.012], w: 0.028, h: 0.027 }, { at: [0, 0.03, 0.02], w: 0.022, h: 0.022 }, { at: [0, 0.052, 0.03], w: 0.0185, h: 0.0185 }], { sides: 8, ends: [0.008, 0.014] }), c, { shine: 0.35 });
    k.add(sheet([[[-0.013, 0.008, -0.045], [0, 0.012, -0.045], [0.013, 0.008, -0.045]], [[-0.021, -0.014, -0.112], [0, -0.009, -0.118], [0.021, -0.014, -0.112]]], 0.004), shade(c, 0.9));
    both((s) => {
      k.add(sheet([[[s * 0.021, 0.034, 0.012], [s * 0.031, 0.012, 0.008]], [[s * 0.028, 0.022, -0.03], [s * 0.034, -0.004, -0.028]], [[s * 0.012, 0.008, -0.086], [s * 0.014, 0.002, -0.08]]], 0.005), shade(c, 1.2));
      k.add(shape.gem(0.005), 0xffd23c, { x: s * 0.0135, y: 0.053, z: 0.0425 });
      k.add(shape.cylinder(0.003, 0.003, 0.028, 4), GOLD, { x: s * 0.01, y: -0.022, z: 0.004 });
    });
    k.add(shape.cone(0.0088, 0.036, 5), GOLD, { y: 0.056, z: 0.062, rx: HALF + 0.12, shine: 0.4 });
  });
}

const KIT: EquipmentSet = {
  gait: { walk: "march", strike: "chop", shoot: "cast", stride: 0.5 },
  stance: { twist: -0.14, handR: [-0.62, -0.3, 0.5], handL: [0.5, -0.16, 0.56], elbowR: [-0.8, -0.6, -0.4], elbowL: [0.8, -1, -0.3], feet: { left: 0.03, right: -0.02 } },
  dress: () => ({ sleeve: BLACK, cuff: BLACK }),
  covers: "none",
  robe: true,
  wide: true,
  chest(k, f) {
    const { m, banner } = f;
    cloak(k, m, { colour: banner, trim: RED, edge: 0.06, lining: 0x8c2a48, top: 0.95, wide: 2.1, foot: 0.05, out: 0.155, fold: 0.022, torn: 0.035 });
    // The collar: a fan of long black points, red inside.
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = ((i / (n - 1)) * 2 - 1) * 1.55;
      const long = 0.115 - Math.abs(i - 3) * 0.012;
      k.group({ x: Math.sin(a) * 0.066, y: m.shoulder.y + 0.022, z: -Math.cos(a) * 0.056 - 0.002, ry: Math.PI - a }, () => k.group({ rx: 0.42 }, () => {
        k.add(plate([[-0.026, 0], [0.026, 0], [0.018, long * 0.5], [0, long], [-0.018, long * 0.5]], 0.007, 0.002), (_x, _y, _z, nrm) => (nrm.z < -0.5 ? RED : BLACK));
      }));
    }
    both((s) => k.add(shape.ball(0.034, 7), BLACK, { x: s * m.shoulder.x * 1.02, y: m.shoulder.y + 0.004, s: [1.05, 0.95, 1.05] }));
    k.add(shape.gem(0.014), PINK, { y: m.shoulder.y - 0.008, z: m.chest.h * 1.0, s: [0.8, 1.3, 0.6], glow: true });
    raven(k, f);
  },
  leg: (k, f, side) => gown(k, f, side, { wide: 3.35, deep: 3.6, bell: 0.55, fold: 0.1, cols: 13, hem: (a) => (Math.round((a / Math.PI) * 12) % 2 ? 0.03 : 0), colour: (t, a) => { const i = Math.floor((a / Math.PI) * 12); return i === 0 || i === 4 || i === 8 ? (t > 0.92 ? shade(RED, 0.75) : RED) : t > 0.92 ? RED : BLACK; } }),
  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.014;
    // A crooked branch that ends in a hook; a lantern swings from it.
    strand(k, [[0.014, foot, 0.006], [-0.012, foot * 0.68, 0], [0.014, foot * 0.34, 0.004], [0, 0, 0], [-0.012, 0.1, 0.002], [0.016, 0.19, 0], [-0.012, 0.275, 0], [0.004, 0.345, 0.006], [0.05, 0.38, 0.012], [0.094, 0.36, 0.016], [0.102, 0.315, 0.018]], [0.011, 0.014, 0.0125, 0.0135, 0.0155, 0.0135, 0.016, 0.015, 0.0125, 0.01, 0.003], BARK, { flat: 1, sides: 7 });
    strand(k, [[-0.014, 0.27, 0], [-0.05, 0.31, -0.006], [-0.054, 0.355, -0.004]], [0.011, 0.008, 0.002], BARK, { flat: 1 });
    strand(k, [[0.014, 0.185, 0], [0.046, 0.215, 0.012]], [0.009, 0.002], BARK, { flat: 1, sides: 5 });
    k.group({ x: 0.092, y: 0.262, z: 0.016 }, () => {
      hoop(k, 0.013, 0.0038, GOLD, { y: 0.054 }, 8);
      k.add(lathe([[0.034, 0.022], [0.02, 0.036], [0.005, 0.044]], 6, { ends: ["open", 0.002] }), GOLD, { shine: 0.85 });
      k.add(lathe([[0.02, -0.048], [0.034, -0.036], [0.034, -0.03]], 6, { ends: [0.008, 0] }), GOLD, { shine: 0.85 });
      for (let i = 0; i < 3; i++) k.add(shape.cylinder(0.0035, 0.0035, 0.056, 4), GOLD, { x: Math.cos((i * Math.PI * 2) / 3) * 0.031, y: -0.004, z: Math.sin((i * Math.PI * 2) / 3) * 0.031, shine: 0.6 });
      k.part("spark", [0, -0.004, 0], () => k.add(shape.rock(0.0255, 1), PINK, { y: -0.004, glow: true }));
    });
  },
};

export const lilith: Finished = { gait: { ...KIT.gait, own: { walk: flowing(KIT.gait, 0.18) } }, build: (k, banner) => soldier(k, BODY, KIT, banner) };

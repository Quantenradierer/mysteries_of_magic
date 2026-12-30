// Vane, the warlock (docs/art/models-3d.md, F): bent under a hood with great ram's horns, torn dark robes edged with green,
// violet skin, and a staff whose claws hold chaos fire.
import { type Kit, shape } from "../kit";
import type { Gait } from "../rig";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { inHead, ragged } from "./body";
import { CREST } from "./hero-form";
import { flowing } from "./hero-kit-14";
import { along, band, cloak, face, fineBoot, gown, HALF, openHand, panel, strand, trunkOf } from "./heroes-16";
import { both, type EquipmentSet, fist, GOLD, type Race, shade, soldier } from "./soldier";

const SKIN = 0x8a6cb4;
const ROBE = 0x675c92;
const DARK = 0x4a4268;
const GREEN = 0x43b583;
const HORN = 0xd8c7a0;
const IRON = 0x6a6478;

const BODY: Race = {
  m: { unit: 1.18, hip: { x: 0.052, y: 0.225 }, thigh: 0.095, shin: 0.086, shoulder: { x: 0.112, y: 0.418, z: 0.052 }, upper: 0.11, fore: 0.108, head: { y: 0.5, z: 0.105, r: 0.074 }, chest: { y: 0.365, w: 0.104, h: 0.08 }, waist: { y: 0.28, w: 0.084, h: 0.07 }, arm: 1.05, leg: 1.1, lean: 0.052 },
  skin: SKIN,
  cloth: { legs: ROBE, boots: DARK, belt: GREEN },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, brow: 0x2b2438, glow: 0xff5a3c, jaw: 0.72, nose: 1.35, tilt: -0.5, ears: 0, lips: 0x4a2f5c });
      // A thin beard from the chin.
      strand(k, [[0, -0.076, 0.036], [0.002, -0.115, 0.05], [-0.004, -0.17, 0.044]], 0.019, 0xc9c2d6, { flat: 0.6, sides: 7 });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s } = m;
    const l = m.lean!;
    trunkOf(k, [[w.y - 0.03, w.w * 1.1, w.h * 1.1], [w.y + 0.006, w.w, w.h, 0.004], [c.y - 0.01, c.w * 0.98, c.h, l * 0.6], [c.y + 0.03, c.w * 1.02, c.h * 1.04, l * 0.85], [s.y + 0.01, c.w * 0.96, c.h * 0.92, l], [s.y + 0.045, 0.05, 0.05, l * 1.4]], dress.tunic);
    band(k, w.y, [w.w * 1.08, w.h * 1.1], 0.015, dress.belt);
  },
  hand(k, m, at, from) {
    // Long, thin fingers with dark nails.
    if (at[0] > 0) openHand(k, SKIN, at, from, { size: 0.036, palm: [-0.35, 0.9, -0.2], curl: 1.25, side: 1 });
    else fist(k, SKIN, 0.034, at, 8);
    const on = along(at, from);
    k.add(sweep([{ at: on(0.9), w: 0.034 * m.arm }, { at: on(0.24), w: 0.062 * m.arm }], { sides: 10, ends: ["open", -0.05] }), ROBE);
    k.add(sweep([{ at: on(0.32), w: 0.06 * m.arm }, { at: on(0.22), w: 0.065 * m.arm }], { sides: 10, ends: ["open", "open"] }), GREEN);
  },
  foot: (k, m, ankle, knee, dress) => fineBoot(k, m, ankle, knee, { colour: dress.boots, toe: 0.012 }),
};
const GAIT: Gait = { walk: "march", strike: "chop", shoot: "cast", stride: 0.5 };

const SET: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.15, handR: [-0.42, -0.3, 0.62], handL: [0.46, 0.02, 0.66], elbowR: [-1, -0.6, -0.4], elbowL: [1, -0.9, -0.2], feet: { left: 0.03, right: -0.02 } },
  dress: () => ({ tunic: ROBE, sleeve: ROBE, cuff: ROBE }),
  covers: "hair",
  robe: true,
  head(k, f) {
    inHead(k, f.m, () => {
      // The hood: deep, its edge standing out round the face, its point falling back.
      const rim = (r: number, z: number, wide = 1): V3[] => Array.from({ length: 15 }, (_, i) => { const a = -2.5 + (i / 14) * 5; return [Math.sin(a) * r * wide, 0.002 + Math.cos(a) * r * 1.08 - 0.004, z - (1 - Math.cos(a)) * 0.012]; });
      k.add(sheet([rim(0.078, 0.066), rim(0.09, 0.052), rim(0.092, 0.01), rim(0.086, -0.04), rim(0.05, -0.088, 1.05), rim(0.012, -0.118)], 0.007), (_x, _y, z) => (z > 0.05 ? GREEN : ROBE), { crisp: true });
      strand(k, [[0, 0.03, -0.075], [0, 0.04, -0.12], [0.004, 0.005, -0.165], [0, -0.05, -0.17]], 0.034, ROBE, { flat: 0.8, sides: 8, root: 1.1 });
      // Ram's horns, ringed, each a full turn.
      both((s) => {
        const rings = Array.from({ length: 14 }, (_, i) => {
          const t = i / 13;
          const a = 1.75 - t * 5.1;
          const r = 0.064 - t * 0.026;
          return { at: [s * (0.07 + t * 0.075 + Math.sin(t * Math.PI) * 0.018), 0.052 + Math.sin(a) * r, -0.026 + Math.cos(a) * r] as V3, w: 0.0275 * (1 - t ** 1.6 * 0.93) * (i % 2 ? 1.07 : 0.94) };
        });
        k.add(sweep(rings, { sides: 8, ends: [0.004, 0.004], side: [1, 0, 0] }), (_x, y, z) => (y > 0.1 || z < -0.07 ? HORN : shade(HORN, 0.9)), { shine: 0.15 });
        k.add(lathe([[0.03, -0.008], [0.033, 0], [0.03, 0.008]], 9, { ends: ["open", "open"] }), GOLD, { x: s * 0.071, y: 0.108, z: -0.034, rz: HALF - s * 0.5, ry: s * 0.5, shine: 0.8 });
      });
    });
  },
  chest(k, { m, banner }) {
    const { waist: w, chest: c, shoulder: s } = m;
    // A torn cloak with the mark of a claw.
    cloak(k, m, { colour: ROBE, trim: GREEN, edge: 0.07, lining: DARK, wide: [0.115, 0.205], top: s.y - 0.05, long: s.y - 0.09, back: [0.114, 0.235], fold: 0.019, torn: 0.045, crest: { outline: CREST.claw, colour: GREEN, at: 0.62, size: 0.056 } });
    // A torn mantle in the owner's colour, its points hanging; spikes of iron over the shoulders.
    for (const [drop, wide, colour] of [[0.105, 1.6, shade(banner, 0.78)], [0.06, 1.42, banner]] as const) {
      const sides = 20;
      k.add(ragged(sweep([{ at: [0, s.y - drop, 0], w: c.w * wide, h: c.h * (wide + 0.05) }, { at: [0, s.y + 0.012, 0], w: c.w * (wide - 0.22), h: c.h * 1.18 }, { at: [0, s.y + 0.05, 0.014], w: 0.066, h: 0.064 }], { sides, ends: ["open", "open"] }), sides, 0.034), colour);
    }
    both((e) => {
      for (const [x, y, z, a] of [[0.08, 0.034, -0.01, 0.35], [0.118, 0.012, -0.004, 0.8]] as const) k.group({ x: e * x, y: s.y + y, z, rz: -e * a }, () => k.add(sweep([{ at: [0, 0, 0], w: 0.017 }, { at: [0, 0.035, 0.002], w: 0.011 }, { at: [0, 0.075, -0.012], w: 0.001 }], { sides: 6 }), IRON, { shine: 0.6 }));
    });
    k.add(lathe([[0.024, 0], [0.024, 0.008], [0.014, 0.014]], 10), GOLD, { y: s.y - 0.002, z: c.h * 1.24, rx: HALF, shine: 0.85 });
    k.add(shape.ball(0.012, 8), 0x8dffc0, { y: s.y - 0.002, z: c.h * 1.24 + 0.013, s: [1, 1, 0.6], glow: true });
    // Bottles and a small skull at the belt.
    k.add(shape.ball(0.022, 9), 0xe9dfc8, { x: 0.062, y: w.y - 0.034, z: w.h * 0.8 - m.lean! + 0.026, s: [1, 1, 1] });
    k.add(shape.box(0.02, 0.014, 0.016), 0xe9dfc8, { x: 0.064, y: w.y - 0.054, z: w.h * 0.8 - m.lean! + 0.034 });
    both((e) => k.add(shape.gem(0.006), 0x2a2430, { x: 0.063 + e * 0.009, y: w.y - 0.034, z: w.h * 0.8 - m.lean! + 0.046 }));
  },
  leg(k, { m }, side) {
    gown(k, m, side, { colour: (_x, y) => (y < 0.044 ? GREEN : shade(ROBE, 0.9)), wide: 0.155, deep: 0.15, folds: 6, fold: 0.07, torn: 0.026, hem: 0.012 });
    if (side > 0) panel(k, m, { colour: (_x, y) => (y < 0.05 ? GOLD : GREEN), half: 0.024, deep: 0.15 });
  },
  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.012;
    // A crooked staff of dark wood.
    k.add(sweep([{ at: [0.006, foot, 0.004], w: 0.011 }, { at: [-0.009, foot * 0.55, 0], w: 0.014 }, { at: [0, 0, 0], w: 0.0135 }, { at: [0.012, 0.14, -0.006], w: 0.0145 }, { at: [-0.004, 0.26, 0], w: 0.0135 }, { at: [0, 0.33, 0], w: 0.017 }], { sides: 8, ends: [0.003, 0] }), 0x7d5a4a);
    k.group({ y: 0.33 }, () => {
      k.add(lathe([[0.02, -0.022], [0.025, -0.01], [0.022, 0.008]], 9), GOLD, { shine: 0.8 });
      for (let i = 0; i < 4; i++) k.group({ ry: i * HALF + 0.78 }, () => k.add(sweep([{ at: [0, -0.004, 0.01], w: 0.011 }, { at: [0, 0.03, 0.05], w: 0.012 }, { at: [0, 0.085, 0.058], w: 0.009 }, { at: [0, 0.125, 0.034], w: 0.002 }], { sides: 5 }), IRON, { shine: 0.6 }));
      // The fire: red tongues round a yellow heart.
      k.part("spark", [0, 0.055, 0], () => {
        k.add(sweep([{ at: [0, 0.018, 0], w: 0.018 }, { at: [0, 0.05, 0], w: 0.034 }, { at: [0.004, 0.09, 0], w: 0.022 }, { at: [-0.002, 0.14, 0], w: 0.002 }], { sides: 8, ends: [0.01, 0] }), 0xffe27a, { glow: true });
        for (let i = 0; i < 6; i++) k.group({ ry: i * 1.047 }, () => strand(k, [[0, 0.02, 0.016], [0.008, 0.058, 0.04], [-0.006, 0.1, 0.03 + (i % 2) * 0.012], [0.008, 0.13 + (i % 2 ? 0.042 : 0), 0.022]], 0.017, (_x, y) => (y > 0.1 ? 0xff3d2a : 0xff8a2c), { flat: 0.7, glow: true }));
      });
    });
  },
};

export const vane = { gait: { ...GAIT, own: { walk: flowing(GAIT, 0.18) } }, build: (k: Kit, banner: number): void => soldier(k, BODY, SET, banner) };

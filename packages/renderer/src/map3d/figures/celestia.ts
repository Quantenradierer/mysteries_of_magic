// Celestia, the illusionist (docs/art/models-3d.md, F): elf ears, long rose hair, a dress of layered veils and a wand with a violet
// star. Her double image stands behind her shoulder: a pale twin that comes apart into ribbons of veil towards the ground, so
// it looks faint without any see-through material. It is still while she is, and steps away when she casts.
import { type Kit, shape } from "../kit";
import { add, curve, envelope, LOOSE, poseOf } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead, point } from "./body";
import { CREST, drape } from "./hero-form";
import { along, band, face, fineBoot, gown, HALF, openHand, strand, trunkOf } from "./heroes-16";
import { both, type EquipmentSet, fist, GOLD, type Race, shade, soldier } from "./soldier";

const SKIN = 0xf6d9c4;
const HAIR = 0xe893bd;
const WHITE = 0xf7f0f7;
const LILAC = 0xd3aee6;
const VIOLET = 0xa873c4;

const BODY: Race = {
  m: { unit: 1.14, hip: { x: 0.044, y: 0.25 }, thigh: 0.105, shin: 0.099, shoulder: { x: 0.092, y: 0.45 }, upper: 0.1, fore: 0.098, head: { y: 0.566, z: 0.014, r: 0.078 }, chest: { y: 0.4, w: 0.08, h: 0.062 }, waist: { y: 0.325, w: 0.056, h: 0.047 }, arm: 0.86, leg: 0.95 },
  skin: SKIN,
  cloth: { legs: WHITE, boots: LILAC, belt: VIOLET },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, brow: 0xb86a92, lips: 0xd0607e, eye: 0x6a3f8a, jaw: 0.86, nose: 0.75, lashes: true, ears: 0.075, neck: 0.025 });
      // Hair parted in the middle, falling in waves far down the back and before the shoulders.
      k.add(sweep([{ at: [0, -0.06, -0.034], w: 0.056, h: 0.034 }, { at: [0, -0.02, -0.022], w: 0.0715, h: 0.053 }, { at: [0, 0.03, -0.01], w: 0.076, h: 0.069 }, { at: [0, 0.064, -0.006], w: 0.064, h: 0.067 }, { at: [0, 0.087, -0.008], w: 0.034, h: 0.038 }], { sides: 14, ends: [0.004, 0.006] }), HAIR);
      both((s) => {
        strand(k, [[s * 0.006, 0.082, 0.034], [s * 0.044, 0.058, 0.052], [s * 0.069, 0.012, 0.032], [s * 0.072, -0.05, 0.03], [s * 0.066, -0.115, 0.046], [s * 0.078, -0.19, 0.046]], 0.0235, shade(HAIR, 1.06), { flat: 0.6, root: 0.7, side: [0, 0, 1], sides: 7 });
        strand(k, [[s * 0.03, 0.02, -0.066], [s * 0.05, -0.07, -0.078], [s * 0.036, -0.16, -0.088], [s * 0.058, -0.25, -0.092], [s * 0.04, -0.33, -0.108]], 0.034, HAIR, { flat: 0.6, sides: 7 });
      });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s } = m;
    trunkOf(k, [[w.y - 0.03, w.w * 1.2, w.h * 1.2], [w.y, w.w, w.h], [c.y - 0.02, c.w * 0.86, c.h * 0.94, 0.003], [c.y + 0.016, c.w * 0.98, c.h * 1.06, 0.006], [c.y + 0.036, c.w * 0.96, c.h * 0.96, 0.003]], dress.tunic);
    trunkOf(k, [[c.y + 0.02, c.w * 0.9, c.h * 0.86], [s.y + 0.002, c.w * 0.92, c.h * 0.7], [s.y + 0.034, 0.034, 0.034]], SKIN, { sides: 12 });
    band(k, c.y + 0.036, [c.w * 0.99, c.h * 1.0], 0.007, GOLD, 0.7);
  },
  hand(k, m, at, from) {
    if (at[0] > 0) openHand(k, SKIN, at, from, { size: 0.0285, palm: [0.1, 0.9, 0.3], way: [0.55, 0.3, 0.7], curl: 0.35, side: 1 });
    else fist(k, SKIN, 0.027, at, 8);
    const on = along(at, from);
    k.add(sweep([{ at: on(0.3), w: 0.026 * m.arm }, { at: on(0.2), w: 0.027 * m.arm }], { sides: 8, ends: ["open", "open"] }), GOLD, { shine: 0.8 });
    // A veil hangs from the forearm.
    const long = 0.15;
    const line = (t: number): V3[] => [0.22, 0.45, 0.7, 0.95, 1.2].map((u, i) => { const p = on(u); return [p[0] + Math.sign(at[0]) * t * 0.02 * (i % 2 ? 1.6 : 0.4), p[1] - t * long * (1 - Math.abs(u - 0.7) * 0.5) + 0.012, p[2] - t * 0.02]; });
    k.add(sheet([0, 0.45, 0.88, 1].map(line), 0.004), (_x, y) => (y < Math.min(at[1], from[1]) - 0.07 ? shade(LILAC, 0.88) : LILAC), { crisp: true });
  },
  foot: (k, m, ankle, knee, dress) => fineBoot(k, m, ankle, knee, { colour: dress.boots, wide: 0.85 }),
};

/** The double image: a pale twin without colours of its own, whole down to the hips and below them only ribbons of veil. */
function echo(k: Kit): void {
  const dim = 0xefd9f3;
  k.add(sweep([{ at: [0, 0.2, 0], w: 0.084, h: 0.072 }, { at: [0, 0.27, 0], w: 0.07, h: 0.06 }, { at: [0, 0.325, 0], w: 0.055, h: 0.046 }, { at: [0, 0.395, 0.003], w: 0.078, h: 0.062 }, { at: [0, 0.445, 0], w: 0.086, h: 0.046 }, { at: [0, 0.475, 0], w: 0.031 }, { at: [0, 0.52, 0], w: 0.028 }], { sides: 10, ends: ["open", "open"] }), ECHO);
  // Ribbons that thin out towards the ground, every second one longer, and as much gap as cloth.
  for (const [n, top, wide, far, low, turn, c] of [[9, 0.235, 0.024, 0.155, 0.035, 0, ECHO], [6, 0.3, 0.022, 0.125, 0.13, 0.3, dim]] as const) for (let i = 0; i < n; i++) {
    const a = ((i + turn) / n) * Math.PI * 2;
    const end = low + (i % 2) * 0.045;
    const at = (t: number, e: number): V3 => {
      const r = 0.072 + (far - 0.072) * t ** 0.8;
      const b = a + (e * wide * (1 - t ** 2 * 0.8)) / r + t * 0.12;
      return [Math.sin(b) * r, top - (top - end) * t, Math.cos(b) * r * 0.88];
    };
    k.add(sheet([1, 0.55, 0].map((t) => [at(t, -1), at(t, 1)]), 0.004), c);
  }
  k.group({ y: 0.566, z: 0.012, s: 1.1 }, () => {
    k.add(sweep([{ at: [0, -0.08, 0.014], w: 0.02 }, { at: [0, -0.05, 0.008], w: 0.05 }, { at: [0, 0.015, 0], w: 0.066 }, { at: [0, 0.05, 0], w: 0.054 }], { sides: 10, ends: [0.006, 0.016] }), ECHO);
    k.add(sweep([{ at: [0, -0.05, -0.034], w: 0.054, h: 0.034 }, { at: [0, 0.03, -0.01], w: 0.076, h: 0.067 }, { at: [0, 0.064, -0.006], w: 0.062, h: 0.063 }, { at: [0, 0.087, -0.008], w: 0.032, h: 0.036 }], { sides: 10, ends: [0.004, 0.006] }), dim);
    strand(k, [[0, 0.02, -0.066], [0, -0.1, -0.09], [0.006, -0.2, -0.1], [0, -0.32, -0.12]], 0.05, dim, { flat: 0.5, sides: 6 });
    both((s) => {
      strand(k, [[s * 0.006, 0.08, 0.034], [s * 0.062, 0.03, 0.044], [s * 0.071, -0.05, 0.032], [s * 0.076, -0.17, 0.044]], 0.022, dim, { root: 0.7, side: [0, 0, 1], sides: 5 });
      k.add(point([s * 0.058, -0.012, 0], [s * 0.1, 0.022, -0.018], [s * 0.138, 0.06, -0.05], 0.019, { flat: 0.42, sides: 5 }), ECHO);
      k.add(shape.ball(0.0105, 6), VIOLET, { x: s * 0.027, y: -0.002, z: 0.0585, s: [1, 1.2, 0.5] });
    });
  });
  // One arm lifted with her star, the other held out: her own gestures, the other way round.
  k.add(sweep([{ at: [0.084, 0.445, 0], w: 0.024 }, { at: [0.15, 0.39, 0.012], w: 0.02 }, { at: [0.19, 0.46, 0.07], w: 0.016 }], { sides: 6, ends: [0.01, 0.012] }), ECHO);
  k.add(sweep([{ at: [-0.084, 0.445, 0], w: 0.024 }, { at: [-0.13, 0.36, 0.0], w: 0.019 }, { at: [-0.16, 0.36, 0.07], w: 0.015 }], { sides: 6, ends: [0.01, 0.012] }), ECHO);
  k.group({ x: 0.19, y: 0.46, z: 0.07, rx: 0.2, rz: -0.15 }, () => {
    k.add(sweep([{ at: [0, -0.06, 0], w: 0.006 }, { at: [0, 0.14, 0], w: 0.008 }], { sides: 5, ends: [0.003, 0] }), dim);
    k.add(plate(STAR, 0.014, 0.005), 0xf0dcff, { y: 0.18, glow: true });
  });
}
const ECHO = 0xfff4ff;
/** A star with four rays, the upright ones longer. */
const STAR = Array.from({ length: 8 }, (_, i): [number, number] => { const a = HALF + (i * Math.PI) / 4; const r = i % 2 ? 0.0135 : i % 4 ? 0.036 : 0.05; return [Math.cos(a) * r, Math.sin(a) * r]; });

const GAIT: Gait = {
  walk: "march", strike: "slash", shoot: "cast", stride: 0.55,
  own: {
    // The image follows a little late.
    walk: (at, cells, offset) => add(poseOf(PLAIN, { walk: { at, cells } }, offset), ((k): Pose => ({ x1: { z: -0.06 * k, x: 0.02 * Math.sin(at * 7) * k, ry: 0.08 * k } }))(envelope(at, cells, 0.3))),
    shoot: (p) => add(poseOf(PLAIN, { shoot: p }), apart(curve(p, [[0, 0], [LOOSE * 0.9, 1], [0.7, 0.9], [1, 0]]))),
    strike: (p) => add(poseOf(PLAIN, { strike: p }), apart(curve(p, [[0, 0], [0.4, 1], [0.7, 0.8], [1, 0]]))),
    hit: (p) => add(poseOf(PLAIN, { hit: p }), apart(curve(p, [[0, 0], [0.3, 0.7], [1, 0]]))),
    idle: (p) => add(poseOf(PLAIN, { idle: p }), apart(envelope(p, 1, 0.5) * 0.4)),
  },
};
const PLAIN: Gait = { walk: "march", strike: "slash", shoot: "cast" };
const apart = (k: number): Pose => ({ x1: { x: 0.13 * k, z: 0.06 * k, ry: -0.3 * k } });

const SET: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.12, handR: [-0.55, 0.1, 0.55], handL: [0.72, -0.3, 0.42], elbowR: [-0.8, -1, -0.2], elbowL: [0.5, -1, -0.4], feet: { left: 0.03, right: -0.015 } },
  dress: () => ({ tunic: WHITE, sleeve: SKIN, cuff: SKIN }),
  covers: "none",
  robe: true,
  head(k, f) {
    inHead(k, f.m, () => {
      // A thin circlet with a drop, and a veil in the owner's colour from it down the back.
      k.add(sweep([{ at: [0, 0.036, -0.004], w: 0.076, h: 0.074 }, { at: [0, 0.041, -0.004], w: 0.079, h: 0.077 }, { at: [0, 0.048, -0.004], w: 0.075, h: 0.073 }], { sides: 18, ends: ["open", "open"] }), GOLD, { shine: 0.85 });
      k.add(shape.gem(0.0125), 0xe6b0ff, { y: 0.036, z: 0.076, s: [0.8, 1.4, 0.6], glow: true });
      drape(k, { y: 0.052, end: -0.34, top: 0.066, hem: 0.142, z: 0.094, back: 0.085, wrap: [0.075, 0.07], folds: 5, depth: 0.012, from: 0.05, colour: f.banner, trim: GOLD, edge: 0.05, lining: VIOLET, crest: { outline: CREST.star, colour: 0xf3d9ff, at: 0.5, size: 0.055 } });
    });
  },
  chest(k, { m, banner, trunk }) {
    const { waist: w } = m;
    k.group({ ry: trunk }, () => {
      band(k, w.y - 0.004, [w.w * 1.14, w.h * 1.18], 0.02, banner);
      band(k, w.y - 0.004, [w.w * 1.2, w.h * 1.24], 0.005, GOLD, 0.7);
      k.add(shape.gem(0.013), 0xe6b0ff, { y: w.y - 0.004, z: w.h * 1.26, s: [1, 1.2, 0.6], glow: true });
    });
  },
  leg(k, { m, banner }, side) {
    // Three skirts of veil, each shorter and wider than the one under it.
    gown(k, m, side, { colour: (_x, y) => (y < 0.03 ? LILAC : WHITE), wide: 0.15, deep: 0.14, folds: 6, fold: 0.06, bell: 0.95 });
    gown(k, m, side, { colour: (_x, y) => (y < 0.115 ? VIOLET : LILAC), wide: 0.138, deep: 0.13, hem: 0.095, folds: 5, fold: 0.07, torn: -0.03, bell: 0.75 });
    gown(k, m, side, { colour: (_x, y) => (y < 0.2 ? GOLD : shade(banner, 1.1)), wide: 0.112, deep: 0.106, hem: 0.186, folds: 4, fold: 0.08, torn: -0.03, bell: 0.7 });
  },
  weapon(k) {
    // A slender wand with a violet star in a ring of gold.
    k.group({ rx: 0.25, rz: 0.22 }, () => {
      k.add(sweep([{ at: [0, -0.07, 0], w: 0.006 }, { at: [0, 0.17, 0], w: 0.0085 }], { sides: 7, ends: [0.004, 0] }), 0xf3ead2);
      k.add(lathe([[0.009, -0.082], [0.014, -0.072], [0.009, -0.06]], 7), GOLD, { shine: 0.8 });
      k.add(lathe([[0.01, 0.15], [0.017, 0.165], [0.01, 0.178]], 7), GOLD, { shine: 0.8 });
      k.add(shape.ring(0.05, 0.0055, 4.6), GOLD, { y: 0.228, rz: HALF - 0.73, shine: 0.8 });
      k.part("spark", [0, 0.228, 0], () => {
        k.add(plate(STAR, 0.016, 0.006), 0xdf9dff, { y: 0.228, glow: true });
        k.add(shape.ball(0.0145, 8), 0xfbeaff, { y: 0.228, glow: true });
      });
    });
  },
};

export const celestia = {
  gait: GAIT,
  build: (k: Kit, banner: number): void => {
    soldier(k, BODY, SET, banner);
    k.part("x1", [0.2, 0, -0.16], () => k.group({ x: 0.2, z: -0.16, ry: 0.1, s: 0.98 }, () => echo(k)));
  },
};

// Mordecai, the necromancer (docs/art/models-3d.md, F): thin and bent, a bald grey head in a high spread collar, a torn
// plum-coloured robe with bones on it, a skull on a twisted staff and green fire in his claw.
import { type Kit, shape } from "../kit";
import { curve, envelope, LOOSE, TAU } from "../motion";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { inHead, ragged } from "./body";
import { CREST } from "./hero-form";
import { cloak, face, flowing, gown, hand, lock, measures, openHand } from "./heroes-17";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier } from "./soldier";

const SKIN = 0xb9b7a6;
const PLUM = 0x7d5690;
const DARK = 0x5a4068;
const CRIMSON = 0xa03a58;
const BONE = 0xf0e6cd;
const GREEN = 0x7dff5a;

/** A skull, its middle at 0, about as wide as 0.09. */
function deathsHead(k: Kit, plain = false): void {
  k.add(sweep([{ at: [0, -0.036, 0.014], w: 0.021, h: 0.021 }, { at: [0, -0.02, 0.01], w: 0.029, h: 0.032 }, { at: [0, 0.004, 0.002], w: 0.042, h: 0.043 }, { at: [0, 0.028, -0.004], w: 0.041, h: 0.044 }, { at: [0, 0.048, -0.006], w: 0.024, h: 0.028 }], { sides: plain ? 7 : 10, ends: [0.002, 0.005] }), BONE);
  both((s) => k.add(shape.rock(0.0135), 0x2c2430, { x: s * 0.0165, y: 0.004, z: 0.0375, s: [1, 1.1, 0.6] }));
  if (plain) return;
  k.add(shape.gem(0.007), 0x2c2430, { y: -0.012, z: 0.041, s: [0.8, 1.2, 0.6] });
  for (let i = -2; i <= 2; i++) k.add(shape.box(0.0065, 0.013, 0.006), 0xfffbe8, { x: i * 0.0078, y: -0.031, z: 0.034 - Math.abs(i) * 0.0022 });
}

const NECROMANCER: Race = {
  m: measures({ unit: 1.18, legs: 1.24, trunk: 1.08, wide: 0.84, waist: 0.7, deep: 0.82, head: 0.98, arms: 1.16, arm: 0.72, leg: 0.8, lean: 0.03 }),
  skin: SKIN,
  cloth: { legs: DARK, boots: 0x55424f, belt: CRIMSON },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, eye: GREEN, brow: 0x5b5560, tilt: 0.34, jaw: 0.72, nose: 1.25, mouth: 0x6e4b57, neck: 0.024 });
      both((s) => {
        // Sunken cheeks and dark rings round eyes that shine.
        k.add(shape.rock(0.0085, 1), GREEN, { x: s * 0.0265, y: 0.001, z: 0.0615, s: [1, 0.8, 0.5], glow: true });
        k.add(shape.ball(0.019, 7), shade(SKIN, 0.62), { x: s * 0.027, y: 0.001, z: 0.0495, s: [1, 0.95, 0.55] });
        k.add(sweep([{ at: [s * 0.062, -0.014, 0], w: 0.016, h: 0.006 }, { at: [s * 0.09, 0.012, -0.02], w: 0.013, h: 0.005 }, { at: [s * 0.112, 0.044, -0.034], w: 0.002 }], { sides: 5, side: [0, 1, 0] }), shade(SKIN, 0.95));
      });
      // A thin black beard, and a widow's peak of a dark skullcap with gold.
      lock(k, [[0, -0.07, 0.034], [0, -0.1, 0.05], [0, -0.15, 0.054], [0.004, -0.196, 0.046]], 0.014, 0x4a4450, { tip: 0.1 });
      k.add(sheet([-1, -0.72, -0.4, 0, 0.4, 0.72, 1].map((a): V3[] => { const t = a * Math.PI; const [s, c] = [Math.sin(t), Math.cos(t)]; const front = Math.max(0, c) ** 6; return [[s * 0.0705, 0.036 - front * 0.004 + (c < 0 ? c * 0.05 : 0), c * 0.071 - 0.002], [s * 0.063, 0.062, c * 0.065 - 0.003], [s * 0.034, 0.083, c * 0.036 - 0.004], [0, 0.09, -0.004]]; }), 0), 0x4b3557);
      k.add(shape.gem(0.0085), GREEN, { y: 0.05, z: 0.071, glow: true });
      k.add(lathe([[0.071, 0.034], [0.0735, 0.039], [0.0705, 0.045]], 14, { ends: ["open", "open"] }), GOLD, { z: -0.002, shine: 0.75 });
    });
  },
  trunk(k, m) {
    const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
    k.add(sweep([{ at: [0, w.y - 0.03, 0], w: w.w * 1.14, h: w.h * 1.14 }, { at: [0, w.y, 0], w: w.w, h: w.h }, { at: [0, c.y, lean * 0.7], w: c.w * 0.95, h: c.h * 1.04 }, { at: [0, s.y + 0.002, lean], w: c.w * 0.98, h: c.h * 0.9 }, { at: [0, s.y + 0.032 * u, lean * 1.4], w: 0.034 * u, h: 0.032 * u }], { sides: 13, ends: ["open", "open"], square: 2.15 }), PLUM);
    // Ribs of bone sewn on the breast.
    for (let i = 0; i < 3; i++) both((sd) => k.add(sweep([{ at: [sd * 0.008, c.y + 0.03 - i * 0.026, c.h * 1.03 + lean * (0.85 - i * 0.12)], w: 0.0062 }, { at: [sd * 0.04, c.y + 0.036 - i * 0.026, c.h * 0.93 + lean * (0.85 - i * 0.12)], w: 0.0065 }, { at: [sd * (0.066 - i * 0.005), c.y + 0.022 - i * 0.026, c.h * 0.62 + lean * (0.8 - i * 0.12)], w: 0.003 }], { sides: 5, ends: [0.003, 0.002], side: [0, 1, 0] }), BONE));
    k.add(lathe([[1.0, -0.016], [1.08, -0.006], [1.08, 0.008], [1.0, 0.016]], 13, { ends: ["open", "open"] }), CRIMSON, { y: w.y, s: [w.w * 1.06, 1, w.h * 1.08] });
    k.group({ y: w.y, z: w.h * 1.12, s: 0.58 }, () => deathsHead(k, true));
  },
  hand: (k, m, at, from) => (at[0] < 0 ? hand(k, 0.026 * m.unit, at, SKIN) : openHand(k, 0.0205 * m.unit, at, [(at[0] - from[0]) * 3, 0.8, 0.5], SKIN, { claw: 1, thumb: -1 })),
  foot(k, _m, [x, y, z]) {
    k.add(sweep([{ at: [x, y - 0.028, z - 0.02], w: 0.02, h: 0.018 }, { at: [x, y - 0.03, z + 0.03], w: 0.024, h: 0.017 }, { at: [x * 1.1, y - 0.032, z + 0.092], w: 0.004, h: 0.005 }], { sides: 7, ends: [0.006, 0.006] }), 0x55424f);
  },
};

const GAIT = flowing({ walk: "march", strike: "thrust", shoot: "cast", stride: 0.5 }, {
  // The fire in his claw (`x2`) flares and sinks with that of the staff.
  shoot: (p) => ({ x2: { s: curve(p, [[0, 1], [LOOSE * 0.9, 1.7], [LOOSE + 0.05, 0.4], [0.66, 0.4], [1, 1]]) } }),
  idle: (p) => ({ x2: { s: 1 + envelope(p, 1, 0.4) * (0.45 + Math.sin(p * 3 * TAU) * 0.15) }, armL: { rx: -envelope(p, 1, 0.4) * 0.35 }, head: { ry: envelope(p, 1, 0.4) * 0.35 } }),
});
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.14, handR: [-0.46, -0.3, 0.6], handL: [0.66, 0.0, 0.52], elbowR: [-0.8, -0.8, -0.3], elbowL: [0.7, -1, 0], feet: { left: 0.035, right: -0.025 } },
  dress: () => ({ tunic: PLUM, sleeve: PLUM, cuff: PLUM }),
  covers: "none",
  robe: true,
  wide: true,
  chest(k, f) {
    const { m, banner } = f;
    // The collar: a tall fan behind the head, crimson within, its points like claws.
    const fan = (t: number, off: number): V3[] => Array.from({ length: 11 }, (_, i): V3 => {
      const a = ((i / 10) * 2 - 1) * 2.05;
      const r = 0.062 + t * 0.075 + off;
      return [Math.sin(a) * r * 1.1, m.shoulder.y + 0.012 + t * (0.17 - Math.abs(a) * 0.042) + (t === 1 && i % 2 === 0 ? 0.034 : 0), 0.012 - Math.cos(a) * r * 0.86];
    });
    k.add(sheet([fan(0, 0), fan(0.5, -0.004), fan(1, 0)], 0), CRIMSON);
    k.add(sheet([fan(0, 0.006), fan(0.5, 0.004), fan(1, 0.004)].map((r) => r.reverse()), 0), DARK);
    // A torn shoulder cloth in the owner's colour and a cloak of the same.
    k.add(ragged(sweep([{ at: [0, m.shoulder.y - 0.062, 0], w: m.shoulder.x * 1.36, h: m.chest.h * 1.62 }, { at: [0, m.shoulder.y + 0.006, 0], w: m.shoulder.x * 1.2, h: m.chest.h * 1.36 }, { at: [0, m.shoulder.y + 0.04, 0.006], w: 0.056, h: 0.05 }], { sides: 18, ends: ["open", "open"], square: 2.1 }), 18, 0.028), banner);
    cloak(k, m, { colour: banner, trim: CRIMSON, edge: 0.09, lining: DARK, end: 0.03, top: 0.1, hem: 0.205, back: 0.14, depth: 0.019, torn: 0.07, wrap: 0.03, crest: { outline: CREST.skull, colour: BONE, at: 0.46, size: 0.07, marks: [1, -1].map((s) => [[s * 0.4 - 0.2, 0.14], [s * 0.4, -0.1], [s * 0.4 + 0.2, 0.14], [s * 0.4, 0.4]] as [number, number][]) } });
    both((s) => k.group({ x: s * 0.088, y: m.shoulder.y + 0.026, z: m.chest.h * 0.72, ry: s * 0.6, s: 0.62 }, () => deathsHead(k, true)));
    k.add(sweep([-1, -0.5, 0, 0.5, 1].map((a) => ({ at: [a * 0.076, m.shoulder.y + 0.012 - (1 - a * a) * 0.03, m.chest.h * (1.5 - a * a * 0.62)] as V3, w: 0.005 })), { sides: 5, side: [0, 1, 0] }), GOLD, { shine: 0.8 });
  },
  leg: (k, f, side) => gown(k, f, side, { colour: PLUM, trim: GOLD, front: CRIMSON, frontWide: 0.026, wide: 2.1, deep: 2.0, torn: 0.045, train: 0.05 }),
  weapon(k, f) {
    // Crooked black wood, a skull with a green fire in it, and ribs that claw round it.
    const foot = -f.handR[1] / f.m.unit + 0.012;
    k.add(sweep([{ at: [0, foot, 0], w: 0.0095 }, { at: [0.008, foot * 0.55, 0.004], w: 0.012 }, { at: [0, 0, 0], w: 0.0125 }, { at: [-0.01, 0.15, 0.003], w: 0.0115 }, { at: [0.006, 0.28, -0.003], w: 0.0135 }, { at: [0, 0.37, 0], w: 0.018 }], { sides: 7 }), 0x6e5560);
    k.add(lathe([[0.017, 0.33], [0.022, 0.34], [0.017, 0.35]], 8), GOLD, { shine: 0.8 });
    k.group({ y: 0.425, s: 1.42 }, () => {
      deathsHead(k);
      both((s) => {
        k.add(sweep([{ at: [s * 0.03, 0.026, -0.01], w: 0.011 }, { at: [s * 0.066, 0.042, -0.016], w: 0.009 }, { at: [s * 0.078, 0.082, -0.008], w: 0.006 }, { at: [s * 0.06, 0.112, 0.002], w: 0.0015 }], { sides: 6, side: [0, 0, 1] }), 0x6e5560);
        k.add(shape.gem(0.0088), GREEN, { x: s * 0.0165, y: 0.004, z: 0.0445, glow: true });
      });
      k.part("spark", [0, 0.075, 0], () => {
        k.add(shape.rock(0.021, 1), 0xd8ffb0, { y: 0.074, glow: true });
        for (const [x, h, z] of [[0, 0.09, 0], [0.017, 0.056, 0.006], [-0.017, 0.062, -0.004]] as const) k.add(sweep([{ at: [x, 0.062, z], w: 0.012 }, { at: [x * 1.4, 0.076, z], w: 0.0145 }, { at: [x * 0.9, 0.076 + h * 0.55, z], w: 0.007 }, { at: [x * 1.5, 0.076 + h, z], w: 0.001 }], { sides: 5, ends: [0.006, "open"] }), (_x, y) => (y > 0.11 ? 0x4fe03c : GREEN), { glow: true });
      });
    });
  },
  left(k) {
    // Fire over the open claw.
    k.part("x2", [0, 0.044, 0], () => {
      for (const [x, z, h, w] of [[0, 0, 0.088, 0.018], [0.016, 0.008, 0.055, 0.011], [-0.015, -0.004, 0.06, 0.011]] as const) k.add(sweep([{ at: [x, 0.044, z], w: w * 0.6 }, { at: [x, 0.058, z], w }, { at: [x * 0.7 + 0.004, 0.058 + h * 0.5, z], w: w * 0.5 }, { at: [x * 1.3 - 0.004, 0.058 + h, z], w: 0.001 }], { sides: 6, ends: [w * 0.5, "open"] }), (_x, y) => (y < 0.075 ? 0xd8ffb0 : y > 0.115 ? 0x4fe03c : GREEN), { glow: true });
    });
  },
};

export const mordecai = { gait: GAIT, build: (k: Kit, banner: number): void => soldier(k, NECROMANCER, KIT, banner) };

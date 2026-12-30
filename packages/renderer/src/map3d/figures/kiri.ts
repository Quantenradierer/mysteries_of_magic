// Kiri, the huntress (docs/art/models-3d.md, F): brown and lithe in light leather, a black braid to her waist, a feather and a
// headband, a collar of fur on one shoulder and a tall bow.
import { type Kit, shape } from "../kit";
import { add, curve } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead, mix, ragged } from "./body";
import { combed } from "./hero-form";
import { bow, bracer, common, face, hand, person, plait, quiver, strand } from "./hero-kit-14";
import { both, CREAM, type EquipmentSet, GOLD, type Race, shade, soldier } from "./soldier";
import type { Finished } from "./finished";

const SKIN = 0xc98a5c;
const HAIR = 0x3b3038;
const HIDE = 0xb9834e;
const DARK = 0x8a5c3a;
const BUCKSKIN = 0xe2c48e;
const FUR = 0xd8c4a0;

const BODY: Race = {
  m: person({ s: 1.18, legs: 1.2, torso: 0.98, shoulder: 0.082, chest: [0.074, 0.058], waist: [0.054, 0.044], hip: 0.044, head: 0.067, arm: 0.84, leg: 1, reach: 1.02, neck: 0.108 }),
  skin: SKIN,
  cloth: { legs: SKIN, boots: HIDE, belt: DARK },
  wears: { sleeve: SKIN, cuff: SKIN },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, hair: HAIR, iris: 0x4a2c18, jaw: 0.84, woman: true, nose: 0.85, frown: 0.35, mouth: 0xa8483c });
      // Stripes of paint on the cheeks.
      both((s) => { for (const i of [0, 1]) k.add(shape.box(0.018, 0.0042, 0.004), CREAM, { x: s * 0.0455, y: -0.018 - i * 0.0095, z: 0.0505 - i * 0.002, ry: s * 0.75, rz: s * 0.15 }); });
      // Black hair drawn back tight into the braid.
      k.add(combed(sweep([{ at: [0, -0.055, -0.034], w: 0.046, h: 0.034 }, { at: [0, -0.015, -0.026], w: 0.069, h: 0.05 }, { at: [0, 0.03, -0.012], w: 0.074, h: 0.067 }, { at: [0, 0.062, -0.006], w: 0.062, h: 0.064 }, { at: [0, 0.084, -0.01], w: 0.03, h: 0.034 }], { sides: 18, ends: [0.008, 0.006] }), 18, 5, 0.06), HAIR);
      both((s) => strand(k, [[s * 0.004, 0.074, 0.038], [s * 0.04, 0.048, 0.054], [s * 0.069, 0.004, 0.024], [s * 0.066, -0.07, 0.03], [s * 0.06, -0.105, 0.034]], [0.012, 0.016, 0.013, 0.01, 0.002], shade(HAIR, 1.2), { side: [0, 0, 1] }));
      k.add(shape.ball(0.03, 9), HAIR, { y: 0.028, z: -0.082, s: [1, 1, 0.8] });
      k.add(shape.ring(0.021, 0.006), GOLD, { y: 0.018, z: -0.1, rx: 0.5, shine: 0.8 });
      plait(k, [[0, 0.012, -0.102], [0.004, -0.06, -0.128], [0.014, -0.15, -0.135], [0.02, -0.24, -0.128], [0.014, -0.31, -0.118]], 0.0255, HAIR);
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u } = m;
    // A close buckskin jerkin, laced in front, over a kilt of strips.
    k.add(sweep([{ at: [0, w.y - 0.03 * u, 0], w: w.w * 1.2, h: w.h * 1.2 }, { at: [0, w.y + 0.012, 0], w: w.w, h: w.h }, { at: [0, c.y - 0.022 * u, 0.003], w: c.w * 0.86, h: c.h * 0.88 }, { at: [0, c.y + 0.02, 0.003], w: c.w * 0.95, h: c.h }, { at: [0, s.y - 0.002, 0], w: c.w * 0.95, h: c.h * 0.8 }, { at: [0, s.y + 0.032 * u, 0], w: 0.034 * u, h: 0.03 * u }], { sides: 14, ends: ["open", "open"], square: 2.15 }), (_x, y) => (y > c.y + 0.02 * u ? SKIN : BUCKSKIN), { crisp: true });
    k.add(sweep([{ at: [0, c.y - 0.034 * u, 0.003], w: c.w * 0.88, h: c.h * 0.92 }, { at: [0, c.y - 0.024 * u, 0.004], w: c.w * 0.91, h: c.h * 0.96 }, { at: [0, c.y + 0.004 * u, 0.008], w: c.w * 1.03, h: c.h * 1.14 }, { at: [0, c.y + 0.026 * u, 0.004], w: c.w * 1.0, h: c.h * 1.04 }], { sides: 14, ends: ["open", 0], square: 2.15 }), BUCKSKIN);
    for (const i of [0, 1, 2]) k.add(shape.box(0.03 * u, 0.0045, 0.004), DARK, { y: w.y + (0.016 + i * 0.012) * u, z: w.h * (1.02 + i * 0.045), rz: i % 2 ? 0.35 : -0.35 });
    k.add(strapOver(c.w, c.y + 0.02 * u, s.y + 0.026 * u, c.h), DARK);
    const n = 14;
    const hem = w.y - 0.098 * u;
    k.add(ragged(sweep([{ at: [0, hem, 0], w: w.w * 1.78, h: w.h * 1.86 }, { at: [0, hem + 0.03 * u, 0], w: w.w * 1.62, h: w.h * 1.68 }, { at: [0, w.y - 0.024 * u, 0], w: w.w * 1.26, h: w.h * 1.28 }, { at: [0, w.y - 0.006, 0], w: w.w * 1.1, h: w.h * 1.12 }], { sides: n, ends: ["open", "open"], square: 2.2 }), n, 0.026), (_x, y) => (y < hem + 0.022 * u ? CREAM : dress.tunic), { crisp: true });
    k.add(lathe([[1, -0.013 * u], [1.06, 0], [1, 0.013 * u]], 14, { ends: ["open", "open"], square: 2.2 }), dress.belt, { y: w.y - 0.01, s: [w.w * 1.14, 1, w.h * 1.16] });
    k.add(plate(Array.from({ length: 10 }, (_, i) => [Math.cos(i * 0.628) * 0.021, Math.sin(i * 0.628) * 0.021] as [number, number]), 0.012, 0.004), GOLD, { y: w.y - 0.01, z: w.h * 1.27, s: u, shine: 0.8 });
  },
  hand(k, m, at, from) {
    hand(k, SKIN, 0.026 * m.unit, at, Math.sign(at[0]));
    if (at[0] > 0) {
      bracer(k, at, from, 0.26, 0.86, 0.0285 * m.arm, HIDE, 0, 1.05);
      for (const t of [0.36, 0.7]) bracer(k, at, from, t, t + 0.08, 0.032 * m.arm, DARK, 0, 0.9);
    } else for (const t of [0.26, 0.38]) bracer(k, at, from, t, t + 0.06, 0.026 * m.arm, GOLD, 0.75, 0.88);
  },
  foot(k, m, ankle, knee, dress) {
    const [x, y, z] = ankle;
    k.add(sweep([{ at: [x, y - 0.012, z], w: 0.0245 }, { at: mix(ankle, knee, 0.5), w: 0.036 }, { at: mix(ankle, knee, 1.02), w: 0.035 }], { sides: 10, ends: ["open", 0.012] }), dress.boots);
    k.add(ragged(sweep([{ at: mix(ankle, knee, 0.74), w: 0.044 }, { at: mix(ankle, knee, 0.96), w: 0.041 }], { sides: 10, ends: ["open", 0] }), 10, 0.012), FUR, { facet: true });
    // Straps wound round the calf.
    for (const t of [0.12, 0.42]) k.add(sweep([{ at: mix(ankle, knee, t), w: 0.03 + t * 0.018 }, { at: mix(ankle, knee, t + 0.1), w: 0.032 + t * 0.018 }], { sides: 10, ends: ["open", "open"] }), DARK);
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => k.add(sweep([{ at: [0, 0.022, -0.028], w: 0.02, h: 0.019 }, { at: [0, 0.024, 0.004], w: 0.025, h: 0.022 }, { at: [0, 0.014, 0.05], w: 0.022, h: 0.014 }], { sides: 9, ends: [0.008, 0.014] }), shade(dress.boots, 0.9)));
  },
};

/** One strap over the left shoulder. */
function strapOver(w: number, y0: number, y1: number, h: number): ReturnType<typeof sweep> {
  return sweep([{ at: [w * 0.5, y0, h * 1.0], w: 0.013, h: 0.005 }, { at: [w * 0.56, (y0 + y1) / 2 + 0.01, h * 0.86], w: 0.013, h: 0.005 }, { at: [w * 0.56, y1 - 0.006, 0], w: 0.013, h: 0.005 }, { at: [w * 0.5, (y0 + y1) / 2, -h * 0.9], w: 0.013, h: 0.005 }], { sides: 6 });
}

const GAIT: Gait = { walk: "march", strike: "sweep", shoot: "bow" };
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.62, handR: [0.5, 0.0, 0.56], handL: [-0.34, 0.04, 0.93], elbowR: [-1, 0.15, 0.2], elbowL: [1, -0.7, 0], feet: { left: 0.085, right: -0.075 } },
  dress: () => ({}),
  covers: "none",
  head(k, f) {
    inHead(k, f.m, () => {
      // The headband with its knot, and two feathers behind the ear.
      k.add(sweep([{ at: [0, 0.03, -0.004], w: 0.081, h: 0.078 }, { at: [0, 0.05, -0.005], w: 0.0795, h: 0.077 }], { sides: 14, ends: ["open", "open"] }), f.banner);
      k.add(plate([[0, -0.012], [0.011, 0], [0, 0.012], [-0.011, 0]], 0.01, 0.003), GOLD, { y: 0.04, z: 0.074, shine: 0.8 });
      for (const [rz, long, c] of [[-0.5, 0.15, CREAM], [-0.95, 0.12, 0xc8402f]] as const) k.group({ x: 0.066, y: 0.034, z: -0.034, rz, rx: -0.45 }, () => {
        k.add(sheet([[[-0.004, 0, 0], [0, 0, 0.002], [0.004, 0, 0]], [[-0.019, long * 0.5, -0.003], [0, long * 0.5, 0.004], [0.019, long * 0.5, -0.003]], [[-0.015, long * 0.82, -0.008], [0, long * 0.84, -0.002], [0.015, long * 0.82, -0.008]], [[-0.001, long, -0.012], [0, long, -0.012], [0.001, long, -0.012]]], 0.004), (_x, y) => (y > long * 0.7 ? 0x5a4a48 : c), { crisp: true });
      });
    });
  },
  chest(k, f) {
    const { m } = f;
    const u = m.unit;
    // Fur on the left shoulder.
    for (let i = 0; i < 7; i++) {
      const a = -0.6 + i * 0.7;
      k.add(shape.rock((i % 2 ? 0.03 : 0.034) * u), i % 2 ? FUR : shade(FUR, 1.1), { x: m.shoulder.x * 0.98 + Math.sin(a) * 0.026, y: m.shoulder.y + 0.018, z: Math.cos(a) * 0.03, s: [1, 0.65, 1], ry: a, facet: true });
    }
    // A necklace of teeth.
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.34; k.add(shape.cone(0.0065 * u, 0.026 * u, 5), i === 2 ? GOLD : CREAM, { x: Math.sin(a) * 0.05 * u, y: m.shoulder.y - (0.004 + Math.cos(a) * 0.022) * u, z: m.chest.h * (0.7 + Math.cos(a) * 0.32), rx: Math.PI }); }
    // The quiver over the right shoulder, on its strap.
    k.group({ x: -m.chest.w * 0.55, y: m.chest.y + 0.01, z: -m.chest.h - 0.034 * u, rz: 0.36, rx: -0.06, s: u }, () => quiver(k, DARK, GOLD, [0xc8402f, CREAM, 0xc8402f, CREAM, 0xc8402f, CREAM]));
    k.add(sweep([{ at: [-m.chest.w * 0.74, m.shoulder.y + 0.018, 0] as V3, w: 0.012, h: 0.005 }, { at: [-m.chest.w * 0.5, m.chest.y + 0.034, m.chest.h * 1.04], w: 0.012, h: 0.005 }, { at: [0.004, m.chest.y - 0.02 * u, m.chest.h * 1.12], w: 0.012, h: 0.005 }, { at: [m.waist.w * 0.9, m.waist.y + 0.02, m.waist.h * 0.6], w: 0.012, h: 0.005 }], { sides: 6, side: [0.6, -0.8, 0] }), DARK);
    // A hunting knife behind her on the belt.
    k.group({ x: -m.waist.w * 0.7, y: m.waist.y - 0.012, z: -m.waist.h * 1.3, rz: 1.25 }, () => k.add(sweep([{ at: [0, -0.085, 0], w: 0.006 }, { at: [0, 0.0, 0], w: 0.014, h: 0.009 }], { sides: 7 }), HIDE).add(lathe([[0.009, 0], [0.009, 0.05]], 7), CREAM).add(lathe([[0.014, -0.004], [0.014, 0.008]], 7), GOLD, { shine: 0.7 }));
  },
  left: (k, f) => bow(k, f, { tip: 0.275, sweep: 0.12, recurve: 0.03, wood: 0xa8683a, thick: 1.1 }),
};

export const KIRI: Finished = { gait: GAIT, build: (k: Kit, banner) => soldier(k, BODY, KIT, banner) };

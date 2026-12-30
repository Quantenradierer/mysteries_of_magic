// Elara, the bard (docs/art/models-3d.md, F): a duellist in crimson with puffed sleeves and tall boots, a broad hat with a
// sweeping plume over copper hair, the lute across her back and a rapier in her hand.
import { type Kit, shape } from "../kit";
import { add, curve } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead, mix } from "./body";
import { byCell, hair } from "./hero-form";
import { common, face, hand, person, strand } from "./hero-kit-14";
import { both, CREAM, type EquipmentSet, GOLD, type Race, shade, soldier } from "./soldier";
import type { Finished } from "./finished";

const SKIN = 0xf2c6a2;
const HAIR = 0xb8492a;
const CRIMSON = 0xa8324a;
const BOOT = 0xa06c40;
const LUTE = 0xd9a45a;

const BODY: Race = {
  m: person({ s: 1.18, legs: 1.14, torso: 1, shoulder: 0.081, chest: [0.074, 0.06], waist: [0.053, 0.044], hip: 0.042, head: 0.068, arm: 0.84, leg: 0.95, reach: 0.98, neck: 0.108 }),
  skin: SKIN,
  cloth: { legs: CREAM, boots: BOOT, belt: 0x7d5034 },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, hair: shade(HAIR, 0.8), iris: 0x2f7a4c, jaw: 0.8, woman: true, nose: 0.8 });
      // Copper hair in waves to the shoulders, longer on her left.
      hair(k, [{ at: [0, -0.2, -0.05], w: 0.052, h: 0.02 }, { at: [0, -0.13, -0.058], w: 0.088, h: 0.034 }, { at: [0, -0.06, -0.042], w: 0.078, h: 0.044 }, { at: [0, 0.0, -0.022], w: 0.074, h: 0.054 }, { at: [0, 0.06, -0.006], w: 0.064, h: 0.066 }], HAIR, { sides: 20, steps: 7, depth: 0.12, tips: 0.034, light: 1.2 });
      both((s) => {
        strand(k, [[s * 0.03, 0.044, 0.058], [s * 0.066, 0.016, 0.034], [s * 0.07, -0.04, 0.02], [s * 0.084, -0.09, 0.012], [s * 0.066, -0.13, 0.02], [s * 0.08, -0.155, 0.026]], [0.014, 0.02, 0.019, 0.023, 0.018, 0.003], shade(HAIR, 1.12), { side: [0, 0, 1], sides: 8, flat: 0.8 });
        k.add(shape.ball(0.007, 6), GOLD, { x: s * 0.071, y: -0.036, z: 0.036, shine: 0.8 });
      });
      strand(k, [[-0.02, 0.048, 0.062], [0.014, 0.04, 0.069], [0.044, 0.02, 0.058], [0.054, -0.004, 0.05]], [0.01, 0.0145, 0.011, 0.002], HAIR, { side: [0, 1, 0] });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u } = m;
    // A fitted doublet with a short flared skirt, laced with gold.
    k.add(sweep([{ at: [0, w.y - 0.075 * u, 0], w: w.w * 1.72, h: w.h * 1.78 }, { at: [0, w.y - 0.064 * u, 0], w: w.w * 1.68, h: w.h * 1.73 }, { at: [0, w.y - 0.03 * u, 0], w: w.w * 1.36, h: w.h * 1.36 }, { at: [0, w.y + 0.006, 0], w: w.w, h: w.h }, { at: [0, c.y - 0.022 * u, 0.003], w: c.w * 0.86, h: c.h * 0.88 }, { at: [0, c.y + 0.006 * u, 0.008], w: c.w, h: c.h * 1.1 }, { at: [0, s.y - 0.004, 0], w: c.w * 0.97, h: c.h * 0.84 }, { at: [0, s.y + 0.032 * u, 0], w: 0.035 * u, h: 0.032 * u }], { sides: 16, ends: ["open", "open"], square: 2.15 }), (_x, y) => (y < w.y - 0.066 * u ? GOLD : dress.tunic), { crisp: true });
    for (let i = 0; i < 4; i++) k.add(shape.box(0.03 * u, 0.0055, 0.008), GOLD, { y: w.y + (0.02 + i * 0.02) * u, z: w.h * (1.06 + i * 0.13), shine: 0.7 });
    // A white collar with points.
    k.add(sheet([[[-0.05, -0.008, 0.052], [-0.03, -0.034, 0.066], [-0.003, 0.004, 0.056]], [[-0.036, 0.03, 0.026], [-0.026, 0.03, 0.036], [-0.004, 0.026, 0.04]]].map((r) => r.map(([x, y, z]): V3 => [x! * u, s.y + y! * u, z! * u])), 0.005), CREAM);
    k.add(sheet([[[0.003, 0.004, 0.056], [0.03, -0.034, 0.066], [0.05, -0.008, 0.052]], [[0.004, 0.026, 0.04], [0.026, 0.03, 0.036], [0.036, 0.03, 0.026]]].map((r) => r.map(([x, y, z]): V3 => [x! * u, s.y + y! * u, z! * u])), 0.005), CREAM);
    k.add(lathe([[1, -0.011 * u], [1.07, 0], [1, 0.011 * u]], 14, { ends: ["open", "open"], square: 2.2 }), dress.belt, { y: w.y - 0.012, x: 0, rz: 0.12, s: [w.w * 1.12, 1, w.h * 1.14] });
    k.add(plate([[-0.016, -0.016], [0.016, -0.016], [0.016, 0.016], [-0.016, 0.016]], 0.01, 0.003), GOLD, { y: w.y - 0.012, z: w.h * 1.25, s: u, shine: 0.8 });
  },
  hand(k, m, at, from) {
    hand(k, 0xb98556, 0.0265 * m.unit, at, Math.sign(at[0]));
    // Gauntlets with wide cuffs.
    k.add(sweep([{ at: mix(at, from, 0.62), w: 0.041 }, { at: mix(at, from, 0.24), w: 0.024 }], { sides: 10, ends: [-0.006, "open"] }), 0xb98556);
  },
  foot(k, m, ankle, knee, dress) {
    const [x, y, z] = ankle;
    // Boots to the thigh, their tops turned down.
    k.add(sweep([{ at: [x, y - 0.012, z], w: 0.0245 }, { at: mix(ankle, knee, 0.5), w: 0.0345 }, { at: mix(ankle, knee, 0.85), w: 0.031 }, { at: mix(ankle, knee, 1.12), w: 0.036 }], { sides: 10, ends: ["open", 0.01] }), dress.boots);
    k.add(sweep([{ at: mix(ankle, knee, 0.84), w: 0.052 }, { at: mix(ankle, knee, 1.14), w: 0.04 }], { sides: 10, ends: ["open", 0] }), shade(dress.boots, 1.22));
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
      k.add(sweep([{ at: [0, 0.026, -0.024], w: 0.019, h: 0.02 }, { at: [0, 0.027, 0.004], w: 0.024, h: 0.023 }, { at: [0, 0.014, 0.05], w: 0.021, h: 0.014 }], { sides: 9, ends: [0.008, 0.014] }), shade(dress.boots, 0.88));
      k.add(shape.box(0.024, 0.022, 0.018), 0x6b4a34, { y: 0.01, z: -0.024 });
    });
  },
};

/** The lute, its neck up along +y, its belly to -z; on a human's scale. */
function lute(k: Kit): void {
  k.add(sweep([{ at: [0, -0.115, 0], w: 0.03, h: 0.014 }, { at: [0, -0.085, 0], w: 0.07, h: 0.03 }, { at: [0, -0.03, 0], w: 0.082, h: 0.036 }, { at: [0, 0.03, 0], w: 0.058, h: 0.028 }, { at: [0, 0.08, 0], w: 0.022, h: 0.014 }], { sides: 14, ends: [0.012, "open"] }), (_x, _y, z) => (z < -0.004 ? LUTE : 0xa2683a), { crisp: true });
  k.add(lathe([[0.024, -0.004], [0.027, 0], [0.024, 0.004]], 12, { ends: [0, 0] }), GOLD, { y: -0.026, z: -0.036, rx: Math.PI / 2, shine: 0.6 });
  k.add(shape.cylinder(0.018, 0.018, 0.005, 12), 0x4a3024, { y: -0.026, z: -0.0395, rx: Math.PI / 2 });
  k.add(shape.box(0.06, 0.009, 0.01), 0x7a4a2c, { y: -0.078, z: -0.032 });
  k.add(shape.box(0.026, 0.17, 0.014), 0x8a5a34, { y: 0.15, z: -0.022, rx: 0.03 });
  k.add(shape.box(0.032, 0.065, 0.012), 0x7a4a2c, { y: 0.252, z: 0.0, rx: 0.75 });
  for (const x of [-0.0075, 0, 0.0075]) k.add(sweep([{ at: [x, -0.08, -0.039], w: 0.0013 }, { at: [x, -0.02, -0.0435], w: 0.0013 }, { at: [x, 0.228, -0.031], w: 0.0013 }], { sides: 3 }), CREAM);
  for (const i of [0, 1, 2]) both((s) => k.add(shape.gem(0.0085), GOLD, { x: s * 0.022, y: 0.232 + i * 0.018, z: -0.014 + i * 0.016, shine: 0.7 }));
}

const GAIT: Gait = { walk: "march", strike: "thrust", level: 1 };
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: 0.42, handR: [-0.3, -0.36, 0.74], handL: [0.62, -0.42, -0.1], elbowR: [-0.8, -0.7, -0.2], elbowL: [1, 0.2, -0.8], feet: { left: -0.05, right: 0.06 } },
  dress: () => ({ tunic: CRIMSON, sleeve: CREAM, cuff: CREAM }),
  covers: "none",
  head(k, f) {
    // The hat: a broad brim turned up on her right, a band of gold, a plume over the back.
    inHead(k, f.m, () => k.group({ y: 0.044, z: -0.012, rx: -0.14, rz: -0.16 }, () => {
      const brim = (r: number, low: number): V3[] => Array.from({ length: 21 }, (_, i) => {
        const a = (i / 20) * Math.PI * 2;
        const up = Math.max(0, -Math.sin(a)) ** 1.6;
        return [Math.sin(a) * r * (1 - up * 0.2), low + up * (r - 0.07) * 1.05 - Math.cos(a) * 0.004, Math.cos(a) * r * 1.02];
      });
      k.add(sheet([brim(0.074, 0.004), brim(0.108, 0.0), brim(0.14, 0.002)], 0.007), f.banner);
      k.add(sweep([{ at: [0, -0.002, 0], w: 0.077, h: 0.077 }, { at: [0, 0.036, 0], w: 0.074, h: 0.074 }, { at: [0, 0.062, -0.002], w: 0.06, h: 0.06 }], { sides: 14, ends: ["open", 0.012] }), f.banner);
      k.add(lathe([[0.079, 0.004], [0.081, 0.013], [0.078, 0.024]], 14, { ends: ["open", "open"] }), GOLD, { shine: 0.7 });
      const spine: V3[] = [[-0.07, 0.02, 0.036], [-0.086, 0.09, 0.02], [-0.085, 0.142, -0.04], [-0.06, 0.142, -0.12], [-0.035, 0.09, -0.18]];
      const wide = [0.008, 0.034, 0.044, 0.038, 0.004];
      k.add(sheet(spine.map(([x, y, z], i) => [-1, 0, 1].map((a): V3 => [x + a * wide[i]!, y - Math.abs(a) * wide[i]! * 0.35, z + (i % 2 ? 0.006 : -0.006) * Math.abs(a)])), 0.005), (x, _y, _z) => (x < -0.09 ? shade(CREAM, 0.94) : CREAM));
      k.add(plate(Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785) * 0.015, Math.sin(i * 0.785) * 0.015] as [number, number]), 0.01, 0.003), GOLD, { x: -0.078, y: 0.018, z: 0.03, ry: -1.1, shine: 0.8 });
    }));
  },
  chest(k, f) {
    const { m } = f;
    const u = m.unit;
    // Puffed sleeves in the owner's colour, slashed with cream.
    both((s) => k.group({ x: s * m.shoulder.x * 1.05, y: m.shoulder.y - 0.012 * u, rz: s * 0.5 }, () => {
      const n = 16;
      k.add(sweep([{ at: [0, -0.043 * u, 0], w: 0.028 * u }, { at: [0, -0.024 * u, 0], w: 0.05 * u }, { at: [0, 0.006 * u, 0], w: 0.053 * u }, { at: [0, 0.034 * u, 0], w: 0.034 * u }], { sides: n, ends: ["open", 0.006] }), byCell(n, (_j, i) => (i % 4 < 2 ? f.banner : CREAM)));
    }));
    // The lute on its strap, its neck over the left shoulder.
    k.group({ x: -0.004, y: m.chest.y + 0.012, z: -m.chest.h - 0.042 * u, rz: -0.62, s: u * 1.16 }, () => lute(k));
    const y0 = m.shoulder.y + 0.022;
    k.add(sweep([{ at: [m.chest.w * 0.72, y0, 0], w: 0.013, h: 0.005 }, { at: [m.chest.w * 0.5, m.chest.y + 0.03, m.chest.h * 1.08], w: 0.013, h: 0.005 }, { at: [0, m.chest.y - 0.022, m.chest.h * 1.16], w: 0.013, h: 0.005 }, { at: [-m.waist.w * 0.9, m.waist.y + 0.016, m.waist.h * 0.72], w: 0.013, h: 0.005 }], { sides: 6, side: [0.6, 0.8, 0] }), 0x8a5a38);
    // The scabbard on her left hip.
    k.add(sweep([{ at: [m.waist.w * 1.2, m.waist.y - 0.012, 0.05], w: 0.012 }, { at: [m.waist.w * 1.75, m.waist.y - 0.13, -0.16], w: 0.007 }], { sides: 7, ends: [0.004, 0.01] }), 0x7d5034);
  },
  weapon(k) {
    // A rapier: a long thin blade behind a basket of gold.
    k.group({ rx: 0.62, rz: 0.12 }, () => {
      k.add(sweep([{ at: [0, 0.035, 0], w: 0.0115, h: 0.0065 }, { at: [0, 0.3, 0], w: 0.0085, h: 0.005 }, { at: [0, 0.4, 0], w: 0.0015, h: 0.0015 }], { sides: 4 }), 0xdde5ec, { facet: true, shine: 0.95 });
      k.add(lathe([[0.04, 0.022], [0.036, 0.036], [0.014, 0.046]], 12, { ends: ["open", 0] }), GOLD, { shine: 0.8 });
      k.add(lathe([[0.014, 0.044], [0.034, 0.034], [0.038, 0.022]].reverse() as [number, number][], 12, { ends: [0, "open"] }), shade(GOLD, 0.8), { shine: 0.6 });
      k.add(sweep([{ at: [0, 0.026, 0.037], w: 0.004 }, { at: [0, -0.014, 0.042], w: 0.004 }, { at: [0, -0.046, 0.012], w: 0.004 }], { sides: 5 }), GOLD, { shine: 0.8 });
      k.add(shape.box(0.09, 0.009, 0.009), GOLD, { y: 0.03, shine: 0.8 });
      k.add(lathe([[0.01, -0.04], [0.01, 0.03]], 7), 0x6b4a34);
      k.add(shape.ball(0.014, 8), GOLD, { y: -0.05, shine: 0.8 });
    });
  },
};

/** The lunge of a duellist: the front knee bends, the left arm swings back. */
function lunge(p: number): Pose {
  const k = curve(p, [[0, 0], [0.34, 0], [0.54, 1], [0.68, 1], [1, 0]]);
  return add(common(GAIT, "strike", p), { body: { y: -k * 0.028, z: k * 0.05 }, legR: { rx: -k * 1.15 }, shinR: { rx: k * 0.75 }, legL: { rx: k * 0.95 }, armL: { rx: k * 0.5, rz: k * 0.6 } });
}

export const ELARA: Finished = { gait: { ...GAIT, own: { strike: lunge } }, build: (k: Kit, banner) => soldier(k, BODY, KIT, banner) };

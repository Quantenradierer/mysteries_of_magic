// Dire riders (docs/art/models-3d.md, D): gnashers with spears on great grey wolves.
import { type Kit, shape } from "../kit";
import { curve, add } from "../motion";
import type { Pose } from "../rig";
import { sweep, type V3 } from "../shapes";
import { NONE, ragged } from "./body";
import type { Finished } from "./finished";
import { GNASHERS } from "./gnashers";
import { CAVALRY } from "./sets";
import { both, cap, type EquipmentSet, type Race, shade, soldier, STEEL } from "./soldier";
import { blanket, chestStrap, riderSpear, spearDown } from "./special-riding";

const GREY = 0x8b929d;
const DARK = 0x596070;
const PALE = 0xd9dbe0;
const PALE_GREY = 0xaab0ba;
const NOSE = 0x2b2826;

// The wolf has the one tail.
const RIDER: Race = { ...GNASHERS, extra: NONE };

/** The wolf leaps and snaps while the spear comes down. */
function pounce(p: number): Pose {
  const crouch = curve(p, [[0, 0], [0.3, 1], [0.5, 0], [1, 0]]);
  const leap = curve(p, [[0, 0], [0.3, 0], [0.52, 1], [0.66, 0.85], [1, 0]]);
  const tip = crouch * 0.1 - leap * 0.2;
  return add({
    body: { rx: tip, y: leap * 0.07 - crouch * 0.015, z: leap * 0.06 - crouch * 0.03 },
    neck: { rx: -crouch * 0.35 + leap * 0.4 },
    head: { rx: crouch * 0.2 - leap * 0.2 },
    jaw: { rx: curve(p, [[0, 0], [0.3, 0.3], [0.5, 0.6], [0.6, 0.02], [1, 0]]) },
    legL: { rx: crouch * 0.3 - leap * 0.95 }, legR: { rx: crouch * 0.3 - leap * 0.7 },
    shinL: { rx: leap * 0.3 }, shinR: { rx: leap * 0.5 },
    legBL: { rx: leap * 0.55 - crouch * 0.15 }, legBR: { rx: leap * 0.45 - crouch * 0.15 },
    tail: { rx: leap * 0.5 },
  }, spearDown(p, 1.55, tip));
}

const SET: EquipmentSet = {
  ...CAVALRY,
  gait: { walk: "ride", strike: "lance", own: { strike: pounce } },
  stance: { ...CAVALRY.stance, handR: [-0.5, -0.35, 0.5], handL: [-0.1, -0.7, 0.55] },
  dress: (banner) => ({ tunic: banner }),
  covers: "none",
  shoulders: false,
  head: NONE,
  chest(k, f) {
    // One shoulder in rough iron with spikes.
    const { shoulder } = f.m;
    k.add(cap(0.066, 0.05, 7), STEEL, { x: -shoulder.x * 1.08, y: shoulder.y + 0.012, rz: 0.4, facet: true, shine: 0.7 });
    for (const [a, h] of [[0.35, 0.07], [0.95, 0.055]] as const) k.add(shape.cone(0.015, h, 4), 0xe9d3a4, { x: -shoulder.x * 1.08 - Math.sin(a) * 0.07, y: shoulder.y + 0.012 + Math.cos(a) * 0.066, rz: a });
  },
  weapon: (k, f) => riderSpear(k, f.m, { wood: 0x8f6034, long: 0.42, flag: f.banner, blade: 1.3 }),
};

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const top: V3 = front ? [s * 0.06, 0.29, 0.12] : [s * 0.055, 0.3, -0.17];
  const knee: V3 = front ? [s * 0.068, 0.15, 0.115] : [s * 0.07, 0.14, -0.235];
  const paw: V3 = front ? [s * 0.07, 0.03, 0.14 + s * 0.02] : [s * 0.072, 0.03, -0.195 - s * 0.02];
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    k.add(sweep(front ? [{ at: top, w: 0.044, h: 0.062 }, { at: [s * 0.068, 0.22, 0.112], w: 0.04, h: 0.048 }, { at: knee, w: 0.026, h: 0.029 }] : [{ at: top, w: 0.045, h: 0.075 }, { at: [s * 0.07, 0.235, -0.145], w: 0.045, h: 0.062 }, { at: [s * 0.071, 0.18, -0.195], w: 0.029, h: 0.034 }, { at: knee, w: 0.022, h: 0.024 }], { sides: 7, ends: ["open", 0.01] }), GREY);
    k.part(names[1], knee, () => {
      k.add(sweep([{ at: knee, w: front ? 0.026 : 0.022, h: front ? 0.028 : 0.024 }, { at: [paw[0], 0.045, paw[2]], w: 0.023 }], { sides: 6, ends: ["open", "open"] }), PALE);
      k.add(sweep([{ at: [paw[0], 0.026, paw[2] - 0.028], w: 0.025, h: 0.022 }, { at: [paw[0], 0.03, paw[2] + 0.004], w: 0.036, h: 0.029 }, { at: [paw[0], 0.02, paw[2] + 0.048], w: 0.032, h: 0.018 }], { sides: 6, ends: [0.006, 0.01], square: 2.5 }), PALE);
      for (const i of [-1, 0, 1]) k.add(shape.cone(0.007, 0.022, 3), NOSE, { x: paw[0] + i * 0.019, y: 0.013, z: paw[2] + 0.062 - Math.abs(i) * 0.005, rx: 1.75 });
    });
    // Long hair on the back of the leg.
    k.add(shape.cone(0.02, 0.075, 4), front ? DARK : GREY, { x: knee[0], y: knee[1] + 0.035, z: knee[2] - (front ? 0.03 : 0.022), rx: -2.5, s: [0.8, 1, 0.8] });
  });
}

function wolf(k: Kit, banner: number): void {
  const fur = (_x: number, y: number, z: number): number => (y > 0.345 ? DARK : y < 0.245 && z < 0.2 ? PALE : GREY);
  k.add(sweep([{ at: [0, 0.305, -0.235], w: 0.045, h: 0.048 }, { at: [0, 0.3, -0.18], w: 0.082, h: 0.084 }, { at: [0, 0.3, -0.07], w: 0.074, h: 0.072 }, { at: [0, 0.296, 0.04], w: 0.092, h: 0.096 }, { at: [0, 0.31, 0.13], w: 0.096, h: 0.108 }, { at: [0, 0.33, 0.19], w: 0.07, h: 0.08 }], { sides: 12, ends: [0.02, 0.03] }), fur);
  // Rough fur: a dark ridge that bristles over the withers and the rump, tufts under the chest and behind the elbows.
  const tuft = (x: number, y: number, z: number, h: number, rx: number, c: number, wide = 1, rz = 0): void => void k.add(shape.cone(0.026, h, 4), c, { x, y, z, rx, rz, s: [wide, 1, 0.6] });
  for (const [y, z, h] of [[0.405, 0.12, 0.1], [0.375, -0.15, 0.08], [0.375, -0.2, 0.09], [0.345, -0.245, 0.09]] as const) tuft(0, y, z, h, -1.95, DARK, 1.3);
  for (const [y, z, h] of [[0.205, 0.17, 0.09], [0.2, 0.11, 0.08], [0.215, 0.05, 0.07]] as const) tuft(0, y, z, h, -2.5, PALE, 1.5);
  both((s) => {
    tuft(s * 0.088, 0.25, 0.06, 0.1, -2.1, GREY, 1.1, s * 0.15);
    tuft(s * 0.085, 0.25, -0.215, 0.1, -2.1, GREY, 1.1, s * 0.1);
  });
  both((s) => {
    leg(k, s, true);
    leg(k, s, false);
  });
  k.part("neck", [0, 0.33, 0.14], () => {
    k.soft((_x, y, z) => (y + z - 0.42) / 0.14, () => {
      k.add(sweep([{ at: [0, 0.32, 0.12], w: 0.092, h: 0.1 }, { at: [0, 0.39, 0.2], w: 0.075, h: 0.08 }, { at: [0, 0.44, 0.27], w: 0.06, h: 0.062 }], { sides: 9, ends: ["open", 0.01] }), GREY);
      // The mane stands out round the neck in points.
      for (const [y, z, w, c] of [[0.35, 0.16, 0.118, DARK], [0.4, 0.215, 0.106, GREY], [0.445, 0.262, 0.09, PALE_GREY]] as const) k.add(ragged(sweep([{ at: [0, y - 0.018, z - 0.05], w, h: w * 1.06 }, { at: [0, y + 0.03, z + 0.05], w: w * 0.6, h: w * 0.62 }], { sides: 12, ends: ["open", "open"] }), 12, 0.045), c, { facet: true });
    });
    k.part("head", [0, 0.44, 0.26], () => {
      k.group({ y: 0.465, z: 0.29, rx: 0.16, s: 1.28 }, () => {
        k.add(sweep([{ at: [0, -0.006, -0.045], w: 0.04, h: 0.042 }, { at: [0, 0.004, -0.008], w: 0.058, h: 0.05 }, { at: [0, 0.002, 0.03], w: 0.047, h: 0.042 }, { at: [0, -0.006, 0.062], w: 0.028, h: 0.026 }, { at: [0, -0.008, 0.12], w: 0.021, h: 0.019 }], { sides: 8, ends: [0.01, 0.008], square: 2.3 }), (_x, y, z) => (y > 0.03 || (z > 0.05 && y > 0) ? DARK : GREY));
        k.add(shape.rock(0.0135), NOSE, { y: 0.004, z: 0.129, s: [1.1, 0.8, 0.8] });
        k.part("jaw", [0, -0.024, 0.02], () => k.group({ y: -0.024, z: 0.02, rx: 0.2 }, () => {
          k.add(sweep([{ at: [0, -0.008, -0.012], w: 0.034, h: 0.016 }, { at: [0, -0.008, 0.045], w: 0.022, h: 0.011 }, { at: [0, -0.004, 0.088], w: 0.015, h: 0.008 }], { sides: 6, ends: [0.004, 0.006] }), PALE);
          both((s) => k.add(shape.cone(0.006, 0.024, 3), 0xffffff, { x: s * 0.013, y: 0.01, z: 0.082 }));
        }));
        both((s) => {
          k.add(shape.cone(0.0065, 0.028, 3), 0xffffff, { x: s * 0.017, y: -0.032, z: 0.112, rx: Math.PI });
          k.add(shape.rock(0.0125), 0xffd23c, { x: s * 0.034, y: 0.016, z: 0.038, s: [0.7, 0.8, 1], rz: s * 0.4 });
          k.add(shape.gem(0.007), 0x17130f, { x: s * 0.039, y: 0.016, z: 0.046 });
          k.add(sweep([{ at: [s * 0.034, 0.032, -0.014], w: 0.024, h: 0.013 }, { at: [s * 0.043, 0.072, -0.02], w: 0.017, h: 0.009 }, { at: [s * 0.048, 0.112, -0.03], w: 0.001 }], { sides: 5, ends: ["open", "open"], side: [1, 0, 0] }), DARK);
          // Whiskers of fur on the cheeks.
          k.add(shape.cone(0.024, 0.075, 4), PALE, { x: s * 0.056, y: -0.02, z: -0.012, rx: -2.2, rz: -s * 0.55, s: [0.6, 1, 1] });
        });
      });
    });
  });
  k.part("tail", [0, 0.33, -0.23], () => k.soft((_x, _y, z) => (-0.21 - z) / 0.07, () => k.add(sweep([{ at: [0, 0.325, -0.215], w: 0.022 }, { at: [0, 0.32, -0.29], w: 0.042 }, { at: [0, 0.28, -0.37], w: 0.052 }, { at: [0, 0.235, -0.43], w: 0.034 }, { at: [0, 0.205, -0.475], w: 0.002 }], { sides: 7, ends: ["open", "open"] }), (_x, _y, z) => (z < -0.4 ? PALE : z < -0.3 ? DARK : GREY))));
  blanket(k, { y: 0.305, z: -0.03, half: 0.092, high: 0.09, drop: 0.085, long: 0.2, colour: banner, trim: 0x7a5232, points: true });
  k.add(sweep([{ at: [0, 0.4, -0.1], w: 0.058, h: 0.022 }, { at: [0, 0.388, -0.03], w: 0.066, h: 0.02 }, { at: [0, 0.4, 0.04], w: 0.05, h: 0.022 }], { sides: 6, ends: [0.012, 0.012] }), 0x9a7048);
  chestStrap(k, { y: 0.27, z: 0.12, w: 0.1, h: 0.122, colour: shade(0x7a5232, 1.1), stud: 0xb8a690 });
}

export const direRiders: Finished = {
  gait: SET.gait,
  build(k, banner) {
    k.group({ s: 1.14 }, () => wolf(k, banner));
    soldier(k, RIDER, SET, banner, { y: 0.462, z: -0.045, spread: 0.135 });
  },
};

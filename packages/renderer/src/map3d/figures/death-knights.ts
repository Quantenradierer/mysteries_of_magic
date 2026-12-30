// Death Knights (docs/art/models-3d.md, E): a knight in dark violet plate with a horned helm and a lance, on a winged horse of
// bones. Shield, pennon and the rags over the horse's back have the owner's colour.
import { type Kit, shape } from "../kit";
import { envelope, poseOf, TAU } from "../motion";
import type { Gait } from "../rig";
import { dome, lathe, sheet, sweep, type V3 } from "../shapes";
import { batWing, on, type Side } from "./fiends";
import type { Finished } from "./finished";
import { HUMAN } from "./human";
import { SADDLE } from "./horse";
import { onHead, spearHead, strapped } from "./sets";
import { both, cap, DARK_LEATHER, type EquipmentSet, type Race, shade, soldier } from "./soldier";

const BONE = 0xebe0c4;
const SHADE = 0xb9ab92;
const HOLLOW = 0x4d4454;
const PLATE = 0x6d6986;
const TRIM = 0xb685e8;
const COLD = 0xd9a0ff;

const RIDE: Gait = {
  walk: "ride",
  strike: "lance",
  own: {
    // A gallop with beating wings.
    walk(at, cells, offset) {
      const k = envelope(at, cells, 0.25);
      const a = (at + offset * 0.18) * TAU;
      const s = Math.sin(a) * k;
      return { ...poseOf({ walk: "ride", strike: "lance" }, { walk: { at, cells } }, offset), wingL: { rz: s * 0.38 }, wingR: { rz: -s * 0.38 }, tipL: { rz: Math.sin(a - 0.9) * 0.3 * k }, tipR: { rz: -Math.sin(a - 0.9) * 0.3 * k } };
    },
    strike(p) {
      const up = Math.sin(p * TAU) * envelope(p, 1, 0.2) * 0.5;
      return { ...poseOf({ walk: "ride", strike: "lance" }, { strike: p * 0.84 }), wingL: { rz: up }, wingR: { rz: -up } };
    },
  },
};

const KNIGHT: Race = {
  ...HUMAN,
  m: { ...HUMAN.m, unit: 1.08, shoulder: { x: 0.112, y: 0.37 }, chest: { y: 0.325, w: 0.1, h: 0.072 }, head: { y: 0.475, z: 0.012, r: 0.073 }, arm: 1.16, leg: 1.12 },
  cloth: { legs: PLATE, boots: shade(PLATE, 0.9), belt: DARK_LEATHER },
  gear: { steel: PLATE, darkSteel: 0x5f5874, mail: 0x6c6684, gold: TRIM, wood: 0x6a5a74, shine: 0.7 },
  // Nothing but darkness and two lights behind the visor.
  head(k, m) {
    k.group({ y: m.head.y, z: m.head.z, s: m.head.r / 0.07 }, () => {
      k.add(sweep([{ at: [0, -0.06, 0.012], w: 0.046, h: 0.046 }, { at: [0, 0.02, 0.006], w: 0.058, h: 0.06 }], { sides: 7, ends: ["open", "open"] }), HOLLOW);
      both((s) => k.add(shape.gem(0.018), 0xf0c4ff, { x: s * 0.026, y: -0.002, z: 0.066, s: [1.4, 0.8, 0.6], rz: s * 0.4, glow: true }));
    });
  },
};

const ARMS: EquipmentSet = {
  gait: RIDE,
  stance: { handR: [-0.5, -0.56, 0.36], handL: [0.3, -0.55, 0.62], elbowR: [-0.8, -0.3, -0.6], elbowL: [1, -0.3, -0.3], feet: { left: 0, right: 0 } },
  dress: () => ({ tunic: PLATE, sleeve: 0x7d7a96, cuff: 0x9a94b4 }),
  covers: "helmet",
  shoulders: true,
  head(k, f) {
    onHead(k, f, () => {
      // A closed helm: bowl, cheek guards that leave a dark gap, and two horns.
      k.add(lathe([[0.076, 0.014], [0.076, 0.04], [0.06, 0.078], [0.02, 0.106]], 9, { ends: ["open", 0.012] }), PLATE, { z: -0.002, shine: 0.7 });
      k.add(lathe([[0.078, 0.01], [0.083, 0.018], [0.078, 0.03]], 9, { ends: ["open", "open"] }), TRIM, { z: -0.002, shine: 0.5 });
      k.add(sweep([{ at: [0, -0.1, -0.012], w: 0.064, h: 0.054 }, { at: [0, 0.014, -0.014], w: 0.073, h: 0.062 }], { sides: 8, ends: ["open", "open"] }), shade(PLATE, 0.86), { shine: 0.5 });
      both((s) => {
        k.add(sheet(s > 0 ? [[[0.012, -0.088, 0.074], [0.064, -0.074, 0.026]], [[0.02, -0.018, 0.078], [0.074, -0.012, 0.026]]] : [[[-0.064, -0.074, 0.026], [-0.012, -0.088, 0.074]], [[-0.074, -0.012, 0.026], [-0.02, -0.018, 0.078]]], 0), PLATE, { shine: 0.7 });
        k.add(sweep([{ at: [s * 0.06, 0.046, 0], w: 0.021 }, { at: [s * 0.12, 0.072, -0.004], w: 0.017 }, { at: [s * 0.138, 0.15, 0.008], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), BONE, { shine: 0.2 });
      });
      k.add(shape.box(0.014, 0.075, 0.012), TRIM, { y: -0.008, z: 0.08 });
    });
  },
  chest(k, { m, banner }) {
    both((s) => {
      k.add(cap(0.058, 0.05, 7), PLATE, { x: s * m.shoulder.x * 1.04, y: m.shoulder.y + 0.008, rz: -s * 0.4, shine: 0.7 });
      k.add(shape.cone(0.018, 0.062, 4), TRIM, { x: s * m.shoulder.x * 1.18, y: m.shoulder.y + 0.06, rz: -s * 0.4, shine: 0.4 });
    });
    // A torn cloak in the owner's colour.
    const row = (t: number): V3[] => [-1, -0.5, 0, 0.5, 1].map((a, i) => [a * (0.095 + t * 0.045), m.shoulder.y + 0.03 - t * 0.19 - (t === 1 && i % 2 ? 0.045 : 0), -0.074 - t * 0.075 + a * a * 0.03]);
    k.add(sheet([row(0), row(0.5), row(1)], 0.005), banner);
  },
  weapon(k, f) {
    k.group({ rx: 0.12, rz: 0.1 }, () => {
      k.add(sweep([{ at: [0, -0.2, 0], w: 0.0165 }, { at: [0, 0.06, 0], w: 0.0175 }, { at: [0, 0.5, 0], w: 0.0105 }], { sides: 6, ends: [0.004, "open"] }), 0xb0a2c0);
      k.add(lathe([[0.046, 0.026], [0.015, 0.082]], 7, { ends: [0, "open"] }), 0xaab4bf, { shine: 0.7 });
      spearHead(k, 0.49, 1.15);
      k.add(sheet([[[0.004, 0.485, -0.012], [0.014, 0.47, -0.09], [-0.012, 0.455, -0.165]], [[0.004, 0.395, -0.012], [0.014, 0.415, -0.09], [-0.012, 0.395, -0.165]]], 0.003), f.banner);
    });
  },
  left(k, f) {
    const outline: [number, number][] = [[0, -0.13], [0.066, -0.05], [0.084, 0.04], [0.09, 0.1], [0.04, 0.084], [0, 0.104], [-0.04, 0.084], [-0.09, 0.1], [-0.084, 0.04], [-0.066, -0.05]];
    strapped(k, f, 0.42, 0.1, () => {
      k.add(dome(outline.map(([x, y]) => [x * 1.12, y * 1.1]), 0.03, 0.012, 1), 0xe3ae3f, { shine: 0.5, z: -0.004 });
      k.add(dome(outline.map(([x, y]) => [x * 0.92, y * 0.92]), 0.032, 0.008, 1), f.banner, { z: 0.006 });
    });
  },
};

/** A leg of bare bones: two shafts with thick ends, and a hoof. */
function boneLeg(k: Kit, s: Side, z: number, front: boolean, step: number): void {
  const top = on(s, [0.054, 0.35, z]);
  const knee = on(s, [0.068, 0.175, z + (front ? 0.014 : -0.036) + step * 0.5]);
  const foot = on(s, [0.07, 0.045, z + (front ? 0 : -0.01) + step]);
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    k.add(sweep([{ at: top, w: 0.028, h: 0.044 }, { at: [(top[0] + knee[0]) / 2, 0.262, z + (front ? 0.014 : 0.006)], w: 0.0165, h: 0.02 }, { at: knee, w: 0.023 }], { sides: 5, ends: [0.014, 0.012] }), BONE);
    k.part(names[1], knee, () => {
      k.add(sweep([{ at: knee, w: 0.021 }, { at: [(knee[0] + foot[0]) / 2, 0.11, (knee[2] + foot[2]) / 2], w: 0.0125 }, { at: foot, w: 0.02 }], { sides: 5, ends: [0.01, "open"] }), BONE);
      k.add(lathe([[0.034, 0], [0.023, 0.048]], 6, { ends: ["open", 0] }), 0x7a6f86, { x: foot[0], z: foot[2] + 0.008 });
    });
  });
}

function boneHorse(k: Kit, banner: number): void {
  // Ribs like hoops round a dark hollow, under a knotted spine.
  k.add(sweep([{ at: [0, 0.375, -0.13], w: 0.045, h: 0.045 }, { at: [0, 0.36, -0.03], w: 0.072, h: 0.078 }, { at: [0, 0.362, 0.12], w: 0.07, h: 0.085 }, { at: [0, 0.38, 0.18], w: 0.04, h: 0.05 }], { sides: 8, ends: [0.01, 0.02] }), HOLLOW);
  for (const [z, w, h, y] of [[-0.075, 0.08, 0.076, 0.368], [-0.02, 0.09, 0.09, 0.36], [0.035, 0.093, 0.098, 0.358], [0.09, 0.09, 0.103, 0.36], [0.145, 0.074, 0.09, 0.37]] as const) k.add(sweep([{ at: [0, y, z - 0.0115], w, h }, { at: [0, y - 0.006, z + 0.0115], w, h }], { sides: 9, ends: ["open", "open"], turn: 0.17 }), BONE);
  k.add(sweep([{ at: [0, 0.45, 0.17], w: 0.026 }, { at: [0, 0.46, 0], w: 0.025 }, { at: [0, 0.455, -0.13], w: 0.027 }, { at: [0, 0.43, -0.23], w: 0.02 }], { sides: 5, ends: [0.01, 0.01] }), SHADE);
  // Hip and shoulder bones.
  both((s) => {
    k.add(sweep([{ at: [s * 0.03, 0.45, -0.15], w: 0.034, h: 0.026 }, { at: [s * 0.066, 0.4, -0.18], w: 0.034, h: 0.05 }, { at: [s * 0.056, 0.35, -0.17], w: 0.024, h: 0.034 }], { sides: 6, ends: [0.012, 0.01] }), BONE);
    k.add(sweep([{ at: [s * 0.05, 0.455, 0.1], w: 0.014, h: 0.032 }, { at: [s * 0.086, 0.4, 0.125], w: 0.014, h: 0.036 }, { at: [s * 0.062, 0.34, 0.14], w: 0.018, h: 0.026 }], { sides: 5, ends: [0.01, 0.008] }), BONE);
  });
  boneLeg(k, 1, 0.135, true, 0.028);
  boneLeg(k, -1, 0.135, true, -0.02);
  boneLeg(k, 1, -0.165, false, -0.03);
  boneLeg(k, -1, -0.165, false, 0.016);

  k.part("neck", [0, 0.42, 0.16], () => {
    k.soft((_x, y) => (y - 0.38) / 0.1, () => {
      const spine: V3[] = [[0, 0.43, 0.16], [0, 0.49, 0.2], [0, 0.55, 0.235], [0, 0.61, 0.262], [0, 0.66, 0.28]];
      k.add(sweep(spine.map((at) => ({ at, w: 0.022 })), { sides: 5, ends: ["open", "open"] }), SHADE);
      spine.slice(0, 4).forEach(([, y, z], i) => k.add(shape.rock(0.041 - i * 0.003), BONE, { y: y + 0.02, z: z + 0.014, rx: 0.6, s: [0.95, 0.62, 1.15] }));
      // A thin mane of cold fire.
      spine.forEach(([, y, z], i) => k.add(shape.cone(0.021, 0.1 + (i % 2) * 0.03, 4), i % 2 ? TRIM : COLD, { y: y + 0.044, z: z - 0.054, rx: -0.95, s: [0.6, 1, 1.1], glow: true }));
    });
    k.part("head", [0, 0.655, 0.285], () => k.group({ y: 0.672, z: 0.292, rx: 0.72, s: 1.14 }, () => {
      // A horse's skull: broad brow, long thin nose, the jaw apart from it.
      k.add(sweep([{ at: [0, 0.012, -0.042], w: 0.03, h: 0.032 }, { at: [0, 0.016, 0.008], w: 0.046, h: 0.04 }, { at: [0, 0.018, 0.07], w: 0.027, h: 0.025 }, { at: [0, 0.012, 0.142], w: 0.024, h: 0.021 }], { sides: 7, ends: [0.01, 0.008] }), BONE);
      k.part("jaw", [0, -0.02, -0.02], () => k.add(sweep([{ at: [0, -0.034, -0.02], w: 0.032, h: 0.03 }, { at: [0, -0.03, 0.05], w: 0.02, h: 0.012 }, { at: [0, -0.022, 0.132], w: 0.017, h: 0.009 }], { sides: 5, ends: [0.006, 0.006] }), SHADE));
      both((s) => {
        k.add(shape.rock(0.02), HOLLOW, { x: s * 0.037, y: 0.026, z: 0.02, s: [0.6, 0.9, 1.1] });
        k.add(shape.gem(0.0165), 0xf0c4ff, { x: s * 0.045, y: 0.027, z: 0.022, s: [0.7, 1, 1.1], glow: true });
        k.add(shape.gem(0.009), HOLLOW, { x: s * 0.014, y: 0.03, z: 0.138, s: [0.7, 0.7, 1.5] });
        k.add(shape.cone(0.013, 0.06, 4), BONE, { x: s * 0.026, y: 0.062, z: -0.026, rx: -0.6, rz: -s * 0.25 });
      });
    }));
  });
  k.part("tail", [0, 0.43, -0.23], () => {
    k.add(sweep([{ at: [0, 0.43, -0.22], w: 0.018 }, { at: [0, 0.4, -0.29], w: 0.014 }, { at: [0, 0.3, -0.33], w: 0.01 }], { sides: 4, ends: ["open", 0.006] }), BONE);
    for (const [y, z, h] of [[0.37, -0.325, 0.11], [0.3, -0.345, 0.13], [0.24, -0.35, 0.13]] as const) k.add(shape.cone(0.022, h, 4), y > 0.3 ? COLD : TRIM, { y: y - 0.03, z: z - 0.01, rx: Math.PI + 0.35, s: [0.6, 1, 1], glow: true });
  });
  // Rags of the owner's colour under the saddle.
  const across = (z: number, long: number): V3[] => [[0.116, 0.39 - long, z], [0.108, 0.41, z], [0.06, 0.474, z], [0, 0.488, z], [-0.06, 0.474, z], [-0.108, 0.41, z], [-0.116, 0.39 - long, z]];
  k.add(sheet([across(-0.11, 0.1), across(-0.065, 0.045), across(-0.015, 0.11), across(0.03, 0.05), across(0.07, 0.09)], 0.004), banner);
  k.add(sweep([{ at: [0, 0.5, -0.085], w: 0.056, h: 0.026 }, { at: [0, 0.482, -0.02], w: 0.062, h: 0.016 }, { at: [0, 0.5, 0.045], w: 0.046, h: 0.026 }], { sides: 5, ends: [0.01, 0.01] }), 0x7a5a6a);
  both((s) => batWing(k, s, { root: [0.065, 0.45, 0.075], elbow: [0.17, 0.63, -0.08], wrist: [0.23, 0.79, -0.1], tips: [[0.38, 0.86, -0.28], [0.4, 0.65, -0.38], [0.31, 0.48, -0.4]], foot: [0.08, 0.43, -0.12], bone: BONE, inner: 0x7d6a9a, outer: 0xc0a4e4, thick: 0.0165, cut: 0.24, torn: 0.1, cols: 5, rows: 3, sides: 5 }));
}

export const deathKnights: Finished = { gait: RIDE, wide: true, build(k, banner) { boneHorse(k, banner); soldier(k, KNIGHT, ARMS, banner, { ...SADDLE, y: SADDLE.y + 0.016 }); } };

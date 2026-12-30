// Nightmares (docs/art/models-3d.md, D): black winged horses, mane, tail and hooves of violet fire. They gallop on the air.
import { type Kit, shape } from "../kit";
import { add, curve, LOOSE, poseOf } from "../motion";
import type { Gait, Pose } from "../rig";
import { sweep } from "../shapes";
import type { Finished } from "./finished";
import { flame, VIOLET_FIRE } from "./flame";
import { leatherWing } from "./leather-wing";
import { hide } from "./pelt";
import { both, shade } from "./soldier";
import { rear, steed } from "./steed";

const COAT = 0x4f4966;
/** Moonlight along the back. */
const SHEEN = 0x7c74a6;
const DARK = 0x413c4e;
const HOT = { hot: 0xffe3ff, mid: 0xd873ff, tip: 0x8c38ee };
/** Against the measures of a riding horse. */
const SIZE = 1.3;

const RIDE: Gait = { walk: "ride", strike: "lance" };
const FLY: Gait = { walk: "fly", strike: "bite" };

/** The legs gallop while the wings beat. */
function gallop(at: number, cells: number, offset: number): Pose {
  const { body, wingL, wingR, tipL, tipR } = poseOf(FLY, { walk: { at, cells } }, offset);
  const { rider: _none, weapon: _no, ...run } = poseOf(RIDE, { walk: { at, cells } }, offset);
  return add(run, { body: { y: body!.y }, wingL, wingR, tipL, tipR } as Pose);
}

/** It rears, fire gathers before its brow, and a toss of the head throws it. */
function blaze(p: number): Pose {
  const back = curve(p, [[0, 0], [LOOSE * 0.75, 1], [LOOSE, -0.6], [0.6, -0.5], [1, 0]]);
  const gather = curve(p, [[0, 0], [LOOSE * 0.4, 1], [LOOSE + 0.04, 1], [0.7, 0], [1, 0]]);
  const up = curve(p, [[0, 0], [LOOSE * 0.75, 0.5], [LOOSE + 0.04, -0.35], [1, 0]]);
  return {
    body: { rx: -Math.max(0, back) * 0.32 - Math.min(0, back) * 0.12, y: Math.max(0, back) * 0.07 },
    neck: { rx: -back * 0.35 },
    head: { rx: -back * 0.25 },
    legL: { rx: -Math.max(0, back) * 0.9 },
    legR: { rx: -Math.max(0, back) * 0.6 },
    shinL: { rx: Math.max(0, back) * 1.1 },
    shinR: { rx: Math.max(0, back) * 0.9 },
    legBL: { rx: Math.max(0, back) * 0.3 },
    legBR: { rx: Math.max(0, back) * 0.2 },
    wingL: { rz: up }, wingR: { rz: -up }, tipL: { rz: up * 0.6 }, tipR: { rz: -up * 0.6 },
    spark: { y: gather * 0.17, z: gather * 0.05, s: curve(p, [[0, 1], [LOOSE * 0.85, 5], [LOOSE, 5], [LOOSE + 0.02, 0.1], [0.75, 0.1], [1, 1]]) },
  };
}

function strike(p: number): Pose {
  const up = curve(p, [[0, 0], [0.34, 0.5], [0.58, -0.4], [1, 0]]);
  return add(rear(p, 0.6), { wingL: { rz: up }, wingR: { rz: -up }, tipL: { rz: up * 0.6 }, tipR: { rz: -up * 0.6 } });
}

const coat = hide(SHEEN, COAT, DARK);

function neckAndHead(k: Kit): void {
  k.part("neck", [0, 0.4, 0.16], () => {
    k.soft((_x, y) => (y - 0.36) / 0.12, () => {
      k.add(sweep([{ at: [0, 0.385, 0.14], w: 0.074, h: 0.1 }, { at: [0, 0.48, 0.2], w: 0.055, h: 0.08 }, { at: [0, 0.57, 0.244], w: 0.044, h: 0.062 }, { at: [0, 0.64, 0.282], w: 0.041, h: 0.052 }], { sides: 9, ends: ["open", "open"] }), coat);
      // The mane: a row of flames that blow back.
      const crest: readonly (readonly [number, number, number])[] = [[0.455, 0.07, 0.1], [0.52, 0.112, 0.125], [0.585, 0.155, 0.14], [0.645, 0.2, 0.15], [0.695, 0.25, 0.14]];
      crest.forEach(([y, z, l], i) => {
        const x = i % 2 ? 0.014 : -0.014;
        flame(k, [x * 0.4, y - 0.006, z + 0.03], [x * 2.6, y + l * 0.62, z - l * 0.82], 0.036, VIOLET_FIRE, [0, 0.022, -0.004]);
        flame(k, [x * -0.6, y - 0.02, z + 0.034], [x * -3.6, y + l * 0.2, z - l * 0.72], 0.028, VIOLET_FIRE, [x * -0.8, 0.02, 0]);
      });
    });
    k.part("head", [0, 0.655, 0.285], () => k.group({ y: 0.655, z: 0.29, rx: 0.66, s: 1.14 }, () => {
      k.add(sweep([{ at: [0, 0.016, -0.04], w: 0.035, h: 0.042 }, { at: [0, 0.008, 0.012], w: 0.047, h: 0.055 }, { at: [0, 0.01, 0.07], w: 0.035, h: 0.041 }, { at: [0, 0.008, 0.12], w: 0.031, h: 0.031 }, { at: [0, 0.004, 0.152], w: 0.029, h: 0.026 }], { sides: 9, ends: ["open", 0.014] }), (_x, _y, z) => (z > 0.135 ? 0x6b6282 : COAT));
      both((s) => {
        // Burning eyes under hard brows, smoke-hot nostrils, ears laid back.
        k.add(shape.rock(0.0155), 0xff5038, { x: s * 0.0415, y: 0.024, z: 0.032, s: [0.6, 0.9, 1.35], glow: true });
        k.add(sweep([{ at: [s * 0.026, 0.036, 0.062], w: 0.006 }, { at: [s * 0.0385, 0.041, 0.03], w: 0.0085 }, { at: [s * 0.036, 0.047, -0.004], w: 0.005 }], { sides: 4, ends: [0.003, 0.003] }), SHEEN);
        k.add(shape.gem(0.0095), 0xff7a4a, { x: s * 0.02, y: 0.018, z: 0.158, glow: true });
        k.add(shape.cone(0.019, 0.075, 5), COAT, { x: s * 0.028, y: 0.078, z: -0.038, rx: -0.75, rz: -s * 0.28, s: [1, 1, 0.6] });
        // Spikes along the cheek.
        k.add(shape.cone(0.011, 0.045, 4), 0x9a93ad, { x: s * 0.047, y: -0.028, z: 0.0, rx: -1.9, rz: -s * 0.4, shine: 0.4 });
      });
      // The forelock, and the fire it throws.
      flame(k, [0, 0.05, -0.02], [0, 0.135, -0.05], 0.027, VIOLET_FIRE, [0, 0.01, 0.01]);
      k.part("spark", [0, 0.02, 0], () => {
        // At rest it lies hidden inside the skull; `blaze` lifts it out.
        k.add(shape.rock(0.01, 1), 0xffc8ff, { y: 0.02, z: 0.0, glow: true });
        for (const [x, y, z] of [[0.012, 0.026, -0.014], [-0.013, 0.022, -0.012], [0, 0.032, -0.006], [0, 0.01, -0.03]] as const) flame(k, [x * 0.4, 0.02 + y * 0.1, z * 0.2], [x, 0.02 + y, z], 0.0075, HOT);
      });
      k.part("jaw", [0, -0.018, 0.02], () => k.add(sweep([{ at: [0, -0.026, 0.02], w: 0.026, h: 0.022 }, { at: [0, -0.03, 0.08], w: 0.022, h: 0.015 }, { at: [0, -0.024, 0.138], w: 0.02, h: 0.013 }], { sides: 6, ends: ["open", 0.006] }), DARK));
    }));
  });
}

export function nightmare(k: Kit): void {
  k.group({ s: SIZE }, () => {
    steed(k, {
      coat, shanks: DARK, hoof: 0x6a5f7e, girth: 0.98,
      // In mid-leap: the front legs drawn up, the hind ones pushing off.
      front: (s) => (s > 0 ? { knee: [0.07, 0.235, 0.255], hoof: [0.072, 0.115, 0.2] } : { knee: [-0.07, 0.19, 0.2], hoof: [-0.072, 0.075, 0.135] }),
      back: (s) => (s > 0 ? { knee: [0.07, 0.185, -0.215], hoof: [0.072, 0.07, -0.27] } : { knee: [-0.07, 0.175, -0.175], hoof: [-0.072, 0.055, -0.205] }),
      atHoof(kit, [x, y, z], _front, s) {
        // Fire licks up and back from every hoof.
        flame(kit, [x + s * 0.012, y - 0.018, z - 0.014], [x + s * 0.034, y + 0.085, z - 0.085], 0.03, HOT, [s * 0.012, -0.008, -0.022]);
        flame(kit, [x - s * 0.014, y - 0.02, z - 0.016], [x - s * 0.014, y + 0.05, z - 0.105], 0.024, HOT, [0, -0.012, -0.012]);
        flame(kit, [x + s * 0.02, y - 0.016, z + 0.014], [x + s * 0.046, y + 0.062, z - 0.01], 0.02, HOT, [s * 0.014, -0.004, 0.004]);
      },
    });
    neckAndHead(k);
    k.part("tail", [0, 0.42, -0.25], () => k.soft((_x, _y, z) => (-0.22 - z) / 0.08, () => {
      flame(k, [0, 0.42, -0.24], [0, 0.35, -0.6], 0.052, VIOLET_FIRE, [0, 0.085, 0], 6);
      flame(k, [0.014, 0.41, -0.25], [0.06, 0.22, -0.5], 0.038, VIOLET_FIRE, [0.012, 0.05, -0.02]);
      flame(k, [-0.014, 0.41, -0.25], [-0.05, 0.27, -0.55], 0.036, VIOLET_FIRE, [-0.012, 0.06, -0.01]);
      flame(k, [0, 0.43, -0.25], [0.01, 0.55, -0.52], 0.034, VIOLET_FIRE, [0, 0.02, -0.02]);
    }));
    both((s) => leatherWing(k, s, {
      root: [0.07, 0.445, 0.06], elbow: [0.2, 0.6, -0.03], wrist: [0.3, 0.75, 0.05],
      tips: [[0.6, 0.86, -0.06], [0.62, 0.64, -0.17], [0.47, 0.46, -0.26]], foot: [0.075, 0.4, -0.12],
      arm: 0.034, finger: 0.0125, bone: shade(COAT, 1.12), skin: [0x55457c, 0xa95ce6], claw: 0xc9bfe0, cut: 0.26, bow: 0.04,
    }));
  });
}

export const nightmares: Finished = { gait: { walk: "fly", strike: "bite", shoot: "cast", own: { walk: gallop, shoot: blaze, strike } }, build: nightmare, plain: true, wide: true };

// Manticores (docs/art/models-3d.md, D): a lion with the wings of a bat and the tail of a scorpion, which strikes over its head.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Pose } from "../rig";
import { sheet, smooth, sweep, type V3 } from "../shapes";
import { mix } from "./body";
import type { Finished } from "./finished";
import { leatherWing } from "./leather-wing";
import { flesh, hide } from "./pelt";
import { both, shade } from "./soldier";

const COAT = 0xd6913f;
const BACK = 0xa8622e;
const BELLY = 0xeec58a;
const STRIPE = 0x8a4a26;
const MANE = 0x8a3a22;
const MANE_TIP = 0xb8552a;
const SHELL = 0x8c3b30;
const SHELL_PALE = 0xae5438;
const IVORY = 0xf4e8cf;

/** Dark along the back, pale below. */
const coat = hide(BACK, COAT, BELLY);
/** The legs pale towards the paws. */
const limb = hide(COAT, COAT, shade(COAT, 0.86));

/** The line of the tail, from the rump back and up, over, and forward to the sting. */
const TAIL: readonly V3[] = [[0, 0.47, -0.25], [0, 0.45, -0.34], [0, 0.48, -0.43], [0, 0.56, -0.495], [0, 0.66, -0.52], [0, 0.765, -0.505], [0, 0.86, -0.455], [0, 0.925, -0.375], [0, 0.95, -0.28]];

function tail(k: Kit): void {
  /** One ring of the shell: broad at its end, over the root of the next. */
  const ring = (i: number): void => {
    const [a, b] = [TAIL[i]!, TAIL[i + 1]!];
    const w = 0.052 - i * 0.0022;
    k.add(sweep([{ at: mix(a, b, -0.06), w: w * 0.62 }, { at: mix(a, b, 0.3), w: w * 1.0 }, { at: mix(a, b, 0.86), w: w * 1.06 }, { at: mix(a, b, 1.02), w: w * 0.7 }], { sides: 8, ends: ["open", 0.006] }), i % 2 ? SHELL_PALE : SHELL, { shine: 0.5 });
    if (i > 1) k.add(shape.cone(0.013, 0.04, 4), IVORY, { ...spike(a, b, w), shine: 0.3 });
  };
  const spike = (a: V3, b: V3, w: number): { y: number; z: number; rx: number } => {
    const m = mix(a, b, 0.7);
    const [dy, dz] = [b[1] - a[1], b[2] - a[2]];
    const n = Math.hypot(dy, dz);
    // Outwards from the bend.
    const [oy, oz] = [-dz / n, dy / n];
    const out = oz * -1 > 0 || oy > 0.5 ? 1 : -1;
    return { y: m[1] + oy * out * (w + 0.01), z: m[2] + oz * out * (w + 0.01), rx: Math.atan2(oz * out, oy * out) };
  };
  k.part("tail", TAIL[0]!, () => {
    for (let i = 0; i < 4; i++) ring(i);
    k.part("tailEnd", TAIL[4]!, () => {
      for (let i = 4; i < 7; i++) ring(i);
      k.part("x1", TAIL[7]!, () => {
        ring(7);
        // The bulb and the sting.
        k.add(sweep([{ at: [0, 0.952, -0.285], w: 0.03 }, { at: [0, 0.957, -0.24], w: 0.062, h: 0.058 }, { at: [0, 0.94, -0.18], w: 0.058, h: 0.054 }, { at: [0, 0.905, -0.135], w: 0.026 }], { sides: 9, ends: ["open", "open"] }), SHELL, { shine: 0.5 });
        k.add(sweep([{ at: [0, 0.915, -0.147], w: 0.03 }, { at: [0, 0.872, -0.098], w: 0.021 }, { at: [0, 0.81, -0.078], w: 0.012 }, { at: [0, 0.745, -0.082], w: 0.001 }], { sides: 6, ends: ["open", "open"] }), IVORY, { shine: 0.4 });
      });
    });
  });
}

function paw(k: Kit, [x, y, z]: V3): void {
  k.add(sweep([{ at: [x, y, z - 0.03], w: 0.038, h: 0.03 }, { at: [x, y + 0.004, z + 0.02], w: 0.049, h: 0.034 }, { at: [x, y - 0.002, z + 0.058], w: 0.044, h: 0.026 }], { sides: 8, ends: [0.012, 0.014], square: 2.6 }), COAT);
  for (const i of [-1, 0, 1]) k.add(shape.cone(0.0095, 0.036, 4), IVORY, { x: x + i * 0.026, y: y - 0.008, z: z + 0.078 - Math.abs(i) * 0.008, rx: 1.9, shine: 0.3 });
}

function legs(k: Kit, s: 1 | -1): void {
  // The front paws reach out, the hind ones hang.
  const shoulder: V3 = [s * 0.09, 0.44, 0.14];
  const knee: V3 = [s * 0.105, 0.235, 0.16 + s * 0.02];
  const wrist: V3 = [s * 0.108, 0.075, 0.19 + s * 0.045];
  k.part(s > 0 ? "legL" : "legR", shoulder, () => {
    k.add(flesh([{ at: [s * 0.075, 0.51, 0.13], w: 0.036, h: 0.06 }, { at: [s * 0.1, 0.42, 0.145], w: 0.062, h: 0.082 }, { at: mix(shoulder, knee, 0.66), w: 0.045, h: 0.052 }, { at: knee, w: 0.036, h: 0.039 }], 6, { sides: 9, ends: [0.02, 0.014] }), limb);
    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      k.add(flesh([{ at: knee, w: 0.035, h: 0.038 }, { at: mix(knee, wrist, 0.35), w: 0.039, h: 0.043 }, { at: mix(knee, wrist, 0.8), w: 0.03 }, { at: wrist, w: 0.033 }], 5, { sides: 8, ends: [0.012, 0.012] }), limb);
      paw(k, [wrist[0], 0.042, wrist[2] + 0.018]);
    });
  });
  const hip: V3 = [s * 0.075, 0.43, -0.19];
  const stifle: V3 = [s * 0.112, 0.27, -0.135 - s * 0.02];
  const hock: V3 = [s * 0.112, 0.155, -0.245 - s * 0.02];
  k.part(s > 0 ? "legBL" : "legBR", hip, () => {
    k.add(flesh([{ at: [s * 0.055, 0.49, -0.2], w: 0.034, h: 0.058 }, { at: [s * 0.088, 0.41, -0.185], w: 0.064, h: 0.098 }, { at: mix(hip, stifle, 0.7), w: 0.052, h: 0.07 }, { at: stifle, w: 0.037, h: 0.043 }], 6, { sides: 9, ends: [0.02, 0.016] }), limb);
    k.part(s > 0 ? "shinBL" : "shinBR", stifle, () => {
      const heel: V3 = [hock[0], 0.06, hock[2] + 0.02];
      k.add(flesh([{ at: stifle, w: 0.036, h: 0.042 }, { at: mix(stifle, hock, 0.5), w: 0.032, h: 0.037 }, { at: hock, w: 0.025, h: 0.03 }, { at: heel, w: 0.028 }], 6, { sides: 8, ends: [0.012, 0.01] }), limb);
      paw(k, [heel[0], 0.04, heel[2] + 0.03]);
    });
  });
}

function head(k: Kit): void {
  k.part("neck", [0, 0.5, 0.18], () => {
    k.soft((_x, _y, z) => (z - 0.1) / 0.12, () => {
      // The mane: three rows of locks round the face, the hindmost the longest.
      const lock = (n: number, i: number, r0: number, r1: number, z0: number, z1: number, y0: number, w: number, c: number): void => {
        const a = ((i + 0.5) / n) * Math.PI * 2;
        const [x, y] = [Math.sin(a), Math.cos(a)];
        const long = y < -0.4 ? 1.22 : 1;
        k.add(sweep([{ at: [x * r0, y0 + y * r0, z0], w, h: w * 0.62 }, { at: [x * (r0 + r1) * 0.56 * long, y0 + y * (r0 + r1) * 0.56 * long, (z0 + z1) / 2 + 0.012], w: w * 0.92, h: w * 0.5 }, { at: [x * r1 * long, y0 + y * r1 * long, z1], w: 0.002 }], { sides: 4, ends: ["open", "open"], side: [y, -x, 0] }), c, { facet: true });
      };
      k.add(sweep([{ at: [0, 0.49, 0.08], w: 0.12, h: 0.125 }, { at: [0, 0.56, 0.15], w: 0.142, h: 0.142 }, { at: [0, 0.63, 0.22], w: 0.142, h: 0.142 }, { at: [0, 0.665, 0.275], w: 0.115, h: 0.115 }], { sides: 10, ends: ["open", "open"] }), MANE, { facet: true });
      for (const i of [-3, -2, -1, 0, 1, 2, 3]) lock(9, i - 0.5, 0.12, 0.225, 0.165, 0.0, 0.6, 0.056, shade(MANE, 0.86));
      for (let i = 0; i < 11; i++) lock(11, i, 0.11, 0.232, 0.225, 0.115, 0.655, 0.05, MANE);
      for (let i = 0; i < 10; i++) lock(10, i + 0.5, 0.09, 0.185, 0.275, 0.2, 0.67, 0.042, MANE_TIP);
    });
    k.part("head", [0, 0.655, 0.27], () => k.group({ y: 0.672, z: 0.315, rx: 0.12, s: 1.18 }, () => {
      k.add(sweep([{ at: [0, 0, -0.06], w: 0.075, h: 0.076 }, { at: [0, 0.004, -0.015], w: 0.088, h: 0.086 }, { at: [0, 0.002, 0.03], w: 0.075, h: 0.07 }, { at: [0, -0.008, 0.058], w: 0.05, h: 0.048 }], { sides: 10, ends: ["open", 0.008] }), COAT);
      // The muzzle with its nose, fangs over the lower jaw.
      k.add(sweep([{ at: [0, -0.012, 0.035], w: 0.05, h: 0.036 }, { at: [0, -0.018, 0.08], w: 0.048, h: 0.032 }, { at: [0, -0.022, 0.108], w: 0.036, h: 0.024 }], { sides: 9, ends: ["open", 0.008], square: 2.5 }), BELLY);
      k.add(sweep([{ at: [0, 0.052, 0.04], w: 0.022, h: 0.012 }, { at: [0, 0.02, 0.09], w: 0.019, h: 0.01 }, { at: [0, 0.004, 0.118], w: 0.021, h: 0.01 }], { sides: 5, ends: [0.004, 0.006] }), (_x, _y, z) => (z > 0.1 ? 0x4a2620 : COAT));
      both((s) => {
        k.add(shape.rock(0.0165), 0xffd23a, { x: s * 0.043, y: 0.026, z: 0.052, s: [1, 0.85, 0.6], glow: true });
        k.add(shape.box(0.006, 0.02, 0.006), 0x24120c, { x: s * 0.043, y: 0.026, z: 0.063 });
        k.add(sweep([{ at: [s * 0.014, 0.036, 0.074], w: 0.008 }, { at: [s * 0.042, 0.05, 0.064], w: 0.012 }, { at: [s * 0.07, 0.054, 0.04], w: 0.006 }], { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] }), STRIPE);
        k.add(shape.cone(0.0105, 0.05, 5), IVORY, { x: s * 0.027, y: -0.054, z: 0.092, rx: Math.PI - 0.1, shine: 0.3 });
        // Round ears.
        k.add(sweep([{ at: [s * 0.058, 0.07, -0.02], w: 0.03, h: 0.014 }, { at: [s * 0.074, 0.105, -0.022], w: 0.03, h: 0.012 }, { at: [s * 0.08, 0.128, -0.026], w: 0.014, h: 0.008 }], { sides: 6, ends: ["open", 0.004] }), COAT);
      });
      k.part("jaw", [0, -0.03, 0.01], () => k.group({ rx: 0.24, y: -0.004 }, () => {
        k.add(sweep([{ at: [0, -0.044, 0.0], w: 0.05, h: 0.022 }, { at: [0, -0.048, 0.06], w: 0.042, h: 0.018 }, { at: [0, -0.044, 0.098], w: 0.028, h: 0.013 }], { sides: 8, ends: ["open", 0.006] }), (_x, y) => (y > -0.036 ? 0x9a3a34 : BELLY));
        k.add(shape.cone(0.03, 0.07, 5), MANE, { y: -0.09, z: 0.066, rx: Math.PI - 0.15 });
      }));
    }));
  });
}

/** The lion crouches, then lunges, and the sting comes down over its head. */
function sting(p: number): Pose {
  const lunge = curve(p, [[0, 0], [0.34, -0.8], [0.56, 1], [0.7, 0.9], [1, 0]]);
  const whip = curve(p, [[0, 0], [0.36, -0.7], [0.56, 1], [0.68, 0.95], [1, 0]]);
  const up = curve(p, [[0, 0], [0.34, 0.45], [0.6, -0.4], [1, 0]]);
  return {
    body: { rx: lunge * 0.14, y: curve(p, [[0, 0], [0.34, 0.05], [0.58, -0.02], [1, 0]]), z: lunge * 0.05 },
    neck: { rx: lunge * 0.12 },
    head: { rx: lunge * 0.12 },
    jaw: { rx: curve(p, [[0, 0], [0.32, 0.5], [0.62, 0.55], [1, 0]]) },
    tail: { rx: whip * 0.42 },
    tailEnd: { rx: whip * 0.5 },
    x1: { rx: whip * -0.35 },
    legL: { rx: -Math.abs(lunge) * 0.7 },
    legR: { rx: -Math.abs(lunge) * 0.45 },
    shinL: { rx: Math.max(0, -lunge) * 0.9 },
    shinR: { rx: Math.max(0, -lunge) * 0.6 },
    wingL: { rz: up }, wingR: { rz: -up }, tipL: { rz: up * 0.6 }, tipR: { rz: -up * 0.6 },
  };
}

function build(k: Kit): void {
  k.add(sweep(smooth([{ at: [0, 0.45, -0.275], w: 0.05, h: 0.055 }, { at: [0, 0.445, -0.22], w: 0.096, h: 0.1 }, { at: [0, 0.435, -0.12], w: 0.103, h: 0.1 }, { at: [0, 0.44, -0.02], w: 0.094, h: 0.096 }, { at: [0, 0.455, 0.08], w: 0.12, h: 0.13 }, { at: [0, 0.48, 0.16], w: 0.122, h: 0.132 }, { at: [0, 0.51, 0.215], w: 0.09, h: 0.1 }], 9), { sides: 14, ends: [0.02, 0.02] }), coat);
  tail(k);
  head(k);
  both((s) => {
    legs(k, s);
    leatherWing(k, s, {
      root: [0.085, 0.545, 0.03], elbow: [0.25, 0.765, -0.06], wrist: [0.4, 0.95, 0.04],
      tips: [[0.8, 1.03, -0.06], [0.83, 0.75, -0.2], [0.62, 0.52, -0.3]], foot: [0.085, 0.49, -0.17],
      arm: 0.044, finger: 0.0155, bone: 0xa85a3a, skin: [0x8c3430, 0xd87048], claw: IVORY, cut: 0.24, bow: 0.055,
    });
  });
  k.add(sheet([[[-0.05, 0.35, 0.14], [0, 0.332, 0.17], [0.05, 0.35, 0.14]], [[-0.04, 0.44, 0.222], [0, 0.43, 0.242], [0.04, 0.44, 0.222]]] as unknown as V3[][], 0), shade(BELLY, 0.98));
}

export const manticores: Finished = { gait: { walk: "fly", strike: "bite", own: { strike: sting } }, build, plain: true, wide: true };

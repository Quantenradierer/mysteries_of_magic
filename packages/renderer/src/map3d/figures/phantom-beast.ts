// The Phantom Beast (docs/art/models-3d.md, E): a horned hunter of blue light, all shoulders, its mane and tail burning away
// like smoke. The horns and eyes are the most solid part of it.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Gait } from "../rig";
import { sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { both } from "./soldier";
import { blend, flow, type Knot } from "./sorcery";

const PALE = 0xe2f1ff;
const LIGHT = 0xa3cbf6;
const BLUE = 0x5f93e2;
const DARK = 0x2c55a6;
const hide = (_x: number, y: number, _z: number, n: { y: number }): number => blend(DARK, blend(BLUE, LIGHT, n.y * 0.9), 0.35 + y * 1.1);

const GAIT: Gait = {
  walk: "ride",
  strike: "bite",
  own: {
    // It rears back, drops the head and tosses both horns up through the foe.
    strike: (p) => {
      const rear = curve(p, [[0, 0], [0.32, -0.2], [0.54, 0.12], [0.68, 0.06], [1, 0]]);
      const nod = curve(p, [[0, 0], [0.34, 0.62], [0.47, 0.7], [0.6, -0.4], [0.72, -0.35], [1, 0]]);
      return {
        body: { rx: rear, z: curve(p, [[0, 0], [0.32, -0.06], [0.54, 0.09], [0.7, 0.07], [1, 0]]) },
        neck: { rx: nod * 0.55 - rear * 0.5 },
        head: { rx: nod * 0.5 },
        jaw: { rx: curve(p, [[0, 0], [0.4, 0.1], [0.62, 0.5], [1, 0]]) },
        legL: { rx: rear * 3 },
        legR: { rx: rear * 2.2 },
        shinL: { rx: Math.max(0, -rear) * 4 },
        shinR: { rx: Math.max(0, -rear) * 5 },
        legBL: { rx: -rear },
        legBR: { rx: -rear },
        tail: { rx: -rear * 2 },
      };
    },
    idle: (p) => {
      const [k, a] = [envelope(p, 1, 0.25), p * TAU];
      return { neck: { rx: Math.sin(a) * 0.1 * k, ry: Math.sin(a) * 0.12 * k }, head: { ry: Math.sin(a) * 0.2 * k }, jaw: { rx: envelope(p, 1, 0.5) * 0.3 }, tail: { ry: Math.sin(a * 2) * 0.35 * k }, tailEnd: { ry: Math.sin(a * 2 - 1) * 0.4 * k }, legR: { rx: curve(p, [[0, 0], [0.3, -0.4], [0.6, 0.08], [1, 0]]) }, shinR: { rx: curve(p, [[0, 0], [0.3, 0.7], [0.6, 0], [1, 0]]) } };
    },
  },
};

/** A tongue of cold flame through three points. */
function wisp(k: Kit, a: V3, b: V3, c: V3, w: number, solid = 0.5): void {
  k.add(sweep(flow([[...a, w], [...b, w * 0.85], [...c, 0.002]] as Knot[], 6), { sides: 5, ends: [w * 0.4, 0.001] }), (_x, _y, z) => blend(PALE, LIGHT, (a[2] - z) * 5), { solid });
}

function paw(k: Kit, x: number, z: number, size: number): void {
  k.group({ x, z, s: size }, () => {
    k.add(sweep([{ at: [0, 0.05, -0.05], w: 0.05, h: 0.045 }, { at: [0, 0.05, 0.02], w: 0.068, h: 0.05 }, { at: [0, 0.034, 0.08], w: 0.064, h: 0.034 }], { sides: 9, ends: [0.02, 0.015], square: 2.6 }), BLUE);
    for (const i of [-1, 0, 1]) k.add(sweep([{ at: [i * 0.042, 0.03, 0.085], w: 0.018 }, { at: [i * 0.047, 0.03, 0.12], w: 0.014 }, { at: [i * 0.05, 0.004, 0.15], w: 0.001 }], { sides: 5, ends: ["open", 0.001] }), PALE, { solid: 0.85 });
  });
}

function build(k: Kit): void {
  const trunk: Knot[] = [[0, 0.5, -0.4, 0.07, 0.08], [0, 0.505, -0.34, 0.125, 0.145], [0, 0.49, -0.2, 0.12, 0.13], [0, 0.505, -0.04, 0.15, 0.17], [0, 0.565, 0.12, 0.185, 0.225], [0, 0.6, 0.24, 0.155, 0.19]];
  k.add(sweep(flow(trunk, 15), { sides: 13, ends: [0.03, 0.03] }), hide);
  both((s) => {
    const f = s > 0;
    // Forelegs like pillars, haunches like springs.
    k.part(f ? "legL" : "legR", [s * 0.13, 0.52, 0.14], () => {
      k.add(sweep(flow([[s * 0.11, 0.6, 0.13, 0.075, 0.11], [s * 0.15, 0.48, 0.15, 0.085, 0.105], [s * 0.155, 0.36, 0.17, 0.062, 0.07], [s * 0.155, 0.27, 0.17, 0.055, 0.058]], 7), { sides: 10, ends: [0.03, 0.02] }), hide);
      k.part(f ? "shinL" : "shinR", [s * 0.155, 0.28, 0.17], () => {
        k.add(sweep(flow([[s * 0.155, 0.29, 0.17, 0.056], [s * 0.155, 0.17, 0.165, 0.055], [s * 0.155, 0.06, 0.155, 0.048]], 5), { sides: 9, ends: [0.02, 0] }), hide);
        paw(k, s * 0.155, 0.17, 1.08);
        wisp(k, [s * 0.155, 0.12, 0.12], [s * 0.165, 0.15, 0.04], [s * 0.17, 0.22, -0.02], 0.026, 0.4);
      });
    });
    k.part(f ? "legBL" : "legBR", [s * 0.1, 0.5, -0.29], () => {
      k.add(sweep(flow([[s * 0.085, 0.57, -0.3, 0.06, 0.09], [s * 0.12, 0.46, -0.27, 0.075, 0.115], [s * 0.13, 0.34, -0.22, 0.05, 0.065], [s * 0.13, 0.28, -0.23, 0.042, 0.048]], 7), { sides: 10, ends: [0.03, 0.02] }), hide);
      k.part(f ? "shinBL" : "shinBR", [s * 0.13, 0.29, -0.23], () => {
        k.add(sweep(flow([[s * 0.13, 0.3, -0.225, 0.043], [s * 0.13, 0.2, -0.33, 0.036], [s * 0.13, 0.06, -0.31, 0.036]], 6), { sides: 8, ends: [0.02, 0] }), hide);
        paw(k, s * 0.13, -0.295, 0.92);
        wisp(k, [s * 0.13, 0.2, -0.34], [s * 0.135, 0.25, -0.41], [s * 0.14, 0.33, -0.46], 0.022, 0.4);
      });
    });
  });
  k.part("neck", [0, 0.62, 0.18], () => {
    k.soft((_x, _y, z) => (z - 0.16) / 0.1, () => k.add(sweep(flow([[0, 0.61, 0.16, 0.15, 0.18], [0, 0.635, 0.29, 0.125, 0.15], [0, 0.62, 0.38, 0.1, 0.115]], 5), { sides: 12, ends: ["open", 0.02] }), hide));
    k.part("head", [0, 0.64, 0.33], () => {
      // A broad wedge of a head, held low.
      k.add(sweep(flow([[0, 0.635, 0.31, 0.085, 0.095], [0, 0.645, 0.38, 0.105, 0.1], [0, 0.61, 0.47, 0.082, 0.072], [0, 0.575, 0.555, 0.062, 0.05], [0, 0.56, 0.6, 0.048, 0.036]], 10), { sides: 12, ends: [0.02, 0.012], square: 2.4 }), hide, { solid: 0.78 });
      k.add(shape.ball(0.026, 7), DARK, { y: 0.585, z: 0.61, s: [1.3, 0.8, 0.7], solid: 0.9 });
      k.part("jaw", [0, 0.56, 0.4], () => {
        k.add(sweep([{ at: [0, 0.545, 0.38], w: 0.066, h: 0.036 }, { at: [0, 0.512, 0.49], w: 0.052, h: 0.026 }, { at: [0, 0.492, 0.58], w: 0.036, h: 0.018 }], { sides: 9, ends: [0.01, 0.012] }), BLUE, { solid: 0.75 });
        both((s) => k.add(shape.cone(0.013, 0.055, 5), PALE, { x: s * 0.032, y: 0.525, z: 0.57, solid: 1 }));
      });
      both((s) => {
        k.add(shape.ball(0.023, 8), 0xffffff, { x: s * 0.07, y: 0.648, z: 0.465, rz: s * 0.45, s: [0.8, 0.75, 1.2], glow: true });
        k.add(sweep([{ at: [s * 0.03, 0.665, 0.52], w: 0.012 }, { at: [s * 0.075, 0.688, 0.46], w: 0.022 }, { at: [s * 0.105, 0.7, 0.39], w: 0.012 }], { sides: 6, ends: [0.005, 0.005] }), DARK, { solid: 0.9 });
        k.add(shape.cone(0.013, 0.06, 5), PALE, { x: s * 0.04, y: 0.528, z: 0.59, rx: Math.PI, solid: 1 });
        // The horns: out, forward and up.
        k.add(sweep(flow([[s * 0.06, 0.71, 0.4, 0.042], [s * 0.17, 0.765, 0.37, 0.042], [s * 0.255, 0.835, 0.42, 0.031], [s * 0.255, 0.925, 0.51, 0.017], [s * 0.215, 0.985, 0.575, 0.002]], 12), { sides: 8, ends: ["open", 0.001] }), (x, y) => (Math.sin(Math.hypot(x, y - 0.6) * 90) > 0.35 ? LIGHT : 0xffffff), { solid: 1, shine: 0.3 });
        // Ears lie back.
        k.add(sweep([{ at: [s * 0.085, 0.69, 0.35], w: 0.028, h: 0.014 }, { at: [s * 0.13, 0.69, 0.29], w: 0.024, h: 0.012 }, { at: [s * 0.16, 0.7, 0.23], w: 0.002 }], { sides: 6, ends: [0, 0.001] }), LIGHT);
      });
    });
    // The mane: rows of cold flames, all blown back.
    for (const [x, y, z, r, l] of [[0, 0.735, 0.35, 0.05, 1], [0.075, 0.71, 0.33, 0.045, 0.9], [0.12, 0.64, 0.33, 0.045, 0.8], [0.115, 0.56, 0.32, 0.042, 0.7], [0.06, 0.505, 0.33, 0.042, 0.6]] as const)
      for (const s of x === 0 ? [1] : [-1, 1]) wisp(k, [s * x, y, z], [s * (x + 0.05), y + 0.07 * l, z - 0.11], [s * (x + 0.05), y + 0.12 * l, z - 0.27 * l], r);
  });
  for (const [x, y, z, r, l] of [[0, 0.77, 0.17, 0.06, 1], [0.08, 0.755, 0.12, 0.052, 1], [0.15, 0.68, 0.12, 0.048, 0.9], [0, 0.72, 0.0, 0.05, 0.85], [0, 0.64, -0.13, 0.036, 0.6]] as const)
    for (const s of x === 0 ? [1] : [-1, 1]) wisp(k, [s * x, y, z], [s * (x + 0.02), y + 0.09 * l, z - 0.09], [s * (x + 0.02), y + 0.13 * l, z - 0.26 * l], r);
  k.part("tail", [0, 0.53, -0.4], () => {
    k.soft((_x, _y, z) => (-0.36 - z) / 0.08, () => k.add(sweep(flow([[0, 0.53, -0.37, 0.045], [0, 0.56, -0.46, 0.035], [0, 0.63, -0.55, 0.038]], 6), { sides: 8, ends: ["open", 0.02] }), LIGHT, { solid: 0.45 }));
    k.part("tailEnd", [0, 0.6, -0.52], () => {
      wisp(k, [0, 0.62, -0.53], [0, 0.72, -0.6], [0, 0.86, -0.6], 0.05, 0.4);
      both((s) => wisp(k, [s * 0.015, 0.61, -0.53], [s * 0.05, 0.67, -0.62], [s * 0.05, 0.74, -0.7], 0.036, 0.35));
    });
  });
}

export const phantomBeast: Finished = { gait: GAIT, build, plain: true, wide: true, ghost: (_x, y) => 0.42 + y * 0.52 };

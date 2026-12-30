// The Nagas (docs/art/models-3d.md, E): a cobra's hood and a snake's coils, between them an armoured body with a trident.
import { type Kit, shape } from "../kit";
import { add, envelope, TAU } from "../motion";
import type { Gait, PartName, Pose } from "../rig";
import { lathe, sheet, sweep, elbow, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { both, cap, DARK_LEATHER, fist, GOLD, limb, shade, STEEL } from "./soldier";
import { blend, flow, type Knot } from "./sorcery";

const SKIN = 0x5fb0a4;
const COIL = 0x2f8580;
const BACK = 0x1f5c60;
const BELLY = 0xd9e3a8;
const FIN = 0x8ee0cb;

/** The snake from the hips to the tip of the tail, and the parts it bends in. */
const COILS: readonly Knot[] = [
  [0, 0.44, 0.05, 0.078, 0.066], [0, 0.32, 0.055, 0.1, 0.09], [0.015, 0.19, 0.06, 0.112, 0.108], [0.1, 0.105, 0.085, 0.108, 0.1], [0.225, 0.1, 0.03, 0.105, 0.098], [0.275, 0.096, -0.12, 0.1, 0.094],
  [0.16, 0.09, -0.235, 0.094, 0.088], [-0.03, 0.084, -0.24, 0.088, 0.082], [-0.2, 0.076, -0.26, 0.079, 0.074], [-0.27, 0.066, -0.385, 0.067, 0.064], [-0.16, 0.054, -0.49, 0.053, 0.052], [0.02, 0.042, -0.49, 0.04, 0.04], [0.15, 0.036, -0.445, 0.027, 0.027], [0.245, 0.06, -0.44, 0.012, 0.012],
];
const STEPS = 39;
const LINE = flow(COILS, STEPS);
/** Where a part begins, as a ring of `LINE`. */
const JOINTS: readonly (readonly [PartName, number])[] = [["x1", 11], ["x2", 17], ["x3", 23], ["x4", 29], ["x5", 34]];

/** A wave that runs down the coils; `reach` is how far they swing. */
const wave = (a: number, reach: number): Pose => Object.fromEntries(JOINTS.map(([part], i) => [part, { ry: Math.sin(a - i * 1.25) * reach * (0.75 + i * 0.14) }]));

const GAIT: Gait = {
  walk: "march",
  strike: "thrust",
  own: {
    walk: (at, cells, offset) => {
      const k = envelope(at, cells, 0.3);
      const a = (at + offset * 0.3) * TAU;
      const s = Math.sin(a + 0.9) * k;
      // The body glides on, leaning; only the coils and the shoulders swing.
      return add(wave(a, 0.34 * k), { body: { ry: s * 0.12, x: s * 0.02 }, chest: { rx: 0.14 * k, ry: -s * 0.24, rz: -s * 0.05 }, head: { rx: -0.1 * k, ry: s * 0.14 }, armL: { rx: s * 0.2 }, armR: { rx: -s * 0.1 }, weapon: { rx: 0.2 * k } });
    },
    idle: (p) => {
      const [k, a] = [envelope(p, 1, 0.25), p * TAU];
      return add(wave(a, 0.12 * k), { chest: { rz: Math.sin(a) * 0.08 * k, ry: Math.sin(a) * 0.12 * k }, head: { ry: Math.sin(a) * 0.3 * k, rz: -Math.sin(a) * 0.1 * k }, armL: { rx: -envelope(p, 1, 0.4) * 0.3 } });
    },
  },
};

/** Dark bands over the back, a pale belly. */
const scales = (x: number, y: number, z: number, n: { x: number; y: number; z: number }): number => {
  let [best, near] = [0, 9];
  LINE.forEach(({ at }, i) => {
    const d = Math.hypot(at[0] - x, at[1] - y, at[2] - z);
    if (d < near) [best, near] = [i, d];
  });
  // Where the body stands up, the belly is in front.
  const up = best < 7 ? n.z - 0.45 : -n.y - 0.35;
  if (up > 0) return best % 2 ? BELLY : shade(BELLY, 0.86);
  return best % 4 < 2 && (best < 7 ? n.z < 0.1 : n.y > 0.25) ? BACK : COIL;
};

function coils(k: Kit): void {
  // "Sideways" is a direction the line never takes: z where it comes down and turns right, up where it lies. Each piece runs one
  // ring into the next, so that no gap opens at a joint.
  const turned = LINE.map(({ at, w, h }) => ({ at, w: h ?? w, h: w }));
  const piece = (from: number, to: number, last: boolean): void =>
    void k.add(sweep(turned.slice(from, to + 2), { sides: 11, ends: ["open", last ? 0.012 : "open"], ...(from === 0 ? { side: [0, 0, 1] } : { side: [0, 1, 0], turn: Math.PI / 2 }) }), scales, { crisp: true, shine: 0.12 });
  const next = (i: number): void => {
    const joint = JOINTS[i];
    if (!joint) return;
    const [part, ring] = joint;
    const [p, q] = [LINE[ring]!.at, LINE[ring + 1]!.at];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    k.part(part, p, () => {
      k.soft((x, y, z) => ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1]) + (z - p[2]) * (q[2] - p[2])) / long / 0.07, () => piece(ring, JOINTS[i + 1]?.[1] ?? STEPS, i === JOINTS.length - 1));
      next(i + 1);
    });
  };
  piece(0, JOINTS[0]![1], false);
  next(0);
}

function trident(k: Kit): void {
  k.add(sweep([{ at: [0, -0.46, 0], w: 0.0165 }, { at: [0, 0.42, 0], w: 0.0145 }], { sides: 7 }), 0x9a6638);
  for (const y of [-0.05, 0.05]) k.add(lathe([[0.02, y - 0.014], [0.02, y + 0.014]], 7), DARK_LEATHER);
  k.add(lathe([[0.018, 0.38], [0.03, 0.4], [0.026, 0.44], [0.018, 0.46]], 8), GOLD, { shine: 0.8 });
  // Three barbed prongs; the outer ones curve up from the cross-piece.
  const prong = (x: number, y0: number, y1: number): void => {
    k.add(sweep([{ at: [x, y0, 0], w: 0.014 }, { at: [x, y1 - 0.075, 0], w: 0.012 }, { at: [x, y1 - 0.07, 0], w: 0.034, h: 0.013 }, { at: [x, y1, 0], w: 0.002, h: 0.002 }], { sides: 4, ends: ["open", 0.001] }), STEEL, { facet: true, shine: 0.9 });
  };
  prong(0, 0.44, 0.7);
  k.add(sweep(flow([[-0.1, 0.53, 0, 0.014], [-0.085, 0.455, 0, 0.016], [0, 0.44, 0, 0.018], [0.085, 0.455, 0, 0.016], [0.1, 0.53, 0, 0.014]], 8), { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), STEEL, { shine: 0.9 });
  both((s) => prong(s * 0.1, 0.52, 0.65));
}

function head(k: Kit): void {
  k.part("head", [0, 0.79, 0.05], () => {
    k.group({ y: 0.87, z: 0.085 }, () => {
      // A flat snake's face with a blunt snout.
      k.add(sweep(flow([[0, -0.005, -0.08, 0.05, 0.05], [0, 0.008, -0.03, 0.084, 0.076], [0, 0.002, 0.03, 0.082, 0.07], [0, -0.018, 0.085, 0.058, 0.044], [0, -0.024, 0.118, 0.036, 0.026]], 9), { sides: 11, ends: [0.02, 0.01], square: 2.3 }), (_x, y, _z, n) => (n.y > 0.35 ? COIL : y < -0.03 ? BELLY : SKIN));
      both((s) => {
        k.add(shape.ball(0.021, 8), 0xffe45c, { x: s * 0.06, y: 0.012, z: 0.062, s: [0.7, 0.95, 1], glow: true });
        k.add(shape.box(0.006, 0.03, 0.009), 0x14211c, { x: s * 0.0725, y: 0.012, z: 0.072, ry: s * 0.7 });
        k.add(sweep([{ at: [s * 0.026, 0.033, 0.092], w: 0.01 }, { at: [s * 0.062, 0.042, 0.06], w: 0.015 }, { at: [s * 0.086, 0.05, 0.01], w: 0.009 }], { sides: 5, ends: [0.004, 0.004] }), BACK);
        k.add(shape.cone(0.008, 0.035, 4), 0xfff6e0, { x: s * 0.022, y: -0.055, z: 0.108, rx: Math.PI });
        // A fin stands where an ear would be.
        const fin: V3[][] = [[[s * 0.05, 0.03, -0.02], [s * 0.06, 0.055, -0.035], [s * 0.06, 0.07, -0.06]], [[s * 0.12, 0.13, -0.025], [s * 0.1, 0.155, -0.06], [s * 0.075, 0.13, -0.1]], [[s * 0.165, 0.215, -0.06], [s * 0.115, 0.19, -0.09], [s * 0.08, 0.165, -0.125]]];
        k.add(sheet(s > 0 ? fin.map((r) => [...r].reverse()) : fin, 0.008), (x, y) => blend(COIL, FIN, Math.hypot(x, y) * 7 - 0.4));
      });
      k.add(sweep([{ at: [0, -0.052, 0.1], w: 0.004, h: 0.003 }, { at: [0, -0.062, 0.16], w: 0.004, h: 0.003 }, { at: [0, -0.085, 0.19], w: 0.002 }], { sides: 4 }), 0xd9485a);
    });
    // The hood, spread from the crown to the shoulders, with two eyes painted on its back.
    const rows = ([[0.945, 0.055, 0.01], [0.92, 0.12, -0.01], [0.86, 0.175, -0.025], [0.79, 0.175, -0.035], [0.725, 0.115, -0.03], [0.69, 0.06, -0.02]] as const).map(([y, w, z]) => [-1, -0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8, 1].map((a): V3 => [a * w, y, z + a * a * 0.055]));
    k.add(sheet([...rows].reverse(), 0.018), (x, y, _z, n) => {
      const out = Math.hypot(x / 0.18, (y - 0.82) / 0.14);
      if (n.z > 0) return blend(blend(BELLY, FIN, Math.abs(x) * 14 - 0.7), COIL, (out - 0.75) * 3);
      return blend(BACK, COIL, (out - 0.45) * 1.6);
    });
    // Eyes painted on its back.
    both((s) => {
      for (const [r, c, out] of [[0.044, BELLY, 0], [0.028, 0xe0a83c, 0.005], [0.015, 0x14302f, 0.01]] as const) k.add(shape.ball(r, 9), c, { x: s * 0.083, y: 0.835, z: -0.041 - out, ry: s * 0.32, s: [0.85, 1.15, 0.2] });
    });
  });
}

function build(k: Kit, banner: number): void {
  coils(k);
  k.part("chest", [0, 0.42, 0.05], () => {
    k.soft((_x, y) => (y - 0.4) / 0.06, () => k.add(sweep(flow([[0, 0.4, 0.05, 0.082, 0.07], [0, 0.48, 0.05, 0.08, 0.066], [0, 0.58, 0.05, 0.108, 0.082], [0, 0.67, 0.045, 0.118, 0.076], [0, 0.73, 0.045, 0.06, 0.055], [0, 0.8, 0.05, 0.048, 0.048]], 9), { sides: 11, ends: ["open", "open"] }), SKIN));
    // Gold over the breast, and the owner's sash about the hips.
    k.add(sweep([{ at: [0, 0.555, 0.054], w: 0.107, h: 0.088 }, { at: [0, 0.575, 0.056], w: 0.117, h: 0.094 }, { at: [0, 0.65, 0.052], w: 0.126, h: 0.092 }, { at: [0, 0.69, 0.046], w: 0.105, h: 0.074 }], { sides: 12, ends: ["open", "open"], square: 2.3 }), GOLD, { shine: 0.75 });
    k.add(shape.ball(0.02, 7), 0x7ff0e0, { y: 0.625, z: 0.143, s: [1, 1.3, 0.6], shine: 0.6 });
    k.add(sweep([{ at: [0, 0.4, 0.052], w: 0.102, h: 0.09 }, { at: [0, 0.43, 0.052], w: 0.106, h: 0.092 }, { at: [0, 0.465, 0.052], w: 0.09, h: 0.077 }], { sides: 11, ends: ["open", "open"] }), banner);
    k.add(sheet([[[-0.055, 0.22, 0.208], [0, 0.18, 0.222], [0.055, 0.22, 0.208]], [[-0.056, 0.243, 0.202], [0, 0.205, 0.215], [0.056, 0.243, 0.202]], [[-0.058, 0.31, 0.178], [0, 0.31, 0.188], [0.058, 0.31, 0.178]], [[-0.05, 0.42, 0.14], [0, 0.42, 0.146], [0.05, 0.42, 0.14]]], 0.008), (_x, y) => (y < 0.23 ? GOLD : banner), { crisp: true });
    k.add(shape.ball(0.026, 7), GOLD, { y: 0.432, z: 0.147, s: [1.2, 1, 0.5], shine: 0.8 });
    head(k);
    both((s) => {
      const shoulder: V3 = [s * 0.135, 0.67, 0.045];
      const hand: V3 = s < 0 ? [-0.255, 0.56, 0.2] : [0.24, 0.5, 0.2];
      const { mid, end } = elbow(shoulder, hand, 0.125, 0.125, [s, -0.6, -0.5]);
      k.part(s > 0 ? "armL" : "armR", shoulder, () => {
        limb(k, shoulder, mid, [[-0.1, 0.042], [0.3, 0.049], [1.05, 0.036]], SKIN, 0, 8, true);
        k.add(cap(0.06, 0.055, 9), GOLD, { x: shoulder[0] + s * 0.004, y: shoulder[1] + 0.008, z: shoulder[2], rz: -s * 0.4, shine: 0.75 });
        k.part(s > 0 ? "foreL" : "foreR", mid, () => {
          limb(k, mid, end, [[-0.1, 0.036], [0.4, 0.043], [0.9, 0.03]], SKIN, 0, 8);
          const at = (t: number): V3 => [mid[0] + (end[0] - mid[0]) * t, mid[1] + (end[1] - mid[1]) * t, mid[2] + (end[2] - mid[2]) * t];
          k.add(sweep([{ at: at(0.42), w: 0.047 }, { at: at(0.76), w: 0.04 }], { sides: 8, ends: [0, 0] }), GOLD, { shine: 0.75 });
          fist(k, SKIN, 0.045, end, 7);
          if (s > 0) for (const i of [-1, 0, 1]) k.add(sweep([{ at: [end[0] + i * 0.018, end[1] + 0.012, end[2] + 0.028], w: 0.015 }, { at: [end[0] + i * 0.03, end[1] + 0.03, end[2] + 0.068], w: 0.011 }, { at: [end[0] + i * 0.034, end[1] + 0.015, end[2] + 0.1], w: 0.001 }], { sides: 5, ends: ["open", 0.001] }), (_x, _y, z) => (z > end[2] + 0.07 ? BELLY : SKIN));
          else k.part("weapon", end, () => k.group({ x: end[0], y: end[1], z: end[2], rx: 0.06, rz: 0.05 }, () => {
            trident(k);
            // The owner's pennon under the prongs.
            k.add(sheet([[[-0.006, 0.27, -0.016], [-0.02, 0.29, -0.09], [0.01, 0.325, -0.17]], [[-0.006, 0.37, -0.016], [-0.02, 0.36, -0.09], [0.01, 0.33, -0.17]]], 0.003), banner);
          }));
        });
      });
    });
  });
}

export const nagas: Finished = { gait: GAIT, build, wide: true };

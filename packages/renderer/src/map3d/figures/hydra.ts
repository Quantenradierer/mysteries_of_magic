// The Hydra (docs/art/models-3d.md, E): a low, heavy reptile with nine heads, each on its own neck. Its figures are its
// heads: head i belongs to figure i, and `fall` is how it goes when that figure is lost.
import { type Kit, shape } from "../kit";
import { type Ring, sweep, type V3 } from "../shapes";
import { curve, drawnBack, envelope, letGo, TAU } from "../motion";
import type { Gait, PartName, Pose, Turn } from "../rig";
import { eye, lerp, mix, ring, spike } from "./chaos";
import { both } from "./soldier";

const HIDE = 0x6cc06a;
const BACK = 0x3f8f58;
const DEEP = 0x1f5f4c;
const BELLY = 0xe2dc9c;
const HORN = 0xe9dfbd;
const FIN = 0xc9803a;

interface Neck {
  /** The part of the neck and that of the head on it. */
  parts: readonly [PartName, PartName];
  root: V3;
  /** Where the neck bends to on its way. */
  by: V3;
  end: V3;
  /** Where the head looks: turns about y and x. */
  look: readonly [number, number];
  size: number;
}
/** The last head falls first: outer and lower ones before the tall ones in the middle, left and right in turn. */
const NECKS: readonly Neck[] = [
  { parts: ["x1", "x10"], root: [0, 0.47, 0.06], by: [0, 0.86, -0.06], end: [0, 1.07, 0.12], look: [0, 0.18], size: 1.14 },
  { parts: ["x2", "x11"], root: [0.075, 0.45, 0.1], by: [0.16, 0.8, 0.0], end: [0.215, 0.94, 0.19], look: [0.22, 0.2], size: 1.05 },
  { parts: ["x3", "x12"], root: [-0.075, 0.45, 0.1], by: [-0.17, 0.78, 0.0], end: [-0.21, 0.91, 0.2], look: [-0.22, 0.24], size: 1.05 },
  { parts: ["x4", "x13"], root: [0.03, 0.41, 0.19], by: [0.075, 0.68, 0.17], end: [0.09, 0.74, 0.34], look: [0.1, 0.22], size: 1 },
  { parts: ["x5", "x14"], root: [-0.045, 0.4, 0.19], by: [-0.1, 0.6, 0.2], end: [-0.105, 0.66, 0.36], look: [-0.12, 0.2], size: 1 },
  { parts: ["x6", "x15"], root: [0.135, 0.42, 0.05], by: [0.33, 0.66, -0.05], end: [0.41, 0.8, 0.09], look: [0.5, 0.15], size: 1 },
  { parts: ["x7", "x16"], root: [-0.135, 0.42, 0.05], by: [-0.33, 0.68, -0.05], end: [-0.41, 0.83, 0.08], look: [-0.5, 0.15], size: 1 },
  { parts: ["x8", "head"], root: [0.13, 0.36, 0.15], by: [0.29, 0.5, 0.14], end: [0.315, 0.53, 0.29], look: [0.42, 0.18], size: 0.95 },
  { parts: ["x9", "neck"], root: [-0.13, 0.36, 0.15], by: [-0.28, 0.46, 0.15], end: [-0.31, 0.49, 0.29], look: [-0.42, 0.18], size: 0.95 },
];

const TRUNK: readonly Ring[] = [ring(0, 0.29, -0.34, 0.1, 0.09), ring(0, 0.31, -0.24, 0.175, 0.145), ring(0, 0.325, -0.1, 0.215, 0.18), ring(0, 0.335, 0.05, 0.215, 0.185), ring(0, 0.34, 0.16, 0.17, 0.15), ring(0, 0.34, 0.225, 0.1, 0.1)];
const hide = (_x: number, _y: number, _z: number, n: { y: number }): number => (n.y < -0.45 ? BELLY : mix(mix(HIDE, BACK, (n.y - 0.2) * 1.6), DEEP, n.y > 0.55 ? 0.55 : 0));

function head(k: Kit): void {
  k.add(sweep([ring(0, 0, -0.03, 0.03, 0.03), ring(0, 0.012, 0.012, 0.047, 0.038), ring(0, 0.006, 0.055, 0.038, 0.027), ring(0, 0.004, 0.1, 0.031, 0.021)], { sides: 8, ends: [0.01, 0.012], square: 2.4 }), (_x, _y, z, n) => mix(mix(HIDE, BACK, n.y * 1.1), DEEP, n.y > 0.4 && z < 0.03 ? 0.5 : 0), { shine: 0.15 });
  k.add(sweep([ring(0, -0.024, 0.0, 0.026, 0.01), ring(0, -0.025, 0.088, 0.02, 0.006)], { sides: 5 }), 0xb03a3a);
  k.group({ y: -0.026, rx: 0.36 }, () => k.add(sweep([ring(0, -0.012, -0.018, 0.033, 0.016), ring(0, -0.011, 0.045, 0.028, 0.014), ring(0, -0.007, 0.088, 0.02, 0.01)], { sides: 6, ends: [0.008, 0.008] }), (_x, _y, _z, n) => (n.y < -0.2 ? BELLY : HIDE)));
  both((s) => {
    eye(k, [s * 0.034, 0.028, 0.035], 0.0125, 0xffd84a, s, false);
    k.add(sweep([{ at: [s * 0.014, 0.034, 0.055], w: 0.0065 }, { at: [s * 0.042, 0.043, 0.022], w: 0.009 }], { sides: 4, ends: [0.003, 0.006] }), BACK);
    spike(k, [s * 0.021, -0.01, 0.095], [s * 0.022, -0.04, 0.099], 0.0072, 0xf7efdc, 3);
    // A fin behind each cheek and a horn over it.
    k.add(sweep([{ at: [s * 0.03, 0.03, -0.006], w: 0.0125 }, { at: [s * 0.045, 0.06, -0.05], w: 0.009 }, { at: [s * 0.046, 0.083, -0.088], w: 0.001 }], { sides: 4, ends: ["open", 0.001] }), HORN);
    k.add(shape.cone(0.026, 0.07, 3), FIN, { x: s * 0.056, y: 0.002, z: -0.022, rx: -0.9, rz: -s * 1.0, s: [0.4, 1, 1], facet: true });
  });
}

function neck(k: Kit, { parts, root, by, end, look, size }: Neck): void {
  const at = (t: number): V3 => lerp(lerp(root, by, t), lerp(by, end, t), t);
  const w = (t: number): number => (0.064 - t * 0.032 + Math.max(0, 0.2 - t) * 0.06) * size;
  const steps = [-0.12, 0.08, 0.3, 0.52, 0.76, 1];
  const line = steps.map((t): Ring => ({ at: at(t), w: w(t), h: w(t) }));
  const way: V3 = [by[0] - root[0], by[1] - root[1], by[2] - root[2]];
  const long = Math.hypot(...way);
  k.part(parts[0], root, () => {
    // A soft root: when the neck is gone, what is left of it is a low stump.
    k.soft((x, y, z) => ((x - root[0]) * way[0] + (y - root[1]) * way[1] + (z - root[2]) * way[2]) / (long * 0.13) + 0.35, () => {
      k.add(sweep(line, { sides: 9, ends: ["open", 0.01] }), (x, y, z, n) => {
        // Pale before, dark behind, in bands that follow the rings of the neck.
        if (n.z > 0.5) return BELLY;
        const near = steps.reduce((best, t, i) => { const p = at(t); const q = at(steps[best]!); return Math.hypot(p[0] - x, p[1] - y, p[2] - z) < Math.hypot(q[0] - x, q[1] - y, q[2] - z) ? i : best; }, 0);
        return mix(mix(HIDE, BACK, 0.3 - n.z * 0.9), DEEP, near % 2 ? 0.55 : 0);
      }, { shine: 0.15 });
    });
    for (const t of [0.3, 0.5, 0.7, 0.88]) {
      const [p, q] = [at(t - 0.04), at(t + 0.04)];
      const [dy, dz] = [q[1] - p[1], q[2] - p[2]];
      const len = Math.hypot(dy, dz);
      const back: V3 = [0, dz / len, -dy / len];
      const m = at(t);
      const r = w(t) + 0.012;
      k.add(shape.cone(0.017 * size, 0.045 * size, 4), FIN, { x: m[0], y: m[1] + back[1] * r, z: m[2] + back[2] * r, rx: Math.atan2(back[2], back[1]), s: [0.5, 1, 1] });
    }
    k.part(parts[1], end, () => k.group({ x: end[0], y: end[1] + 0.008, z: end[2] + 0.02, ry: look[0], rx: look[1], s: size * 1.2 }, () => head(k)));
  });
}

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const hip: V3 = front ? [s * 0.15, 0.27, 0.1] : [s * 0.15, 0.28, -0.2];
  const knee: V3 = front ? [s * 0.27, 0.205, 0.13] : [s * 0.275, 0.215, -0.16];
  const foot: V3 = front ? [s * 0.27, 0.045, 0.18] : [s * 0.28, 0.045, -0.17];
  const big = front ? 1 : 1.12;
  k.part(front ? (s > 0 ? "legL" : "legR") : s > 0 ? "legBL" : "legBR", hip, () => {
    k.add(sweep([{ at: hip, w: 0.088 * big }, { at: lerp(hip, knee, 0.5), w: 0.094 * big }, { at: knee, w: 0.056 * big }], { sides: 8, ends: [0.02, 0.025], side: [0, 0, 1] }), hide);
    k.part(front ? (s > 0 ? "shinL" : "shinR") : s > 0 ? "shinBL" : "shinBR", knee, () => {
      k.add(sweep([{ at: [knee[0], knee[1] + 0.02, knee[2]], w: 0.054 * big, h: 0.06 * big }, { at: lerp(knee, foot, 0.35), w: 0.057 * big, h: 0.062 * big }, { at: foot, w: 0.04 * big, h: 0.044 * big }], { sides: 8, ends: ["open", "open"] }), (_x, y) => mix(BACK, HIDE, (y - 0.06) * 9));
      k.add(sweep([ring(foot[0], 0.034, foot[2] - 0.05, 0.05 * big, 0.034), ring(foot[0], 0.036, foot[2] + 0.04, 0.068 * big, 0.034)], { sides: 8, ends: [0.01, 0.012], square: 2.6 }), HIDE);
      for (const x of [-0.045, 0, 0.045]) spike(k, [foot[0] + x * big, 0.03, foot[2] + 0.045], [foot[0] + x * 1.25 * big, 0.004, foot[2] + 0.108], 0.0175 * big, HORN, 4);
    });
  });
}

export function hydra(k: Kit): void {
  k.group({ s: 1.07 }, () => build(k));
}

function build(k: Kit): void {
  k.add(sweep(TRUNK, { sides: 14, ends: [0.03, 0.04] }), hide, { shine: 0.15 });
  // Broad plates along the back.
  for (const [z, y, r] of [[-0.31, 0.385, 0.038], [-0.225, 0.455, 0.05], [-0.13, 0.5, 0.058], [-0.03, 0.525, 0.055]] as const) k.add(shape.cone(r, r * 2, 4), FIN, { y: y + r * 0.35, z, rx: -0.5, s: [0.4, 1, 1], facet: true });
  both((s) => {
    leg(k, s, true);
    leg(k, s, false);
  });
  for (const n of NECKS) neck(k, n);
  k.part("tail", [0, 0.29, -0.31], () => {
    const near: Ring[] = [ring(0, 0.29, -0.3, 0.125, 0.11), ring(0.01, 0.25, -0.41, 0.09, 0.082), ring(0.05, 0.19, -0.51, 0.067, 0.062), ring(0.12, 0.14, -0.59, 0.05, 0.047)];
    const far: Ring[] = [ring(0.12, 0.14, -0.59, 0.05, 0.047), ring(0.22, 0.115, -0.63, 0.037, 0.035), ring(0.32, 0.13, -0.61, 0.026, 0.025), ring(0.39, 0.19, -0.56, 0.013, 0.013), ring(0.41, 0.25, -0.53, 0.003, 0.003)];
    k.soft((_x, _y, z) => (-0.29 - z) / 0.13, () => k.add(sweep(near, { sides: 10, ends: ["open", "open"] }), hide));
    for (const [x, y, z, r] of [[0.0, 0.365, -0.38, 0.034], [0.03, 0.29, -0.47, 0.029]] as const) k.add(shape.cone(r, r * 2, 4), FIN, { x, y, z, rx: -0.9, s: [0.4, 1, 1], facet: true });
    k.part("tailEnd", [0.12, 0.14, -0.59], () => k.add(sweep(far, { sides: 8, ends: ["open", 0.001] }), hide));
  });
}

/** Which way a neck goes down: outwards for those at the sides, forward for those in the middle. */
const down = ({ root, end }: Neck): Turn => {
  const [x, z] = [end[0] - root[0] * 0.5, 0.16];
  const far = Math.hypot(x, z);
  const by = 0.75 + (end[1] - root[1]) * 1.1;
  return { rx: (z / far) * by, rz: (-x / far) * by };
};
/** All necks sway, each in its own time. */
const sway = (a: number, k: number): Pose =>
  Object.fromEntries(
    NECKS.flatMap(({ parts }, i) => {
      const [s, t] = [Math.sin(a + i * 2.4) * k, Math.sin(a + i * 2.4 - 0.9) * k];
      return [[parts[0], { rx: s * 0.09, rz: Math.cos(a + i * 1.9) * 0.09 * k }], [parts[1], { rx: -s * 0.12, ry: t * 0.22 }]];
    }),
  ) as Pose;

const plod = (a: number, k: number): Pose => {
  const leg = (phase: number): Turn => ({ ry: 0, rx: -Math.sin(phase) * 0.36 * k });
  const lift = (phase: number): Turn => ({ rx: Math.max(0, Math.cos(phase)) * 0.42 * k });
  return { legL: leg(a), shinL: lift(a), legBR: leg(a - 0.5), shinBR: lift(a - 0.5), legR: leg(a + Math.PI), shinR: lift(a + Math.PI), legBL: leg(a + Math.PI - 0.5), shinBL: lift(a + Math.PI - 0.5) };
};

export const HYDRA_GAIT: Gait = {
  walk: "ride",
  strike: "bite",
  before: "breathe",
  mouths: NECKS.map((n) => n.parts[1]),
  own: {
    // All heads that are left rear up and breathe together.
    before: (p) => {
      const [back, out] = [drawnBack(p), letGo(p)];
      const heads = NECKS.flatMap(({ parts, end }, i): [PartName, Turn][] => {
        const by = 0.8 + ((i * 4) % 9) * 0.05;
        return [[parts[0], { rx: (out * 0.38 - back * 0.42) * by, ry: -out * end[0] * 0.8 }], [parts[1], { rx: -out * 0.2 - back * 0.15 }]];
      });
      return { ...(Object.fromEntries(heads) as Pose), body: { rx: out * 0.04 - back * 0.07, z: out * 0.03 - back * 0.04 }, tail: { ry: (back - out) * 0.15 } };
    },
    walk: (at, cells) => {
      const [a, k] = [at * 1.5 * TAU, envelope(at, cells, 0.25)];
      return { ...plod(a, k), ...sway(a * 0.5, k), body: { y: Math.abs(Math.sin(a)) * 0.012 * k, rz: Math.sin(a) * 0.035 * k }, tail: { ry: Math.sin(a * 0.5) * 0.2 * k }, tailEnd: { ry: Math.sin(a * 0.5 - 0.9) * 0.3 * k } };
    },
    // The heads strike one after another, those on one side first.
    strike: (p) => {
      const lean = curve(p, [[0, 0], [0.32, -0.07], [0.55, 0.1], [0.7, 0.08], [1, 0]]);
      const heads = NECKS.flatMap(({ parts, end }, i): [PartName, Turn][] => {
        const from = 0.24 + ((i * 4) % 9) * 0.022;
        const go = curve(p, [[0, 0], [from, -0.3], [from + 0.2, 0.75], [from + 0.3, 0.6], [1, 0]]);
        return [[parts[0], { rx: go, ry: -Math.max(0, go) * end[0] * 1.3 }], [parts[1], { rx: -go * 0.75 }]];
      });
      return { ...(Object.fromEntries(heads) as Pose), body: { rx: lean, z: lean * 0.3 }, tail: { rx: -lean, ry: lean * 2 } };
    },
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
      const heads = NECKS.flatMap(({ parts, end }, i): [PartName, Turn][] => [[parts[0], { rx: -k * (0.18 + (i % 3) * 0.06), rz: -k * end[0] * 0.35 }], [parts[1], { rx: k * 0.25 }]]);
      return { ...(Object.fromEntries(heads) as Pose), body: { z: -k * 0.03, rx: -k * 0.04 } };
    },
    idle: (p) => ({ ...sway(p * TAU * 2, envelope(p, 1, 0.2) * 1.3), tail: { ry: Math.sin(p * TAU) * 0.2 * envelope(p, 1, 0.2) }, tailEnd: { ry: Math.sin(p * TAU - 0.8) * 0.3 * envelope(p, 1, 0.2) } }),
    // The neck goes limp and drops, lies a moment, and withers into its stump.
    fall: (figure, p) => {
      const n = NECKS[figure];
      if (!n) return {};
      const [limp, gone] = [curve(p, [[0, 0], [0.12, -0.18], [0.42, 1.06], [0.5, 1]]), curve(p, [[0, 1], [0.6, 1], [1, 0]])];
      const { rx = 0, rz = 0 } = down(n);
      return { [n.parts[0]]: { rx: rx * limp, rz: rz * limp, s: gone }, [n.parts[1]]: { rx: limp * 0.7 } };
    },
  },
};
export const HEADS = NECKS.length;

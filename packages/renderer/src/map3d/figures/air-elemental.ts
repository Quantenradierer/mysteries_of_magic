// The Air Elemental (docs/art/models-3d.md, E): a whirlwind of stacked, tilted funnels that turn against each other, with a
// scowling face and two arms of wind that do not turn. You can look into it.
import { type Kit, shape } from "../kit";
import { add, curve, envelope, TAU } from "../motion";
import type { Gait, PartName, Pose } from "../rig";
import { sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { both } from "./soldier";
import { blend, flow, type Knot, rolled, spun, streak, type Whirl, whirl, windy } from "./sorcery";

const DEEP = 0x4a80c4;
const PALE = 0xe6f3fb;

/** The uppermost stands back, so that it does not hide the face from above. From the ground up: where a funnel stands, its radius below and above, its height, how it leans, and how fast it turns. */
const FUNNELS: readonly { part: PartName; x: number; z: number; y: number; r: readonly [number, number]; high: number; lean: number; turns: number }[] = [
  { part: "x1", x: 0.012, z: 0, y: 0.015, r: [0.05, 0.14], high: 0.17, lean: 0.06, turns: 4 },
  { part: "x2", x: -0.022, z: 0.01, y: 0.145, r: [0.09, 0.2], high: 0.19, lean: -0.09, turns: 3 },
  { part: "x3", x: 0.022, z: -0.008, y: 0.295, r: [0.13, 0.265], high: 0.2, lean: 0.09, turns: 3 },
  { part: "x4", x: -0.014, z: 0, y: 0.45, r: [0.19, 0.305], high: 0.27, lean: -0.05, turns: 2 },
  { part: "x5", x: 0.02, z: -0.06, y: 0.685, r: [0.265, 0.35], high: 0.17, lean: 0.07, turns: 2 },
];

/** The turning of all funnels after the part `p` of a motion; `less` turns fewer for each, for a calm one. */
const turning = (p: number, less = 0): Pose => Object.fromEntries(FUNNELS.map(({ part, turns }) => [part, { ry: spun(p * (turns - less)) }]));
const sway = (a: number, k: number): Pose => ({ x1: { x: Math.sin(a) * 0.03 * k }, x2: { x: Math.sin(a - 0.8) * 0.03 * k }, x3: { x: Math.sin(a - 1.6) * 0.025 * k }, x5: { x: Math.sin(a - 2.6) * 0.03 * k, z: Math.cos(a - 2.6) * 0.02 * k } });

const GAIT: Gait = {
  walk: "fly",
  strike: "slash",
  own: {
    walk: (at, cells, offset) => {
      const k = envelope(at, cells, 0.3);
      const a = (at + offset * 0.2) * TAU;
      return add(add(turning(rolled(at, cells, 0.5)), sway(a, k)), { body: { rx: 0.2 * k, y: Math.sin(a) * 0.02 * k }, armL: { rx: 0.5 * k, rz: Math.sin(a) * 0.1 * k }, armR: { rx: 0.5 * k, rz: -Math.sin(a) * 0.1 * k }, head: { rx: -0.12 * k } });
    },
    // It winds itself up and claps both hands together before it.
    strike: (p) => {
      const lift = curve(p, [[0, 0], [0.36, -1.1], [0.56, 0.35], [0.7, 0.3], [1, 0]]);
      const shut = curve(p, [[0, 0], [0.36, 0.5], [0.56, -0.75], [0.7, -0.7], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.36, -0.2], [0.56, 0.36], [0.7, 0.3], [1, 0]]);
      return add(turning(p), { body: { rx: lean, y: curve(p, [[0, 0], [0.36, 0.06], [0.56, 0], [1, 0]]) }, armL: { rx: lift, ry: shut }, armR: { rx: lift, ry: -shut }, head: { rx: -lean * 0.5 }, jaw: { s: curve(p, [[0, 1], [0.4, 1.7], [0.7, 1.6], [1, 1]]) } });
    },
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
      return add(turning(p), { body: { rx: -0.2 * k, z: -0.04 * k }, x1: { x: 0.04 * k }, x5: { z: -0.05 * k }, armL: { rz: 0.4 * k }, armR: { rz: -0.4 * k } });
    },
    idle: (p) => add(add(turning(p, 1), sway(p * TAU, envelope(p, 1, 0.3))), { head: { ry: Math.sin(p * TAU) * 0.3 * envelope(p, 1, 0.25) } }),
  },
};

function build(k: Kit): void {
  FUNNELS.forEach(({ part, x, z, y, r, high, lean }, i) => {
    const w: Whirl = { profile: [...[0, 0.18, 0.36, 0.54, 0.72, 0.88, 1].map((t): [number, number] => [r[0] + (r[1] - r[0]) * (0.86 * t + 0.14 * t * t), high * t]), [r[1] * 0.93, high + 0.022]], ridges: 5, twist: 0.6, deep: 0.055, sides: 30 };
    k.part(part, [x, y, z], () => {
      k.group({ x, y, z, rz: lean, rx: lean * 0.6 }, () => {
        k.add(whirl(w), windy(w, blend(DEEP, 0x86b2d4, 1 - i / 5), PALE), { solid: 0.62 + i * 0.03 });
        // Streaks fly round outside it.
        for (let n = 0; n < 2; n++) k.add(streak(n * 3.4 + i * 1.3, 2.3, [r[0] * 1.35 + 0.02, high * 0.15], [r[1] * 1.13, high * 0.95], 0.036), 0xffffff, { solid: 0.92 });
      });
    });
  });
  k.part("head", [0, 0.6, 0.1], () => {
    k.group({ y: 0.61, z: 0.02 }, () => {
      both((s) => {
        k.add(shape.ball(0.036, 9), 0xffffff, { x: s * 0.095, y: 0.03, z: 0.27, rz: s * 0.42, s: [1.3, 0.85, 0.7], glow: true });
        // Brows like gusts, sweeping up and out.
        k.add(sweep(flow([[s * 0.022, 0.05, 0.305, 0.014], [s * 0.09, 0.076, 0.3, 0.026], [s * 0.165, 0.112, 0.262, 0.019], [s * 0.225, 0.165, 0.2, 0.003]], 7), { sides: 6, ends: [0.01, 0.002], side: [0, 1, 0] }), PALE, { solid: 1 });
      });
      k.part("jaw", [0, -0.075, 0.245], () => {
        // A howling mouth, its corners down, under a lip of wind.
        const line = (y: number, z: number, w: number, h: number): Knot[] => [-1, -0.55, 0, 0.55, 1].map((a): Knot => [a * 0.092, y - a * a * 0.034, z - a * a * 0.03, w * (1 - a * a * 0.75), h * (1 - a * a * 0.75)]);
        k.add(sweep(flow(line(-0.072, 0.252, 0.03, 0.036), 8), { sides: 8, ends: [0.004, 0.004], side: [0, 0, 1] }), 0x1b3a68, { solid: 1 });
        k.add(sweep(flow(line(-0.03, 0.27, 0.013, 0.011), 8), { sides: 6, ends: [0.01, 0.01], side: [0, 0, 1] }), PALE, { solid: 0.95 });
      });
    });
  });
  both((s) => {
    const shoulder: V3 = [s * 0.24, 0.62, 0.02];
    k.part(s > 0 ? "armL" : "armR", shoulder, () => {
      const line = flow([[s * 0.262, 0.605, 0.01, 0.05], [s * 0.36, 0.565, 0.06, 0.056], [s * 0.45, 0.49, 0.17, 0.062], [s * 0.425, 0.5, 0.3, 0.075]], 10);
      const cord = (_x: number, y: number, z: number): number => blend(DEEP, PALE, 0.5 + 0.5 * Math.sin(z * 60 + y * 30));
      k.add(sweep(line, { sides: 9, ends: [0.02, 0.05] }), cord, { solid: 0.8 });
      // Fingers of wind, and a gust round the arm.
      for (const [dx, dy, dz] of [[-0.075, 0.03, 0.12], [-0.02, 0.07, 0.135], [0.05, 0.05, 0.12], [-0.065, -0.05, 0.08]] as const)
        k.add(sweep(flow([[s * 0.425, 0.5, 0.31, 0.034], [s * (0.425 + dx * 0.8), 0.5 + dy, 0.3 + dz * 0.75, 0.027], [s * (0.425 + dx * 1.5), 0.5 + dy * 0.7, 0.3 + dz * 1.25, 0.002]], 5), { sides: 6, ends: [0, 0.002] }), PALE, { solid: 0.9 });
      k.group({ x: s * 0.44, y: 0.5, z: 0.16, rx: 1.35 }, () => k.add(streak(0, 4.6, [0.085, -0.07], [0.1, 0.06], 0.03, 10), 0xffffff, { solid: 0.92 }));
    });
  });
}

export const airElemental: Finished = { gait: GAIT, build, plain: true, ghost: 0.55, lift: 0.06 };

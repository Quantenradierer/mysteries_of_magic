// Wraiths (docs/art/models-3d.md, E): a torn cloak that floats with nobody in it, cold light in the hood, and long grey claws
// in the wide sleeves. The stole over the shoulders has the owner's colour.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { oval, sheet, smooth, sweep, type V3 } from "../shapes";
import { mix } from "./body";
import { clawHand, on, tint } from "./fiends";
import type { Finished } from "./finished";
import { flesh } from "./pelt";
import { both } from "./soldier";

const CLOAK = 0x9a9cb4;
const DARK = 0x5a587a;
const HEM = 0xb698ec;
const INSIDE = 0x231d38;
const LIGHT = 0x9dfff0;

function drift(a: number, k: number, far: number): Pose {
  const late = (by: number): number => Math.sin(a - by) * k;
  return {
    body: { y: Math.sin(a) * 0.03 * k, rx: far * k },
    chest: { ry: late(0.6) * 0.07, rz: Math.sin(a * 0.5) * 0.05 * k },
    head: { rx: -far * 0.6 * k },
    armL: { rx: -far * 0.8 * k + late(0.4) * 0.1 },
    armR: { rx: -far * 0.8 * k - late(0.4) * 0.1 },
    x1: { rx: far * 1.3 * k + late(0.8) * 0.12, rz: Math.sin(a * 0.5 - 0.7) * 0.12 * k },
    x2: { rx: far * 0.3 * k + late(1.8) * 0.14, rz: Math.sin(a * 0.5 - 1.5) * 0.14 * k },
  };
}

const FLOAT: Gait = {
  walk: "hover",
  strike: "slash",
  own: {
    walk: (at, cells, offset) => drift((at + offset * 0.35) * TAU, envelope(at, cells, 0.3), 0.3),
    idle: (p) => drift(p * TAU * 2, envelope(p, 1, 0.3), 0),
    // It rears up, spreads its sleeves, and closes both claws on its victim.
    strike(p) {
      const up = curve(p, [[0, 0], [0.34, 1], [0.56, -0.35], [0.7, -0.3], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.34, -0.22], [0.56, 0.36], [0.72, 0.32], [1, 0]]);
      return {
        body: { rx: lean, y: Math.max(0, up) * 0.06, z: curve(p, [[0, 0], [0.34, -0.03], [0.56, 0.1], [0.72, 0.09], [1, 0]]) },
        head: { rx: -lean * 0.7 },
        armL: { rx: -up * 0.95, rz: Math.max(0, up) * 0.55 },
        armR: { rx: -up * 0.95, rz: -Math.max(0, up) * 0.55 },
        x1: { rx: lean * 0.9 },
        x2: { rx: lean * 0.3 },
      };
    },
  },
};

/** The cloak at height `t` (0 at the shoulders, 1 at the hem), all round: `a` = 0 in front. */
function cloth(t: number, a: number, i: number, rag: number): V3 {
  // Folds: deep ones that run from the shoulders to the hem, shallower in front.
  const fold = 1 + (i % 2 ? 0.1 : -0.09) * Math.min(1, t * 1.4) * (1 - Math.cos(a) * 0.25);
  const w = (0.115 + 0.075 * t ** 1.3 + 0.03 * Math.sin(t * 3)) * fold;
  const h = (0.082 + 0.085 * t ** 1.3) * fold;
  return [Math.sin(a) * w, 0.545 - t * 0.44 + rag, Math.cos(a) * h - t * t * 0.055];
}

function build(k: Kit, banner: number): void {
  const n = 20;
  const row = (t: number, torn = false): V3[] => Array.from({ length: n + 1 }, (_, i) => cloth(t, (i / n) * Math.PI * 2, i, torn ? (i % 4 === 1 ? -0.045 : i % 4 === 3 ? -0.02 : i % 4 === 2 ? 0.055 : 0.03) : 0));
  // Dark in the folds, and running out into violet light at the hem.
  const paint = (x: number, y: number, z: number): number => {
    const t = (0.545 - y) / 0.44;
    const plain = Math.hypot(x / (0.115 + 0.075 * Math.max(0, t) ** 1.3 + 0.03 * Math.sin(t * 3)), (z + t * t * 0.055) / (0.082 + 0.085 * Math.max(0, t) ** 1.3));
    return tint(tint(CLOAK, DARK, (0.42 - y) * 1.3 + (1 - plain) * 5), HEM, (0.235 - y) * 9);
  };
  k.part("chest", [0, 0.44, 0], () => {
    k.add(sheet([row(0.5), row(0.25), row(0)], 0), paint);
    // A short cape over the shoulders, its edge torn into points.
    const cape = (r: number, y: number, rag = 0, z = 0): V3[] => Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [Math.sin(a) * r, y - (i % 2 ? rag : 0) - (Math.cos(a) < -0.5 ? rag * 0.8 : 0), Math.cos(a) * r * 0.7 + z]; });
    k.add(sheet([cape(0.168, 0.475, 0.05, -0.012), cape(0.152, 0.525, 0.006, -0.004), cape(0.112, 0.58), cape(0.052, 0.615, 0, 0.004)], 0.005), (_x, y) => (y < 0.475 ? HEM : tint(DARK, CLOAK, (y - 0.47) * 8)));
    // The owner's cloth hangs down the back as well, frayed at its end.
    const back = (t: number, rag = 0): V3[] => [1, 0.5, 0, -0.5, -1].map((e, i) => {
      const y = 0.59 - t * 0.25;
      const low = Math.max(0, (0.545 - y) / 0.44);
      return [e * (0.044 + t * 0.018), y - (i % 2 ? rag : 0), -(0.07 + Math.min(1, t * 3) * 0.018 + (0.085 * low ** 1.3) * 1.15 + low * low * 0.055) - 0.014 - (1 - e * e) * 0.01];
    });
    k.add(sheet([back(1, 0.035), back(0.6), back(0.25), back(0)], 0.005), (_x, y) => (y < 0.35 ? tint(banner, HEM, 0.3) : banner));
    // The stole: a band round the neck whose ends hang down in front.
    both((s) => {
      const line: readonly (readonly [V3, number])[] = [[[0.0, 0.61, -0.074], 0.022], [[0.078, 0.608, -0.03], 0.028], [[0.078, 0.592, 0.06], 0.029], [[0.052, 0.52, 0.108], 0.027], [[0.05, 0.42, 0.13], 0.028], [[0.052, 0.31, 0.148], 0.03]];
      const edge = (side: 1 | -1): V3[] => line.map(([p, w], i) => on(s, [p[0] + (i > 2 ? side * w : side * w * 0.55), p[1] - (i < 3 ? side * w * 0.8 : i === 5 ? side * 0.02 : 0), p[2] - (i > 2 && side > 0 ? 0.012 : 0)]));
      k.add(sheet(s > 0 ? [edge(1), edge(-1)] : [edge(-1), edge(1)], 0.006), banner);
    });

    k.part("head", [0, 0.59, 0], () => k.group({ y: 0.668, z: 0.03, rx: -0.24, s: 1.2 }, () => {
      // The hood stands wide open; within is darkness and two cold lights.
      k.add(flesh([{ at: [0, -0.012, 0.084], w: 0.07, h: 0.082 }, { at: [0, 0.004, 0.036], w: 0.088, h: 0.094 }, { at: [0, 0.008, -0.03], w: 0.084, h: 0.088 }, { at: [0, 0.02, -0.084], w: 0.05, h: 0.056 }, { at: [0, 0.028, -0.15], w: 0.022, h: 0.024 }, { at: [0, -0.012, -0.2], w: 0.004, h: 0.005 }], 9, { sides: 14, ends: ["open", 0.004] }), (_x, y, z) => tint(CLOAK, DARK, Math.max(-z * 4, -y * 5)));
      k.add(sweep([...oval(0.071, 0.083, 14), [0.071, 0] as [number, number]].map(([x, y]) => ({ at: [x, y - 0.012, 0.084 + (y > 0 ? y * 0.12 : 0)] as V3, w: 0.0125 })), { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), HEM);
      k.add(shape.ball(0.07, 10), INSIDE, { y: -0.01, z: 0.03, s: [0.95, 1.1, 0.75] });
      both((s) => {
        // The lights slant and trail off outwards.
        k.add(flesh([{ at: [s * 0.012, -0.004, 0.086], w: 0.004 }, { at: [s * 0.03, 0.004, 0.085], w: 0.014 }, { at: [s * 0.046, 0.017, 0.077], w: 0.01 }, { at: [s * 0.06, 0.036, 0.062], w: 0.001 }], 5, { sides: 7, ends: [0.003, 0.001], side: [0, 1, 0] }), LIGHT, { glow: true });
        k.add(shape.gem(0.0085), 0xffffff, { x: s * 0.031, y: 0.006, z: 0.097, glow: true });
      });
      k.add(shape.cone(0.012, 0.045, 5), 0x4fbfb4, { y: -0.044, z: 0.076, rx: Math.PI, s: [1.4, 1, 0.5], glow: true });
    }));
    both((s) => {
      const [a, b, c] = ([[0.112, 0.545, 0.008], [0.178, 0.45, 0.06], [0.166, 0.415, 0.176]] as V3[]).map((p) => on(s, p)) as [V3, V3, V3];
      k.part(s > 0 ? "armL" : "armR", a, () => {
        // The sleeve hangs far below the wrist.
        const sleeve = smooth([{ at: a, w: 0.046 }, { at: b, w: 0.048, h: 0.056 }, { at: mix(b, c, 0.55), w: 0.054, h: 0.07 }, { at: [c[0], c[1] - 0.022, c[2] - 0.012], w: 0.062, h: 0.094 }], 6);
        k.add(sweep(sleeve, { sides: 9, ends: [0.02, "open"] }), (_x, y, z) => tint(tint(CLOAK, DARK, (0.43 - y) * 6), HEM, (z - 0.12) * 18));
        k.add(sweep([0.8, 0.985].map((f, i) => { const r = sleeve[4 + i]!; return { at: r.at, w: r.w * f, h: r.h! * f }; }), { sides: 9, ends: ["open", 0] }), INSIDE);
        clawHand(k, s, [c[0], c[1] + 0.012, c[2] + 0.006], [b[0], b[1] + 0.02, b[2]], { size: 0.033, skin: 0xbfc7cf, claw: 0xeef8f4, fingers: 4, long: 1.35, spread: 0.5, curl: [0, -0.9, 0.1] });
      });
    });
    // The lower half swings after the upper one, from the row they share; its hem is in rags.
    k.part("x1", [0, 0.4, 0], () => {
      k.soft((_x, y) => (0.325 - y) / 0.1, () => k.add(sheet([row(1, true), row(0.92), row(0.75), row(0.5)], 0), paint));
      k.soft((_x, y) => (0.325 - y) / 0.1, () => k.add(sheet([row(0.5), row(0.75), row(0.92), row(1, true)].map((r) => r.map(([x, y, z]): V3 => [x * 0.95, y, z * 0.95])), 0), INSIDE));
      // Long strips trail behind.
      k.part("x2", [0, 0.235, -0.15], () => k.soft((_x, y) => (0.235 - y) / 0.12, () => {
        for (const [x, w, long] of [[-0.09, 0.032, 0.1], [0, 0.04, 0.17], [0.09, 0.032, 0.12]] as const) {
          const strip = (d: number): V3[] => [[x + d * w, 0.24, -0.148 + Math.abs(x) * 0.25], [x * 1.1 + d * w, 0.175, -0.182 - long * 0.12], [x * 1.25 + d * w * 0.75, 0.1, -0.2 - long * 0.5], [x * 1.4 + d * w * 0.1, 0.05, -0.215 - long]];
          k.add(sheet([strip(1), strip(-1)], 0.004), (_x, y) => (y < 0.12 ? HEM : DARK));
        }
      }));
    });
  });
}

export const wraiths: Finished = { gait: FLOAT, build, lift: 0.12 };

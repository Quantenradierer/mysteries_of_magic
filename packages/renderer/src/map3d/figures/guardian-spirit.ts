// The guardian spirit (docs/art/models-3d.md, E, Life): a robed figure of pale gold light. It has no legs: the robe runs out
// in a wisp. Both hands are open in guard, and between them stands a small ward that grows when it strikes.
import { type Kit, shape } from "../kit";
import { add, curve, envelope, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { elbow, lathe, sheet, sweep, type V3 } from "../shapes";
import { feather } from "./feathers";
import { tone } from "./pelt";
import { both, shade } from "./soldier";

const ROBE = 0xfff0b4;
const FOLD = 0xf2cf72;
const LIGHT = 0xfff3c2;
const FACE = 0xfff1cf;
const TRIM = 0xe0ab3e;
const HALF = Math.PI / 2;

function arm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.112, 0.478, 0];
  const { mid, end } = elbow(shoulder, [s * 0.205, 0.5, 0.155], 0.112, 0.112, [s * 0.8, -1, -0.2]);
  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    k.add(sweep([{ at: [s * 0.085, 0.495, 0], w: 0.044 }, { at: [(shoulder[0] + mid[0]) / 2, (shoulder[1] + mid[1]) / 2, mid[2] / 2], w: 0.046 }, { at: mid, w: 0.045 }], { sides: 10, ends: [0.014, 0.02] }), ROBE);
    k.part(s > 0 ? "foreL" : "foreR", mid, () => {
      // A wide sleeve that hangs open from the wrist.
      const to = (t: number, down = 0): V3 => [mid[0] + (end[0] - mid[0]) * t, mid[1] + (end[1] - mid[1]) * t - down, mid[2] + (end[2] - mid[2]) * t];
      k.add(sweep([{ at: to(-0.06), w: 0.044 }, { at: to(0.4, 0.012), w: 0.05, h: 0.058 }, { at: to(0.78, 0.032), w: 0.056, h: 0.082 }, { at: to(0.86, 0.036), w: 0.058, h: 0.086 }], { sides: 12, ends: ["open", -0.05] }), (_x, _y, z) => (z > to(0.79)[2] ? TRIM : ROBE), { crisp: true });
      k.add(sweep([{ at: to(0.5), w: 0.02 }, { at: to(1.02), w: 0.019 }], { sides: 7, ends: ["open", 0.005] }), FACE);
      // The palm faces the foe, fingers up and spread.
      k.group({ x: end[0], y: end[1] + 0.022, z: end[2] + 0.004, rz: -s * 0.16, rx: -0.12, s: 1.18 }, () => {
        k.add(sweep([{ at: [0, -0.028, 0], w: 0.018, h: 0.014 }, { at: [0, 0, 0.002], w: 0.032, h: 0.016 }, { at: [0, 0.022, 0], w: 0.031, h: 0.013 }], { sides: 8, ends: [0.005, 0.005] }), FACE);
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * 0.0165;
          k.add(sweep([{ at: [x, 0.016, 0], w: 0.0088 }, { at: [x * 1.5, 0.062 - Math.abs(i - 1.5) * 0.007, 0.002], w: 0.0072 }], { sides: 5, ends: ["open", 0.005] }), FACE);
        }
        k.add(sweep([{ at: [-s * 0.02, -0.008, 0.002], w: 0.011 }, { at: [-s * 0.05, 0.02, 0.008], w: 0.0078 }], { sides: 5, ends: [0.004, 0.005] }), FACE);
      });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.53, 0], () => k.group({ y: 0.61, z: 0.012, s: 1.28 }, () => {
    // A calm face without hair, in a deep hood; eyes of light would be lost on it, so they are warm brown lids and gold.
    k.add(sweep([{ at: [0, -0.078, 0.014], w: 0.024, h: 0.022 }, { at: [0, -0.06, 0.008], w: 0.045, h: 0.044 }, { at: [0, -0.022, 0.004], w: 0.06, h: 0.06 }, { at: [0, 0.02, 0], w: 0.063, h: 0.062 }, { at: [0, 0.054, -0.004], w: 0.05, h: 0.052 }], { sides: 12, ends: [0.006, 0.014] }), FACE);
    k.add(shape.cone(0.0105, 0.034, 4), shade(FACE, 0.94), { y: -0.012, z: 0.063, rx: -0.28 });
    k.add(shape.box(0.02, 0.0045, 0.008), 0xb98440, { y: -0.044, z: 0.05 });
    both((s) => {
      k.add(shape.ball(0.0125, 7), 0x6a4a1e, { x: s * 0.026, y: 0.003, z: 0.053, s: [0.9, 1.3, 0.55] });
      k.add(shape.gem(0.005), 0xffffff, { x: s * 0.026 + 0.003, y: 0.009, z: 0.0605, glow: true });
      k.add(shape.box(0.027, 0.006, 0.01), 0xcf9c4a, { x: s * 0.027, y: 0.026, z: 0.056, rz: -s * 0.1, ry: s * 0.35 });
    });
    // The hood: open in front, its edge gold, a soft point behind.
    const rim = (r: number, z: number): V3[] => Array.from({ length: 11 }, (_, i) => { const a = -0.62 + (i / 10) * (Math.PI + 1.24); return [Math.cos(a) * r, Math.sin(a) * r * 1.12 - 0.004, z - Math.max(0, -Math.sin(a)) * 0.03]; });
    k.add(sheet([rim(0.069, 0.05), rim(0.079, 0.034), rim(0.084, -0.006), rim(0.074, -0.05), rim(0.046, -0.082), rim(0.008, -0.1)], 0.003), ROBE);
    k.add(sweep(rim(0.072, 0.05).map((at) => ({ at, w: 0.0075 })), { sides: 5, ends: [0.004, 0.004], side: [0, 0, 1] }), TRIM, { shine: 0.5 });
    k.add(shape.ring(0.076, 0.0085), 0xffd95e, { y: 0.128, z: -0.014, rx: HALF - 0.16, glow: true });
  }));
}

export function guardianSpirit(k: Kit, banner: number): void {
  // The wisp under the robe, in two parts; it fades into light.
  const line: [number, number, number][] = [[0.3, 0, 0.09], [0.21, -0.004, 0.092], [0.14, -0.03, 0.074], [0.09, -0.085, 0.054], [0.064, -0.155, 0.037], [0.066, -0.225, 0.023], [0.1, -0.28, 0.012], [0.145, -0.29, 0.003]];
  const wisp = (from: number, to: number) => line.slice(from, to).map(([y, z, w]) => ({ at: [Math.max(0, 0.2 - y) * 0.14, y, z] as V3, w, h: w * 0.8 }));
  k.part("tail", [0, 0.3, 0], () => {
    k.soft((_x, y) => (0.32 - y) / 0.14, () => k.add(sweep(wisp(0, 4), { sides: 12, ends: ["open", "open"] }), (_x, y) => (y < 0.13 ? 0xffe9a6 : FOLD), { glow: true }));
    k.part("tailEnd", [0.015, 0.09, -0.085], () => k.soft((_x, _y, z) => (-0.06 - z) / 0.08, () => k.add(sweep(wisp(3, 8), { sides: 12, ends: ["open", 0.004] }), (_x, y, z) => (z < -0.2 || y > 0.1 ? 0xfffbe6 : 0xffe9a6), { glow: true })));
    // The robe over it, its hem torn into points.
    k.soft((_x, y) => ((0.34 - y) / 0.2) * 0.7, () => {
      const [n, folds] = [32, 8];
      const deep = (a: number): number => Math.cos(a * folds);
      const row = (t: number, out = 0): V3[] => Array.from({ length: n + 1 }, (_, i): V3 => {
        const a = (i / n) * TAU;
        const r = (0.08 + 0.092 * t ** 1.15) * (1 + deep(a) * 0.085 * t) + out;
        return [Math.sin(a) * r, 0.355 - t * (0.262 + deep(a) * 0.03), Math.cos(a) * r * (0.8 + t * 0.09) - 0.012 * t];
      });
      // Folds that are gold in their depth, and a hem of gold.
      k.add(sheet([1, 0.9, 0.7, 0.45, 0.2, 0].map((t) => row(t)), 0), (x, y, z) => { const t = (0.355 - y) / 0.27; return t > 0.93 ? TRIM : tone(ROBE, FOLD, (0.35 - deep(Math.atan2(x, z)) * 0.85) * Math.min(1, t * 1.8)); });
      // The stole hangs down in front in the owner's colour.
      both((s) => {
        const strip = (half: number, out: number, low: number): V3[][] => [low, 0.22, 0.29, 0.352].map((y) => [-1, 1].map((e) => [s * 0.033 + e * half, y, 0.074 + (0.352 - y) * 0.36 + out - (y < 0.15 ? 0.002 : 0)] as V3));
        k.add(sheet(strip(0.0245, 0, 0.132), 0.004), TRIM, { shine: 0.4 });
        k.add(sheet(strip(0.0185, 0.004, 0.146), 0.002), banner);
      });
    });
  });
  k.part("chest", [0, 0.35, 0], () => {
    k.soft((_x, y) => (y - 0.32) / 0.06, () => k.add(sweep([{ at: [0, 0.335, 0], w: 0.083, h: 0.066 }, { at: [0, 0.37, 0], w: 0.08, h: 0.064 }, { at: [0, 0.44, 0.004], w: 0.105, h: 0.076 }, { at: [0, 0.492, 0], w: 0.107, h: 0.068 }, { at: [0, 0.535, -0.002], w: 0.05, h: 0.045 }], { sides: 14, ends: ["open", "open"], square: 2.2 }), ROBE));
    k.add(lathe([[1, -0.013], [1.07, 0], [1, 0.013]], 14, { ends: ["open", "open"] }), TRIM, { y: 0.355, s: [0.085, 1, 0.07], shine: 0.6 });
    // The stole over the shoulders.
    both((s) => {
      const strip = (half: number, out: number): V3[][] => [[0.352, 0.033, 0.072], [0.43, 0.036, 0.083], [0.49, 0.048, 0.074], [0.527, 0.058, 0.03], [0.527, 0.056, -0.03]].map(([y, x, z]) => [-1, 1].map((e) => [s * x! + e * half, y! + (z! < 0.05 ? out : 0) - e * s * (z! < 0.05 ? 0.012 : 0), z! + out] as V3));
      k.add(sheet(strip(0.0245, 0.002), 0.004), TRIM, { shine: 0.4 });
      k.add(sheet(strip(0.0185, 0.006), 0.002), banner);
    });
    // Rays of light behind the shoulders in two fans, too short for wings.
    both((s) => k.part(s > 0 ? "wingL" : "wingR", [s * 0.05, 0.47, -0.07], () => {
      for (let i = 0; i < 7; i++) feather(k, s, [0.05 + i * 0.003, 0.482 - i * 0.011, -0.082 - i * 0.004], 1.2 - i * 0.29, 0.27 - Math.abs(i - 2) * 0.022, 0.026, i % 2 ? 0xffe093 : 0xffe9ae, 0xfffbe8, { glow: true, curl: 0.12 });
      for (let i = 0; i < 5; i++) feather(k, s, [0.045 + i * 0.003, 0.485 - i * 0.014, -0.072 - i * 0.003], 1.08 - i * 0.36, 0.14 - Math.abs(i - 2) * 0.008, 0.024, i % 2 ? 0xfff0c0 : 0xfff8de, 0xffffff, { glow: true, curl: 0.12 });
    }));
    head(k);
    both((s) => arm(k, s));
    // The ward: a ring with a star in it.
    k.part("spark", [0, 0.475, 0.2], () => {
      k.add(shape.ring(0.034, 0.0045), 0xffcf4a, { y: 0.475, z: 0.2, glow: true });
      for (let i = 0; i < 4; i++) k.add(shape.gem(0.009), 0xfff6d2, { y: 0.475, z: 0.2, rz: (i * Math.PI) / 4, s: [i % 2 ? 0.45 : 0.6, i % 2 ? 2 : 3.1, 0.4], glow: true });
    });
  });
}

/** Drifting: it rises and sinks, leans into its way and trails its robe. */
function drift(a: number, k: number, lean: number): Pose {
  const [s, late, last] = [Math.sin(a) * k, Math.sin(a - 0.9) * k, Math.sin(a - 1.8) * k];
  return {
    body: { y: (0.022 + Math.sin(a * 2) * 0.016) * k, rx: lean * k, rz: s * 0.05 },
    head: { rx: -lean * 0.6 * k, rz: -s * 0.05 },
    tail: { rx: lean * 1.5 * k, ry: late * 0.22, rz: late * 0.1 },
    tailEnd: { ry: last * 0.5, rx: lean * 0.4 * k },
    armL: { rx: s * 0.08, rz: -late * 0.05 },
    armR: { rx: -s * 0.08, rz: -late * 0.05 },
    wingL: { rz: late * 0.12 },
    wingR: { rz: -late * 0.12 },
    spark: { y: last * 0.01, rz: s * 0.5 },
  };
}

export const GUARDIAN_GAIT: Gait = {
  walk: "hover",
  strike: "thrust",
  own: {
    walk: (at, cells, offset) => drift((at + offset * 0.18) * TAU, envelope(at, cells, 0.3), 0.24),
    // Both palms draw back and push; the ward springs open before them.
    strike(p) {
      const push = curve(p, [[0, 0], [0.34, -0.55], [0.56, 1], [0.72, 0.9], [1, 0]]);
      return {
        body: { z: push * 0.07, rx: push * 0.16, y: curve(p, [[0, 0], [0.36, 0.03], [0.6, 0], [1, 0]]) },
        head: { rx: -push * 0.1 },
        tail: { rx: push * 0.25 },
        tailEnd: { rx: push * 0.3 },
        armL: { rx: -push * 0.42, ry: -push * 0.2 },
        armR: { rx: -push * 0.42, ry: push * 0.2 },
        foreL: { rx: push * 0.3, z: push * 0.02 },
        foreR: { rx: push * 0.3, z: push * 0.02 },
        spark: { s: curve(p, [[0, 1], [0.34, 0.6], [0.56, 4.4], [0.74, 4.1], [1, 1]]), z: Math.max(0, push) * 0.09, y: Math.max(0, push) * 0.03, rz: curve(p, [[0, 0], [0.56, 1.4], [1, 0]]) },
      };
    },
    hit(p) {
      const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
      return { body: { z: -k * 0.05, rx: -k * 0.2 }, tail: { rx: -k * 0.3 }, tailEnd: { rx: -k * 0.25 }, head: { rx: k * 0.2 }, armL: { rx: -k * 0.3 }, armR: { rx: -k * 0.3 }, spark: { s: 1 - k * 0.7 } };
    },
    idle: (p) => add(drift(p * TAU, envelope(p, 1, 0.3) * 0.75, 0), { spark: { s: 1 + envelope(p, 1, 0.5) * 0.4 } }),
  },
};

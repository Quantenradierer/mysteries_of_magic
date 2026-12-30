// The Shadow Stalker (docs/art/models-3d.md, E): a tall shadow on thin limbs, shoulders high, claws down to the ground, with
// burning eyes under two long points.
import { type Kit, type Paint, shape } from "../kit";
import { envelope, TAU } from "../motion";
import type { Gait } from "../rig";
import { sheet, sweep, type V3 } from "../shapes";
import { arm, clawHand, leg, on, paw, rake, type Side, tint } from "./fiends";
import type { Finished } from "./finished";
import { flesh, lock, spot } from "./pelt";
import { both } from "./soldier";

const SHADE = 0x7168a0;
const DEEP = 0x4b4474;
const EDGE = 0xb3a9ea;
const CLAW = 0xd8d2f2;

/** Light from behind: the back and the upper sides are paler, so that the outline shows on dark ground. */
const shadow: Paint = (_x, _y, _z, n) => tint(tint(DEEP, SHADE, 0.55 + n.y * 0.7 - n.z * 0.25), EDGE, (n.y * 0.7 - n.z * 0.5 - 0.35) * 0.9);

const STALK: Gait = {
  walk: "march",
  strike: "slash",
  own: {
    // Slow, very long steps; the body stays level and the claws trail.
    walk(at, cells, offset) {
      const k = envelope(at, cells, 0.3);
      const a = (at + offset * 0.2) * TAU;
      const s = Math.sin(a) * k;
      const lift = (phase: number): number => Math.max(0, Math.cos(phase)) * k;
      return {
        body: { y: -0.02 * k + Math.abs(Math.cos(a)) * 0.02 * k, rx: 0.14 * k },
        chest: { ry: s * 0.24, rz: -s * 0.05 },
        head: { ry: -s * 0.24, rx: -0.12 * k },
        legL: { rx: -s * 0.75 - 0.08 * k },
        legR: { rx: s * 0.75 - 0.08 * k },
        shinL: { rx: lift(a) * 0.75 },
        shinR: { rx: lift(a + Math.PI) * 0.75 },
        armL: { rx: s * 0.45 + 0.16 * k },
        armR: { rx: -s * 0.45 + 0.16 * k },
        foreL: { rx: Math.sin(a - 0.7) * 0.2 * k - 0.15 * k },
        foreR: { rx: -Math.sin(a - 0.7) * 0.2 * k - 0.15 * k },
        x1: { rx: 0.14 * k + Math.sin(a * 2) * 0.07 * k },
        x2: { rx: 0.12 * k - Math.sin(a * 2 - 0.8) * 0.1 * k },
      };
    },
    strike: (p) => ({ ...rake(p, { high: 2.1, lean: 0.34, forward: 0.1 }), x1: { rx: Math.sin(p * Math.PI) * 0.12 } }),
    // It rises to its full height and looks about: the gaze that kills.
    idle(p) {
      const k = envelope(p, 1, 0.3);
      return { chest: { rx: -k * 0.2 }, head: { ry: Math.sin(p * TAU) * 0.55 * k, rx: k * 0.12 }, armL: { rz: k * 0.3 }, armR: { rz: -k * 0.3 }, x1: { rx: Math.sin(p * TAU * 2) * 0.12 * k } };
    },
  },
};

/** A strip of torn shadow that hangs from `from` to `to`. */
function wisp(k: Kit, from: V3, to: V3, w: number, bow: number): void {
  const at = (t: number): V3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t - Math.sin(t * Math.PI) * bow];
  // It tears into two points on the way down, one shorter than the other.
  k.add(sweep([0, 0.2, 0.42, 0.65, 0.84, 1].map((t) => ({ at: at(t), w: w * (1 - t ** 1.6 * 0.98), h: w * 0.34 * (1 - t * 0.9) })), { sides: 7, ends: [w * 0.2, "open"] }), (_x, y, _z, n) => tint(tint(SHADE, EDGE, Math.abs(n.x) * 0.45), DEEP, ((from[1] - y) / (from[1] - to[1])) * 1.1));
  const p = at(0.45);
  k.add(sweep([{ at: [p[0] + w * 0.35, p[1], p[2]], w: w * 0.5, h: w * 0.24 }, { at: [p[0] + w * 0.75, p[1] - 0.12, p[2] - 0.02], w: w * 0.34, h: w * 0.16 }, { at: [p[0] + w * 0.85, p[1] - 0.24, p[2] - 0.055], w: 0.002 }], { sides: 5, ends: [0.01, "open"] }), (_x, y) => tint(SHADE, DEEP, (p[1] - y) / 0.2));
}

function build(k: Kit): void {
  k.part("chest", [0, 0.4, -0.04], () => {
    k.soft((_x, y) => (y - 0.36) / 0.09, () => k.add(flesh([{ at: [0, 0.35, -0.05], w: 0.064, h: 0.056 }, { at: [0, 0.42, -0.052], w: 0.047, h: 0.044 }, { at: [0, 0.52, -0.03], w: 0.09, h: 0.074 }, { at: [0, 0.62, 0.005], w: 0.15, h: 0.092 }, { at: [0, 0.68, 0.03], w: 0.128, h: 0.076 }, { at: [0, 0.72, 0.065], w: 0.056, h: 0.054 }], 12, { sides: 14, ends: [0.02, 0.01] }), shadow));
    // Ribs like bars over the hollow breast, and the neck's two cords.
    both((s) => {
      for (const [y, z, w] of [[0.6, 0.082, 0.118], [0.556, 0.066, 0.1], [0.512, 0.05, 0.082]] as const) k.add(sweep([{ at: [s * 0.014, y + 0.012, z + 0.012], w: 0.006 }, { at: [s * w * 0.55, y + 0.012, z], w: 0.0105 }, { at: [s * w * 0.98, y - 0.01, z - 0.062], w: 0.005 }], { sides: 5, ends: [0.004, 0.004], side: [0, 1, 0] }), tint(SHADE, EDGE, 0.45));
      k.add(sweep([{ at: [s * 0.03, 0.722, 0.1], w: 0.012 }, { at: [s * 0.018, 0.66, 0.1], w: 0.008 }], { sides: 5, ends: [0.004, 0.004] }), tint(SHADE, EDGE, 0.3));
    });
    // A collar of torn shadow over the shoulders.
    const collar = [{ at: [0, 0.61, 0.0] as V3, w: 0.152, h: 0.098 }, { at: [0, 0.68, 0.03] as V3, w: 0.13, h: 0.08 }, { at: [0, 0.73, 0.065] as V3, w: 0.06, h: 0.058 }];
    for (const [t, n, long] of [[0.35, 11, 0.17], [0.8, 9, 0.13]] as const) for (let i = 0; i < n; i++) {
      const p = spot(collar, t, Math.PI / 2 + (i - (n - 1) / 2) * (3.9 / n));
      lock(k, p, { long: long * (i % 2 ? 1 : 0.78), w: 0.034, flow: [p.out[0] * 0.8, -1, p.out[2]], lift: 0.34, colour: t > 0.5 ? SHADE : tint(SHADE, DEEP, 0.5), tip: EDGE });
    }
    // Shoulder ridges, and spikes down the back.
    both((s) => {
      k.add(sweep([{ at: [s * 0.06, 0.7, -0.01], w: 0.04 }, { at: [s * 0.15, 0.715, -0.01], w: 0.046 }, { at: [s * 0.225, 0.765, -0.05], w: 0.003 }], { sides: 7, ends: [0.01, "open"] }), (x) => tint(SHADE, EDGE, (Math.abs(x) - 0.12) * 9));
      k.add(sweep([{ at: [s * 0.07, 0.62, -0.06], w: 0.03 }, { at: [s * 0.13, 0.66, -0.15], w: 0.003 }], { sides: 6, ends: [0.01, "open"] }), EDGE);
    });
    for (const [y, z] of [[0.7, -0.03], [0.62, -0.085], [0.53, -0.1], [0.45, -0.095]] as const) k.add(shape.cone(0.022, 0.095, 6), EDGE, { y: y + 0.01, z: z - 0.02, rx: -1.15 - (0.7 - y) });
    // Rags of shadow hang from the back.
    k.part("x1", [0, 0.64, -0.08], () => k.soft((_x, y) => (0.66 - y) / 0.2, () => {
      wisp(k, [0, 0.66, -0.07], [0.01, 0.13, -0.27], 0.09, 0.05);
      both((s) => wisp(k, [s * 0.09, 0.66, -0.055], [s * 0.15, 0.2, -0.24], 0.075, 0.04));
    }));
    k.part("head", [0, 0.69, 0.07], () => k.group({ y: 0.735, z: 0.128, rx: 0.12, s: 1.28 }, () => {
      k.add(sweep([{ at: [0, -0.07, 0.034], w: 0.026, h: 0.024 }, { at: [0, -0.042, 0.02], w: 0.05, h: 0.045 }, { at: [0, 0, 0.004], w: 0.067, h: 0.06 }, { at: [0, 0.036, -0.012], w: 0.058, h: 0.056 }, { at: [0, 0.058, -0.022], w: 0.03, h: 0.036 }], { sides: 12, ends: [0.006, 0.006] }), shadow);
      both((s) => {
        k.add(flesh([{ at: [s * 0.036, 0.03, -0.004], w: 0.026, h: 0.02 }, { at: [s * 0.07, 0.085, -0.03], w: 0.02, h: 0.014 }, { at: [s * 0.086, 0.15, -0.04], w: 0.013, h: 0.009 }, { at: [s * 0.068, 0.215, -0.022], w: 0.002, h: 0.002 }], 7, { sides: 7, ends: ["open", "open"] }), (_x, y) => tint(SHADE, EDGE, (y - 0.03) / 0.12), { shine: 0.15 });
        // Hollow cheeks under a sharp bone.
        k.add(sweep([{ at: [s * 0.054, -0.012, 0.03], w: 0.006 }, { at: [s * 0.05, -0.022, 0.048], w: 0.011 }, { at: [s * 0.03, -0.05, 0.05], w: 0.004 }], { sides: 5, ends: [0.004, 0.004] }), tint(SHADE, EDGE, 0.35));
        // Burning eyes in dark hollows, slanting down to the nose.
        k.add(shape.ball(0.024, 8), 0x1d1830, { x: s * 0.031, y: 0.002, z: 0.05, s: [1.2, 0.8, 0.5], rz: s * 0.5 });
        // Flames blow out of the outer corners.
        k.add(sweep([{ at: [s * 0.011, -0.007, 0.0655], w: 0.003 }, { at: [s * 0.026, 0.001, 0.0655], w: 0.0115 }, { at: [s * 0.044, 0.013, 0.057], w: 0.0095 }, { at: [s * 0.072, 0.04, 0.034], w: 0.001 }], { sides: 6, ends: [0.002, "open"], side: [0, 1, 0] }), (x) => tint(0xffb23e, 0xff2f45, (Math.abs(x) - 0.024) * 40), { glow: true });
        k.add(shape.gem(0.0072), 0xfff0c0, { x: s * 0.028, y: 0.002, z: 0.0755, s: [1.3, 0.8, 0.5], rz: s * 0.5, glow: true });
      });
      // A jagged grin of light.
      const zig = Array.from({ length: 9 }, (_, i): V3 => { const x = (i - 4) * 0.0085; return [x, -0.037 + (i % 2 ? -0.0075 : 0.0045) + Math.abs(i - 4) * 0.0018, 0.066 - x * x * 9]; });
      k.add(sheet([zig.map(([x, y, z]): V3 => [x, y - 0.0065, z]), zig.map(([x, y, z]): V3 => [x, y + 0.002, z])], 0), 0xf2ecff, { glow: true });
    }));
    both((s: Side) => arm(k, s, [0.148, 0.665, 0.01], [0.258, 0.43, -0.052], [0.236, 0.215, 0.075], [0.046, 0.039, 0.022, 0.031, 0.017], shadow, 10, (at, from) => {
      k.add(sweep([{ at: from, w: 0.02 }, { at: [from[0] + s * 0.03, from[1] + 0.012, from[2] - 0.085], w: 0.002 }], { sides: 5, ends: [0.008, "open"] }), EDGE);
      clawHand(k, s, at, from, { size: 0.042, skin: SHADE, claw: CLAW, fingers: 4, long: 1.45, spread: 0.55, curl: [0, -0.5, 0.5], sides: 5 });
    }, true));
  });
  both((s) => leg(k, s, [0.056, 0.375, -0.05], [0.112, 0.25, 0.045], [0.104, 0.115, -0.09], [0.106, 0.036, -0.03], [0.05, 0.05, 0.023, 0.03, 0.016], shadow, 10, (at) => {
    paw(k, s, at, 0.046, SHADE, CLAW);
    const heel = on(s, [0.104, 0.115, -0.09]);
    k.add(sweep([{ at: heel, w: 0.017 }, { at: [heel[0], heel[1] + 0.035, heel[2] - 0.05], w: 0.002 }], { sides: 5, ends: [0.006, "open"] }), EDGE);
  }, true));
  k.part("x2", [0, 0.38, -0.08], () => k.soft((_x, y) => (0.4 - y) / 0.15, () => both((s) => wisp(k, [s * 0.036, 0.385, -0.07], [s * 0.05, 0.1, -0.2], 0.05, 0.02))));
}

export const shadowStalker: Finished = { gait: STALK, build, plain: true };

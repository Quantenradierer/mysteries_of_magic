// The Djinn (docs/art/models-3d.md, E): a broad blue genie with gold and a white turban. From the sash down he is a
// whirlwind, thinner and thinner, that turns when he moves; a spell burns in his raised hand.
import { type Kit, shape } from "../kit";
import { add, curve, envelope, LOOSE, TAU } from "../motion";
import type { Gait, PartName, Pose } from "../rig";
import { elbow, lathe, sheet, sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { both, cap, GOLD, limb, shade } from "./soldier";
import { between, blend, flow, rolled, spun, streak, type Whirl, whirl, windy } from "./sorcery";

const SKIN = 0x3f86d6;
const DARK = 0x2558a6;
const HAIR = 0x182a52;
const WIND = 0x4d92dc;
const PALE = 0xd6ecfb;
const SPELL = 0xbdf3ff;

const TWISTS: readonly { part: PartName; x: number; z: number; y: number; r: readonly [number, number]; high: number; turns: number }[] = [
  { part: "x1", x: 0.0, z: -0.01, y: 0.27, r: [0.125, 0.2], high: 0.19, turns: 2 },
  { part: "x2", x: 0.022, z: -0.03, y: 0.13, r: [0.07, 0.155], high: 0.18, turns: 3 },
  { part: "x3", x: -0.012, z: -0.05, y: 0.015, r: [0.016, 0.095], high: 0.15, turns: 4 },
];
/** `less`: so many turns fewer for each, for a calm motion. */
const turning = (p: number, less = 0): Pose => Object.fromEntries(TWISTS.map(({ part, turns }) => [part, { ry: spun(p * (turns - less)) }]));

const GAIT: Gait = {
  walk: "fly",
  strike: "slash",
  shoot: "cast",
  own: {
    walk: (at, cells, offset) => {
      const k = envelope(at, cells, 0.3);
      const a = (at + offset * 0.2) * TAU;
      const s = Math.sin(a) * k;
      // The body leans into the wind and the tail trails behind.
      return add(turning(rolled(at, cells, 0.5)), { body: { y: s * 0.025 }, chest: { rx: 0.3 * k, ry: s * 0.08 }, head: { rx: -0.22 * k }, x1: { z: -0.02 * k }, x2: { z: -0.05 * k, x: s * 0.03 }, x3: { z: -0.11 * k, x: Math.sin(a - 0.8) * 0.05 * k }, armL: { rx: 0.35 * k }, armR: { rx: 0.25 * k } });
    },
    // A blow with the flat of the right hand, his whole weight behind it.
    strike: (p) => {
      const arm = curve(p, [[0, 0], [0.34, -0.55], [0.55, 1.05], [0.68, 1], [1, 0]]);
      const turn = curve(p, [[0, 0], [0.34, -0.5], [0.55, 0.65], [0.68, 0.6], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.34, -0.14], [0.55, 0.32], [0.68, 0.28], [1, 0]]);
      return add(turning(p), { body: { z: curve(p, [[0, 0], [0.34, -0.04], [0.55, 0.07], [1, 0]]) }, chest: { rx: lean, ry: turn }, head: { ry: -turn * 0.8, rx: -lean * 0.5 }, armR: { rx: arm }, foreR: { rx: curve(p, [[0, 0], [0.34, 0.5], [0.55, -0.4], [1, 0]]) }, armL: { rx: lean * 0.8 } });
    },
    shoot: (p) => {
      const arm = curve(p, [[0, 0], [LOOSE * 0.75, -0.5], [LOOSE + 0.05, 0.85], [0.64, 0.8], [1, 0]]);
      const turn = curve(p, [[0, 0], [LOOSE * 0.75, -0.4], [LOOSE + 0.05, 0.45], [0.64, 0.4], [1, 0]]);
      const lean = curve(p, [[0, 0], [LOOSE * 0.75, -0.18], [LOOSE + 0.05, 0.22], [0.64, 0.18], [1, 0]]);
      return add(turning(p), { chest: { rx: lean, ry: turn }, head: { ry: -turn * 0.8, rx: -lean * 0.6 }, armR: { rx: arm }, armL: { rx: -Math.abs(lean) * 2 }, spark: { s: curve(p, [[0, 1], [LOOSE * 0.9, 1.9], [LOOSE + 0.03, 0.05], [0.7, 0.05], [1, 1]]) } });
    },
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
      return add(turning(p), { body: { z: -0.04 * k }, chest: { rx: -0.3 * k }, head: { rx: 0.2 * k }, armL: { rx: -0.35 * k } });
    },
    idle: (p) => {
      const [k, a] = [envelope(p, 1, 0.25), p * TAU];
      return add(turning(p, 1), { body: { y: Math.sin(a) * 0.02 * k }, head: { ry: Math.sin(a) * 0.35 * k }, chest: { ry: Math.sin(a) * 0.1 * k }, armR: { rz: Math.sin(a * 2) * 0.12 * k }, spark: { s: 1 + envelope(p, 1, 0.5) * 0.5 } });
    },
  },
};

/** A wedge of a body: narrow hips, a barrel of a chest. The collar lies on it. */
const TORSO = flow([[0, 0.42, 0, 0.115, 0.095], [0, 0.5, 0, 0.11, 0.09], [0, 0.6, 0.005, 0.158, 0.118], [0, 0.7, 0.0, 0.178, 0.114], [0, 0.76, -0.005, 0.11, 0.085], [0, 0.82, 0.0, 0.056, 0.056]], 11);

const skin = (_x: number, _y: number, _z: number, n: { y: number; z: number }): number => blend(DARK, SKIN, 0.75 + n.y * 0.3 + n.z * 0.2);

function head(k: Kit): void {
  k.part("head", [0, 0.8, 0.0], () => {
    k.group({ y: 0.885, z: 0.025, s: 1.32 }, () => {
      k.add(sweep([{ at: [0, -0.078, 0.014], w: 0.03, h: 0.026 }, { at: [0, -0.06, 0.008], w: 0.05, h: 0.048 }, { at: [0, -0.022, 0.003], w: 0.062, h: 0.062 }, { at: [0, 0.02, 0], w: 0.066, h: 0.066 }, { at: [0, 0.05, -0.004], w: 0.055, h: 0.056 }], { sides: 12, ends: [0.006, 0.01] }), SKIN);
      k.add(sweep([{ at: [0, 0.012, 0.062], w: 0.009, h: 0.008 }, { at: [0, -0.012, 0.078], w: 0.014, h: 0.012 }, { at: [0, -0.02, 0.068], w: 0.012, h: 0.008 }], { sides: 6, ends: [0.004, 0.004] }), shade(SKIN, 0.9));
      both((s) => {
        k.add(shape.ball(0.0125, 7), 0xffffff, { x: s * 0.028, y: 0.004, z: 0.058, s: [1.2, 0.85, 0.6], glow: true });
        k.add(shape.rock(0.0065), 0x10203a, { x: s * 0.027, y: 0.003, z: 0.067 });
        k.add(sweep([{ at: [s * 0.008, 0.017, 0.069], w: 0.006 }, { at: [s * 0.032, 0.028, 0.063], w: 0.0085 }, { at: [s * 0.058, 0.034, 0.042], w: 0.002 }], { sides: 5, ends: [0.003, 0.001], side: [0, 1, 0] }), HAIR);
        // Pointed ears with rings.
        k.add(sweep([{ at: [s * 0.058, -0.01, 0], w: 0.018, h: 0.009 }, { at: [s * 0.084, 0.008, -0.008], w: 0.014, h: 0.007 }, { at: [s * 0.108, 0.036, -0.018], w: 0.001 }], { sides: 5, ends: [0, 0.001], side: [0, 1, 0] }), SKIN);
        k.add(shape.ring(0.0145, 0.0045), GOLD, { x: s * 0.072, y: -0.037, z: 0.002, ry: Math.PI / 2, shine: 0.8 });
        // Moustache, curled up at the ends.
        k.add(sweep(flow([[0, -0.034, 0.069, 0.008], [s * 0.024, -0.041, 0.066, 0.009], [s * 0.048, -0.038, 0.054, 0.006], [s * 0.064, -0.02, 0.05, 0.001]], 6), { sides: 5, ends: ["open", 0.001], side: [0, 1, 0] }), HAIR);
      });
      // A pointed beard.
      k.add(sweep([{ at: [0, -0.066, 0.034], w: 0.03, h: 0.022 }, { at: [0, -0.096, 0.05], w: 0.02, h: 0.016 }, { at: [0, -0.142, 0.072], w: 0.001 }], { sides: 7, ends: [0.01, 0.001] }), HAIR);
      // The turban: three wound folds, a jewel and a feather.
      for (const [y, r, tilt] of [[0.036, 0.078, 0.2], [0.066, 0.076, -0.22], [0.094, 0.06, 0.12]] as const) k.add(lathe([[r * 0.8, -0.026], [r, -0.012], [r * 1.03, 0.006], [r * 0.82, 0.026]], 14, { ends: [0, 0.006] }), y > 0.05 && y < 0.09 ? 0xe4e9f2 : 0xfdfdfb, { y, z: -0.006, rz: tilt, rx: -0.12 });
      k.add(lathe([[0.034, 0], [0.028, 0.016], [0.004, 0.04]], 10), GOLD, { y: 0.115, z: -0.012, shine: 0.8 });
      k.add(shape.ball(0.018, 8), GOLD, { y: 0.056, z: 0.074, s: [1, 1.2, 0.6], shine: 0.8 }).add(shape.ball(0.012, 7), 0xff5a7a, { y: 0.056, z: 0.083, s: [1, 1.2, 0.6], shine: 0.7 });
    });
  });
}

function build(k: Kit, banner: number): void {
  TWISTS.forEach(({ part, x, z, y, r, high }, i) => {
    const w: Whirl = { profile: [[r[0], 0], [r[0] + (r[1] - r[0]) * 0.22, high * 0.25], [r[0] + (r[1] - r[0]) * 0.6, high * 0.55], [r[0] + (r[1] - r[0]) * 0.93, high * 0.82], [r[1] * 0.96, high]], ridges: 4, twist: 0.4, deep: 0.1, sides: 24 };
    k.part(part, [x, y, z], () => {
      k.group({ x, y, z, rz: i % 2 ? -0.08 : 0.06, rx: 0.05 }, () => {
        k.add(whirl(w), windy(w, blend(WIND, DARK, i === 0 ? 0.45 : 0), PALE), { solid: [0.85, 0.65, 0.5][i]! });
        for (let n = 0; n < 2; n++) k.add(streak(n * Math.PI + i, 2.4, [r[0] * 1.2 + 0.03, high * 0.1], [r[1] * 1.17, high * 0.8], 0.032), 0xffffff, { solid: 0.9 });
      });
    });
  });
  k.part("chest", [0, 0.46, 0], () => {
    k.add(sweep(TORSO, { sides: 14, ends: ["open", "open"], square: 2.3 }), skin);
    both((s) => {
      k.add(shape.ball(0.07, 9), SKIN, { x: s * 0.07, y: 0.655, z: 0.09, s: [1.1, 0.76, 0.55], rz: s * 0.12 });
      for (const y of [0.535, 0.58]) k.add(shape.ball(0.028, 6), SKIN, { x: s * 0.03, y, z: 0.096 + (y - 0.535) * 0.34, s: [1, 0.74, 0.5] });
    });
    // The sash in the owner's colour, its ends flying, with a gold clasp.
    k.add(lathe([[0.99, -0.045], [1.13, -0.022], [1.13, 0.018], [0.98, 0.045]], 14, { ends: ["open", "open"], square: 2.3 }), banner, { y: 0.465, s: [0.13, 1, 0.112] });
    k.add(sweep([{ at: [0, 0.465, 0.124], w: 0.044, h: 0.036 }, { at: [0, 0.465, 0.14], w: 0.034, h: 0.027 }], { sides: 10, ends: ["open", 0.006] }), GOLD, { shine: 0.8 });
    for (const [x, long] of [[0.085, 0.25], [0.12, 0.19]] as const) k.add(sheet([0, 0.35, 0.7, 1].map((t) => [-1, 1].map((e): V3 => [x + e * 0.032 + t * 0.09, 0.45 - t * long, 0.112 + Math.sin(t * 4) * 0.03 + t * 0.03 - e * 0.01])).reverse(), 0.007), (_x, y) => (y < 0.45 - long * 0.85 ? GOLD : banner), { crisp: true });
    // A broad collar of gold.
    k.add(sweep(TORSO.filter(({ at }) => at[1] > 0.7 && at[1] < 0.8).map((r, i) => ({ at: [0, r.at[1], r.at[2] + 0.004], w: r.w + 0.012, h: r.h! + (i === 0 ? 0.02 : 0.012) })), { sides: 14, ends: ["open", "open"], square: 2.3 }), GOLD, { shine: 0.75 });
    for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) k.add(shape.rock(0.0145), a === 0 ? 0xff5a7a : 0x7fe6ff, { x: Math.sin(a) * 0.158, y: 0.722, z: 0.012 + Math.cos(a) * 0.122, shine: 0.6 });
    // The long tail of hair, from under the turban.
    k.add(sweep(flow([[0, 0.9, -0.065, 0.03], [0, 0.86, -0.13, 0.03], [0.01, 0.75, -0.17, 0.028], [0.03, 0.63, -0.2, 0.02], [0.05, 0.54, -0.25, 0.002]], 9), { sides: 7, ends: [0.01, 0.002] }), HAIR);
    k.add(lathe([[0.034, -0.014], [0.034, 0.014]], 8), GOLD, { y: 0.84, z: -0.14, rx: 0.4, shine: 0.8 });
    head(k);
    both((s) => {
      const shoulder: V3 = [s * 0.205, 0.71, -0.005];
      const hand: V3 = s < 0 ? [-0.34, 0.86, 0.17] : [0.215, 0.5, 0.2];
      const { mid, end } = elbow(shoulder, hand, 0.17, 0.165, s < 0 ? [-1, -0.7, 0] : [1, -0.3, -0.7]);
      k.part(s > 0 ? "armL" : "armR", shoulder, () => {
        k.add(shape.ball(0.078, 10), SKIN, { x: shoulder[0], y: shoulder[1] + 0.004, z: shoulder[2], s: [1, 0.95, 0.95] });
        limb(k, shoulder, mid, [[0, 0.066], [0.5, 0.07], [1.05, 0.05]], SKIN, 0, 10);
        const wrap = (a: V3, b: V3, t0: number, t1: number, w: number): void => void k.add(sweep([t0, t0, t1, t1].map((t, i) => ({ at: between(a, b, t + (i === 1 ? 0.03 : i === 2 ? -0.03 : 0)), w: i % 3 ? w : w * 0.93 })), { sides: 10, ends: [0, 0] }), GOLD, { shine: 0.75 });
        wrap(shoulder, mid, 0.34, 0.58, 0.077);
        k.part(s > 0 ? "foreL" : "foreR", mid, () => {
          limb(k, mid, end, [[-0.08, 0.05], [0.35, 0.06], [0.95, 0.036]], SKIN, 0, 10);
          wrap(mid, end, 0.55, 0.88, 0.055);
          // An open hand with thick fingers.
          k.group({ x: end[0], y: end[1], z: end[2], rx: s < 0 ? -0.25 : 0.9, ry: s < 0 ? 0.3 : -0.3 }, () => {
            k.add(sweep([{ at: [0, -0.015, 0], w: 0.038, h: 0.03 }, { at: [0, 0.03, 0.002], w: 0.05, h: 0.03 }, { at: [0, 0.058, 0.004], w: 0.046, h: 0.025 }], { sides: 9, ends: [0.008, 0.006], square: 2.6 }), SKIN);
            for (const i of [-1.5, -0.5, 0.5, 1.5]) k.add(sweep([{ at: [i * 0.024, 0.055, 0.004], w: 0.0145 }, { at: [i * 0.029, 0.09, 0.012], w: 0.0145 }, { at: [i * 0.031, 0.118, 0.03], w: 0.011 }], { sides: 6, ends: ["open", 0.008] }), SKIN);
            k.add(sweep([{ at: [-s * 0.04, 0.012, 0.01], w: 0.016 }, { at: [-s * 0.068, 0.04, 0.026], w: 0.015 }, { at: [-s * 0.07, 0.066, 0.04], w: 0.011 }], { sides: 6, ends: ["open", 0.008] }), SKIN);
            if (s > 0) return;
            k.part("spark", [0, 0.115, 0.095], () => {
              k.add(shape.rock(0.036, 1), 0xffffff, { y: 0.115, z: 0.095, glow: true });
              for (let i = 0; i < 6; i++) k.group({ y: 0.115, z: 0.095, rz: (i * TAU) / 6, rx: i % 2 ? 0.5 : -0.5 }, () => k.add(shape.cone(0.017, 0.055, 4), SPELL, { y: 0.056, glow: true }));
            });
          });
        });
      });
      k.add(cap(0.06, 0.04, 10), GOLD, { x: s * 0.222, y: 0.781, z: -0.005, rz: -s * 0.3, shine: 0.75 });
    });
  });
}

export const djinn: Finished = { gait: GAIT, build, ghost: 1, lift: 0.1 };

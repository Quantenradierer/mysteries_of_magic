// Sprites (docs/art/models-3d.md, E): tiny people with insect wings, dressed in leaves, a flower for a hat and light in both
// hands. They are the smallest unit of the game, so head, hat and wings are far too big for the body.
import { type Kit, shape } from "../kit";
import { curve, envelope, LOOSE, TAU } from "../motion";
import type { Pose } from "../rig";
import { sheet, sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { between } from "./nature";
import { flesh, lock, tone } from "./pelt";
import { both, shade } from "./soldier";

const SKIN = 0xf3d9b4;
const LEAF = 0x5fb53c;
const PETAL = 0xf08fbc;
const WING = 0xe6fbfb;
const VEIN = 0x74d2dc;
const BLOOM = 0xc9a8f0;
const LIGHT = 0xeaffa0;
const HAIR = 0xd9803a;

/** A leaf or petal from `from` to `to`, `w` wide; `out` is the side it bulges to. */
function petal(k: Kit, from: V3, to: V3, w: number, out: V3, colour: number, tip = colour): void {
  const mid = between(from, to, 0.55);
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const t: V3 = [(to[0] - from[0]) / long, (to[1] - from[1]) / long, (to[2] - from[2]) / long];
  const side: V3 = [t[1] * out[2] - t[2] * out[1], t[2] * out[0] - t[0] * out[2], t[0] * out[1] - t[1] * out[0]];
  k.add(flesh([{ at: from, w: w * 0.4, h: 0.007 }, { at: [mid[0] + out[0] * w * 0.45, mid[1] + out[1] * w * 0.45, mid[2] + out[2] * w * 0.45], w, h: 0.008 }, { at: to, w: 0.002, h: 0.002 }], 5, { sides: 4, ends: ["open", "open"], side }), (x, y, z) => tone(tip, colour, Math.hypot(x - to[0], y - to[1], z - to[2]) / (long * 0.7)));
}

/** One wing: a fan from its root, pale skin with veins, its edge coloured. */
function pane(k: Kit, root: V3, middle: V3, w: number, h: number, tilt: number): void {
  const n = 13;
  const edge = Array.from({ length: n }, (_, i): V3 => {
    const a = (i / (n - 1)) * Math.PI * 2;
    const [x, y] = [Math.cos(a) * w, Math.sin(a) * h];
    return [middle[0] + x * Math.cos(tilt) - y * Math.sin(tilt), middle[1] + x * Math.sin(tilt) + y * Math.cos(tilt), middle[2] - Math.abs(y) * 0.12];
  });
  k.add(sheet([edge.map((p) => between(root, p, 0.03)), edge.map((p) => between(root, p, 0.5)), edge.map((p) => between(root, p, 0.86)), edge], 0.004), (x, y, z) => {
    const [d, long] = [Math.hypot(x - root[0], y - root[1], z - root[2]), (p: V3): number => Math.hypot(p[0] - root[0], p[1] - root[1], p[2] - root[2])];
    const off = edge.map((p) => { const q = between(root, p, Math.min(1, d / long(p))); return Math.hypot(x - q[0], y - q[1], z - q[2]); });
    const i = off.indexOf(Math.min(...off));
    const t = d / long(edge[i]!);
    return tone(i % 3 === 0 ? tone(WING, VEIN, 0.45) : WING, i > n / 2 ? VEIN : BLOOM, (t - 0.72) * 3);
  });
}

function sprite(k: Kit): void {
  // Leaf dress: a bodice and a skirt of pointed leaves.
  k.add(sweep([{ at: [0, 0.18, 0], w: 0.05, h: 0.044 }, { at: [0, 0.24, 0], w: 0.036, h: 0.032 }, { at: [0, 0.285, 0], w: 0.045, h: 0.036 }, { at: [0, 0.315, 0], w: 0.022, h: 0.02 }], { sides: 8 }), LEAF);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    petal(k, [x * 0.032, 0.225, z * 0.028], [x * 0.098, 0.105, z * 0.09], 0.04, [x, 0.3, z], i % 2 ? LEAF : shade(LEAF, 1.2), 0xc7e07a);
  }
  for (const s of [-1, 1]) petal(k, [s * 0.012, 0.318, 0.01], [s * 0.066, 0.288, 0.012], 0.024, [0, 1, 0.3], shade(LEAF, 1.2));
  k.part("head", [0, 0.32, 0], () => {
    k.add(flesh([{ at: [0, 0.325, 0.006], w: 0.04, h: 0.04 }, { at: [0, 0.36, 0.006], w: 0.083, h: 0.076 }, { at: [0, 0.41, 0.002], w: 0.094, h: 0.087 }, { at: [0, 0.455, -0.002], w: 0.076, h: 0.074 }], 7, { sides: 14, ends: [0.008, 0.025] }), (_x, y) => (y > 0.447 ? HAIR : SKIN), { crisp: true });
    k.add(flesh([{ at: [0, 0.35, -0.03], w: 0.074, h: 0.062 }, { at: [0, 0.41, -0.022], w: 0.1, h: 0.08 }, { at: [0, 0.462, -0.01], w: 0.087, h: 0.082 }], 5, { sides: 12, ends: [0.012, 0.02] }), HAIR);
    // Locks over the brow, before the ears and in the neck.
    for (const [a, y, long, w] of [[-0.95, 0.45, 0.085, 0.02], [-0.55, 0.462, 0.055, 0.021], [-0.15, 0.468, 0.045, 0.02], [0.28, 0.466, 0.052, 0.021], [0.68, 0.458, 0.062, 0.02], [1.05, 0.448, 0.088, 0.02]] as const)
      lock(k, { at: [Math.sin(a) * 0.086, y, Math.cos(a) * 0.081], out: [Math.sin(a), 0, Math.cos(a)] }, { long, w, flow: [Math.sin(a) * 0.25 - 0.2, -1, 0], lift: 0.12, colour: HAIR, tip: shade(HAIR, 1.2), ridge: 0.3 });
    for (const a of [2.3, 2.85, 3.43, 3.98]) lock(k, { at: [Math.sin(a) * 0.078, 0.37, -0.024 + Math.cos(a) * 0.066], out: [Math.sin(a), 0, Math.cos(a)] }, { long: 0.055, w: 0.028, flow: [0, -1, 0], lift: 0.02, colour: HAIR, tip: shade(HAIR, 1.2), ridge: 0.3 });
    both((s) => {
      k.add(shape.ball(0.019, 7), 0x2b3a2a, { x: s * 0.037, y: 0.4, z: 0.082, s: [0.85, 1.35, 0.5] });
      k.add(shape.gem(0.007), 0xffffff, { x: s * 0.034, y: 0.41, z: 0.093 });
      k.add(shape.ball(0.014, 6), 0xf2ad94, { x: s * 0.058, y: 0.366, z: 0.066, ry: s * 0.7, s: [1, 0.7, 0.35] });
      // Long pointed ears.
      k.add(sweep([{ at: [s * 0.08, 0.4, 0], w: 0.02, h: 0.01 }, { at: [s * 0.125, 0.425, -0.012], w: 0.015, h: 0.008 }, { at: [s * 0.165, 0.462, -0.03], w: 0.001 }], { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), SKIN);
    });
    k.add(shape.gem(0.008), 0xe8b890, { y: 0.382, z: 0.087 });
    k.add(shape.ball(0.011, 6), 0xc9655c, { y: 0.354, z: 0.077, s: [1.25, 0.5, 0.4] });
    // The flower, upside down on the head.
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * TAU;
      const [x, z] = [Math.sin(a), Math.cos(a)];
      petal(k, [x * 0.014, 0.515, z * 0.014 - 0.012], [x * 0.128, 0.462, z * 0.12 - 0.012], 0.062, [x * 0.4, 1, z * 0.4], i % 2 ? PETAL : shade(PETAL, 1.12), 0xfbd0e2);
    }
    k.add(sweep([{ at: [0, 0.51, -0.012], w: 0.026 }, { at: [0, 0.54, -0.014], w: 0.013 }, { at: [0.012, 0.585, -0.02], w: 0.006 }], { sides: 5, ends: ["open", 0.004] }), LEAF);
  });
  both((s) => {
    const shoulder: V3 = [s * 0.043, 0.292, 0.002];
    const elbow: V3 = [s * 0.092, 0.247, 0.03];
    const hand: V3 = [s * 0.12, 0.262, 0.098];
    k.part(s > 0 ? "armL" : "armR", shoulder, () => {
      k.add(sweep([{ at: shoulder, w: 0.016 }, { at: elbow, w: 0.0135 }], { sides: 5, ends: [0.006, 0.006], side: [0, 0, 1] }), SKIN);
      k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
        k.add(sweep([{ at: elbow, w: 0.0135 }, { at: hand, w: 0.014 }], { sides: 5, ends: [0.004, 0.01] }), SKIN);
        k.part(s > 0 ? "x1" : "spark", hand, () => {
          k.add(shape.ball(0.034, 8), LIGHT, { x: hand[0], y: hand[1] + 0.02, z: hand[2] + 0.012, glow: true });
          for (let i = 0; i < 4; i++) k.add(shape.gem(0.012), 0xffffff, { x: hand[0] + Math.cos(i * 1.57 + 0.6) * 0.045, y: hand[1] + 0.02 + Math.sin(i * 1.57 + 0.6) * 0.045, z: hand[2] + 0.016, glow: true, s: [0.6, 1, 0.6] });
        });
      });
    });
    const [hip, knee, foot]: [V3, V3, V3] = [[s * 0.024, 0.18, 0], [s * 0.032, 0.105, 0.012], [s * 0.034, 0.045, -0.012]];
    k.part(s > 0 ? "legL" : "legR", hip, () => {
      k.add(sweep([{ at: hip, w: 0.019 }, { at: knee, w: 0.0155 }, { at: foot, w: 0.012 }], { sides: 5, ends: [0, 0.006] }), SKIN);
      k.add(sweep([{ at: [foot[0], 0.052, foot[2] - 0.014], w: 0.018 }, { at: [foot[0], 0.036, foot[2] + 0.02], w: 0.02, h: 0.015 }, { at: [foot[0], 0.036, foot[2] + 0.058], w: 0.004 }], { sides: 5, ends: [0.006, 0.002] }), shade(LEAF, 0.8));
    });
    const root: V3 = [s * 0.014, 0.275, -0.05];
    k.part(s > 0 ? "wingL" : "wingR", root, () => {
      pane(k, root, [s * 0.19, 0.43, -0.165], 0.1, 0.19, -s * 0.72);
      k.part(s > 0 ? "tipL" : "tipR", root, () => pane(k, root, [s * 0.14, 0.2, -0.07], 0.068, 0.125, -s * 2.0));
    });
  });
}

/** Quick wings: `a` is the phase, `k` how far the motion has faded in. */
const flutter = (a: number, k: number): Pose => ({ wingL: { ry: (Math.sin(a) * 0.5 + 0.1) * k }, wingR: { ry: -(Math.sin(a) * 0.5 + 0.1) * k }, tipL: { ry: Math.sin(a - 0.8) * 0.22 * k }, tipR: { ry: -Math.sin(a - 0.8) * 0.22 * k } });
function flit(at: number, cells: number, offset: number): Pose {
  const k = envelope(at, cells, 0.22);
  const a = (at + offset) * TAU;
  return { ...flutter(a * 4, k), body: { rx: 0.42 * k, y: Math.sin(a * 2) * 0.035 * k, x: Math.sin(a) * 0.03 * k, rz: Math.cos(a) * 0.12 * k }, head: { rx: -0.3 * k }, legL: { rx: (0.45 + Math.sin(a * 2) * 0.12) * k }, legR: { rx: (0.7 - Math.sin(a * 2) * 0.12) * k }, armL: { rx: 0.35 * k }, armR: { rx: 0.35 * k } };
}
/** Both hands go up, their light grows, and they throw it forward. */
function sparkle(p: number): Pose {
  const arm = curve(p, [[0, 0], [LOOSE * 0.8, -1.5], [LOOSE + 0.04, -0.35], [0.62, -0.3], [1, 0]]);
  const lean = curve(p, [[0, 0], [LOOSE * 0.8, -0.2], [LOOSE + 0.04, 0.3], [0.62, 0.25], [1, 0]]);
  const light = curve(p, [[0, 1], [LOOSE * 0.9, 1.9], [LOOSE + 0.03, 0.25], [0.66, 0.3], [1, 1]]);
  return { ...flutter(p * TAU * 4, envelope(p, 1, 0.2)), body: { rx: lean, y: curve(p, [[0, 0], [LOOSE * 0.8, 0.05], [1, 0]]) }, armL: { rx: arm, rz: -arm * 0.15 }, armR: { rx: arm, rz: arm * 0.15 }, spark: { s: light }, x1: { s: light }, head: { rx: -lean * 0.6 }, legL: { rx: lean * 1.2 }, legR: { rx: lean * 2 } };
}
/** A dart at the enemy with a slap of light. */
function dart(p: number): Pose {
  const go = curve(p, [[0, 0], [0.34, -0.06], [0.56, 0.16], [0.68, 0.14], [1, 0]]);
  const arm = curve(p, [[0, 0], [0.34, -1.9], [0.56, -0.2], [0.7, -0.1], [1, 0]]);
  return { ...flutter(p * TAU * 4, envelope(p, 1, 0.2)), body: { z: go, y: curve(p, [[0, 0], [0.34, 0.07], [0.56, 0], [1, 0]]), rx: go * 2 }, armR: { rx: arm }, armL: { rx: arm * 0.3 }, spark: { s: curve(p, [[0, 1], [0.5, 1.8], [0.7, 0.9], [1, 1]]) }, legL: { rx: go * 3 }, legR: { rx: go * 4 }, head: { rx: -go } };
}
const linger = (p: number): Pose => ({ ...flutter(p * TAU * 4, envelope(p, 1, 0.2)), body: { y: Math.sin(p * Math.PI) ** 2 * 0.05 }, head: { rz: Math.sin(p * TAU) * 0.2 * envelope(p, 1, 0.25) }, x1: { s: 1 + Math.sin(p * Math.PI) ** 2 * 0.4 }, spark: { s: 1 + Math.sin(p * Math.PI) ** 2 * 0.4 } });
export const SPRITES: Finished = { gait: { walk: "hover", strike: "slash", shoot: "cast", own: { walk: flit, strike: dart, shoot: sparkle, idle: linger } }, build: sprite, plain: true };

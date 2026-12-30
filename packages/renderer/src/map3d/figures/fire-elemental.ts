// The Fire Elemental (docs/art/models-3d.md, E): a body of flame round a dark, cracked core. It has no legs: it glides on a
// skirt of tongues that lick as it goes.
import { type Kit, shape } from "../kit";
import { type Ring, sweep, type V3 } from "../shapes";
import { curve, envelope, TAU } from "../motion";
import type { Gait, PartName, Pose } from "../rig";
import { type Fire, fireAt, lerp, mix, ring, seam, spike, tongue as lick1, type Tongue } from "./chaos";
import { both } from "./soldier";

/** A hotter fire than that of other creatures: nearly white inside, and dark red where it ends. */
const HOT: Fire = { root: 0xfffbd2, middle: 0xff9014, tip: 0x9e1408 };
const at = (t: number): number => fireAt(t, HOT);
const CORE = 0x5a3a33;
const CORE_DARK = 0x43292a;

const tongue = (k: Kit, from: V3, look: Tongue): void => lick1(k, from, { ...look, fire: HOT });

/** The tongues of the skirt and of the crown; each is a part, so each licks in its own time. */
const SKIRT: readonly PartName[] = ["x1", "x2", "x3", "x4", "x5", "x6", "x7", "x8"];
const CROWN: readonly PartName[] = ["x9", "x10", "x11", "x12", "x13"];

const BODY: readonly Ring[] = [ring(0, 0.03, -0.01, 0.17, 0.16), ring(0, 0.14, -0.01, 0.215, 0.2), ring(0, 0.3, -0.005, 0.165, 0.15), ring(0, 0.42, 0, 0.135, 0.12), ring(0, 0.54, 0, 0.18, 0.14), ring(0, 0.66, -0.005, 0.205, 0.145), ring(0, 0.74, -0.01, 0.13, 0.11), ring(0, 0.79, 0, 0.08, 0.08)];

function arm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.19, 0.66, 0];
  const elbow: V3 = [s * 0.335, 0.53, 0.04];
  const hand: V3 = [s * 0.4, 0.66, 0.2];
  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    k.add(sweep([{ at: [s * 0.14, 0.67, 0], w: 0.07 }, { at: lerp(shoulder, elbow, 0.45), w: 0.075 }, { at: elbow, w: 0.058 }], { sides: 9, ends: [0.02, 0.03], side: [0, 0, 1] }), (x, _y, _z, n) => at(0.36 + (Math.abs(x) - 0.14) * 1.1 - n.y * 0.22), { glow: true });
    // Fire blows off the shoulder and the elbow.
    tongue(k, [s * 0.2, 0.69, -0.02], { height: 0.2, width: 0.055, lean: [s * 0.09, -0.05], curl: s * 0.3, from: 0.5, sides: 7 });
    tongue(k, [s * 0.335, 0.54, 0.0], { height: 0.16, width: 0.042, lean: [s * 0.08, -0.08], curl: -s * 0.3, from: 0.55 });
    k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
      k.add(sweep([{ at: elbow, w: 0.056 }, { at: lerp(elbow, hand, 0.5), w: 0.06 }, { at: hand, w: 0.055 }], { sides: 9, ends: [0.02, 0.02], side: [0, 0, 1] }), (_x, y, _z, n) => at(0.52 + (y - 0.53) * 2.2 - n.y * 0.2), { glow: true });
      // A fist of rock with claws, burning on.
      k.add(shape.rock(0.066, 1), (x, y, z) => mix(CORE, CORE_DARK, (x * 31 + y * 57 + z * 43) % 1), { x: hand[0], y: hand[1] + 0.01, z: hand[2] + 0.012, facet: true, crisp: true, ry: s });
      for (const [dx, dy] of [[-0.036, 0.03], [0, 0.05], [0.036, 0.03]] as const) spike(k, [hand[0] + dx, hand[1] + dy, hand[2] + 0.045], [hand[0] + dx * 1.7, hand[1] + dy + 0.01, hand[2] + 0.13], 0.019, CORE_DARK, 5, 0.1);
      tongue(k, [hand[0], hand[1] + 0.03, hand[2] - 0.02], { height: 0.17, width: 0.052, lean: [s * 0.03, -0.08], curl: s * 0.35, from: 0.2, sides: 7 });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.78, 0.01], () => {
    const skull = [ring(0, 0.755, 0.02, 0.075, 0.07), ring(0, 0.82, 0.02, 0.118, 0.105), ring(0, 0.9, 0.012, 0.122, 0.108), ring(0, 0.97, 0, 0.075, 0.07)];
    k.add(sweep(skull, { sides: 12, ends: [0.01, 0.05] }), (_x, y, z) => at(0.1 + (y - 0.75) * 2.2 - z * 1.2), { glow: true });
    // The face is dark crust; eyes and mouth are the fire behind it.
    k.group({ y: 0.862, z: 0.058, rx: -0.06 }, () => {
      k.add(sweep([ring(0, -0.082, 0.024, 0.042, 0.035), ring(0, -0.04, 0.026, 0.084, 0.052), ring(0, 0.015, 0.024, 0.094, 0.055), ring(0, 0.055, 0.016, 0.07, 0.045)], { sides: 9, ends: [0.008, 0.008] }), CORE, { facet: true });
      both((s) => {
        k.add(shape.ball(0.024, 7), 0xfff0a0, { x: s * 0.043, y: 0.012, z: 0.068, s: [1.25, 0.8, 0.6], rz: s * 0.5, glow: true });
        k.add(sweep([{ at: [s * 0.008, 0.026, 0.084], w: 0.011 }, { at: [s * 0.084, 0.062, 0.05], w: 0.014 }], { sides: 5, ends: [0.006, 0.012] }), CORE_DARK, { facet: true });
        spike(k, [s * 0.06, 0.055, 0.025], [s * 0.125, 0.165, -0.005], 0.026, CORE_DARK, 6, 0.1);
      });
      k.add(sweep([{ at: [-0.05, -0.028, 0.063], w: 0.005 }, { at: [-0.026, -0.048, 0.076], w: 0.013 }, { at: [0.026, -0.048, 0.076], w: 0.013 }, { at: [0.05, -0.028, 0.063], w: 0.005 }], { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] }), 0xffd860, { glow: true });
      for (const x of [-0.022, 0.004, 0.028]) k.add(shape.cone(0.0085, 0.02, 4), CORE_DARK, { x, y: -0.041, z: 0.085, rx: Math.PI });
    });
    CROWN.forEach((name, i) => {
      const at: V3 = [[0, 0.94, -0.01], [0.068, 0.92, 0], [-0.068, 0.915, 0.0], [0.034, 0.92, -0.06], [-0.04, 0.9, -0.06]][i] as unknown as V3;
      k.part(name, at, () => tongue(k, at, { height: [0.27, 0.18, 0.2, 0.2, 0.16][i]!, width: [0.066, 0.045, 0.048, 0.052, 0.05][i]!, lean: [[-0.02, 0.07, -0.075, 0.04, -0.05][i]!, -0.08], curl: i % 2 ? 0.35 : -0.35, from: 0.12, sides: 8 }));
    });
  });
}

export function fireElemental(k: Kit): void {
  k.add(sweep(BODY, { sides: 14, ends: [0, 0.01] }), (x, y, z) => {
    // White-hot round the core in the breast, redder towards shoulders and back.
    const far = Math.hypot(x * 1.15, (y - 0.56) * 0.75, z - 0.14);
    return at(Math.min(0.02 + y * 0.6, 0.05) + Math.max(0, far - 0.13) * 1.9);
  }, { glow: true });
  SKIRT.forEach((name, i) => {
    const a = ((i + 0.5) / SKIRT.length) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const at: V3 = [c * 0.18, 0.02, d * 0.165 - 0.01];
    k.part(name, at, () => tongue(k, at, { height: 0.3 + ((i * 3) % 4) * 0.055, width: 0.088, lean: [c * 0.12, d * 0.1], curl: i % 2 ? 0.3 : -0.3, from: 0.26, sides: 8, flat: 0.9 }));
    // A low one between each two, that stays.
    const b = (i / SKIRT.length) * TAU;
    tongue(k, [Math.cos(b) * 0.215, 0.01, Math.sin(b) * 0.2 - 0.01], { height: 0.15 + ((i * 5) % 3) * 0.03, width: 0.05, lean: [Math.cos(b) * 0.09, Math.sin(b) * 0.08], from: 0.5, sides: 6 });
  });
  // Coals where it passes.
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.2) / 9) * TAU;
    const r = 0.028 + ((i * 4) % 5) * 0.005;
    k.add(shape.rock(r), i % 2 ? CORE : CORE_DARK, { x: Math.cos(a) * 0.27, y: r * 0.6, z: Math.sin(a) * 0.255 - 0.01, rx: i, rz: i * 2, facet: true });
  }
  k.part("chest", [0, 0.45, 0], () => {
    // The core: plates of dark rock in the breast, the fire between them.
    const plate = (x: number, y: number, z: number, r: number, wide: number, tall: number, turn: number): void => void k.add(shape.rock(r, 1), (px, py, pz) => mix(CORE, CORE_DARK, Math.abs(px * 31 + py * 57 + pz * 43) % 1), { x, y, z, s: [wide, tall, 0.62], ry: x * 2.2, rz: turn, facet: true, crisp: true });
    // A big one, cracked across, and splinters that have come off it.
    plate(0.0, 0.6, 0.075, 0.135, 0.98, 1.0, 0.2);
    plate(-0.1, 0.475, 0.092, 0.042, 1, 0.8, 0.5);
    plate(0.075, 0.455, 0.09, 0.05, 0.9, 1, -0.4);
    plate(0.0, 0.595, -0.085, 0.13, 1, 1.05, 0.1);
    plate(0.09, 0.45, -0.085, 0.045, 1, 0.8, 0.4);
    both((s) => plate(s * 0.175, 0.715, -0.01, 0.075, 1, 0.75, -s * 0.5));
    seam(k, [[-0.085, 0.68, 0.142], [-0.03, 0.645, 0.163], [-0.005, 0.59, 0.167], [0.04, 0.555, 0.162], [0.05, 0.5, 0.142]], 0.012, 0xffd860);
    seam(k, [[-0.005, 0.59, 0.167], [-0.05, 0.55, 0.158], [-0.07, 0.505, 0.143]], 0.009, 0xffd860);
    seam(k, [[-0.02, 0.64, 0.163], [0.04, 0.67, 0.158], [0.075, 0.69, 0.14]], 0.009, 0xffd860);
    both((s) => arm(k, s));
    head(k);
  });
}

const each = (names: readonly PartName[], turn: (i: number) => { rx?: number; rz?: number; s?: number }): Pose => Object.fromEntries(names.map((name, i) => [name, turn(i)]));
/** The tongues lick: `a` is the phase, `k` how much. */
const lick = (a: number, k: number): Pose => ({
  ...each(SKIRT, (i) => ({ rx: Math.sin(a + i * 2.4) * 0.2 * k, rz: Math.cos(a * 1.0 + i * 1.7) * 0.2 * k, s: 1 + Math.sin(a + i * 1.9) * 0.16 * k })),
  ...each(CROWN, (i) => ({ rx: Math.sin(a + i * 1.6) * 0.22 * k, rz: Math.sin(a + i * 2.3 + 1) * 0.25 * k, s: 1 + Math.sin(a + i * 2.1) * 0.2 * k })),
});

export const FIRE_ELEMENTAL_GAIT: Gait = {
  walk: "march",
  strike: "slash",
  own: {
    walk: (at, cells, offset) => {
      const [a, k] = [(at * 1.5 + offset * 0.2) * TAU, envelope(at, cells, 0.25)];
      const s = Math.sin(a) * k;
      return { ...lick(a, k), body: { rx: 0.14 * k, y: Math.abs(Math.sin(a)) * 0.02 * k, rz: s * 0.05 }, chest: { ry: s * 0.18, rz: -s * 0.06 }, head: { ry: -s * 0.12 }, armL: { rx: s * 0.3 }, armR: { rx: -s * 0.3 } };
    },
    strike: (p) => {
      // Both fists go up, the fire with them, and come down together.
      const up = curve(p, [[0, 0], [0.36, 1], [0.55, -0.55], [0.7, -0.5], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.36, -0.2], [0.55, 0.34], [0.7, 0.3], [1, 0]]);
      const grow = curve(p, [[0, 0], [0.4, 1], [0.6, 0.6], [1, 0]]);
      const arm = { rx: up > 0 ? -up * 1.15 : -up * 1.1 };
      return { ...lick(p * TAU * 2, grow), body: { rx: lean, s: 1 + grow * 0.05 }, head: { rx: -lean * 0.6 }, armL: arm, armR: arm, foreL: { rx: -up * 0.35 }, foreR: { rx: -up * 0.35 } };
    },
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
      return { ...lick(p * TAU * 2, k * 0.8), body: { z: -k * 0.04, rx: -k * 0.22, s: 1 - k * 0.08 }, chest: { ry: k * 0.12 }, head: { rx: k * 0.2 } };
    },
    idle: (p) => {
      const k = envelope(p, 1, 0.25);
      const a = p * TAU * 2;
      return { ...lick(a, k), chest: { ry: Math.sin(p * TAU) * 0.18 * k }, armL: { rx: -k * 0.18 }, armR: { rx: -k * 0.18 }, head: { ry: Math.sin(p * TAU) * 0.2 * k } };
    },
  },
};

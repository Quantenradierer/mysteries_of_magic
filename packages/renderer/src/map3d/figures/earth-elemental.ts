// The Earth Elemental (docs/art/models-3d.md, E): a walking mound of soil, grass and a young tree on its back, arms of roots
// that hold boulders for fists, and eyes that glow in a dark hollow.
import { type Kit, shape } from "../kit";
import { TAU } from "../motion";
import { lathe, sweep, type Ring, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { blend, boulder, grain, rough, shaken, smash, smooth, stomp } from "./nature";
import { both, shade } from "./soldier";

const SOIL = 0x9a6f45;
const DARK = 0x6e4c30;
const CLAY = 0xb98a56;
const GRASS = 0x6fa83c;
const ROOT = 0xc49a64;
const ROCK = 0xa29a90;
const EYE = 0xc8ff6a;

/** Layers of soil, with grass on what faces the sky. */
const soil = (x: number, y: number, z: number, n: { y: number }): number => {
  const layer = Math.floor(y * 17 + Math.sin(x * 7 + z * 5) * 0.45);
  const c = [SOIL, DARK, CLAY, SOIL, DARK][((layer % 5) + 5) % 5]!;
  return y > 0.56 && n.y > 0.28 ? shade(GRASS, 0.9 + grain(x, y, z) * 0.25) : shade(c, 0.93 + grain(x, y, z) * 0.16);
};

function root(k: Kit, line: readonly V3[], w: number, sides = 6, n = 7, end = 0.25): void {
  const rings: Ring[] = line.map((at, i) => ({ at, w: w * (1 - (1 - end) * (i / (line.length - 1))) }));
  k.add(sweep(smooth(rings, n), { sides, ends: [0.01, 0.01] }), (x, y, z) => shade(ROOT, 0.85 + grain(x, y, z, 3) * 0.25));
}

function tuft(k: Kit, at: V3, size: number): void {
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4;
    k.add(shape.cone(0.013 * size, 0.09 * size, 3), i % 2 ? GRASS : shade(GRASS, 1.2), { x: at[0] + Math.sin(a) * 0.022 * size, y: at[1] + 0.03 * size, z: at[2] + Math.cos(a) * 0.022 * size, rx: Math.cos(a) * 0.4, rz: -Math.sin(a) * 0.4 });
  }
}

function elemental(k: Kit): void {
  k.part("chest", [0, 0.24, 0], () => {
    // The mound.
    const profile = [[0.22, 0.13], [0.33, 0.2], [0.385, 0.31], [0.385, 0.42], [0.35, 0.53], [0.295, 0.64], [0.215, 0.74], [0.115, 0.805]] as const;
    k.add(rough(sweep(smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w, h: w })), 13), { sides: 20, ends: [0.02, 0.02] }), 0.032, 2), soil, { z: -0.03, s: [1, 1, 0.86], facet: true, crisp: true });
    // Clods hang under its edge like an apron.
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3; boulder(k, [Math.sin(a) * 0.3, 0.185 + grain(i, 1, 2) * 0.03, Math.cos(a) * 0.25 - 0.03], 0.062 + grain(i, 2, 3) * 0.02, DARK, i, 0); }
    // Rocks stick out of the soil.
    boulder(k, [-0.29, 0.47, 0.13], [0.085, 0.07, 0.075], ROCK, 4);
    boulder(k, [0.2, 0.27, 0.255], [0.075, 0.06, 0.06], ROCK, 5);
    boulder(k, [0.13, 0.63, -0.24], [0.1, 0.075, 0.07], ROCK, 6);
    boulder(k, [-0.12, 0.3, -0.3], [0.08, 0.065, 0.065], ROCK, 7);
    // Shoulders with grass on them.
    both((s) => {
      k.add(rough(shape.rock(1, 1), 0.28, 11 + s), soil, { x: s * 0.33, y: 0.56, z: 0.01, s: [0.15, 0.135, 0.15], facet: true, crisp: true });
      tuft(k, [s * 0.35, 0.675, 0.03], 1.2);
    });
    // The face: a dark hollow under a ledge of rock, two lights in it and a crooked mouth.
    k.part("head", [0, 0.6, 0.1], () => {
      k.add(sweep([{ at: [0, 0.555, 0.215], w: 0.165, h: 0.066 }, { at: [0, 0.55, 0.277], w: 0.145, h: 0.052 }], { sides: 12, ends: ["open", 0.0] }), 0x2f2118);
      k.add(rough(sweep([{ at: [-0.21, 0.595, 0.19], w: 0.035, h: 0.055 }, { at: [-0.1, 0.63, 0.265], w: 0.038, h: 0.07 }, { at: [0.02, 0.612, 0.285], w: 0.035, h: 0.07 }, { at: [0.12, 0.635, 0.26], w: 0.04, h: 0.07 }, { at: [0.21, 0.595, 0.19], w: 0.033, h: 0.055 }], { sides: 6, ends: [0.02, 0.02], side: [0, 1, 0] }), 0.022, 3), (x, y, z) => shade(ROCK, 0.9 + grain(x, y, z) * 0.2), { facet: true, crisp: true });
      both((s) => k.add(shape.ball(0.034, 9), EYE, { x: s * 0.075, y: 0.56, z: 0.272, s: [1.1, 0.85, 0.5], glow: true }));
      k.add(rough(sweep([{ at: [-0.17, 0.49, 0.225], w: 0.03 }, { at: [-0.06, 0.478, 0.285], w: 0.038 }, { at: [0.07, 0.484, 0.285], w: 0.036 }, { at: [0.17, 0.495, 0.225], w: 0.03 }], { sides: 6, ends: [0.02, 0.02], side: [0, 1, 0] }), 0.016, 5), SOIL, { facet: true });
      k.part("jaw", [0, 0.43, 0.2], () => {
        for (let i = 0; i < 6; i++) boulder(k, [(i - 2.5) * 0.052, 0.4 + (i % 2) * 0.012 + Math.abs(i - 2.5) * 0.008, 0.305 - Math.abs(i - 2.5) * 0.014], 0.032, shade(ROCK, 1.12), i + 20, 0);
      });
    });
    // Roots run down over the mound.
    root(k, [[-0.05, 0.77, 0.06], [-0.17, 0.69, 0.17], [-0.25, 0.55, 0.2], [-0.27, 0.36, 0.23], [-0.2, 0.22, 0.27]], 0.028, 5, 8);
    root(k, [[0.06, 0.76, 0.06], [0.2, 0.68, 0.16], [0.28, 0.5, 0.2], [0.335, 0.34, 0.16]], 0.025, 5, 7);
    root(k, [[0.02, 0.78, -0.1], [0.05, 0.64, -0.26], [-0.02, 0.45, -0.36], [0.04, 0.27, -0.34]], 0.03, 5, 8);
    root(k, [[-0.08, 0.76, -0.08], [-0.21, 0.62, -0.2], [-0.29, 0.42, -0.22], [-0.27, 0.26, -0.2]], 0.026, 5, 7);
    // The young tree, bent by the way, and grass and mushrooms round it.
    k.part("x1", [0.03, 0.79, -0.05], () => {
      root(k, [[0.03, 0.77, -0.05], [0.055, 0.88, -0.07], [0.03, 0.97, -0.09], [0.05, 1.05, -0.1]], 0.036, 6, 6, 0.5);
      root(k, [[0.04, 0.92, -0.08], [0.11, 0.99, -0.06], [0.15, 1.05, -0.05]], 0.016, 5, 4);
      for (const [x, y, z, r, seed] of [[0.04, 1.12, -0.1, 0.115, 1], [0.16, 1.075, -0.05, 0.08, 2], [-0.06, 1.06, -0.08, 0.078, 3]] as const) k.add(rough(shape.rock(1, 1), 0.3, seed), (px, py, pz, n) => shade(n.y > 0.1 ? 0x7cbb44 : 0x5b9536, 0.92 + grain(px, py, pz) * 0.18), { x, y, z, s: [r, r * 0.85, r], facet: true, crisp: true });
    });
    for (const [x, y, z, s] of [[-0.1, 0.8, 0.05, 1.3], [0.13, 0.77, 0.03, 1.1], [-0.17, 0.74, -0.08, 1.2], [0.17, 0.72, -0.13, 1.1], [0, 0.8, 0.1, 1.1], [-0.02, 0.77, -0.19, 1.2]] as const) tuft(k, [x, y, z], s);
    for (const [x, y, z, r] of [[-0.235, 0.7, 0.05, 0.036], [-0.265, 0.665, 0.0, 0.026]] as const) {
      k.add(lathe([[r * 0.4, -0.05], [r * 0.35, 0.01]], 5), 0xf0e4cc, { x, y, z });
      k.add(lathe([[r, 0], [r * 0.85, r * 0.5], [r * 0.4, r * 0.85]], 8, { ends: [0, 0.004] }), 0xd8573a, { x, y, z });
    }
    both((s) => {
      const shoulder: V3 = [s * 0.35, 0.54, 0.02];
      const elbow: V3 = [s * 0.47, 0.37, -0.01];
      const hand: V3 = [s * 0.45, 0.17, 0.13];
      k.part(s > 0 ? "armL" : "armR", shoulder, () => {
        // Three roots twisted round each other.
        for (let i = 0; i < 3; i++) {
          const o = (t: number): V3 => [Math.cos(i * 2.09 + t) * 0.03, 0, Math.sin(i * 2.09 + t) * 0.03];
          const add = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
          root(k, [add(shoulder, o(0)), add([s * 0.43, 0.46, 0.0], o(1.3)), add(elbow, o(2.4))], 0.044, 6, 5, 0.9);
        }
        k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
          for (let i = 0; i < 3; i++) {
            const o = (t: number, r: number): V3 => [Math.cos(i * 2.09 + t) * r, Math.sin(i * 2.09 + t) * r * 0.4, Math.sin(i * 2.09 + t) * r];
            const add = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
            root(k, [add(elbow, o(2.4, 0.03)), add([s * 0.475, 0.27, 0.05], o(3.4, 0.036)), add(hand, o(4.4, 0.075)), add([hand[0], hand[1] - 0.07, hand[2] + 0.04], o(4.6, 0.1))], 0.042, 6, 7, 0.45);
          }
          k.add(rough(shape.rock(1, 1), 0.3, 40 + s), (x, y, z) => shade(ROCK, 0.9 + grain(x, y, z) * 0.2), { x: hand[0], y: hand[1] - 0.025, z: hand[2] + 0.03, s: [0.115, 0.105, 0.12], facet: true, crisp: true });
        });
      });
    });
  });
  // Two stumps of packed earth on spread roots.
  both((s) => k.part(s > 0 ? "legL" : "legR", [s * 0.15, 0.25, 0], () => {
    k.add(rough(lathe([[0.13, 0.03], [0.12, 0.1], [0.135, 0.2], [0.11, 0.27]], 9, { ends: [0.01, 0.01] }), 0.03, 7 + s), soil, { x: s * 0.155, z: 0.01, facet: true, crisp: true });
    for (const a of [-0.9, -0.1, 0.7, 2.3, 3.9]) root(k, [[s * 0.155 + Math.sin(a) * 0.08, 0.11, 0.01 + Math.cos(a) * 0.08], [s * 0.155 + Math.sin(a) * 0.14, 0.05, 0.01 + Math.cos(a) * 0.14], [s * 0.155 + Math.sin(a) * 0.2, 0.018, 0.01 + Math.cos(a) * 0.2]], 0.034, 5, 4, 0.35);
  }));
}
const walk = stomp({ rate: 1.1, swing: 0.45, roll: 0.11, arms: 0.4 });
export const EARTH_ELEMENTAL: Finished = {
  gait: { walk: "march", strike: "chop", own: { walk: (at, cells, offset) => { const pose = walk(at, cells, offset); return { ...pose, x1: { rz: -(pose.body?.rz ?? 0) * 1.6 } }; }, strike: smash(-2.5, -0.75), hit: shaken } },
  build: elemental,
  plain: true,
};

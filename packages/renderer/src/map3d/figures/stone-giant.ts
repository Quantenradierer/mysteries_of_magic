// The Stone Giant (docs/art/models-3d.md, E): a man of rough grey rock, all corners and cracks, with a boulder over his
// shoulder ready to be thrown.
import { type Kit, type Paint, shape } from "../kit";
import { sheet, sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { between, blend, block, boulder, grain, hurl, mottled, rough, shaken, smash, stomp } from "./nature";
import { both, shade } from "./soldier";

const ROCK = 0xaab0b8;
const DARK = 0x7f858e;
const SUN = 0xd2cdbf;
const DEEP = 0x747d92;
const MOSS = 0x86a84c;
const BOULDER = 0xb59a7c;
const LEATHER = 0x9a6438;
const EYE = 0xffb03a;

/** Hewn rock: warm where it faces the sky, blue beneath; `moss` grows on what lies flat. */
const hewn = (c: number, by: number, seed = 0, moss = 0): Paint => (x, y, z, n) => {
  if (n.y > 0.5 && grain(x, y, z, seed + 9) < moss) return shade(MOSS, 0.88 + grain(x, y, z, seed) * 0.3);
  return shade(blend(blend(c, SUN, n.y * 0.75), DEEP, -n.y * 0.7), 1 + (grain(x, y, z, seed) - 0.5) * by);
};
/** A crack: a thin dark cut that runs over the rock from place to place. */
function crack(k: Kit, line: readonly V3[], w = 0.007): void {
  k.add(sweep(line.map((at, i) => ({ at, w: i === 0 || i === line.length - 1 ? w * 0.3 : w })), { sides: 4, ends: ["open", "open"] }), 0x4c505c);
}

/** A limb of rock from `a` to `b`, broadest where `swell` says. */
function limb(k: Kit, a: V3, b: V3, w0: number, swell: number, w1: number, seed: number, colour = ROCK): void {
  k.add(rough(sweep([{ at: a, w: w0 }, { at: between(a, b, 0.22), w: swell * 0.98 }, { at: between(a, b, 0.52), w: swell * 1.03 }, { at: between(a, b, 0.82), w: (swell + w1) * 0.46 }, { at: b, w: w1 }], { sides: 8, ends: [0.025, 0.025], square: 2.5 }), 0.026, seed), hewn(colour, 0.16, seed), { facet: true, crisp: true });
}

function giant(k: Kit): void {
  // The hips, and a hide tied round them.
  k.add(rough(sweep([{ at: [0, 0.33, 0], w: 0.13, h: 0.11 }, { at: [0, 0.42, 0], w: 0.165, h: 0.13 }, { at: [0, 0.49, 0], w: 0.15, h: 0.12 }], { sides: 9, ends: [0.02, 0.02] }), 0.03, 1), mottled(DARK, 0.2), { facet: true, crisp: true });
  k.add(sweep([{ at: [0, 0.4, 0], w: 0.183, h: 0.15 }, { at: [0, 0.45, 0], w: 0.18, h: 0.147 }], { sides: 12, ends: ["open", "open"] }), shade(LEATHER, 0.75));
  const hem = (s: number): V3[][] => {
    const line = [-0.95, -0.6, -0.2, 0.2, 0.6, 0.95].map((a) => [Math.sin(a) * 0.19, 0, Math.cos(a) * 0.158 * s] as V3);
    return [line.map(([x, , z]) => [x, 0.435, z] as V3), line.map(([x, , z], i) => [x * 1.1, 0.33 - (i % 2) * 0.012, z * 1.16] as V3), line.map(([x, , z], i) => [x * 1.13, 0.235 - (i % 2) * 0.045, z * 1.2] as V3)];
  };
  const skirt = (_x: number, y: number): number => (y < 0.24 ? shade(LEATHER, 1.25) : LEATHER);
  k.add(sheet(hem(1).reverse(), 0.012), skirt);
  k.add(sheet(hem(-1), 0.012), skirt);
  k.part("chest", [0, 0.47, 0], () => {
    // The trunk: slabs for belly and breast, a ridge of broken rock along the back.
    k.add(rough(sweep([{ at: [0, 0.46, 0], w: 0.14, h: 0.115 }, { at: [0, 0.56, 0.005], w: 0.205, h: 0.15 }, { at: [0, 0.68, 0], w: 0.255, h: 0.165 }, { at: [0, 0.77, -0.015], w: 0.215, h: 0.14 }, { at: [0, 0.82, -0.01], w: 0.11, h: 0.09 }], { sides: 12, ends: [0.02, 0.02], square: 2.5 }), 0.034, 2), hewn(ROCK, 0.16, 0, 0.5), { facet: true, crisp: true });
    both((s) => {
      k.add(rough(shape.rock(1, 2), 0.13, 5 + s), hewn(ROCK, 0.14, 2), { x: s * 0.1, y: 0.695, z: 0.12, rz: s * 0.18, s: [0.118, 0.08, 0.068], facet: true, crisp: true });
      for (const [y, w] of [[0.588, 0.054], [0.532, 0.049]] as const) k.add(rough(shape.rock(1, 1), 0.2, 8 + s), hewn(ROCK, 0.12, 8), { x: s * 0.052, y, z: 0.118 + (y - 0.53) * 0.5, s: [w, 0.036, 0.038], facet: true, crisp: true });
      // Shoulders like cliffs.
      k.add(rough(shape.rock(1, 2), 0.16, 12 + s), hewn(ROCK, 0.14, 12, 0.72), { x: s * 0.29, y: 0.755, z: -0.005, s: [0.137, 0.12, 0.132], facet: true, crisp: true });
      k.add(shape.cone(0.055, 0.13, 5), mottled(DARK, 0.2), { x: s * 0.31, y: 0.875, z: -0.04, rz: -s * 0.45, rx: -0.25, facet: true, crisp: true });
      k.add(shape.cone(0.042, 0.095, 5), mottled(DARK, 0.2), { x: s * 0.21, y: 0.86, z: -0.085, rz: -s * 0.15, rx: -0.5, facet: true, crisp: true });
    });
    for (const [y, w] of [[0.79, 1], [0.69, 1.15], [0.59, 0.95], [0.5, 0.75]] as const) k.add(shape.cone(0.07 * w, 0.15 * w, 5), mottled(DARK, 0.24, y), { y, z: -0.155 + Math.abs(y - 0.68) * 0.12, rx: -1.15, s: [1, 1, 0.8], facet: true, crisp: true });
    // A strap of leather over the breast, round the hip and up the back into the moss of the shoulder.
    const band = (o: number): V3[] => [[-0.2, 0.79, 0.085], [-0.12, 0.745, 0.175], [0, 0.65, 0.19], [0.1, 0.56, 0.175], [0.175, 0.5, 0.115], [0.226, 0.49, 0.0], [0.19, 0.53, -0.135], [0.03, 0.655, -0.198], [-0.12, 0.76, -0.178], [-0.2, 0.815, -0.06]].map(([x, y, z]) => [x! + o * 0.5, y! + o, z! + (z! < 0 ? -0.012 : 0.012)]);
    k.add(sheet([band(-0.022), band(0.022)], 0.014), LEATHER);
    crack(k, [[0.19, 0.735, 0.158], [0.15, 0.7, 0.188], [0.165, 0.665, 0.18], [0.125, 0.635, 0.17]]);
    crack(k, [[-0.02, 0.76, -0.158], [0.05, 0.7, -0.17], [0.04, 0.64, -0.168], [0.09, 0.58, -0.158]]);
    k.part("head", [0, 0.81, 0.04], () => k.group({ y: 0.87, z: 0.09, s: 1.12 }, () => {
      k.add(rough(sweep([{ at: [0, -0.075, 0.015], w: 0.075, h: 0.07 }, { at: [0, -0.025, 0.012], w: 0.095, h: 0.088 }, { at: [0, 0.04, 0], w: 0.092, h: 0.088 }, { at: [0, 0.095, -0.012], w: 0.062, h: 0.066 }], { sides: 10, ends: [0.012, 0.016], square: 2.8 }), 0.018, 6), hewn(shade(ROCK, 1.06), 0.14, 0, 0.4), { facet: true, crisp: true });
      // Brow, nose and a jaw like a shelf.
      both((s) => k.add(rough(block(0.1, 0.044, 0.062, 0.012), 0.01, 3 + s), hewn(shade(ROCK, 0.92), 0.12, 3), { x: s * 0.047, y: 0.042, z: 0.084, rz: s * 0.2, ry: s * 0.18, facet: true, crisp: true }));
      k.add(rough(sweep([{ at: [0, 0.025, 0.1], w: 0.018 }, { at: [0, -0.024, 0.118], w: 0.032, h: 0.026 }], { sides: 5, ends: [0.004, 0.008] }), 0.008, 4), mottled(ROCK, 0.2), { facet: true });
      both((s) => k.add(shape.ball(0.0185, 7), EYE, { x: s * 0.046, y: 0.004, z: 0.09, s: [1.1, 0.75, 0.6], glow: true }));
      k.add(shape.box(0.09, 0.013, 0.02), 0x3b3e44, { y: -0.05, z: 0.086 });
      k.add(rough(block(0.158, 0.06, 0.092, 0.016), 0.012, 9), hewn(ROCK, 0.14, 9), { y: -0.086, z: 0.062, facet: true, crisp: true });
      both((s) => k.add(shape.cone(0.0115, 0.034, 4), 0xe6e2d4, { x: s * 0.036, y: -0.046, z: 0.104, facet: true }));
      // A crest of splinters for hair.
      for (const [x, y, z, h, a] of [[0, 0.115, 0.01, 0.1, 0], [-0.045, 0.105, -0.015, 0.085, 0.35], [0.05, 0.1, -0.02, 0.08, -0.4], [0.01, 0.1, -0.06, 0.09, 0]] as const) k.add(shape.cone(0.034, h, 5), mottled(DARK, 0.2), { x, y, z, rz: a, rx: z * 7, facet: true, crisp: true });
    }));
    // The left arm hangs, its fist as big as the head.
    k.part("armL", [0.29, 0.74, 0], () => {
      limb(k, [0.3, 0.73, 0], [0.375, 0.53, -0.01], 0.07, 0.085, 0.066, 20);
      k.part("foreL", [0.375, 0.53, -0.01], () => {
        limb(k, [0.375, 0.54, -0.01], [0.385, 0.33, 0.085], 0.066, 0.098, 0.08, 21);
        fist(k, [0.385, 0.27, 0.115], 1, 22);
      });
    });
    // The right arm is up and carries the boulder.
    k.part("armR", [-0.29, 0.74, 0], () => {
      limb(k, [-0.3, 0.74, 0], [-0.43, 0.65, 0.08], 0.07, 0.085, 0.068, 23);
      k.part("foreR", [-0.43, 0.65, 0.08], () => {
        limb(k, [-0.43, 0.64, 0.08], [-0.42, 0.85, 0.12], 0.068, 0.092, 0.07, 24);
        fist(k, [-0.42, 0.9, 0.125], -1, 25);
        k.part("weapon", [-0.42, 0.95, 0.13], () => {
          k.add(rough(shape.rock(1, 2), 0.2, 31), hewn(BOULDER, 0.16, 4, 0.8), { x: -0.405, y: 1.06, z: 0.125, s: [0.17, 0.15, 0.165], facet: true, crisp: true });
        });
      });
    });
  });
  both((s) => {
    const [hip, knee, ankle]: [V3, V3, V3] = [[s * 0.105, 0.37, 0], [s * 0.135, 0.215, 0.03], [s * 0.14, 0.075, -0.005]];
    k.part(s > 0 ? "legL" : "legR", hip, () => {
      limb(k, hip, knee, 0.085, 0.098, 0.074, 40 + s);
      k.part(s > 0 ? "shinL" : "shinR", knee, () => {
        boulder(k, [knee[0], knee[1] + 0.005, knee[2] + 0.05], [0.055, 0.05, 0.04], DARK, 50 + s, 0);
        limb(k, [knee[0], knee[1] - 0.01, knee[2]], ankle, 0.075, 0.095, 0.078, 44 + s);
        k.group({ x: ankle[0], z: ankle[2], ry: s * 0.22 }, () => {
          k.add(rough(sweep([{ at: [0, 0.052, -0.07], w: 0.07, h: 0.045 }, { at: [0, 0.056, 0.03], w: 0.088, h: 0.05 }, { at: [0, 0.042, 0.105], w: 0.085, h: 0.036 }], { sides: 8, ends: [0.012, 0.01], square: 3.2, turn: Math.PI / 8 }), 0.014, 60 + s), hewn(ROCK, 0.14, 0, 0.35), { facet: true, crisp: true });
          for (const i of [-1, 0, 1]) boulder(k, [i * 0.052, 0.032, 0.132 - Math.abs(i) * 0.01], [0.032, 0.03, 0.034], shade(ROCK, 0.92), 70 + i, 0);
        });
      });
    });
  });
}
function fist(k: Kit, at: V3, up: 1 | -1, seed: number): void {
  k.add(rough(shape.rock(1, 1), 0.2, seed), hewn(ROCK, 0.14, seed), { x: at[0], y: at[1], z: at[2], s: [0.092, 0.082, 0.088], facet: true, crisp: true });
  k.add(rough(block(0.036, 0.075, 0.042, 0.01), 0.008, seed + 7), hewn(ROCK, 0.12, seed), { x: at[0] - Math.sign(at[0]) * 0.085, y: at[1] - up * 0.02, z: at[2] + 0.045, rz: Math.sign(at[0]) * up * 0.35, rx: up * 0.5, facet: true, crisp: true });
  for (let i = 0; i < 4; i++) k.add(rough(block(0.036, 0.05, 0.05, 0.009), 0.008, seed + i), hewn(shade(ROCK, 0.95 + grain(i, seed, 0) * 0.12), 0.08, i), { x: at[0] + (i - 1.5) * 0.041, y: at[1] - up * 0.045, z: at[2] + (up > 0 ? 0.055 : 0.075), rx: up > 0 ? 0.4 : -0.5, facet: true, crisp: true });
}

export const STONE_GIANT: Finished = {
  gait: { walk: "march", strike: "chop", shoot: "cast", own: { walk: stomp({ rate: 0.95, swing: 0.6, roll: 0.07, arms: 0.4 }), strike: smash(-0.5, 1.5), shoot: hurl({ back: -0.6, loose: 1.0, low: 2.3 }), hit: shaken } },
  build: giant,
  plain: true,
};

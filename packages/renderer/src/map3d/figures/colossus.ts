// The Colossus (docs/art/models-3d.md, E): a tall carved statue that has walked off its plinth. Smooth dressed stone in clean
// blocks, a crested helmet and a kilt of stone strips, moss in every fold, a carved ball in its hand.
import { type Kit, type Paint, shape } from "../kit";
import { lathe, plate, sheet, sweep, type Ring, type V3 } from "../shapes";
import type { Finished } from "./finished";
import type { Dye } from "./pelt";
import { between, block, blend, boulder, grain, hurl, rough, shaken, smash, stomp } from "./nature";
import { both, shade } from "./soldier";

const STONE = 0xd8d0ba;
const SHADOW = 0xa89f8a;
const MOSS = 0x7fa648;
const EYE = 0xa8ff8a;

/** Clean stone, warm above and cool below, no two faces quite the same. */
const dressed: Dye = (x, y, z, n) => shade(blend(blend(STONE, 0xf0e6c8, n.y * 0.8), 0xaaa79f, -n.y * 0.8), 0.93 + grain(x, y, z) * 0.12);
/** Pale stone; moss lies on what faces the sky. */
const carved: Dye = (x, y, z, n) => (n.y > 0.55 && grain(x, y, z, 2) > 0.25 ? blend(STONE, MOSS, 0.8) : dressed(x, y, z, n));
/** A dressed block along a line: eight clean faces. */
function drum(k: Kit, rings: readonly Ring[], paint: Paint = dressed, square = 3.2): void {
  k.add(sweep(rings, { sides: 8, ends: [0, 0], square, turn: Math.PI / 8 }), paint, { facet: true, crisp: true, shine: 0.12 });
}
/** The joint between two blocks: a dark band. */
const seam = (k: Kit, at: V3, w: number, h = w): void => void k.add(shape.ball(1, 8), SHADOW, { x: at[0], y: at[1], z: at[2], s: [w, w * 0.8, h] });

/** Moss that hangs over an edge: a ragged cloth of green round part of a circle. */
function moss(k: Kit, at: V3, w: number, d: number, from: number, to: number, drop: number, seed: number): void {
  const n = 8;
  const row = (r: number, y: (i: number) => number): V3[] => Array.from({ length: n + 1 }, (_, i): V3 => { const a = from + ((to - from) * i) / n; return [at[0] + Math.sin(a) * w * r, at[1] + y(i), at[2] + Math.cos(a) * d * r]; });
  k.add(sheet([row(1.09, (i) => -drop * (0.35 + grain(i, seed, 1) * 0.65) * (i % 2 ? 1 : 0.55)), row(1.07, () => -0.004), row(0.6, () => 0.02)], 0.006), (x, y, z) => shade(MOSS, 0.85 + grain(x, y, z) * 0.35), { crisp: true });
}

function head(k: Kit): void {
  k.part("head", [0, 1.06, 0.0], () => k.group({ y: 1.135, z: 0.012, s: 1.14 }, () => {
    // The face under the helmet: straight nose, closed mouth, a square beard.
    drum(k, [{ at: [0, -0.07, 0.01], w: 0.058, h: 0.058 }, { at: [0, 0.03, 0.006], w: 0.07, h: 0.07 }], shade(STONE, 1.04), 2.6);
    k.add(plate([[-0.012, -0.03], [0.012, -0.03], [0.008, 0.03], [-0.008, 0.03]], 0.03, 0.004), STONE, { z: 0.074, y: -0.002 });
    both((s) => k.add(shape.ball(0.016, 7), EYE, { x: s * 0.031, y: 0.004, z: 0.066, s: [1.15, 0.7, 0.6], glow: true }));
    k.add(shape.box(0.05, 0.009, 0.012), SHADOW, { y: -0.046, z: 0.068 });
    for (const [x, h] of [[-0.036, 0.055], [-0.012, 0.075], [0.012, 0.075], [0.036, 0.055]] as const) k.add(block(0.022, h, 0.034, 0.006), shade(STONE, 0.95), { x, y: -0.06 - h / 2, z: 0.05 });
    // The helmet: bowl, brow, cheek pieces and the tall crest.
    k.add(lathe([[0.082, 0.02], [0.088, 0.036], [0.084, 0.07], [0.062, 0.105], [0.025, 0.126]], 12, { ends: ["open", 0.006] }), carved, { crisp: true, shine: 0.12, z: -0.002 });
    k.add(lathe([[0.084, 0.012], [0.095, 0.018], [0.095, 0.034], [0.086, 0.04]], 12, { ends: ["open", "open"] }), shade(STONE, 0.9), { z: -0.002, shine: 0.12 });
    k.add(sweep([{ at: [0, -0.07, -0.028], w: 0.062, h: 0.05 }, { at: [0, 0.03, -0.012], w: 0.08, h: 0.075 }], { sides: 9, ends: [0.01, "open"] }), STONE);
    both((s) => k.add(plate(s > 0 ? [[-0.024, 0.03], [-0.02, -0.05], [0.014, -0.078], [0.03, -0.02], [0.03, 0.03]] : [[-0.03, 0.03], [-0.03, -0.02], [-0.014, -0.078], [0.02, -0.05], [0.024, 0.03]].reverse() as [number, number][], 0.016, 0.004), shade(STONE, 0.96), { x: s * 0.077, y: 0.0, z: 0.022, ry: s * (Math.PI / 2 - 0.35), rx: 0 }));
    const comb = [0.55, 0.9, 1.25, 1.6, 1.95, 2.3, 2.65, 3.0].map((a) => [Math.sin(a), Math.cos(a)] as const);
    const outline = [...comb.map(([y, z]): [number, number] => [z * 0.145 - 0.012, 0.03 + y * 0.142]), ...[...comb].reverse().map(([y, z]): [number, number] => [z * 0.08 - 0.004, 0.03 + y * 0.085])];
    k.add(plate(outline.reverse(), 0.036, 0.007), (_x, y) => (y > 0.155 ? blend(STONE, MOSS, 0.75) : SHADOW), { ry: -Math.PI / 2, crisp: true });
  }));
}

function arm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.235, 0.95, 0];
  const elbow: V3 = [s * 0.29, 0.74, -0.02];
  const hand: V3 = s > 0 ? [0.295, 0.545, 0.05] : [-0.285, 0.6, 0.16];
  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    // A lion's share of the mass: a carved shoulder piece in three steps.
    k.add(lathe([[0.1, -0.075], [0.105, -0.045], [0.098, -0.04], [0.103, -0.005], [0.094, 0.0], [0.096, 0.035], [0.07, 0.072], [0.03, 0.086]], 10, { ends: [0, 0.004] }), carved, { x: s * 0.25, y: 0.955, rz: -s * 0.24, crisp: true, shine: 0.12, facet: true });
    drum(k, [{ at: [s * 0.255, 0.9, -0.002], w: 0.064 }, { at: between(shoulder, elbow, 0.55), w: 0.068 }, { at: [elbow[0], elbow[1] + 0.03, elbow[2]], w: 0.055 }]);
    seam(k, elbow, 0.052);
    if (s > 0) moss(k, [0.25, 1.012, 0], 0.092, 0.095, 0, Math.PI * 2, 0.11, 5);
    k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
      const at = (t: number): V3 => between(elbow, hand, t);
      drum(k, [{ at: at(0.14), w: 0.06 }, { at: at(0.4), w: 0.071 }, { at: at(0.78), w: 0.053 }], carved);
      drum(k, [{ at: at(0.5), w: 0.077 }, { at: at(0.62), w: 0.074 }], SHADOW);
      drum(k, [{ at: at(0.72), w: 0.067 }, { at: at(0.8), w: 0.066 }], SHADOW);
      k.group({ x: hand[0], y: hand[1], z: hand[2] }, () => {
        if (s > 0) {
          k.add(block(0.09, 0.085, 0.1, 0.018), STONE, { y: -0.01 });
          for (let i = 0; i < 4; i++) k.add(block(0.052, 0.03, 0.026, 0.006), shade(STONE, 0.94), { x: -0.03, y: -0.035, z: 0.036 - i * 0.025 });
          k.add(block(0.03, 0.05, 0.035, 0.008), STONE, { x: -0.02, y: 0.0, z: 0.058 });
        } else {
          // An open hand under the ball.
          k.add(block(0.1, 0.04, 0.11, 0.012), STONE, { y: -0.005, z: 0.02 });
          for (let i = 0; i < 4; i++) k.add(block(0.024, 0.085, 0.028, 0.007), shade(STONE, 0.95), { x: (i - 1.5) * 0.027, y: 0.028, z: 0.088, rx: 0.35 });
          k.add(block(0.03, 0.08, 0.034, 0.008), STONE, { x: 0.062, y: 0.028, z: 0.03, rz: -0.4 });
          k.part("weapon", [0, 0.03, 0.03], () => {
            k.add(shape.ball(0.115, 14), (_x, y) => (Math.abs(y) < 0.016 ? SHADOW : y > 0.075 ? blend(STONE, MOSS, 0.7) : shade(STONE, 0.93)), { y: 0.13, z: 0.03, rz: 0.4, crisp: true, shine: 0.15 });
          });
        }
      });
    });
  });
}

function leg(k: Kit, s: 1 | -1): void {
  const [hip, knee, ankle]: [V3, V3, V3] = [[s * 0.092, 0.6, 0], [s * 0.112, 0.36, 0.022], [s * 0.118, 0.13, -0.008]];
  k.part(s > 0 ? "legL" : "legR", hip, () => {
    drum(k, [{ at: hip, w: 0.08, h: 0.086 }, { at: between(hip, knee, 0.45), w: 0.084, h: 0.09 }, { at: [knee[0], knee[1] + 0.03, knee[2]], w: 0.064, h: 0.068 }]);
    seam(k, knee, 0.06);
    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      // The greave, with a knee piece and a ridge.
      drum(k, [{ at: [knee[0], knee[1] - 0.03, knee[2]], w: 0.066, h: 0.07 }, { at: between(knee, ankle, 0.42), w: 0.08, h: 0.086 }, { at: [ankle[0], ankle[1] + 0.02, ankle[2]], w: 0.056, h: 0.06 }], carved);
      k.add(plate([[-0.046, -0.035], [0, -0.055], [0.046, -0.035], [0.046, 0.03], [0, 0.055], [-0.046, 0.03]], 0.034, 0.01), shade(STONE, 0.93), { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.062 });
      k.add(block(0.018, 0.13, 0.02, 0.005), SHADOW, { x: knee[0] + s * 0.003, y: 0.23, z: knee[2] + 0.076, rx: 0.12 });
      drum(k, [{ at: [ankle[0], 0.15, ankle[2]], w: 0.067, h: 0.071 }, { at: [ankle[0], 0.128, ankle[2]], w: 0.069, h: 0.073 }], SHADOW);
      k.group({ x: ankle[0], z: ankle[2], ry: s * 0.16 }, () => {
        k.add(sweep([{ at: [0, 0.088, -0.068], w: 0.05, h: 0.04 }, { at: [0, 0.1, 0.0], w: 0.062, h: 0.05 }, { at: [0, 0.082, 0.09], w: 0.064, h: 0.032 }, { at: [0, 0.074, 0.135], w: 0.052, h: 0.022 }], { sides: 8, ends: [0.008, 0.006], square: 3, turn: Math.PI / 8 }), STONE, { facet: true });
        // A piece of the plinth still clings to the foot.
        k.add(rough(plate([[-0.115, -0.13], [0.105, -0.12], [0.12, 0.05], [0.09, 0.165], [-0.05, 0.18], [-0.12, 0.12]], 0.052, 0.01), 0.012, 3 + s), (x, y, z) => shade(SHADOW, 0.92 + grain(x, y, z) * 0.2), { y: 0.027, z: 0.02, rx: Math.PI / 2, facet: true, crisp: true });
        moss(k, [0, 0.053, 0.02], 0.108, 0.12, s > 0 ? 0.6 : 3.2, s > 0 ? 3.0 : 5.6, 0.04, 7 + s);
      });
    });
  });
}

function colossus(k: Kit): void {
  // Hips, and the kilt: a ring of stone strips over a drum.
  drum(k, [{ at: [0, 0.5, 0], w: 0.14, h: 0.115 }, { at: [0, 0.66, 0], w: 0.15, h: 0.12 }], SHADOW, 2.4);
  const strips = 13;
  for (let i = 0; i < strips; i++) {
    const a = (i / strips) * Math.PI * 2;
    k.add(block(0.062, 0.185, 0.02, 0.006), i % 2 ? STONE : shade(STONE, 0.9), { x: Math.sin(a) * 0.182, y: 0.565 - (i % 2) * 0.006, z: Math.cos(a) * 0.15, ry: a, rx: 0, s: [1, 1, 1] });
  }
  k.add(lathe([[1.0, -0.028], [1.08, -0.02], [1.08, 0.02], [1.0, 0.028]], 14, { ends: ["open", "open"] }), SHADOW, { y: 0.672, s: [0.182, 1, 0.152] });
  k.add(plate([[-0.036, -0.03], [0.036, -0.03], [0.046, 0], [0.036, 0.03], [-0.036, 0.03], [-0.046, 0]], 0.03, 0.008), STONE, { y: 0.672, z: 0.166 });
  k.part("chest", [0, 0.68, 0], () => {
    k.add(sweep([{ at: [0, 0.675, 0], w: 0.15, h: 0.12 }, { at: [0, 0.76, 0.004], w: 0.16, h: 0.126 }, { at: [0, 0.89, 0.006], w: 0.205, h: 0.145 }, { at: [0, 0.98, 0], w: 0.19, h: 0.13 }, { at: [0, 1.03, 0], w: 0.09, h: 0.08 }], { sides: 12, ends: [0, 0], square: 2.7, turn: Math.PI / 12 }), carved, { facet: true, crisp: true, shine: 0.12 });
    // The carved breastplate.
    both((s) => {
      k.add(plate(s > 0 ? [[0.006, -0.045], [0.09, -0.05], [0.125, 0], [0.11, 0.05], [0.006, 0.055]] : [[-0.006, 0.055], [-0.11, 0.05], [-0.125, 0], [-0.09, -0.05], [-0.006, -0.045]], 0.034, 0.012), shade(STONE, 1.03), { x: s * 0.012, y: 0.915, z: 0.146, ry: s * 0.2, shine: 0.12 });
      for (const y of [0.735, 0.785, 0.832]) k.add(block(0.058, 0.04, 0.022, 0.008), shade(STONE, 0.98), { x: s * 0.034, y, z: 0.13 + (y - 0.735) * 0.12 });
    });
    k.add(lathe([[0.075, 1.015], [0.078, 1.04], [0.062, 1.05], [0.058, 1.09]], 8, { ends: ["open", "open"] }), STONE, { facet: true });
    // Moss falls from the shoulders and down the back; a crack runs across the breast.
    moss(k, [0, 1.0, 0], 0.165, 0.13, 1.9, 4.2, 0.2, 1);
    moss(k, [0.09, 1.0, 0.01], 0.09, 0.125, -0.3, 1.2, 0.13, 2);
    for (const [x, y, a, h] of [[-0.128, 0.865, 0.5, 0.075], [-0.098, 0.815, 0.9, 0.06], [-0.105, 0.765, -0.4, 0.06]] as const) k.add(shape.box(0.008, h, 0.012), 0x6f6858, { x, y, z: 0.137 - Math.abs(x) * 0.2 + 0.018, rz: a, ry: -0.45 });
    boulder(k, [-0.07, 0.84, -0.145], [0.05, 0.035, 0.03], SHADOW, 9, 0);
    head(k);
    arm(k, 1);
    arm(k, -1);
  });
  both((s) => leg(k, s));
}

export const COLOSSUS: Finished = {
  gait: { walk: "march", strike: "chop", shoot: "cast", own: { walk: stomp({ rate: 0.8, swing: 0.44, roll: 0.045, arms: 0.35 }), strike: smash(-2.7, -0.9), shoot: hurl({ back: -2.7, loose: -1.35, low: -0.5 }), hit: shaken } },
  build: colossus,
  plain: true,
};

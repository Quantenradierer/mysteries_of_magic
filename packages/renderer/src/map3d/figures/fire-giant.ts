// The Fire Giant (docs/art/models-3d.md, E): lava that has cooled into dark plates over glowing seams, hair and beard of
// fire, a kilt in the owner's colour, and a boulder on his right hand, which he throws.
import { type Kit, shape } from "../kit";
import { plate, type Ring, sheet, sweep, type V3 } from "../shapes";
import { curve, LOOSE } from "../motion";
import type { Gait, Pose } from "../rig";
import { eye, FLAME, lerp, mix, ring, seam, skin, tongue } from "./chaos";
import { both, cap, DARK_LEATHER, GOLD, shade } from "./soldier";

const HIDE = 0xa8543a;
const CRUST = 0x6a4640;
const CRUST_DARK = 0x523636;
const ROCK = 0x76605a;
const HAIR = { root: 0xffd84a, middle: 0xff9a22, tip: 0xe0481a };

const TRUNK: readonly Ring[] = [ring(0, 0.4, 0, 0.125, 0.1), ring(0, 0.48, 0.005, 0.135, 0.108), ring(0, 0.58, 0.012, 0.172, 0.124), ring(0, 0.67, 0.008, 0.2, 0.13), ring(0, 0.735, -0.005, 0.158, 0.105), ring(0, 0.775, 0, 0.075, 0.072)];
/** Faces of rock, each in its own shade. */
const crust = (x: number, y: number, z: number): number => mix(CRUST, CRUST_DARK, Math.abs(x * 37 + y * 53 + z * 41) % 1);

/** One half of the kilt; it goes with the thigh under it, but not at the belt nor where the halves meet. */
function kilt(k: Kit, s: 1 | -1, banner: number): void {
  const row = (y: number, r: number, wave = 0): V3[] => Array.from({ length: 9 }, (_, i) => {
    const [a, out] = [s * (Math.PI / 2) - s * (s > 0 ? i : 8 - i) * (Math.PI / 8), r * (i % 2 ? 1.04 : 0.95)];
    return [Math.cos(a) * out * 1.12 * s, y - (i % 2 ? wave : 0), Math.sin(a) * out * s + 0.004] as V3;
  });
  k.soft((x, y) => Math.min(1, Math.abs(x) / 0.075) * Math.min(1, Math.max(0, (0.45 - y) / 0.09)), () =>
    k.add(sheet([row(0.45, 0.13), row(0.405, 0.15), row(0.345, 0.17), row(0.29, 0.183, 0.03), row(0.265, 0.19, 0.035)], 0.004), (_x, y) => (y < 0.272 ? GOLD : banner), { crisp: true }));
}

function leg(k: Kit, s: 1 | -1, banner: number): void {
  const step = s > 0 ? 0.05 : -0.035;
  const hip: V3 = [s * 0.085, 0.4, 0];
  const knee: V3 = [s * 0.118, 0.225, 0.03 + step * 0.6];
  const ankle: V3 = [s * 0.128, 0.065, step];
  k.part(s > 0 ? "legL" : "legR", hip, () => {
    kilt(k, s, banner);
    k.add(sweep([{ at: hip, w: 0.078, h: 0.084 }, { at: lerp(hip, knee, 0.5), w: 0.077, h: 0.08 }, { at: knee, w: 0.056, h: 0.058 }], { sides: 9, ends: [0.02, 0.02] }), HIDE);
    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      const shin = [{ at: knee, w: 0.056, h: 0.058 }, { at: lerp(knee, ankle, 0.4), w: 0.066, h: 0.07 }, { at: ankle, w: 0.056, h: 0.058 }];
      k.add(sweep(shin, { sides: 9, ends: [0.02, 0.01] }), HIDE);
      // A greave of crust, open to the seams beside it.
      k.add(sweep([{ at: [knee[0], knee[1] + 0.035, knee[2] + 0.028], w: 0.036, h: 0.034 }, { at: [knee[0], knee[1] - 0.03, knee[2] + 0.022], w: 0.057, h: 0.056 }, { at: [ankle[0], ankle[1] + 0.03, ankle[2] + 0.02], w: 0.052, h: 0.05 }], { sides: 6, ends: [0.01, 0.01] }), crust, { facet: true, crisp: true });
      for (const a of [0.2, 2.94]) seam(k, [skin(shin, 0.1, a, 0.002), skin(shin, 0.7, a - 0.25, 0.002), skin(shin, 1.2, a + 0.2, 0.002), skin(shin, 1.8, a, 0.002)], 0.0085);
      const foot = [ring(ankle[0], 0.04, ankle[2] - 0.055, 0.05, 0.04), ring(ankle[0], 0.052, ankle[2] + 0.01, 0.066, 0.052), ring(ankle[0] + s * 0.012, 0.036, ankle[2] + 0.09, 0.074, 0.036)];
      k.add(sweep(foot, { sides: 9, ends: [0.012, 0.018], square: 2.8 }), crust, { facet: true, crisp: true });
      for (const x of [-0.045, 0, 0.045]) k.add(shape.rock(0.026), CRUST_DARK, { x: ankle[0] + s * 0.012 + x, y: 0.024, z: ankle[2] + 0.112, s: [1, 0.85, 1.1], facet: true });
    });
  });
}

/** A big hand from the wrist; `way` is where the fingers go. */
function hand(k: Kit, at: V3, s: 1 | -1, open: boolean): void {
  if (open) {
    // Flat under the boulder, the fingers up its sides.
    k.add(sweep([{ at: [at[0], at[1] - 0.01, at[2]], w: 0.045 }, { at: [at[0], at[1] + 0.025, at[2]], w: 0.066 }], { sides: 8, ends: [0.01, 0.008] }), HIDE);
    for (const a of [-0.9, 0, 0.9, 2.6]) {
      const [c, d] = [Math.sin(a), Math.cos(a)];
      k.add(sweep([{ at: [at[0] + c * 0.04, at[1] + 0.015, at[2] + d * 0.04], w: 0.021 }, { at: [at[0] + c * 0.09, at[1] + 0.035, at[2] + d * 0.09], w: 0.02 }, { at: [at[0] + c * 0.115, at[1] + 0.08, at[2] + d * 0.115], w: 0.015 }], { sides: 5, ends: ["open", 0.012] }), HIDE);
    }
    return;
  }
  k.add(sweep([{ at: [at[0], at[1] + 0.035, at[2] - 0.012], w: 0.046, h: 0.05 }, { at: [at[0] + s * 0.004, at[1] - 0.015, at[2]], w: 0.054, h: 0.062 }, { at: [at[0], at[1] - 0.055, at[2] + 0.006], w: 0.044, h: 0.055 }], { sides: 8, ends: [0.01, 0.014], square: 2.8 }), HIDE);
  for (let i = 0; i < 4; i++) k.add(shape.rock(0.02), CRUST, { x: at[0] + s * 0.03, y: at[1] - 0.02, z: at[2] - 0.04 + i * 0.028, facet: true });
  k.add(sweep([{ at: [at[0] - s * 0.02, at[1] + 0.02, at[2] + 0.05], w: 0.019 }, { at: [at[0] - s * 0.034, at[1] - 0.03, at[2] + 0.062], w: 0.017 }], { sides: 5, ends: [0.01, 0.012] }), HIDE);
}

function arm(k: Kit, s: 1 | -1): void {
  const right = s < 0;
  const shoulder: V3 = [s * 0.205, 0.69, 0];
  const elbow: V3 = right ? [-0.345, 0.575, 0.02] : [0.3, 0.53, -0.04];
  const wrist: V3 = right ? [-0.34, 0.735, 0.085] : [0.315, 0.39, 0.055];
  k.part(right ? "armR" : "armL", shoulder, () => {
    const upper = [{ at: [s * 0.16, 0.7, 0] as V3, w: 0.068 }, { at: lerp(shoulder, elbow, 0.45), w: 0.077 }, { at: elbow, w: 0.056 }];
    k.add(sweep(upper, { sides: 9, ends: [0.02, 0.024], side: [0, 0, 1] }), HIDE);
    k.group({ x: s * 0.212, y: 0.712, z: 0, rz: -s * 0.6 }, () => k.add(cap(0.105, 0.085, 8), crust, { facet: true, crisp: true }));
    for (const [x, z, r] of [[0.19, 0.035, 0.034], [0.25, -0.02, 0.03]] as const) k.add(shape.cone(r, 0.1, 5), CRUST_DARK, { x: s * x, y: 0.79 - (x - 0.19) * 0.7, z, rz: -s * (x - 0.05) * 2.4, facet: true });
    k.part(right ? "foreR" : "foreL", elbow, () => {
      const fore = [{ at: elbow, w: 0.056 }, { at: lerp(elbow, wrist, 0.4), w: 0.069 }, { at: wrist, w: 0.05 }];
      k.add(sweep(fore, { sides: 9, ends: [0.02, 0.01], side: [0, 0, 1] }), HIDE);
      // A bracer of crust on the outside, seams at its edges.
      k.add(sweep([{ at: [elbow[0] + s * 0.018, elbow[1], elbow[2] - 0.008], w: 0.05 }, { at: [lerp(elbow, wrist, 0.4)[0] + s * 0.016, lerp(elbow, wrist, 0.4)[1], lerp(elbow, wrist, 0.4)[2] - 0.012], w: 0.066 }, { at: [lerp(elbow, wrist, 0.82)[0] + s * 0.012, lerp(elbow, wrist, 0.82)[1], lerp(elbow, wrist, 0.82)[2] - 0.008], w: 0.055 }], { sides: 6, ends: [0.012, 0.01], side: [0, 0, 1] }), crust, { facet: true, crisp: true });
      const [m, inner] = [lerp(elbow, wrist, 0.45), -s * 0.052];
      seam(k, [[elbow[0] + inner * 0.7, elbow[1] + 0.01, elbow[2] + 0.044], [m[0] + inner, m[1] - 0.02, m[2] + 0.05], [m[0] + inner * 0.7, m[1] + 0.03, m[2] + 0.066], [wrist[0] + inner * 0.6, wrist[1], wrist[2] + 0.044]], 0.009);
      if (!right) return hand(k, [wrist[0] + 0.004, wrist[1] - 0.03, wrist[2] + 0.012], 1, false);
      k.part("weapon", [wrist[0], wrist[1] + 0.02, wrist[2] + 0.005], () => {
        hand(k, [wrist[0], wrist[1] + 0.02, wrist[2] + 0.005], -1, true);
        const at: V3 = [wrist[0] - 0.005, wrist[1] + 0.165, wrist[2] + 0.012];
        k.part("arrow", at, () => {
          k.add(shape.rock(0.132, 1), (x, y, z) => mix(ROCK, shade(ROCK, 0.72), Math.abs(x * 37 + y * 53 + z * 41) % 1), { x: at[0], y: at[1], z: at[2], s: [1.05, 0.95, 1], ry: 0.4, facet: true, crisp: true });
          for (const [x, y, z, r] of [[0.08, 0.05, 0.06, 0.07], [-0.07, -0.02, 0.07, 0.075], [-0.03, 0.08, -0.05, 0.075]] as const) k.add(shape.rock(r), ROCK, { x: at[0] + x, y: at[1] + y, z: at[2] + z, rx: x * 20, rz: y * 20, facet: true });
          // It glows where he holds it.
          const on = (a: number, b: number, r = 0.131): V3 => [at[0] + Math.sin(a) * Math.cos(b) * r * 1.05, at[1] + Math.sin(b) * r, at[2] + Math.cos(a) * Math.cos(b) * r];
          for (const a of [-0.35, 0.75, 2.4, 4.1]) seam(k, [on(a, -0.9), on(a + 0.25, -0.45), on(a - 0.05, -0.1), on(a + 0.22, 0.3)], 0.013);
        });
      });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.78, 0.02], () => {
    k.group({ y: 0.868, z: 0.03, s: 1.12 }, () => {
      k.add(sweep([ring(0, -0.075, 0.012, 0.054, 0.05), ring(0, -0.035, 0.008, 0.077, 0.07), ring(0, 0.02, 0, 0.078, 0.077), ring(0, 0.06, -0.006, 0.06, 0.06)], { sides: 11, ends: [0.01, 0.02], square: 2.4 }), HIDE);
      k.add(sweep([ring(0, 0.018, 0.075, 0.012, 0.012), ring(0, -0.016, 0.086, 0.02, 0.018)], { sides: 6, ends: [0.004, 0.008] }), shade(HIDE, 0.9), {});
      both((s) => {
        eye(k, [s * 0.032, 0.008, 0.068], 0.0145, 0xffe070, s, false);
        // Heavy brows of crust, and ears.
        k.add(sweep([{ at: [s * 0.006, 0.02, 0.082], w: 0.013 }, { at: [s * 0.04, 0.032, 0.077], w: 0.0165 }, { at: [s * 0.073, 0.022, 0.046], w: 0.011 }], { sides: 5, ends: [0.004, 0.006], side: [0, 1, 0] }), CRUST_DARK, { facet: true });
        k.add(shape.rock(0.018), HIDE, { x: s * 0.082, y: -0.005, z: 0.004, s: [0.6, 1.2, 0.9] });
        // The moustache starts the beard of fire.
        k.add(sweep([{ at: [0, -0.034, 0.083], w: 0.011 }, { at: [s * 0.036, -0.046, 0.077], w: 0.0155 }, { at: [s * 0.068, -0.082, 0.056], w: 0.004 }], { sides: 5, ends: ["open", 0.004], side: [0, 1, 0] }), HAIR.root, { glow: true });
      });
      const down = (x: number, z: number, len: number, w: number, from: number): void => void k.group({ x, y: -0.05, z, rx: Math.PI - 0.12, rz: x * 4.5 }, () => tongue(k, [0, 0, 0], { height: len, width: w, lean: [0, 0], curl: x < 0 ? 0.35 : -0.35, fire: HAIR, from, sides: 7 }));
      down(0, 0.06, 0.2, 0.038, 0.1);
      both((s) => { down(s * 0.036, 0.052, 0.165, 0.031, 0.2); down(s * 0.066, 0.028, 0.12, 0.027, 0.32); });
      // Hair that burns upwards and back.
      for (const [x, y, z, h, w] of [[0, 0.055, 0.03, 0.125, 0.045], [0.045, 0.045, 0.005, 0.12, 0.043], [-0.045, 0.045, 0.005, 0.13, 0.043], [0.025, 0.05, -0.04, 0.155, 0.05], [-0.028, 0.05, -0.042, 0.14, 0.05], [0.055, 0.0, -0.045, 0.12, 0.042], [-0.055, 0.0, -0.045, 0.125, 0.042], [0, 0.0, -0.065, 0.13, 0.05]] as const) tongue(k, [x, y, z], { height: h, width: w, lean: [x * 1.3, -0.055], curl: x > 0 ? 0.3 : -0.3, fire: HAIR, sides: 7 });
    });
  });
}

export function fireGiant(k: Kit, banner: number): void {
  both((s) => leg(k, s, banner));
  k.add(sweep([ring(0, 0.425, 0, 0.143, 0.118), ring(0, 0.445, 0, 0.149, 0.124), ring(0, 0.472, 0.002, 0.145, 0.119)], { sides: 14, ends: ["open", "open"] }), DARK_LEATHER);
  k.add(shape.box(0.07, 0.06, 0.02), GOLD, { y: 0.449, z: 0.124, shine: 0.6 });
  k.part("chest", [0, 0.48, 0], () => {
    k.add(sweep(TRUNK, { sides: 14, ends: [0.03, 0.01] }), HIDE);
    // Plates of crust on breast, belly and back; between them it glows.
    const slab = (s: number, at: V3, thick: number, ry: number, rx: number, half: readonly (readonly [number, number])[]): void => {
      const outline = half.map(([x, y]): [number, number] => [x * s, y]);
      k.add(plate(s > 0 ? outline : outline.reverse(), thick, 0.01), crust, { x: s * at[0], y: at[1], z: at[2], ry: s * ry, rx, facet: true, crisp: true });
    };
    both((s) => {
      slab(s, [0.012, 0.668, 0.143], 0.04, 0.44, -0.08, [[0.012, -0.03], [0.05, -0.052], [0.118, -0.036], [0.15, 0.012], [0.128, 0.052], [0.05, 0.062], [0.012, 0.04]]);
      slab(s, [0.01, 0.573, 0.137], 0.034, 0.36, 0.14, [[0.012, -0.022], [0.07, -0.018], [0.092, 0.012], [0.07, 0.03], [0.012, 0.024]]);
      slab(s, [0.01, 0.512, 0.124], 0.034, 0.36, 0.14, [[0.012, -0.024], [0.055, -0.022], [0.078, 0.008], [0.068, 0.026], [0.012, 0.022]]);
      slab(-s, [-0.012, 0.64, -0.134], 0.045, Math.PI + 0.4, 0, [[0.014, -0.1], [0.06, -0.075], [0.125, 0.0], [0.13, 0.055], [0.06, 0.08], [0.014, 0.05]]);
      seam(k, [skin(TRUNK, 3.7, s > 0 ? 1.0 : 2.14, 0.003), skin(TRUNK, 2.55, s > 0 ? 0.75 : 2.39, 0.004), skin(TRUNK, 2.0, s > 0 ? 1.0 : 2.14, 0.006), skin(TRUNK, 1.2, s > 0 ? 0.75 : 2.39, 0.004)], 0.011);
    });
    seam(k, [skin(TRUNK, 3.7, 1.57, 0.004), skin(TRUNK, 2.9, 1.52, 0.012), skin(TRUNK, 2.2, 1.62, 0.012), skin(TRUNK, 1.1, 1.57, 0.004)], 0.012, FLAME.middle);
    seam(k, [skin(TRUNK, 2.35, 0.8, 0.01), skin(TRUNK, 2.25, 1.57, 0.018), skin(TRUNK, 2.35, 2.34, 0.01)], 0.01);
    seam(k, [skin(TRUNK, 3.8, 4.71, 0.004), skin(TRUNK, 2.8, 4.65, 0.016), skin(TRUNK, 1.6, 4.76, 0.006)], 0.012);
    both((s) => arm(k, s));
    head(k);
  });
}

export const FIRE_GIANT_GAIT: Gait = {
  walk: "march",
  strike: "chop",
  shoot: "cast",
  stride: 0.75,
  own: {
    // The boulder is a club while he holds it: up over the head, then down with his whole weight.
    strike: (p) => {
      const arm = curve(p, [[0, 0], [0.36, -0.65], [0.55, 1.25], [0.7, 1.15], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.36, -0.2], [0.55, 0.36], [0.7, 0.32], [1, 0]]);
      const turn = curve(p, [[0, 0], [0.36, -0.45], [0.55, 0.5], [0.7, 0.45], [1, 0]]);
      return { body: { rx: lean }, chest: { ry: turn }, head: { ry: -turn * 0.8, rx: -lean * 0.5 }, armR: { rx: arm }, foreR: { rx: curve(p, [[0, 0], [0.36, -0.3], [0.55, 0.45], [0.7, 0.4], [1, 0]]) }, armL: { rx: -lean * 1.4, rz: Math.abs(lean) * 0.8 }, legL: { rx: -lean * 2.2 }, legR: { rx: lean * 1.6 } };
    },
    shoot: (p): Pose => {
      const arm = curve(p, [[0, 0], [LOOSE * 0.72, -0.85], [LOOSE + 0.06, 0.95], [0.62, 1.1], [1, 0]]);
      const lean = curve(p, [[0, 0], [LOOSE * 0.72, -0.28], [LOOSE + 0.06, 0.26], [0.62, 0.3], [1, 0]]);
      const turn = curve(p, [[0, 0], [LOOSE * 0.72, -0.6], [LOOSE + 0.06, 0.5], [0.62, 0.55], [1, 0]]);
      // He breaks the next one out of himself: it grows in his hand.
      const stone = p <= LOOSE ? 1 : curve(p, [[LOOSE, 0], [0.7, 0], [1, 1]]);
      return { body: { rx: lean }, chest: { ry: turn }, head: { ry: -turn * 0.85, rx: -lean * 0.5 }, armR: { rx: arm }, foreR: { rx: arm * 0.3 }, arrow: { s: stone }, armL: { rx: curve(p, [[0, 0], [LOOSE * 0.72, -1.0], [LOOSE + 0.06, 0.4], [1, 0]]) }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.6 } };
    },
  },
};

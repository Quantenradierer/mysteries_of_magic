// The Storm Giant (docs/art/models-3d.md, E): a blue giant with a beard and a crown of cloud, a bolt of lightning in his
// raised fist. He hurls it, and another grows in his hand.
import { type Kit, shape } from "../kit";
import { curve, LOOSE } from "../motion";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { both, DARK_LEATHER, type EquipmentSet, GOLD, LEATHER, type Race, shade, soldier } from "./soldier";
import { drape } from "./hero-form";
import { blend, flow } from "./sorcery";

const SKIN = 0x8fb6ea;
const DARK = 0x5278b6;
const NAVY = 0x3d5590;
const CLOUD = 0xffffff;
const RAIN = 0x65749a;
const BOLT = 0xffd935;

/** A puff of cloud: white above, the colour of rain below. */
const puff = (k: Kit, x: number, y: number, z: number, r: number, dark = 0, fine = 6): void => void k.add(shape.ball(r, fine), (_x, _y, _z, n) => blend(CLOUD, RAIN, dark - n.y * 0.5), { x, y, z, s: [1.12, 0.86, 1] });

/** A closed hand about a shaft that runs along `axis`; `out` is where its knuckles point, and the fingertips come back to `inner`. */
function closed(k: Kit, at: V3, axis: V3, out: V3, inner: V3): void {
  const on = (along: number, a: number, r: number): V3 => [0, 1, 2].map((i) => at[i]! + axis[i]! * along + (out[i]! * Math.cos(a) + inner[i]! * Math.sin(a)) * r) as unknown as V3;
  k.add(sweep([-0.062, -0.02, 0.03, 0.062].map((d, i) => ({ at: on(d, 0, 0), w: [0.034, 0.05, 0.05, 0.036][i]! })), { sides: 8, ends: [0.012, 0.012], side: out }), SKIN);
  for (let i = 0; i < 4; i++) k.add(sweep([-0.75, 0.1, 1.0, 2.0].map((a, j) => ({ at: on((i - 1.5) * 0.031, a, 0.047 - j * 0.002), w: [0.012, 0.0185, 0.017, 0.013][j]! })), { sides: 5, ends: [0.004, 0.008], side: axis }), shade(SKIN, 1.04));
  k.add(sweep([{ at: on(0.055, 2.6, 0.03), w: 0.019 }, { at: on(0.055, 1.6, 0.052), w: 0.0185 }, { at: on(0.03, 0.8, 0.062), w: 0.013 }], { sides: 5, ends: [0.006, 0.008], side: axis }), SKIN);
}

const GIANT: Race = {
  m: {
    unit: 1.75,
    hip: { x: 0.095, y: 0.41 },
    thigh: 0.18,
    shin: 0.165,
    shoulder: { x: 0.205, y: 0.705 },
    upper: 0.17,
    fore: 0.165,
    head: { y: 0.885, z: 0.045, r: 0.1 },
    chest: { y: 0.62, w: 0.185, h: 0.13 },
    waist: { y: 0.47, w: 0.142, h: 0.112 },
    arm: 2.1,
    leg: 2.0,
  },
  skin: SKIN,
  cloth: { legs: SKIN, boots: 0x7a5638, belt: DARK_LEATHER },
  head(k, m) {
    k.group({ y: m.head.y, z: m.head.z, s: m.head.r / 0.07 }, () => {
      k.add(sweep([{ at: [0, -0.078, 0.012], w: 0.034, h: 0.03 }, { at: [0, -0.058, 0.008], w: 0.054, h: 0.05 }, { at: [0, -0.018, 0.003], w: 0.065, h: 0.063 }, { at: [0, 0.024, 0], w: 0.066, h: 0.066 }, { at: [0, 0.054, -0.004], w: 0.052, h: 0.054 }], { sides: 11, ends: [0.006, 0.014] }), SKIN);
      k.add(sweep([{ at: [0, 0.012, 0.062], w: 0.011, h: 0.008 }, { at: [0, -0.016, 0.079], w: 0.017, h: 0.014 }, { at: [0, -0.024, 0.066], w: 0.014, h: 0.008 }], { sides: 7, ends: [0.004, 0.004] }), shade(SKIN, 0.92));
      both((s) => {
        k.add(shape.ball(0.0125, 7), 0xfff6c0, { x: s * 0.029, y: 0.003, z: 0.057, s: [1.15, 0.8, 0.6], glow: true });
        k.add(shape.ball(0.019, 7), SKIN, { x: s * 0.067, y: -0.006, z: -0.002, s: [0.5, 1.1, 0.85] });
        // Heavy white brows.
        k.add(sweep([{ at: [s * 0.007, 0.014, 0.073], w: 0.009 }, { at: [s * 0.032, 0.026, 0.067], w: 0.0135 }, { at: [s * 0.064, 0.026, 0.043], w: 0.005 }], { sides: 6, ends: [0.004, 0.004], side: [0, 1, 0] }), CLOUD);
        k.add(sweep([{ at: [0, -0.034, 0.075], w: 0.013 }, { at: [s * 0.028, -0.042, 0.071], w: 0.0165 }, { at: [s * 0.056, -0.062, 0.05], w: 0.008 }], { sides: 7, ends: ["open", 0.006], side: [0, 1, 0] }), CLOUD);
      });
      // The beard rolls down like a cloud bank.
      for (const [x, y, z, r] of [[0, -0.075, 0.056, 0.036], [0.036, -0.068, 0.044, 0.03], [0.06, -0.044, 0.02, 0.024], [0.022, -0.108, 0.06, 0.031], [0, -0.142, 0.066, 0.026], [0.05, -0.092, 0.03, 0.024], [0.006, -0.17, 0.076, 0.016]] as const) for (const s of x < 0.01 ? [1] : [-1, 1]) puff(k, s * x, y, z, r, 0, 7);
      // A storm cloud sits on his head like a crown.
      for (let i = 0; i < 9; i++) puff(k, Math.sin(i * 0.698) * 0.066, 0.055 + (i % 2) * 0.014, Math.cos(i * 0.698) * 0.064 - 0.008, 0.032 + (i % 3) * 0.003, 0.95);
      puff(k, 0.012, 0.088, -0.004, 0.05, 0.8);
      // Long hair at the back.
      for (const [x, y, z, r] of [[0, -0.02, -0.062, 0.038], [0.042, -0.015, -0.045, 0.034], [0, -0.07, -0.064, 0.038]] as const) for (const s of x === 0 ? [1] : [-1, 1]) puff(k, s * x, y, z, r, 0.1);
    });
  },
  trunk(k, m, dress) {
    const { waist, chest, shoulder } = m;
    const hem = waist.y - 0.165;
    // A pleated kilt with a pale border.
    const pleat = (r: number, y: number, deep: number): V3[] => Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; const f = r * (1 + (i % 2 ? deep : 0)); return [Math.sin(a) * f * waist.w, y, Math.cos(a) * f * waist.h * 1.08]; });
    k.add(sheet([pleat(1.5, hem, 0.09), pleat(1.46, hem + 0.024, 0.085), pleat(1.2, waist.y - 0.05, 0.03), pleat(1.0, waist.y + 0.005, 0)], 0.006), (_x, y) => (y < hem + 0.02 ? 0xb9c8e6 : NAVY), { crisp: true });
    k.add(sweep(flow([[0, waist.y - 0.03, 0, waist.w * 0.98, waist.h * 0.98], [0, waist.y + 0.05, 0.004, waist.w * 1.02, waist.h], [0, chest.y, 0.008, chest.w, chest.h * 1.02], [0, shoulder.y - 0.005, 0, chest.w * 1.02, chest.h * 0.95], [0, shoulder.y + 0.055, 0, chest.w * 0.62, chest.h * 0.7], [0, shoulder.y + 0.11, 0.02, 0.062, 0.06]], 11), { sides: 14, ends: ["open", "open"], square: 2.4 }), (_x, _y, _z, n) => blend(DARK, SKIN, 0.75 + n.z * 0.4));
    both((s) => {
      k.add(shape.ball(0.084, 7), SKIN, { x: s * 0.08, y: chest.y + 0.035, z: 0.098, s: [1.1, 0.74, 0.55], rz: s * 0.12 });
      for (const y of [0.52, 0.562]) k.add(shape.ball(0.034, 6), SKIN, { x: s * 0.034, y, z: 0.112 + (y - 0.52) * 0.3, s: [1, 0.68, 0.5] });
    });
    k.add(sweep([-0.032, 0.03].map((d) => ({ at: [0, waist.y + d, 0.002] as V3, w: waist.w * 1.12, h: waist.h * 1.15 })), { sides: 14, ends: [0, 0], square: 2.4 }), dress.belt);
    k.add(plate([[-0.036, -0.032], [0.036, -0.032], [0.042, 0], [0.036, 0.032], [-0.036, 0.032], [-0.042, 0]], 0.02, 0.006), GOLD, { y: waist.y, z: waist.h * 1.18, shine: 0.8 });
  },
  hand(k, _m, at, from) {
    // Broad leather bracers with gold rims.
    const back = (t: number): V3 => [at[0] + (from[0] - at[0]) * t, at[1] + (from[1] - at[1]) * t, at[2] + (from[2] - at[2]) * t];
    k.add(sweep([{ at: back(0.68), w: 0.07 }, { at: back(0.26), w: 0.056 }], { sides: 10, ends: [0, 0] }), LEATHER);
    for (const [t, w] of [[0.68, 0.074], [0.28, 0.06]] as const) k.add(sweep([{ at: back(t + 0.04), w }, { at: back(t - 0.05), w }], { sides: 10, ends: [0, 0] }), GOLD, { shine: 0.7 });
    if (at[0] < 0) closed(k, at, [0, 1, 0], [-0.5, 0, 0.87], [0.87, 0, 0.5]);
    else closed(k, at, [-0.45, 0, 0.89], [0.62, -0.72, 0.31], [-0.64, -0.69, -0.33]);
  },
  foot(k, m, ankle, knee, dress) {
    const [x, y, z] = ankle;
    k.add(sweep([{ at: [x, y - 0.02, z], w: 0.056 }, { at: [(x + knee[0]) / 2, (y + knee[1]) / 2, (z + knee[2]) / 2 - 0.006], w: 0.068 }, { at: [knee[0], knee[1] - 0.03, knee[2]], w: 0.074 }], { sides: 10, ends: ["open", 0] }), dress.boots);
    k.add(sweep([{ at: [knee[0], knee[1] - 0.06, knee[2]], w: 0.082 }, { at: [knee[0], knee[1] - 0.018, knee[2]], w: 0.086 }], { sides: 10, ends: [0, 0] }), 0xd8dfee);
    k.add(sweep([{ at: knee, w: 0.062 }, { at: [knee[0], knee[1] + 0.02, knee[2]], w: 0.062 }], { sides: 9, ends: [0.02, 0.02] }), SKIN);
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.25 }, () => k.add(sweep([{ at: [0, 0.042, -0.062], w: 0.046, h: 0.04 }, { at: [0, 0.05, 0.01], w: 0.06, h: 0.05 }, { at: [0, 0.034, 0.085], w: 0.062, h: 0.034 }, { at: [0, 0.028, 0.115], w: 0.046, h: 0.025 }], { sides: 10, ends: [0.014, 0.014], square: 2.7 }), shade(dress.boots, 0.86)));
  },
};

/** A flat zigzag of lightning with a white heart; `thick` runs along z. */
function bolt(k: Kit): void {
  const line: readonly (readonly [x: number, y: number, w: number])[] = [[-0.05, -0.36, 0.004], [0.04, -0.17, 0.034], [-0.045, -0.12, 0.038], [0.035, 0.08, 0.045], [-0.05, 0.12, 0.045], [0.055, 0.4, 0.004]];
  const shapeOf = (f: number): [number, number][] => [...line.map(([x, y, w]): [number, number] => [x + w * f, y - w * f * 0.35]), ...[...line].reverse().map(([x, y, w]): [number, number] => [x - w * f, y + w * f * 0.35])];
  k.add(plate(shapeOf(1), 0.034, 0.008), BOLT, { glow: true });
  k.add(plate(shapeOf(0.42), 0.046), 0xffffff, { glow: true });
  for (const [x, y, z, a] of [[0.09, -0.06, 0.02, 0.9], [-0.1, 0.03, 0.02, -0.8], [0.1, 0.2, -0.01, -0.5], [-0.09, 0.26, 0.01, 0.8]] as const) k.add(shape.cone(0.011, 0.085, 3), 0xfff3a0, { x, y, z, rz: a, glow: true });
}

const KIT: EquipmentSet = {
  gait: {
    walk: "march",
    strike: "chop",
    shoot: "cast",
    stride: 0.8,
    own: {
      // Back behind the ear, a step, and away it goes; the next bolt grows in his fist.
      shoot: (p) => {
        const arm = curve(p, [[0, 0], [LOOSE * 0.72, -0.75], [LOOSE + 0.03, 1.15], [0.62, 1.25], [1, 0]]);
        const turn = curve(p, [[0, 0], [LOOSE * 0.72, -0.6], [LOOSE + 0.03, 0.55], [0.62, 0.6], [1, 0]]);
        const lean = curve(p, [[0, 0], [LOOSE * 0.72, -0.18], [LOOSE + 0.03, 0.26], [0.62, 0.24], [1, 0]]);
        return {
          body: { rx: lean, z: curve(p, [[0, 0], [LOOSE, 0.05], [0.65, 0.05], [1, 0]]) },
          chest: { ry: turn },
          head: { ry: -turn * 0.85, rx: -lean * 0.6 },
          armR: { rx: arm },
          foreR: { rx: curve(p, [[0, 0], [LOOSE * 0.72, -0.4], [LOOSE + 0.03, 0.3], [1, 0]]) },
          weapon: { rx: curve(p, [[0, 0], [LOOSE * 0.72, 0.9], [LOOSE + 0.03, 0], [1, 0]]), s: curve(p, [[0, 1], [LOOSE * 0.8, 1.3], [LOOSE, 1.2], [LOOSE + 0.02, 0], [0.72, 0], [1, 1]]) },
          armL: { rx: curve(p, [[0, 0], [LOOSE * 0.72, -1], [LOOSE + 0.05, 0.4], [1, 0]]) },
          legL: { rx: -lean * 2 },
          legR: { rx: lean * 1.8 },
        };
      },
    },
  },
  stance: { twist: -0.2, handR: [-0.52, 0.4, 0.42], handL: [0.42, -0.62, 0.42], elbowR: [-1, -0.8, 0.1], elbowL: [1, -0.3, -0.6], feet: { left: 0.06, right: -0.06 } },
  dress: () => ({ sleeve: SKIN, cuff: SKIN }),
  covers: "none",
  chest(k, f) {
    const { m, banner } = f;
    // The cloak in the owner's colour under a collar of cloud, and a strap with a gold clasp.
    drape(k, { y: m.shoulder.y + 0.045, end: 0.13, top: 0.195, hem: 0.3, z: 0.14, back: 0.175, wrap: [0.05, 0.12], folds: 5, depth: 0.02, colour: banner, trim: 0xdfe8f8, edge: 0.06 });
    for (const [x, y, z, r] of [[0, 0.075, -0.1, 0.06], [0.085, 0.07, -0.09, 0.058], [0.16, 0.06, -0.05, 0.055], [0.205, 0.062, 0.015, 0.05]] as const) for (const s of x === 0 ? [1] : [-1, 1]) puff(k, s * x, m.shoulder.y + y, z, r, 0.15);
    const strap = (d: number): V3[] => [[-0.15, m.shoulder.y + 0.03 + d, 0.075], [-0.095, m.chest.y + 0.07 + d, 0.142], [0.0, m.chest.y - 0.005 + d, 0.147], [0.09, m.waist.y + 0.06 + d, 0.118], [0.135, m.waist.y + 0.015 + d, 0.06]];
    k.add(sheet([strap(-0.02), strap(0.02)], 0.008), banner);
    k.add(lathe([[0.034, 0], [0.026, 0.014]], 10, { ends: ["open", 0.004] }), GOLD, { x: -0.045, y: m.chest.y + 0.032, z: 0.146, rx: Math.PI / 2, shine: 0.8 });
  },
  weapon: (k) => k.group({ s: 1 / 1.45, rx: 0.25, rz: 0.12, ry: 0.25 }, () => bolt(k)),
};

export const stormGiant: Finished = { gait: KIT.gait, build: (k: Kit, banner: number) => soldier(k, GIANT, KIT, banner) };

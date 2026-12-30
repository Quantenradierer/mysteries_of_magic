// Minotaurs (docs/art/models-3d.md, D): giants with the head of a bull, a great axe with two blades and a tall shield.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Pose } from "../rig";
import { dome, lathe, sheet, sweep, type V3 } from "../shapes";
import { belt, hoof, inHead, mix, NONE, ragged, tail } from "./body";
import type { Finished } from "./finished";
import { baldric, strapped } from "./sets";
import { both, cap, DARK_STEEL, type EquipmentSet, fist, GOLD, LEATHER, type Race, shade, soldier, STEEL } from "./soldier";
import { axe } from "./war-gear";

const HIDE = 0x96603c;
const MANE = 0x5d3d2c;
const MUZZLE = 0xd2a988;
const HORN = 0xf4e9cc;

const RACE: Race = {
  m: {
    unit: 1.55,
    hip: { x: 0.088, y: 0.337 },
    thigh: 0.147,
    shin: 0.132,
    shoulder: { x: 0.2, y: 0.625, z: 0.03 },
    upper: 0.148,
    fore: 0.146,
    head: { y: 0.735, z: 0.115, r: 0.098 },
    chest: { y: 0.545, w: 0.19, h: 0.142 },
    waist: { y: 0.4, w: 0.118, h: 0.096 },
    arm: 2.2,
    leg: 2.15,
    lean: 0.03,
  },
  skin: HIDE,
  cloth: { legs: MANE, boots: MANE, belt: 0x6b4527 },
  wears: { sleeve: HIDE, cuff: HIDE },
  gear: { steel: 0x9fa3a8, darkSteel: 0x74706e, gold: 0xd09a44, wood: 0x7d5232 },

  head(k, m) {
    inHead(k, m, () => {
      // A broad skull, a square muzzle with a ring through the nose.
      k.add(sweep([{ at: [0, -0.076, -0.02], w: 0.05, h: 0.056 }, { at: [0, -0.036, 0], w: 0.066, h: 0.068 }, { at: [0, 0.014, 0], w: 0.073, h: 0.07 }, { at: [0, 0.052, -0.002], w: 0.06, h: 0.058 }], { sides: 11, ends: ["open", 0.014], square: 2.4 }), HIDE);
      k.add(sweep([{ at: [0, 0.008, 0.032], w: 0.056, h: 0.05 }, { at: [0, -0.016, 0.082], w: 0.043, h: 0.038 }, { at: [0, -0.034, 0.124], w: 0.045, h: 0.036 }, { at: [0, -0.04, 0.146], w: 0.036, h: 0.026 }], { sides: 10, ends: ["open", 0.01], square: 2.7 }), (_x, _y, z) => (z > 0.1 ? MUZZLE : HIDE));
      k.add(sweep([{ at: [0, -0.056, 0.03], w: 0.04, h: 0.026 }, { at: [0, -0.072, 0.09], w: 0.034, h: 0.018 }, { at: [0, -0.072, 0.128], w: 0.026, h: 0.013 }], { sides: 8, ends: ["open", 0.008] }), shade(MUZZLE, 0.86));
      k.add(shape.ring(0.022, 0.0052), GOLD, { y: -0.066, z: 0.156, rx: -0.2, shine: 0.8 });
      // A tuft between the horns.
      k.add(ragged(sweep([{ at: [0, 0.018, 0.02], w: 0.05, h: 0.056 }, { at: [0, 0.056, 0.012], w: 0.056, h: 0.058 }, { at: [0, 0.084, -0.004], w: 0.036, h: 0.042 }], { sides: 10, ends: ["open", 0.012] }), 10, -0.02), MANE, { facet: true });
      both((s) => {
        k.add(shape.rock(0.0125), 0x3a1f18, { x: s * 0.022, y: -0.024, z: 0.147, s: [0.9, 0.8, 0.7] });
        k.add(shape.rock(0.0145), 0xffb52e, { x: s * 0.052, y: 0.012, z: 0.05, s: [0.7, 0.85, 1], glow: true });
        k.add(shape.box(0.006, 0.018, 0.01), 0x24120c, { x: s * 0.059, y: 0.012, z: 0.056, ry: s * 0.6 });
        k.add(sweep([{ at: [s * 0.024, 0.024, 0.078], w: 0.01 }, { at: [s * 0.05, 0.034, 0.062], w: 0.014 }, { at: [s * 0.07, 0.034, 0.026], w: 0.007 }], { sides: 5, ends: [0.004, 0.004], side: [0, 1, 0] }), MANE);
        // Ears below the horns, the horns out, forward and up.
        k.add(sweep([{ at: [s * 0.062, 0.014, -0.012], w: 0.018, h: 0.01 }, { at: [s * 0.1, 0.002, -0.022], w: 0.025, h: 0.01 }, { at: [s * 0.142, -0.022, -0.026], w: 0.002 }], { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), shade(HIDE, 0.88));
        k.add(sweep([{ at: [s * 0.044, 0.05, -0.006], w: 0.031 }, { at: [s * 0.098, 0.068, 0.0], w: 0.031 }, { at: [s * 0.15, 0.078, 0.022], w: 0.026 }, { at: [s * 0.182, 0.116, 0.052], w: 0.019 }, { at: [s * 0.18, 0.172, 0.07], w: 0.001 }], { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), (x) => (Math.abs(x) > 0.17 ? 0x6b5a4c : HORN), { shine: 0.35 });
        k.add(sweep([{ at: [s * 0.062, 0.056, -0.004], w: 0.036 }, { at: [s * 0.078, 0.062, -0.002], w: 0.036 }], { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.7 });
      });
    });
  },
  trunk(k, m) {
    const { waist, chest, shoulder, unit, lean = 0 } = m;
    k.add(sweep([{ at: [0, waist.y - 0.075, 0], w: waist.w * 1.18, h: waist.h * 1.15 }, { at: [0, waist.y, 0], w: waist.w, h: waist.h }, { at: [0, waist.y + 0.07, 0.012], w: waist.w * 1.26, h: waist.h * 1.2 }, { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h }, { at: [0, shoulder.y, lean], w: chest.w * 1.0, h: chest.h * 0.94 }, { at: [0, shoulder.y + 0.06, lean * 1.5], w: 0.09, h: 0.088 }], { sides: 13, ends: ["open", 0.01], square: 2.3 }), HIDE);
    both((s) => {
      k.add(shape.ball(0.085, 8), shade(HIDE, 1.1), { x: s * chest.w * 0.45, y: chest.y + 0.022, z: chest.h * 0.76 + lean, s: [1.05, 0.68, 0.4] });
      for (const i of [0, 1]) k.add(shape.ball(0.034, 6), shade(HIDE, 1.08), { x: s * 0.036, y: waist.y + 0.05 + i * 0.047, z: waist.h * 1.04 + 0.016 + i * 0.024, s: [1, 0.68, 0.4] });
    });
    // The hump: a mane over neck and shoulders, down the back.
    const n = 12;
    k.add(ragged(sweep([{ at: [0, shoulder.y - 0.05, -0.012], w: chest.w * 1.08, h: chest.h * 1.12 }, { at: [0, shoulder.y + 0.03, -0.004], w: chest.w * 0.98, h: chest.h * 1.05 }, { at: [0, shoulder.y + 0.092, 0.016], w: 0.112, h: 0.108 }, { at: [0, shoulder.y + 0.14, 0.05], w: 0.068, h: 0.066 }], { sides: n, ends: ["open", "open"] }), n, 0.05), (_x, y) => (y < shoulder.y - 0.01 ? shade(MANE, 0.88) : MANE), { facet: true });
    // Tufts of it stand up along the spine.
    for (const [y, z, h] of [[shoulder.y + 0.13, -0.035, 0.13], [shoulder.y + 0.07, -0.1, 0.15], [shoulder.y - 0.01, -0.155, 0.14]] as const) k.add(shape.cone(0.042, h, 5), MANE, { y, z: z + lean, rx: -2.1, s: [0.8, 1, 1.1] });
    belt(k, m, 0x6b4527, 13);
    k.add(lathe([[0.034, 0], [0.03, 0.014], [0.012, 0.02]], 8, { ends: ["open", 0.002] }), GOLD, { y: waist.y, z: waist.h * 1.04, rx: Math.PI / 2, s: unit / 1.55, shine: 0.7 });
  },
  hand(k, m, at, from) {
    fist(k, shade(HIDE, 0.86), 0.031 * m.unit, at, 8);
    // Broad bracers of leather, bound with iron at both ends.
    const w = 0.0335 * m.arm;
    k.add(sweep([{ at: mix(from, at, 0.4), w: w * 1.0 }, { at: mix(from, at, 0.52), w: w * 0.98 }, { at: mix(from, at, 0.74), w: w * 0.86 }, { at: mix(from, at, 0.84), w: w * 0.84 }], { sides: 9, ends: ["open", "open"] }), (x, y, z) => { const along = [at[0] - from[0], at[1] - from[1], at[2] - from[2]] as const; const t = ((x - from[0]) * along[0] + (y - from[1]) * along[1] + (z - from[2]) * along[2]) / Math.hypot(...along) ** 2; return t < 0.53 || t > 0.75 ? STEEL : LEATHER; }, { crisp: true });
  },
  foot: (k, m, ankle, knee) => hoof(k, m, ankle, knee, MANE, 0x4a3a32),
  extra(k, m) {
    const y = m.waist.y - 0.03;
    tail(k, [[0, y, -0.09], [0, y - 0.02, -0.15], [0.01, y - 0.09, -0.19], [0.02, y - 0.17, -0.2], [0.03, y - 0.23, -0.215]], 0.019, HIDE);
  },
};

/** The axe goes right up and comes down with the whole weight; the shield swings out of its way. */
function cleave(p: number): Pose {
  const arm = curve(p, [[0, 0], [0.38, -1.5], [0.57, 0.35], [0.74, 0.4], [1, 0]]);
  const blade = curve(p, [[0, 0], [0.38, -0.35], [0.57, 1.45], [0.74, 1.5], [1, 0]]);
  const turn = curve(p, [[0, 0], [0.38, -0.55], [0.57, 0.6], [0.74, 0.55], [1, 0]]);
  const lean = curve(p, [[0, 0], [0.38, -0.16], [0.57, 0.3], [0.74, 0.27], [1, 0]]);
  return {
    body: { rx: lean, y: curve(p, [[0, 0], [0.42, 0.045], [0.57, -0.005], [1, 0]]) },
    chest: { ry: turn },
    head: { ry: -turn * 0.8, rx: curve(p, [[0, 0], [0.38, 0.1], [0.57, 0.22], [1, 0]]) },
    armR: { rx: arm },
    weapon: { rx: blade - arm - lean },
    armL: { rx: lean, ry: curve(p, [[0, 0], [0.38, 0.35], [0.6, -0.1], [1, 0]]) },
    legL: { rx: -lean * 1.8 },
    legR: { rx: lean * 1.5 },
    tail: { rx: -lean },
  };
}

const SET: EquipmentSet = {
  gait: { walk: "march", strike: "chop", stride: 0.85, own: { strike: cleave } },
  stance: { twist: -0.2, handR: [-0.3, -0.34, 0.72], handL: [0.02, -0.5, 0.72], elbowR: [-1, -0.7, -0.4], elbowL: [1, -0.5, 0], feet: { left: 0.07, right: -0.06 } },
  dress: () => ({}),
  covers: "none",
  head: NONE,
  chest(k, f) {
    const { m } = f;
    baldric(k, f, LEATHER);
    // One iron shoulder, on the side of the axe.
    k.group({ x: -m.shoulder.x * 1.06, y: m.shoulder.y + 0.02, z: 0.0, rz: 0.4 }, () => {
      k.add(cap(0.104, 0.1, 9), STEEL, { shine: 0.8 });
      k.add(lathe([[0.104, -0.05], [0.109, -0.036], [0.103, -0.018]], 9, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.6 });
      k.add(shape.cone(0.024, 0.085, 6), HORN, { y: 0.115, shine: 0.3 });
    });
  },
  leg(k, f, side) {
    // A kilt of the owner's colour in two halves, each with its thigh.
    const { waist } = f.m;
    const long = 0.165;
    k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (waist.y - y) / long)) * 0.8, () => {
      const row = (t: number, zig = t === 1): V3[] => [0, 0.5, 1.05, 1.6, 2.2, 2.7, Math.PI].map((a, i) => [side * Math.sin(a) * waist.w * (1.08 + t ** 0.6 * 0.74), waist.y - 0.008 - t * long + (zig && i % 2 ? 0.028 : 0), Math.cos(a) * waist.h * (1.1 + t ** 0.6 * 0.85)]);
      const rows = [row(1), row(0.55), row(0)];
      k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.004), f.banner);
      // A band of gold along its edge.
      const hem = [row(1.0), row(0.89, true)].map((r) => r.map(([x, y, z]): V3 => [x * 1.02, y, z * 1.02]));
      k.add(sheet(side > 0 ? hem : hem.map((r) => r.reverse()), 0), GOLD, { shine: 0.5 });
    });
  },
  weapon: (k) => k.group({ rx: 0.16, rz: 0.07 }, () => k.group({ ry: 1.3 }, () => axe(k, { side: "both", long: 0.33, foot: -0.2, s: 1.1, thick: 0.0145 }))),
  left(k, f) {
    // A tall shield of planks, bound with iron, a bull's horns on it.
    const outline: [number, number][] = [[0, -0.15], [0.062, -0.122], [0.09, -0.05], [0.096, 0.05], [0.086, 0.12], [0.046, 0.134], [0, 0.124], [-0.046, 0.134], [-0.086, 0.12], [-0.096, 0.05], [-0.09, -0.05], [-0.062, -0.122]];
    strapped(k, f, 0.42, -0.25, () => {
      k.add(dome(outline.map(([x, y]) => [x * 1.1, y * 1.07]), 0.036, 0.013, 2), STEEL, { shine: 0.7, z: -0.005 });
      k.add(dome(outline.map(([x, y]) => [x * 0.93, y * 0.93]), 0.036, 0.008), f.banner, { z: 0.006 });
      k.add(lathe([[0.03, 0], [0.026, 0.014], [0.01, 0.024]], 8, { ends: ["open", 0.003] }), STEEL, { z: 0.038, rx: Math.PI / 2, shine: 0.85 });
      both((s) => {
        const on = (x: number, y: number): V3 => [s * x, y, 0.047 - (x * x + y * y) * 1.6];
        k.add(sweep([{ at: on(0.018, 0.012), w: 0.013 }, { at: on(0.05, 0.022), w: 0.0125 }, { at: on(0.068, 0.056), w: 0.009 }, { at: on(0.058, 0.09), w: 0.001 }], { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), HORN);
      });
      for (const [x, y] of [[0, 0.1], [0.07, -0.06], [-0.07, -0.06], [0, -0.115]] as const) k.add(shape.rock(0.009), GOLD, { x, y, z: 0.043 - (x * x + y * y) * 1.6, shine: 0.7 });
    });
  },
};

export const minotaurs: Finished = { gait: SET.gait, build: (k: Kit, banner) => soldier(k, RACE, SET, banner) };

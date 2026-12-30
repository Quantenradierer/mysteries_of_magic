// The angel and the arch angel (docs/art/models-3d.md, E, Life): winged people built on the soldier's body. The angel is
// white and silver in a long gown, with two wings; the arch angel larger, in gold plate, with four and a burning sword.
import { type Kit, shape } from "../kit";
import { add, curve, envelope, poseOf, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { brow, eye, inHead, neck, skull } from "./body";
import { featherWing } from "./feathers";
import { HUMAN } from "./human";
import { tone } from "./pelt";
import { both, cap, type EquipmentSet, fist, GOLD, type Measures, type Race, shade, soldier } from "./soldier";

const SKIN = 0xe8b88e;
const HAIR = 0x8a5630;
const WHITE = 0xf4f3ee;
const SILVER = 0xc3cedb;
const PLATE = 0xe9b64a;
const DEEP = 0xc48a2c;
const HALF = Math.PI / 2;

/** The measures of a human grown by `f`, the head and the hands a little less slender. */
function grown(f: number, broad = 1): Measures {
  const { m } = HUMAN;
  return {
    unit: f,
    hip: { x: m.hip.x * f, y: m.hip.y * f },
    thigh: m.thigh * f,
    shin: m.shin * f,
    shoulder: { x: m.shoulder.x * f * broad, y: m.shoulder.y * f },
    upper: m.upper * f,
    fore: m.fore * f,
    head: { y: m.head.y * f, z: m.head.z * f, r: m.head.r * f * 1.04 },
    chest: { y: m.chest.y * f, w: m.chest.w * f * broad, h: m.chest.h * f * broad },
    waist: { y: m.waist.y * f, w: m.waist.w * f, h: m.waist.h * f },
    arm: f * broad,
    leg: f,
  };
}

/** A stern young face; the hair falls to the shoulders if `long`. */
function face(k: Kit, m: Measures, long: boolean): void {
  inHead(k, m, () => {
    skull(k, SKIN, 14);
    neck(k, SKIN);
    k.add(shape.cone(0.0125, 0.036, 5), shade(SKIN, 0.95), { y: -0.014, z: 0.067, rx: -0.3 });
    k.add(shape.box(0.026, 0.005, 0.008), 0x9c5f49, { y: -0.046, z: 0.053 });
    both((s) => {
      eye(k, s, [0.026, 0.001, 0.0585], 0x2a2730, 0.0125);
      brow(k, s, shade(HAIR, 0.8), 0.18);
      k.add(shape.rock(0.014), shade(SKIN, 0.93), { x: s * 0.066, y: -0.01, s: [0.6, 1.2, 0.9] });
      // Locks parted over the brow.
      k.add(sweep([{ at: [0, 0.074, 0.05], w: 0.012, h: 0.016 }, { at: [s * 0.036, 0.062, 0.057], w: 0.018, h: 0.02 }, { at: [s * 0.066, 0.026, 0.034], w: 0.016, h: 0.018 }, { at: [s * 0.074, -0.02, 0.012], w: 0.012, h: 0.014 }], { sides: 6, ends: [0.005, 0.008], side: [0, 0, 1] }), shade(HAIR, 1.14));
      if (long) k.add(sweep([{ at: [s * 0.066, 0.01, -0.006], w: 0.02, h: 0.026 }, { at: [s * 0.076, -0.05, -0.012], w: 0.022, h: 0.028 }, { at: [s * 0.082, -0.105, -0.006], w: 0.018, h: 0.022 }, { at: [s * 0.07, -0.142, 0.012], w: 0.006, h: 0.008 }], { sides: 6, ends: [0.004, 0.006] }), HAIR);
    });
    k.add(sweep([...(long ? [{ at: [0, -0.15, -0.056] as V3, w: 0.05, h: 0.018 }, { at: [0, -0.1, -0.05] as V3, w: 0.07, h: 0.03 }] : []), { at: [0, -0.055, -0.026], w: long ? 0.07 : 0.052, h: 0.04 }, { at: [0, -0.02, -0.02], w: 0.0695, h: 0.053 }, { at: [0, 0.03, -0.01], w: 0.076, h: 0.07 }, { at: [0, 0.064, -0.006], w: 0.063, h: 0.066 }, { at: [0, 0.086, -0.006], w: 0.03, h: 0.034 }], { sides: 12, ends: [0.006, 0.006] }), HAIR);
  });
}

/** A long skirt cut into folds; it trails in flight as the part `tail`. */
function gown(k: Kit, m: Measures, hem: number, colour: number, trim: number, wide = 1.95, soft = false): void {
  const top = m.waist.y + 0.006;
  const long = top - hem;
  const n = 18;
  const row = (t: number, grow = 0): V3[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * TAU;
      const r = (1 + (wide - 1) * t ** 0.75) * (1 + (i % 2 ? 1 : -1) * 0.055 * t) + grow;
      return [Math.sin(a) * m.waist.w * r, top - t * long, Math.cos(a) * m.waist.h * r * (1 + t * 0.16)];
    });
  k.part("tail", [0, top, 0], () => k.soft((_x, y) => ((top - y) / long) * 1.25, () => {
    if (!soft) return void k.add(sheet([1, 0.93, 0.55, 0.2, 0].map((t) => row(t)), 0), (_x, y) => (y < hem + long * 0.08 ? trim : colour), { crisp: true });
    // Blue shade gathers in the depth of the folds.
    const fold = (x: number, z: number): number => 0.5 - Math.cos((Math.atan2(x / m.waist.w, z / m.waist.h) / TAU) * n * Math.PI) * 0.5;
    k.add(sheet([1, 0.93].map((t) => row(t)), 0), trim, { shine: 0.4 });
    k.add(sheet([0.93, 0.7, 0.45, 0.2, 0].map((t) => row(t)), 0), (x, y, z) => tone(colour, 0xa9bcdc, (1 - fold(x, z)) * ((top - y) / long) * 1.1));
  }));
}

/** A strip of cloth down the front of the gown (or, `side` -1, down its back) in the owner's colour. */
function strip(k: Kit, m: Measures, hem: number, colour: number, trim: number, side: 1 | -1, wide: number): void {
  const top = m.waist.y;
  const row = (t: number, half: number, out: number): V3[] => [-1, 0, 1].map((x) => [side * x * half * (0.8 + t * 0.3), top - t * (top - hem) - (x === 0 && t === 1 ? 0.028 : 0), side * (m.waist.h * (1.06 + 0.98 * t ** 0.75 * (1 + t * 0.16)) + 0.012 + out)]);
  const rows = (half: number, out: number, end: number): V3[][] => [end, end * 0.66, end * 0.3, 0].map((t) => row(t, half, out));
  k.soft((_x, y) => ((top - y) / (top - hem)) * 1.1, () => {
    k.add(sheet(rows(wide, 0, 1), 0.004), trim, { shine: 0.4 });
    k.add(sheet(rows(wide * 0.74, 0.005, 0.93), 0.003), colour);
  });
}

const open = (k: Kit, m: Measures, at: V3, from: V3): void => {
  // A bare hand held open: palm, four fingers and a thumb along the forearm.
  const way = [0, 1, 2].map((i) => at[i]! - from[i]!) as unknown as V3;
  const len = Math.hypot(...way);
  const u = m.unit;
  const to = (d: number, x: number, z = 0): V3 => [at[0] + (way[0] / len) * d * u + x * u, at[1] + (way[1] / len) * d * u, at[2] + (way[2] / len) * d * u + z * u];
  k.add(sweep([{ at: to(-0.026, 0), w: 0.018 * u }, { at: to(0, 0), w: 0.029 * u, h: 0.018 * u }, { at: to(0.022, 0), w: 0.03 * u, h: 0.015 * u }], { sides: 8, ends: [0.004, 0.006] }), SKIN);
  for (let i = 0; i < 4; i++) k.add(sweep([{ at: to(0.018, (i - 1.5) * 0.0145), w: 0.0085 * u }, { at: to(0.052 - Math.abs(i - 1.4) * 0.006, (i - 1.5) * 0.019, 0.004), w: 0.007 * u }], { sides: 5, ends: ["open", 0.004] }), SKIN);
  k.add(sweep([{ at: to(-0.004, -0.02), w: 0.01 * u }, { at: to(0.022, -0.046, 0.01), w: 0.0075 * u }], { sides: 5, ends: [0.004, 0.005] }), SKIN);
};

// ---- The angel ----

const ANGEL: Race = {
  ...HUMAN,
  m: grown(1.27),
  skin: SKIN,
  cloth: { legs: WHITE, boots: SILVER, belt: SILVER },
  head: (k, m) => face(k, m, true),
  trunk(k, m) {
    const { waist, chest, shoulder, unit: u } = m;
    k.add(sweep([{ at: [0, waist.y - 0.02, 0], w: waist.w * 1.06, h: waist.h * 1.06 }, { at: [0, waist.y + 0.01, 0], w: waist.w, h: waist.h }, { at: [0, waist.y + 0.05, 0.002], w: chest.w * 0.94, h: chest.h * 0.98 }, { at: [0, chest.y + 0.01, 0.004], w: chest.w, h: chest.h * 1.06 }, { at: [0, shoulder.y + 0.006, 0], w: chest.w * 0.97, h: chest.h * 0.88 }, { at: [0, shoulder.y + 0.038 * u, 0], w: 0.042 * u, h: 0.038 * u }], { sides: 14, ends: ["open", "open"], square: 2.3 }), WHITE);
    // A short breastplate of silver over the gown.
    k.add(sweep([{ at: [0, waist.y + 0.028, 0.002], w: chest.w * 0.93, h: chest.h * 1.05 }, { at: [0, chest.y + 0.012, 0.006], w: chest.w * 1.05, h: chest.h * 1.16 }, { at: [0, shoulder.y - 0.012, 0.004], w: chest.w * 0.99, h: chest.h * 1.02 }], { sides: 14, ends: ["open", "open"], square: 2.3 }), SILVER, { shine: 0.85 });
    k.add(lathe([[1.0, -0.018], [1.08, -0.006], [1.08, 0.008], [1, 0.02]], 14, { square: 2.3, ends: ["open", "open"] }), SILVER, { y: waist.y, s: [waist.w * 1.06, 1, waist.h * 1.08], shine: 0.8 });
  },
  hand: (k, m, at, from) => (at[0] > 0 ? open(k, m, at, from) : fist(k, SKIN, 0.031 * m.unit, at, 8)),
  foot(k, m, ankle) {
    // A bare foot in a silver sandal, under the hem.
    const [x, y, z] = ankle;
    const u = m.unit;
    k.add(sweep([{ at: [x, y - 0.014 * u, z], w: 0.022 * u }, { at: [x, y + 0.05 * u, z], w: 0.026 * u }], { sides: 7, ends: ["open", "open"] }), SKIN);
    k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.2, s: u }, () => k.add(sweep([{ at: [0, 0.022, -0.028], w: 0.02, h: 0.019 }, { at: [0, 0.024, 0.004], w: 0.026, h: 0.023 }, { at: [0, 0.014, 0.052], w: 0.028, h: 0.013 }], { sides: 8, ends: [0.008, 0.012], square: 2.5 }), (_x, py, pz) => (py < 0.01 || (pz > 0.005 && pz < 0.035) ? SILVER : SKIN)));
  },
  extra(k, m, _dress, twist) {
    k.group({ ry: twist * 0.7 }, () => both((s) => featherWing(k, s, s > 0 ? ["wingL", "tipL"] : ["wingR", "tipR"], { root: [0.045, m.shoulder.y - 0.035, -m.chest.h - 0.008], size: 1.08, long: 0xf7f8f8, short: 0xffffff, tip: 0xc9d6e6 })));
  },
};

const ANGEL_KIT: EquipmentSet = {
  gait: { walk: "hover", strike: "slash" },
  stance: { twist: -0.12, handR: [-0.5, -0.3, 0.58], handL: [0.62, -0.42, 0.5], elbowR: [-0.8, -0.6, -0.3], elbowL: [0.6, -0.6, -0.5], feet: { left: 0.016, right: -0.012 } },
  dress: () => ({ sleeve: WHITE, cuff: WHITE }),
  covers: "none",
  robe: true,
  wide: true,
  head(k, f) {
    inHead(k, f.m, () => {
      k.add(lathe([[0.079, 0.03], [0.082, 0.037], [0.079, 0.045]], 14, { ends: ["open", "open"] }), SILVER, { z: -0.006, shine: 0.9 });
      k.add(shape.gem(0.013), f.banner, { y: 0.039, z: 0.077, s: [0.8, 1.2, 0.5], shine: 0.5 });
      // The halo is one thin ring of light.
      k.add(shape.ring(0.066, 0.0075), 0xfff0b0, { y: 0.136, z: -0.016, rx: HALF - 0.14, glow: true });
    });
  },
  chest(k, { m, banner }) {
    both((s) => k.add(cap(0.05 * m.unit, 0.042 * m.unit, 10), SILVER, { x: s * m.shoulder.x * 1.02, y: m.shoulder.y + 0.012, rz: -s * 0.35, shine: 0.85 }));
    k.add(plate([[0, -0.032], [0.022, 0], [0, 0.032], [-0.022, 0]], 0.012, 0.003), banner, { y: m.chest.y + 0.018, z: m.chest.h * 1.2, shine: 0.3 });
  },
  weapon(k) {
    // A long slender sword, plain and bright.
    k.group({ rx: 0.26, rz: 0.16 }, () => {
      k.add(sweep([{ at: [0, 0.045, 0], w: 0.025, h: 0.009 }, { at: [0, 0.34, 0], w: 0.0205, h: 0.0075 }, { at: [0, 0.42, 0], w: 0.002, h: 0.002 }], { sides: 4 }), 0xd9e4ef, { facet: true, shine: 0.95 });
      k.add(sweep([{ at: [-0.062, 0.052, 0], w: 0.009 }, { at: [0, 0.037, 0], w: 0.013 }, { at: [0.062, 0.052, 0], w: 0.009 }], { sides: 6, ends: [0.006, 0.006], side: [0, 0, 1] }), SILVER, { shine: 0.85 });
      k.add(lathe([[0.0115, -0.05], [0.0115, 0.034]], 7), 0x8793a6);
      k.add(shape.ball(0.017, 8), SILVER, { y: -0.058, shine: 0.85 });
    });
  },
};

export function angel(k: Kit, banner: number): void {
  const { m } = ANGEL;
  gown(k, m, 0.052, WHITE, SILVER, 1.95, true);
  // The strips hang on the skirt's body, so they move with the hips and trail with the hem.
  k.part("x3", [0, m.waist.y, 0], () => { strip(k, m, 0.085, banner, SILVER, 1, 0.036); strip(k, m, 0.085, banner, SILVER, -1, 0.036); });
  soldier(k, ANGEL, ANGEL_KIT, banner);
}

// ---- The arch angel ----

const ARCH: Race = {
  ...HUMAN,
  m: grown(1.68, 1.1),
  skin: SKIN,
  cloth: { legs: 0xf2e6c4, boots: PLATE, belt: 0x8a5a34 },
  head: (k, m) => face(k, m, false),
  trunk(k, m) {
    const { waist, chest, shoulder, unit: u } = m;
    // A breastplate with a waist, a gorget and a gold belt.
    k.add(sweep([{ at: [0, waist.y - 0.012, 0], w: waist.w * 1.04, h: waist.h * 1.06 }, { at: [0, waist.y + 0.02, 0], w: waist.w, h: waist.h * 1.02 }, { at: [0, waist.y + 0.066, 0.004], w: chest.w * 0.94, h: chest.h * 1.02 }, { at: [0, chest.y + 0.022, 0.012], w: chest.w * 1.02, h: chest.h * 1.18 }, { at: [0, shoulder.y + 0.002, 0.002], w: chest.w * 0.97, h: chest.h * 0.94 }, { at: [0, shoulder.y + 0.042 * u, 0], w: 0.05 * u, h: 0.045 * u }], { sides: 14, ends: ["open", "open"], square: 2.4 }), PLATE, { shine: 0.9 });
    k.add(lathe([[0.056, 0], [0.062, 0.008], [0.056, 0.02]], 14, { ends: ["open", 0] }), DEEP, { y: shoulder.y + 0.03 * u, s: [u, u, u * 0.9], shine: 0.8 });
    k.add(lathe([[1, -0.02], [1.08, -0.008], [1.08, 0.01], [1, 0.022]], 16, { square: 2.3, ends: ["open", "open"] }), 0x8a5a34, { y: waist.y, s: [waist.w * 1.08, 1, waist.h * 1.1] });
    k.add(shape.ball(0.03, 10), DEEP, { y: waist.y, z: waist.h * 1.16, s: [1, 1, 0.45], shine: 0.9 });
  },
  hand(k, m, at, from) {
    const back = (t: number): V3 => [at[0] + (from[0] - at[0]) * t, at[1] + (from[1] - at[1]) * t, at[2] + (from[2] - at[2]) * t];
    k.add(sweep([{ at: back(0.66), w: 0.046 * m.unit }, { at: back(0.58), w: 0.047 * m.unit }, { at: back(0.2), w: 0.03 * m.unit }], { sides: 10, ends: [0, "open"] }), PLATE, { shine: 0.9 });
    fist(k, 0x8a5a34, 0.034 * m.unit, at, 9);
  },
  foot(k, m, ankle, knee) {
    const [x, y, z] = ankle;
    const u = m.unit;
    k.add(sweep([{ at: [x, y - 0.012 * u, z], w: 0.029 * u }, { at: [(x + knee[0]) / 2, (y + knee[1]) / 2, (z + knee[2]) / 2 - 0.004], w: 0.037 * u }, { at: [knee[0], knee[1] - 0.004, knee[2]], w: 0.036 * u }], { sides: 10, ends: ["open", 0.01] }), PLATE, { shine: 0.9 });
    k.add(cap(0.028 * u, 0.026 * u, 9), DEEP, { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.022 * u, rx: HALF, shine: 0.85 });
    k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => k.add(sweep([{ at: [0, 0.022, -0.032], w: 0.024, h: 0.021 }, { at: [0, 0.026, 0.004], w: 0.031, h: 0.026 }, { at: [0, 0.017, 0.05], w: 0.029, h: 0.017 }, { at: [0, 0.012, 0.072], w: 0.016, h: 0.01 }], { sides: 10, ends: [0.008, 0.006], square: 2.6 }), DEEP, { shine: 0.85 }));
  },
  extra(k, m, _dress, twist) {
    const colours = { long: 0xfdf3d6, short: 0xfffaea, tip: 0xeebb52 };
    k.group({ ry: twist * 0.7 }, () => both((s) => {
      featherWing(k, s, s > 0 ? ["wingL", "tipL"] : ["wingR", "tipR"], { root: [0.06, m.shoulder.y - 0.03, -m.chest.h - 0.02], size: 1.32, turn: -0.06, ...colours });
      featherWing(k, s, s > 0 ? ["x1", "x3"] : ["x2", "x4"], { root: [0.055, m.chest.y - 0.02, -m.chest.h - 0.055], size: 1.02, turn: -1.12, back: 0.45, sparse: true, ...colours });
    }));
  },
};

const ARCH_KIT: EquipmentSet = {
  gait: { walk: "hover", strike: "slash" },
  stance: { twist: -0.16, handR: [-0.6, -0.3, 0.52], handL: [0.44, -0.66, 0.42], elbowR: [-0.8, -0.6, -0.3], elbowL: [1, -0.2, -0.6], feet: { left: 0.05, right: -0.04 } },
  dress: () => ({ sleeve: 0xf2e6c4, cuff: PLATE }),
  covers: "none",
  shoulders: true,
  head(k, f) {
    inHead(k, f.m, () => {
      // A crown of gold, and behind the head a sun of light instead of the angel's ring.
      k.add(lathe([[0.079, 0.026], [0.083, 0.036], [0.08, 0.05]], 14, { ends: ["open", "open"] }), PLATE, { z: -0.006, shine: 0.9 });
      for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) k.add(shape.cone(0.012, a === 0 ? 0.056 : 0.04, 4), PLATE, { x: Math.sin(a) * 0.079, y: a === 0 ? 0.07 : 0.062, z: Math.cos(a) * 0.078 - 0.006, ry: a, shine: 0.9 });
      k.group({ y: 0.03, z: -0.092 }, () => {
        k.add(shape.ring(0.112, 0.0085), 0xffe28a, { glow: true });
        for (let i = 0; i < 9; i++) {
          const a = -0.55 + (i / 8) * (Math.PI + 1.1);
          k.add(shape.cone(0.0125, i % 2 ? 0.062 : 0.04, 4), 0xffd566, { x: Math.cos(a) * (i % 2 ? 0.15 : 0.139), y: Math.sin(a) * (i % 2 ? 0.15 : 0.139), rz: a - HALF, s: [1, 1, 0.5], glow: true });
        }
      });
    });
  },
  chest(k, f) {
    const { m, banner } = f;
    const u = m.unit;
    both((s) => k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + 0.014, z: 0, rz: -s * 0.4 }, () => {
      for (let i = 1; i >= 0; i--) k.add(sweep([{ at: [0, -0.024 * u - i * 0.022 * u, 0], w: 0.055 * u, h: 0.058 * u }, { at: [0, -i * 0.018 * u, 0], w: 0.053 * u, h: 0.056 * u }, { at: [0, 0.026 * u - i * 0.018 * u, 0], w: 0.034 * u, h: 0.036 * u }], { sides: 12, ends: ["open", 0.012 * u] }), i ? DEEP : PLATE, { shine: 0.9 });
    }));
    // A broad sash over the breastplate in the owner's colour.
    const [w, h] = [m.chest.w, m.chest.h];
    /** A point on the plate, `out` over it. */
    const on = (x: number, y: number, out: number): V3 => {
      const t = Math.min(1, Math.max(0, (y - m.waist.y) / (m.chest.y + 0.022 - m.waist.y)));
      const up = Math.max(0, (y - m.chest.y - 0.022) / (m.shoulder.y - m.chest.y - 0.022));
      const [a, d] = [w * (0.83 + t * 0.19), h * (0.86 + t * 0.34 - up * 0.24)];
      return [x, y, 0.012 + out + d * (1 - Math.min(1, Math.abs(x) / a) ** 2.4) ** (1 / 2.4)];
    };
    const line = (o: number): V3[] => Array.from({ length: 8 }, (_, i) => { const t = i / 7; return on(w * (0.8 - t * 1.52) + o * 0.5, m.shoulder.y - 0.012 - t * (m.shoulder.y - m.waist.y - 0.06) + o, 0.01); });
    k.add(sheet([line(-0.026), line(0.026)].map((r) => r.reverse()), 0.004), banner);
    k.add(plate(Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 0.02 : 0.044; const a = (i / 16) * TAU; return [Math.cos(a) * r, Math.sin(a) * r] as const; }), 0.012, 0.003), 0xffe08a, { x: 0, y: m.chest.y + 0.018, z: on(0, m.chest.y + 0.018, 0.02)[2], shine: 0.8 });
  },
  weapon(k) {
    // The burning sword: a white-hot blade, tongues of fire along both edges and at its point.
    k.group({ rx: 0.24, rz: 0.2 }, () => {
      const flame = (x: number, y: number, long: number, wide: number, lean: number, colour: number, z = 0): void =>
        void k.add(sweep([{ at: [0, 0, 0], w: wide * 0.6, h: wide * 0.3 }, { at: [lean * long * 0.1, long * 0.3, 0], w: wide, h: wide * 0.42 }, { at: [lean * long * 0.4, long * 0.68, 0], w: wide * 0.55, h: wide * 0.26 }, { at: [lean * long * 0.36, long, 0], w: 0.001, h: 0.001 }], { sides: 4, ends: [0.004, "open"] }), colour, { x, y, z, glow: true });
      for (let i = 0; i < 6; i++) both((s) => flame(s * 0.019, 0.06 + i * 0.047 + (s > 0 ? 0.022 : 0), 0.1 - i * 0.004, 0.021, s * 0.75, i % 2 ? 0xff7a1c : 0xff9a26));
      flame(0, 0.31, 0.15, 0.034, 0.25, 0xff8a20);
      flame(0, 0.31, 0.1, 0.022, 0.25, 0xffc94a, 0.008);
      flame(0, 0.31, 0.1, 0.022, 0.25, 0xffc94a, -0.008);
      k.add(sweep([{ at: [0, 0.045, 0], w: 0.022, h: 0.0125 }, { at: [0, 0.29, 0], w: 0.02, h: 0.0115 }, { at: [0, 0.36, 0], w: 0.002, h: 0.002 }], { sides: 4 }), 0xfff2b8, { glow: true });
      k.add(sweep([{ at: [-0.066, 0.06, 0], w: 0.01 }, { at: [0, 0.036, 0], w: 0.017 }, { at: [0.066, 0.06, 0], w: 0.01 }], { sides: 7, ends: [0.008, 0.008], side: [0, 0, 1] }), PLATE, { shine: 0.85 });
      k.add(lathe([[0.0125, -0.05], [0.0125, 0.034]], 8), 0x8a5a34);
      k.add(shape.ball(0.02, 8), PLATE, { y: -0.06, shine: 0.85 });
    });
  },
};

export function seraph(k: Kit, banner: number): void {
  const { m } = ARCH;
  // A war skirt to the knees, white with a gold hem; the owner's cloth hangs over it in front and behind.
  gown(k, m, m.hip.y - 0.13, WHITE, PLATE, 1.6);
  k.part("x5", [0, m.waist.y, 0], () => { strip(k, m, m.hip.y - 0.17, banner, PLATE, 1, 0.052); strip(k, m, m.hip.y - 0.17, banner, PLATE, -1, 0.052); });
  soldier(k, ARCH, ARCH_KIT, banner);
}

// ---- Motions: the common ones of a person with wings, with ends of the wings that follow late, and a second pair ----

const PLAIN: Gait = { walk: "hover", strike: "slash" };
function gait(second: boolean, cloth: "x3" | "x5"): Gait {
  /** What the common motions do not know: `a` is the phase of the wing beat. */
  const wings = (a: number, k: number, trail: number): Pose => {
    const late = Math.sin(a - 1.1) * k * 0.34;
    const lower = Math.sin(a - 0.7) * k * 0.42;
    return { tipL: { rz: late }, tipR: { rz: -late }, [cloth]: { rx: trail * k * 0.25 }, ...(second ? { x1: { rz: lower }, x2: { rz: -lower }, x3: { rz: late * 0.7 }, x4: { rz: -late * 0.7 } } : {}) };
  };
  return {
    ...PLAIN,
    stride: second ? 1 : 0.45,
    own: {
      walk: (at, cells, offset) => add(poseOf(PLAIN, { walk: { at, cells } }, offset), wings((at * 1.5 + offset * 0.18) * TAU, envelope(at, cells, 0.25), 1)),
      // `poseOf` gives each figure 0.84 of the time, and has done so already; the wings are added there too.
      strike: (p) => {
        const up = curve(p, [[0, 0], [0.36, 0.4], [0.62, -0.45], [1, 0]]);
        return add(poseOf({ walk: "march", strike: "slash" }, { strike: p * 0.84 }), { tipL: { rz: up * 0.7 }, tipR: { rz: -up * 0.7 }, ...(second ? { x1: { rz: up }, x2: { rz: -up } } : {}) });
      },
      idle: (p) => add(poseOf(PLAIN, { idle: p * 0.84 }), wings(p * TAU * 2, envelope(p, 1, 0.2) * 0.8, 0)),
    },
  };
}
export const ANGEL_GAIT = gait(false, "x3");
export const ARCH_GAIT = gait(true, "x5");

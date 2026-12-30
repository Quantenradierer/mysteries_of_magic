// Pieces shared by the heroes of batch 17 (docs/art/models-3d.md, F): measures, finer faces, plate armour, cloaks, gowns.
// Every hero gives its own proportions and shapes; nothing here fixes how one looks.
import { type Kit, type Paint, shape } from "../kit";
import { add, envelope, MARCH_RATE, poseOf, TAU } from "../motion";
import type { Gait, OwnMotions, Pose } from "../rig";
import { lathe, type Ring, sheet, sweep, type V3 } from "../shapes";
import { neck } from "./body";
import { type Drape, drape, gaze, visage } from "./hero-form";
import { both, fist, type Fit, GOLD, type Measures, shade } from "./soldier";

export const HALF = Math.PI / 2;
const mid = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export interface Build {
  /** Size against a human troop. */
  unit: number;
  legs?: number;
  /** How long the trunk is, how broad the shoulders, how deep the chest, how wide the waist. */
  trunk?: number;
  wide?: number;
  deep?: number;
  waist?: number;
  head?: number;
  arms?: number;
  arm?: number;
  leg?: number;
  /** A bent back; the head goes further forward still. */
  lean?: number;
}
/** The measures of a person, from proportions against a Solarius. */
export function measures({ unit: u, legs = 1, trunk = 1, wide = 1, deep = 1, waist = 1, head = 1, arms = 1, arm = 1, leg = 1, lean = 0 }: Build): Measures {
  const [thigh, shin] = [0.085 * u * legs, 0.078 * u * legs];
  const hip = 0.04 * u + (thigh + shin) * 0.985;
  const belt = hip + 0.05 * u * trunk;
  const shoulder = belt + 0.118 * u * trunk;
  return {
    unit: u,
    hip: { x: 0.046 * u * Math.max(1, (waist + wide) / 2), y: hip },
    thigh,
    shin,
    shoulder: { x: 0.096 * u * wide, y: shoulder, z: lean },
    upper: 0.085 * u * arms,
    fore: 0.085 * u * arms,
    head: { y: shoulder + (0.04 + 0.068 * head) * u, z: 0.012 * u + lean * 1.8, r: 0.07 * u * head },
    chest: { y: belt + 0.077 * u * trunk, w: 0.09 * u * wide, h: 0.064 * u * deep },
    waist: { y: belt, w: 0.072 * u * waist, h: 0.054 * u * deep },
    arm: u * arm,
    leg: u * leg,
    lean,
  };
}

// ---- Heads, in the space of a human head ----

export interface FaceLook {
  skin: number;
  eye?: number;
  brow: number;
  /** More than 0 frowns, less than 0 lifts the brows. */
  tilt?: number;
  jaw?: number;
  nose?: number;
  mouth?: number;
  /** Bigger eyes with lashes, thin brows and fuller lips. */
  soft?: boolean;
  ears?: boolean;
  neck?: number;
}
/** A finer face than a troop's: whites in the eyes, a formed nose, a mouth. */
export function face(k: Kit, { skin, eye = 0x2a2320, brow, tilt = 0.14, jaw = 1, nose = 1, mouth = 0x9c5f49, soft = false, ears = true, neck: thick = 0.034 }: FaceLook): void {
  visage(k, skin, jaw);
  neck(k, skin, thick);
  k.add(sweep([{ at: [0, 0.018, 0.06], w: 0.006, h: 0.007 }, { at: [0, -0.012, 0.072 + 0.006 * nose], w: 0.0095 * nose, h: 0.011 * nose }, { at: [0, -0.026, 0.066], w: 0.0125 * nose, h: 0.008 }], { sides: 6, ends: [0, 0.003] }), shade(skin, 0.95));
  both((s) => {
    gaze(k, s, [0.0275, 0.001, 0.0595], soft ? 0.0142 : 0.0126, eye, { tall: soft ? 1.12 : 1 });
    const thin = soft ? 0.65 : 1;
    k.add(sweep([{ at: [s * 0.01, 0.024 - tilt * 0.045, 0.0665], w: 0.005 * thin }, { at: [s * 0.028, 0.0285, 0.0635], w: 0.0062 * thin }, { at: [s * 0.047, 0.021 + tilt * 0.02, 0.05], w: 0.003 * thin }], { sides: 5, ends: [0.002, 0.002], side: [0, 1, 0] }), brow);
    if (soft) k.add(sweep([{ at: [s * 0.012, 0.0115, 0.064], w: 0.002 }, { at: [s * 0.028, 0.0155, 0.0635], w: 0.0034 }, { at: [s * 0.046, 0.0125, 0.0525], w: 0.0022 }], { sides: 4, side: [0, 1, 0] }), 0x3a2a24);
    if (ears) k.add(shape.ball(0.016, 7), shade(skin, 0.94), { x: s * 0.067, y: -0.008, z: -0.002, s: [0.5, 1.1, 0.8] });
  });
  k.add(sweep([{ at: [-0.017, -0.045, 0.05], w: 0.002 }, { at: [0, -0.0465, 0.0565], w: soft ? 0.0052 : 0.0036 }, { at: [0.017, -0.045, 0.05], w: 0.002 }], { sides: 5, side: [0, 1, 0] }), soft ? 0xc0605a : mouth);
}

/** A lock of hair, or a point of a beard, through `at` from its root to its tip. */
export function lock(k: Kit, at: readonly V3[], w: number, colour: Paint, { flat = 0.7, sides = 6, tip = 0.18, side = [1, 0, 0] as V3 } = {}): void {
  const n = at.length - 1;
  const width = (i: number): number => w * (i === n ? tip : 0.82 + Math.sin((i / n) * Math.PI) * 0.22);
  k.add(sweep(at.map((p, i) => ({ at: p, w: width(i), h: width(i) * flat })), { sides, ends: [0.003, 0.005], side }), colour);
}

// ---- Plate ----

export interface PlateLook {
  plate: number;
  edge?: number;
  /** The skirt of lames under the belt: how many, and how far they flare. */
  lames?: number;
  flare?: number;
  belt?: number;
  /** How far the breast stands out in the middle. */
  ridge?: number;
  /** The neck ring. */
  gorget?: number;
}
/** A breastplate with a ridge, a neck ring, and lapped lames over the hips. */
export function cuirass(k: Kit, m: Measures, { plate, edge = GOLD, lames = 3, flare = 1.3, belt = 0x6b452c, ridge = 0.1, gorget = 1 }: PlateLook): void {
  const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
  for (let i = lames - 1; i >= 0; i--) {
    const [top, low] = [w.y + 0.004 - i * 0.026 * u, w.y - 0.034 * u - i * 0.026 * u];
    const grow = (t: number): number => 1 + (flare - 1) * ((i + t) / lames);
    k.add(sweep([{ at: [0, low, 0], w: w.w * grow(1.05), h: w.h * grow(1.15) }, { at: [0, low + 0.007 * u, 0], w: w.w * grow(1), h: w.h * grow(1.1) }, { at: [0, top, 0], w: w.w * grow(0.1), h: w.h * grow(0.1) }], { sides: 16, ends: ["open", "open"], square: 2.3 }), (_x, y) => (i === lames - 1 && y < low + 0.0065 * u ? edge : i % 2 ? shade(plate, 0.9) : plate), { shine: 0.85, crisp: true });
  }
  const front = (x: number, z: number, y: number): number => (z > 0 && Math.abs(x) < c.w * 0.28 && y > w.y + 0.02 * u ? 1.06 : 1);
  k.add(sweep([
    { at: [0, w.y - 0.004, 0], w: w.w * 1.02, h: w.h * 1.04 },
    { at: [0, w.y + (c.y - w.y) * 0.45, 0.003 * u + lean * 0.5], w: w.w * 0.45 + c.w * 0.58, h: w.h * 0.45 + c.h * (0.62 + ridge) },
    { at: [0, c.y + 0.008 * u, 0.006 * u + lean], w: c.w * 1.05, h: c.h * (1.08 + ridge) },
    { at: [0, s.y - 0.002, 0.003 * u + lean], w: c.w * 1.0, h: c.h * 1.02 },
    { at: [0, s.y + 0.034 * u, 0.002 * u + lean * 1.2], w: 0.052 * u, h: 0.049 * u },
  ], { sides: 18, ends: ["open", 0], square: 2.35 }), (x, y, z) => shade(plate, front(x, z, y)), { shine: 0.92 });
  k.add(sweep([{ at: [0, s.y + 0.018 * u, 0.002 * u + lean * 1.2], w: 0.066 * u * gorget, h: 0.06 * u * gorget }, { at: [0, s.y + 0.032 * u, 0.002 * u + lean * 1.2], w: 0.062 * u * gorget, h: 0.057 * u * gorget }, { at: [0, s.y + 0.046 * u, 0.002 * u + lean * 1.3], w: 0.05 * u * gorget, h: 0.047 * u * gorget }], { sides: 14, ends: ["open", 0] }), edge, { shine: 0.8 });
  k.add(lathe([[1.0, -0.013 * u], [1.06, -0.006 * u], [1.06, 0.006 * u], [1.0, 0.013 * u]], 16, { square: 2.3, ends: ["open", "open"] }), belt, { y: w.y, s: [w.w * 1.05, 1, w.h * 1.08] });
}

/** Lapped shoulder plates. `out` tips them away from the neck. */
export function pauldron(k: Kit, { m }: Fit, s: 1 | -1, { plate, edge = GOLD, lames = 3, size = 1, out = 0.42, up = 0 }: { plate: number; edge?: number; lames?: number; size?: number; out?: number; up?: number }): void {
  k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + (0.008 + up) * m.unit, z: m.shoulder.z ?? 0, rz: -s * out, s: m.unit * size }, () => {
    for (let i = lames - 1; i >= 0; i--) {
      const [y, r] = [-i * 0.02, 0.056 - i * 0.004];
      k.add(sweep([{ at: [s * i * 0.004, y - 0.026, 0], w: r, h: r * 1.05 }, { at: [s * i * 0.004, y - 0.02, 0], w: r, h: r * 1.05 }, { at: [s * i * 0.004, y + 0.004, 0], w: r * 0.9, h: r * 0.95 }, { at: [s * i * 0.004, y + 0.024, 0], w: r * 0.5, h: r * 0.52 }], { sides: 12, ends: ["open", 0.008] }), (_x, h) => (i === 0 && h < y - 0.0205 ? edge : i % 2 ? shade(plate, 0.88) : plate), { shine: 0.92, crisp: true });
    }
  });
}

/** A gauntlet: a flared cuff with an edge, a fist with a thumb and knuckles. */
export function gauntlet(k: Kit, m: Measures, at: V3, from: V3, plate: number, edge = GOLD, flare = 1): void {
  const u = m.arm;
  const back = (t: number): V3 => mid(at, from, t);
  k.add(sweep([{ at: back(0.68), w: 0.037 * u * flare }, { at: back(0.6), w: 0.036 * u * flare }, { at: back(0.2), w: 0.026 * u }], { sides: 10, ends: [0, "open"] }), plate, { shine: 0.92 });
  k.add(sweep([{ at: back(0.7), w: 0.0385 * u * flare }, { at: back(0.62), w: 0.0385 * u * flare }], { sides: 10, ends: [0, 0] }), edge, { shine: 0.8 });
  hand(k, 0.031 * u, at, shade(plate, 0.84));
}
/** A closed hand with a thumb across it. */
export function hand(k: Kit, size: number, at: V3, colour: number): void {
  fist(k, colour, size, at, 9);
  k.add(shape.ball(size * 0.46, 6), shade(colour, 1.07), { x: at[0] - Math.sign(at[0] || 1) * size * 0.35, y: at[1] + size * 0.5, z: at[2] + size * 0.72, s: [1.35, 0.8, 0.9] });
}
/** An open hand, palm up or out: four fingers fan from `at` towards `to`. */
export function openHand(k: Kit, size: number, at: V3, to: V3, skin: number, { claw = 0, thumb = 1 as 1 | -1 } = {}): void {
  k.add(shape.ball(size * 0.95, 8), skin, { x: at[0], y: at[1], z: at[2], s: [1, 0.8, 1] });
  for (let i = 0; i < 5; i++) {
    const a = i === 4 ? 1.25 * thumb : (i - 1.5) * -0.34 * thumb;
    const long = size * (i === 4 ? 1.5 : 2.1 - Math.abs(i - 1.5) * 0.2) * (1 + claw * 0.35);
    const dir: V3 = [to[0] * Math.cos(a) + to[2] * Math.sin(a), to[1], to[2] * Math.cos(a) - to[0] * Math.sin(a)];
    const p = (t: number, up: number): V3 => [at[0] + dir[0] * long * t, at[1] + dir[1] * long * t + up * size, at[2] + dir[2] * long * t];
    k.add(sweep([{ at: p(0.3, 0), w: size * 0.27 }, { at: p(0.75, 0.18 + claw * 0.3), w: size * 0.25 }, { at: p(1.05, 0.1 - claw * 0.1), w: size * (claw ? 0.08 : 0.17) }], { sides: 5, ends: ["open", size * 0.1] }), skin);
  }
}

/** A greave with a knee plate and a pointed steel shoe. */
export function greave(k: Kit, m: Measures, ankle: V3, knee: V3, plate: number, edge = GOLD, { toe = 1, spike = 0 } = {}): void {
  const [x, y, z] = ankle;
  const l = m.leg;
  const u = m.unit;
  k.add(sweep([{ at: [x, y - 0.012 * u, z], w: 0.027 * l }, { at: [(x + knee[0]) / 2, (y + knee[1]) / 2, (z + knee[2]) / 2 - 0.004], w: 0.036 * l }, { at: [knee[0], knee[1] - 0.004, knee[2]], w: 0.034 * l }], { sides: 10, ends: ["open", 0.008] }), plate, { shine: 0.92 });
  k.group({ x: knee[0], y: knee[1], z: knee[2] + 0.018 * l, rx: HALF - 0.1, s: l }, () => {
    k.add(lathe([[0.03, -0.004], [0.026, 0.012], [0.012, spike ? 0.024 : 0.021], ...(spike ? [[0.002, 0.024 + spike] as const] : [])], 8, { ends: ["open", 0.002] }), edge, { shine: 0.8 });
  });
  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.24, s: u }, () => {
    const w = l / u;
    k.add(sweep([{ at: [0, 0.024, -0.034], w: 0.023 * w, h: 0.022 }, { at: [0, 0.028, 0.004], w: 0.031 * w, h: 0.028 }, { at: [0, 0.02, 0.044], w: 0.03 * w, h: 0.02 }, { at: [0, 0.012, 0.064 + 0.014 * toe], w: 0.011 * w, h: 0.01 }], { sides: 10, ends: [0.008, 0.006], square: 2.6 }), shade(plate, 0.9), { shine: 0.88 });
    k.add(sweep([{ at: [0, 0.0215, 0.032], w: 0.0325 * w, h: 0.0225 }, { at: [0, 0.0205, 0.041], w: 0.032 * w, h: 0.0215 }], { sides: 10, ends: [0, 0], square: 2.6 }), edge, { shine: 0.8 });
  });
}

/** Plates on the front of a thigh, from the hip to over the knee. */
export function cuisse(k: Kit, { m }: Fit, s: 1 | -1, plate: number, edge = GOLD): void {
  const y = m.hip.y;
  k.add(sweep([{ at: [s * m.hip.x * 1.2, y - m.thigh * 0.8, 0.012 * m.unit], w: 0.04 * m.leg }, { at: [s * m.hip.x * 1.17, y - m.thigh * 0.68, 0.011 * m.unit], w: 0.041 * m.leg }, { at: [s * m.hip.x * 0.85, y - m.thigh * 0.05, 0.002], w: 0.036 * m.leg }], { sides: 9, ends: ["open", "open"] }), (_x, h) => (h < y - m.thigh * 0.69 ? edge : shade(plate, 0.92)), { shine: 0.85, crisp: true });
}

// ---- Cloth ----

export interface CloakLook extends Pick<Drape, "colour" | "trim" | "crest" | "edge" | "lining" | "from" | "folds" | "pattern"> {
  /** From the shoulders, in tiles over the ground where it ends. */
  end: number;
  /** Half its width at the shoulders and at the hem, in tiles. */
  top?: number;
  hem?: number;
  /** How far the hem stands behind the back. */
  back?: number;
  depth?: number;
  /** How far the points of a torn hem reach up. */
  torn?: number;
  /** How far its edges come round to the front. */
  wrap?: number;
}
/** A long cloak with folds: a part of its own (`x1`) that trails behind a walk. See `flowing`. */
export function cloak(k: Kit, m: Measures, { top = m.shoulder.x * 1.12, hem = top * 1.6, back = 0.09, wrap = 0.05, ...look }: CloakLook): void {
  const y0 = m.shoulder.y + 0.022 * m.unit;
  k.part("x1", [0, y0, -m.chest.h * 1.12], () => drape(k, { y: y0, top, hem, z: m.chest.h * 1.12, back, wrap: [wrap, wrap + 0.03], ...look }));
}

export interface GownLook {
  colour: number;
  trim: number;
  /** The strip down the front; left out, the robe is closed. */
  front?: number;
  frontWide?: number;
  /** Half widths of the hem against the waist. */
  wide?: number;
  deep?: number;
  /** How far the hem trails behind. */
  train?: number;
  torn?: number;
  /** Above the hem: a second band of the trim. */
  band?: boolean;
  low?: number;
}
/** A robe from the belt to the ground, one half on each leg so that it swings with the steps; call it from `leg`. */
export function gown(k: Kit, { m }: Fit, side: 1 | -1, { colour, trim, front, frontWide = 0.024, wide = 1.95, deep = 2.05, train = 0, torn = 0, band = false, low = 0.012 }: GownLook): void {
  const { waist } = m;
  const top = waist.y;
  const long = top - low;
  const turns = 15;
  const point = (t: number, a: number, fold: number): V3 => {
    const g = t ** 0.7;
    const r = 1 + fold * 0.07 * t;
    const behind = Math.max(0, -Math.cos(a)) ** 1.5 * train * t ** 2.2;
    return [side * Math.sin(a) ** 0.94 * waist.w * (0.99 + (wide - 0.99) * g) * r, top - t * long, Math.cos(a) * waist.h * (0.99 + (deep - 0.99) * g) * r - behind];
  };
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85, () => {
    const rows = [1, 0.93, 0.86, 0.66, 0.42, 0.18, 0].map((t) => Array.from({ length: turns }, (_, i): V3 => {
      const p = point(t, (i / (turns - 1)) * Math.PI, -Math.sin((i * Math.PI) / 2) * 1.25);
      return t === 1 && i % 4 === 1 ? [p[0], p[1] + torn, p[2]] : p;
    }));
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), (_x, y) => (y < low + long * 0.07 || (band && y > low + long * 0.12 && y < low + long * 0.16) ? trim : colour), { crisp: true });
  });
  if (side < 0 || front === undefined) return;
  k.soft(() => 0, () => k.add(sheet([1.005, 0.9, 0.6, 0.3, 0.12, 0].map((t): V3[] => [-1, 0, 1].map((s) => [s * frontWide * m.unit * (0.8 + t * 0.4), top - t * long, point(t, 0, 0)[2] + 0.008 - Math.abs(s) * 0.004])), 0.003), front));
}

/** A strip of cloth hanging from the belt in front (`way` 1) or behind (-1): the owner's colour on a knight. */
export function tabard(k: Kit, m: Measures, colour: Paint, { wide = 0.05, long = 0.12, out = 1.35, way = 1 as 1 | -1, point = 0.018 } = {}): void {
  const y0 = m.waist.y - 0.008 * m.unit;
  const rows = [1, 0.86, 0.55, 0.25, 0].map((t, j): V3[] => [-1, -0.5, 0, 0.5, 1].map((a) => [a * wide * (0.85 + t * 0.3) * way, y0 - t * long + (j === 0 ? Math.abs(a) * point : 0), way * (m.waist.h * (1.1 + (out - 1.1) * Math.sqrt(t)) + 0.012 - Math.abs(a) * 0.008)]));
  k.add(sheet(rows, 0.006), colour, { crisp: true });
}

/** A cape or collar round the shoulders, from (half width against the shoulders, height over them) pairs, lowest first. */
export function shoulderCape(k: Kit, m: Measures, colour: Paint, rings: readonly (readonly [number, number])[], { sides = 16, deep = 1.45 } = {}): void {
  const z = (m.shoulder.z ?? 0) * 0.9;
  k.add(sweep(rings.map(([w, y]): Ring => ({ at: [0, m.shoulder.y + y * m.unit, z], w: m.shoulder.x * w, h: Math.max(m.chest.h * deep * w * 0.85, 0.02) })), { sides, ends: ["open", "open"], square: 2.15 }), colour, { crisp: true });
}

/** A straight blade upwards from 0 with a fuller; `w` is half its width. */
export function blade(k: Kit, from: number, long: number, w: number, colour: number, edge: number, taper = 0.78): void {
  const row = (x: number, z: number): V3[] => [[x * w, from, z], [x * w * (1 + taper) * 0.5, from + long * 0.5, z], [x * w * taper, from + long * 0.86, z * 0.9], [0, from + long, 0]];
  for (const s of [1, -1]) k.add(sheet([row(-1, 0), row(-0.42, s * 0.0085), row(0, s * 0.0045), row(0.42, s * 0.0085), row(1, 0)], 0), (x) => (Math.abs(x) > w * 0.5 ? edge : Math.abs(x) > w * 0.16 ? colour : shade(colour, 0.82)), { facet: true, shine: 0.95, crisp: true });
}

/** A flat ring of points round the origin in the x-y plane, as a tube. */
export const hoop = (r: number, thick: number, n = 16, h = r): ReturnType<typeof sweep> =>
  sweep(Array.from({ length: n + 1 }, (_, i) => ({ at: [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * h, 0] as V3, w: thick })), { sides: 5, ends: ["open", "open"], side: [0, 0, 1] });

// ---- Motions ----

/** `poseOf` leaves the last part of the time to the other figures of a stack; a hero's motions have been given theirs already. */
const WHOLE = 0.84;

/**
 * The common motions of `gait`, with a cloak, veil or tail of cloth (`x1`, which the model must have) trailing. `extra` adds
 * what the hero does of its own; its walk gets how far the walk has faded in.
 */
export function flowing(gait: Gait, extra: { walk?: (k: number, at: number) => Pose; strike?: (p: number) => Pose; shoot?: (p: number) => Pose; idle?: (p: number) => Pose } = {}): Gait {
  // The stride is shortened once, by the gait itself.
  const { stride: _stride, own: _own, ...plain } = gait;
  const own: OwnMotions = {
    walk(at, cells, offset) {
      const k = envelope(at, cells, 0.25);
      return add(add(poseOf(plain, { walk: { at, cells } }, offset), { x1: { rx: k * (0.24 + Math.sin(at * 2 * MARCH_RATE * TAU) * 0.05), rz: Math.sin(at * MARCH_RATE * TAU) * 0.05 * k } }), extra.walk?.(k, at) ?? {});
    },
    strike: (p) => add(add(poseOf(plain, { strike: p * WHOLE }), { x1: { rx: Math.sin(p * Math.PI) ** 2 * 0.3 } }), extra.strike?.(p) ?? {}),
    ...(gait.shoot ? { shoot: (p: number) => add(add(poseOf(plain, { shoot: p }), { x1: { rx: Math.sin(p * Math.PI) ** 2 * 0.22 } }), extra.shoot?.(p) ?? {}) } : {}),
    idle: (p) => add(add(poseOf(plain, { idle: p * WHOLE }), { x1: { rx: Math.sin(p * TAU) * envelope(p, 1, 0.25) * 0.05 } }), extra.idle?.(p) ?? {}),
  };
  return { ...gait, own };
}

// Pieces the heroes of batch 15 share (docs/art/models-3d.md, F): a person's measures, face and hair, gowns, cloaks, hoods.
import { type Kit, type Paint, type Placed, shape } from "../kit";
import { type Ring, sheet, sweep, type V3 } from "../shapes";
import { neck } from "./body";
import { byCell, type Drape, drape, gaze, smoothSkull, visage } from "./hero-form";
import { HUMAN as HUMAN_RACE } from "./human";
import { both, type Fit, type Measures, shade } from "./soldier";

const { m: HUMAN } = HUMAN_RACE;
type Part<K extends "hip" | "shoulder" | "head" | "chest" | "waist"> = Partial<Measures[K]>;
/** What is unlike a plain human, all on a human's scale. */
export interface Build {
  hip?: Part<"hip">;
  shoulder?: Part<"shoulder">;
  head?: Part<"head">;
  chest?: Part<"chest">;
  waist?: Part<"waist">;
  /** The length of the whole arm. */
  reach?: number;
  arm?: number;
  leg?: number;
  lean?: number;
}
/** The measures of a person `u` times as large as a human; the legs always reach the ground. */
export function person(u: number, b: Build = {}): Measures {
  const of = <T extends object>(plain: T, own?: Partial<T>): T => Object.fromEntries(Object.entries({ ...plain, ...own }).map(([key, v]) => [key, (v as number) * u])) as T;
  const hip = of(HUMAN.hip, b.hip);
  const long = (hip.y - 0.04 * u) / 0.985;
  const arm = ((b.reach ?? 0.17) * u) / 2;
  return { unit: u, hip, thigh: long * 0.52, shin: long * 0.48, shoulder: of({ ...HUMAN.shoulder, z: b.lean ?? 0 }, b.shoulder), upper: arm, fore: arm, head: of(HUMAN.head, b.head), chest: of(HUMAN.chest, b.chest), waist: of(HUMAN.waist, b.waist), arm: (b.arm ?? 1) * u, leg: (b.leg ?? 1) * u, lean: (b.lean ?? 0) * u };
}

/** A lock of hair, a branch, a cord: a sweep through `at`, `w` wide at each point, `flat` as thick as wide. */
export function strand(k: Kit, at: readonly V3[], w: readonly number[], colour: Paint, { flat = 0.6, sides = 6, side = [1, 0, 0] as V3, shine = 0 } = {}): void {
  k.add(sweep(at.map((p, i): Ring => ({ at: p, w: w[i]!, h: w[i]! * flat })), { sides, side, ends: [w[0]! * 0.4, w[w.length - 1]! * 0.6] }), colour, { shine });
}

/** A thin ring in the x-y plane: a brooch, an ear-ring. */
export function hoop(k: Kit, r: number, w: number, colour: number, at: Placed, n = 10): void {
  k.add(sweep(Array.from({ length: n + 1 }, (_, i): Ring => { const a = (i / n) * Math.PI * 2; return { at: [Math.sin(a) * r, Math.cos(a) * r, 0], w }; }), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), colour, { ...at, shine: 0.85 });
}

export interface FaceLook {
  jaw?: number;
  /** How big the nose is. */
  nose?: number;
  brows: number;
  /** Less than 0 is stern. */
  tilt?: number;
  thick?: number;
  eyes?: number;
  lips?: number;
  ears?: "round" | "elf";
  /** Darker round the eyes. */
  shadow?: number;
  /** No hair or hat hides the crown. */
  bald?: boolean;
}
/** A face with neck and ears, in the space of a head. */
export function face(k: Kit, skin: number, { jaw = 1, nose = 1, brows, tilt = 0.14, thick = 1, eyes = 0x221a18, lips, ears, shadow, bald = false }: FaceLook): void {
  (bald ? smoothSkull : visage)(k, skin, jaw);
  neck(k, skin, 0.031 * Math.max(1, jaw));
  k.add(sweep([{ at: [0, 0.012, 0.06], w: 0.006, h: 0.006 }, { at: [0, -0.012, 0.072], w: 0.01 * nose, h: 0.009 * nose }, { at: [0, -0.02, 0.071 + 0.004 * nose], w: 0.0125 * nose, h: 0.01 * nose }], { sides: 6, ends: ["open", 0.006] }), shade(skin, 0.95));
  both((s) => {
    if (shadow !== undefined) k.add(shape.ball(0.0165, 8), shadow, { x: s * 0.027, y: 0.003, z: 0.0535, s: [1.1, 1, 0.55] });
    gaze(k, s, [0.0275, 0, 0.0595], 0.0125, eyes, { tall: 1.12 });
    k.add(sweep([{ at: [s * 0.009, 0.022 - tilt * 0.03, 0.069], w: 0.005 * thick }, { at: [s * 0.03, 0.025, 0.065], w: 0.0062 * thick }, { at: [s * 0.052, 0.021 + tilt * 0.03, 0.047], w: 0.003 * thick }], { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] }), brows);
    if (ears === "round") k.add(shape.ball(0.0165, 7), shade(skin, 0.94), { x: s * 0.067, y: -0.006, z: -0.004, s: [0.5, 1.05, 0.8] });
    if (ears === "elf") k.add(sweep([{ at: [s * 0.058, -0.012, 0.004], w: 0.02, h: 0.008 }, { at: [s * 0.088, 0.012, -0.014], w: 0.018, h: 0.006 }, { at: [s * 0.142, 0.056, -0.04], w: 0.002, h: 0.002 }], { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), shade(skin, 0.96));
  });
  if (lips !== undefined) k.add(sweep([{ at: [-0.018, -0.045, 0.053], w: 0.003 }, { at: [0, -0.046, 0.0595], w: 0.0058, h: 0.005 }, { at: [0.018, -0.045, 0.053], w: 0.003 }], { sides: 5, ends: [0.002, 0.002], side: [0, 1, 0] }), lips);
}

export interface GownLook {
  colour(t: number, a: number): number;
  /** Half width and half depth at the ground against those of the waist. */
  wide?: number;
  deep?: number;
  /** How deep the folds are. */
  fold?: number;
  /** Lifts the hem at angle `a` (0 in front, pi behind), in tiles. */
  hem?(a: number): number;
  /** Moves the cloth at `t` (0 at the belt, 1 at the ground). */
  blow?(t: number, a: number): V3;
  cols?: number;
  /** How fast it widens below the belt: small is a bell. */
  bell?: number;
}
/** Where the cloth of a gown is: `t` down from the belt, `a` round from the front to the back. */
export function gownPoint({ waist, hip, leg }: Measures, look: GownLook, side: 1 | -1, t: number, a: number, i = 0): V3 {
  const { wide = 1.85, deep = 1.95, fold = 0.08, bell = 0.62 } = look;
  const top = waist.y - 0.004;
  const long = top - 0.014 - (look.hem?.(a) ?? 0) * t ** 3;
  const grow = t ** bell;
  const r = 1 - Math.sin((i * Math.PI) / 2) * 1.2 * fold * t;
  const [w0, w1] = [waist.w * 0.99, Math.max(waist.w * wide, hip.x * 1.35 + 0.045 * leg)];
  const [h0, h1] = [waist.h * 0.99, Math.max(waist.h * deep, 0.05 + 0.04 * leg)];
  const [bx, by, bz] = look.blow?.(t, a) ?? [0, 0, 0];
  return [side * Math.sin(a) ** 0.95 * (w0 + (w1 - w0) * grow) * r + bx, top - t * long + by, Math.cos(a) * (h0 + (h1 - h0) * grow) * r + bz];
}
/** Half a gown from the belt to the ground, on the leg of its side, so that it swings with the steps. */
export function gown(k: Kit, { m }: Fit, side: 1 | -1, look: GownLook): void {
  const { waist } = m;
  const long = waist.y - 0.018;
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (waist.y - y) / long)) * 0.85, () => gownSheet(k, m, side, look));
}
export function gownSheet(k: Kit, m: Measures, side: 1 | -1, look: GownLook): void {
  const cols = look.cols ?? 15;
  const down = [1, 0.95, 0.9, 0.7, 0.48, 0.28, 0.12, 0];
  const rows = down.map((t) => Array.from({ length: cols }, (_, i) => gownPoint(m, look, side, t, (i / (cols - 1)) * Math.PI, i)));
  // Coloured by the cell, so that a strip or a border has a straight edge.
  k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), byCell(cols - 1, (j, i) => look.colour((down[j]! + down[j + 1]!) / 2, (((side > 0 ? i : cols - 2 - i) + 0.5) / (cols - 1)) * Math.PI)));
}

export interface CloakLook extends Pick<Drape, "crest" | "edge" | "lining" | "from"> {
  colour: number;
  trim?: number;
  /** Half width at the shoulders and at the hem, on the measure of the shoulders. */
  top?: number;
  wide?: number;
  /** Down to this height over the ground. */
  foot?: number;
  /** How far the hem stands behind the back. */
  out?: number;
  fold?: number;
  /** Lifts every second point of the hem. */
  torn?: number;
  blow?(t: number, a: number): V3;
  folds?: number;
}
/** A cloak from the shoulders down the back. It is the part `tail`, which `flowing` of `hero-kit-14.ts` lets fly. */
export function cloak(k: Kit, m: Measures, { colour, trim = colour, top = 1.02, wide = 1.6, foot = 0.05, out = 0.09, fold = 0.016, torn = 0, blow, folds = 5, edge, lining, from, crest }: CloakLook): void {
  const y0 = m.shoulder.y + 0.026 * m.unit;
  const z0 = m.chest.h * 1.12;
  k.part("tail", [0, y0, -z0], () => k.soft((_x, y) => Math.max(0, (y0 - y) / (y0 - foot)) ** 1.3, () => drape(k, { y: y0, end: foot, top: m.shoulder.x * top, hem: m.shoulder.x * wide, z: z0, back: out, wrap: [m.chest.h * 0.95, m.chest.h * 0.95 + out * 0.35], folds, depth: fold, torn, colour, trim, edge, lining, from, crest, blow })));
}

/** A cape round the shoulders; `low` is how far down it hangs, `torn` cuts its edge into points. */
export function cape(k: Kit, m: Measures, colour: number, trim: number, { low = 0.05, torn = 0, sides = 16, wide = 1, up = 0.046, neck: open = 0.048 } = {}): void {
  const [y, u] = [m.shoulder.y, m.unit];
  const w = (m.shoulder.x + 0.036 * m.arm) * wide;
  const z = (m.shoulder.z ?? 0) / 2;
  const deep = m.chest.h + Math.abs(z);
  const g = sweep([{ at: [0, y - low * u, z], w: w * 1.08, h: deep * 1.5 }, { at: [0, y - (low - 0.014) * u, z], w: w * 1.06, h: deep * 1.44 }, { at: [0, y + 0.006 * u, z], w: w * 0.94, h: deep * 1.22 }, { at: [0, y + 0.026 * u, z], w: w * 0.72, h: deep * 1.02 }, { at: [0, y + up * u, z * 1.2], w: open * u, h: open * 0.95 * u }], { sides, ends: ["open", "open"], square: 2.2 });
  const p = g.getAttribute("position");
  if (torn) for (let i = 1; i < sides; i += 2) p.setY(i, p.getY(i) + torn * u);
  k.add(g, (_x, h) => (trim !== colour && h < y - (low - 0.013) * u ? trim : colour), { crisp: true });
}

/** A hood round a head: open in front, drawn out behind. In the space of a head. */
export function hood(k: Kit, colour: number, trim: number, { w = 0.083, h = 0.094, front = 0.052, deep = 0.15, peak = 0.02, droop = 0.02, to = 2.45, cols = 15 } = {}): void {
  const at = (s: number, a: number): V3 => {
    const r = Math.sqrt(Math.max(0, 1 - Math.max(0, s - 0.35) ** 1.8 / 0.65 ** 1.8));
    return [Math.sin(a) * w * r, Math.cos(a) * h * r + 0.004 - droop * s * s, front - s * deep + (1 - s) * peak * Math.cos(a)];
  };
  const as = Array.from({ length: cols }, (_, i) => ((i / (cols - 1)) * 2 - 1) * to);
  k.add(sheet([0, 0.22, 0.45, 0.68, 0.88, 1].map((s) => as.map((a) => at(s, a))), 0.005), colour);
  k.add(sweep(as.map((a): Ring => ({ at: at(0, a), w: 0.0075 })), { sides: 5, ends: [0.003, 0.003], side: [0, 0, 1] }), trim, { shine: 0.3 });
}

/** A wide sleeve from the elbow `from` to the hand `at`: narrow above, its lower edge hangs down to a point by `drop`. */
export function sleeve(k: Kit, m: Measures, at: V3, from: V3, colour: number, trim: number, { wide = 0.058, drop = 0.05, to = 0.84, sides = 10 } = {}): void {
  const u = m.unit;
  const way: V3 = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
  const long = Math.hypot(...way);
  const [tx, ty, tz] = way.map((v) => v / long) as unknown as V3;
  // Sideways is level; the forearm never points straight up or down.
  const flat = Math.hypot(tx, tz);
  const [sx, sz] = [tz / flat, -tx / flat];
  const up: V3 = [ty * sz, tz * sx - tx * sz, -ty * sx];
  const ring = (t: number, w: number, hang: number): V3[] => Array.from({ length: sides + 1 }, (_, i): V3 => {
    const a = -Math.PI / 2 + (i / sides) * Math.PI * 2;
    const under = Math.max(0, -Math.sin(a)) * hang;
    const [x, y] = [Math.cos(a) * w * (1 - 0.35 * hang - 0.3 * under), Math.sin(a) * w];
    const along = t * long - under * drop * u * 0.35;
    return [from[0] + tx * along + sx * x + up[0] * y, from[1] + ty * along + up[1] * y - under ** 1.3 * drop * u, from[2] + tz * along + sz * x + up[2] * y];
  });
  const rim = ring(to, wide * u, 1);
  k.add(sheet([ring(-0.12, 0.033 * m.arm, 0), ring(0.35, wide * 0.72 * u, 0.4), ring(to - 0.14, wide * 0.94 * u, 0.9), rim], 0), colour);
  k.add(sheet([rim, ring(to - 0.3, wide * 0.4 * u, 0.5)], 0), shade(colour, 0.6));
  k.add(sweep(rim.map((p): Ring => ({ at: p, w: 0.0055 * u })), { sides: 4, ends: ["open", "open"], side: [tx, ty, tz] }), trim, { shine: 0.3 });
}

/** A leaf hanging down from 0, facing +z. */
export function leaf(k: Kit, long: number, wide: number, colour: number): void {
  k.add(sheet([[[-0.002, 0, 0], [0, 0, 0.002], [0.002, 0, 0]], [[-wide, -long * 0.45, -0.004], [0, -long * 0.5, 0.008], [wide, -long * 0.45, -0.004]], [[-0.001, -long, 0], [0, -long, 0.002], [0.001, -long, 0]]].reverse() as unknown as V3[][], 0.002), colour);
}

/** A hand with fingers half open, its palm up. */
export function openHand(k: Kit, colour: number, size: number, at: V3, side: 1 | -1, up = 0): void {
  k.group({ x: at[0], y: at[1], z: at[2], s: size, rx: -up }, () => {
    k.add(sweep([{ at: [0, -0.1, -0.7], w: 0.55, h: 0.45 }, { at: [0, -0.1, 0], w: 0.85, h: 0.42 }, { at: [0, 0, 0.55], w: 0.8, h: 0.34 }], { sides: 8, ends: [0.2, 0.15] }), colour);
    for (let i = 0; i < 4; i++) strand(k, [[(i - 1.5) * 0.42, 0, 0.5], [(i - 1.5) * 0.5, 0.12, 1.1], [(i - 1.5) * 0.52, 0.45, 1.5]], [0.21, 0.2, 0.13], colour, { flat: 1, sides: 5 });
    strand(k, [[side * 0.65, 0, -0.1], [side * 1.15, 0.2, 0.25], [side * 1.25, 0.6, 0.45]], [0.24, 0.22, 0.14], colour, { flat: 1, sides: 5 });
  });
}

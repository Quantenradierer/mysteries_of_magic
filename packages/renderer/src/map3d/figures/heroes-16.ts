// What the heroes of batch 16 share (docs/art/models-3d.md, F): finer faces, hands, robes, cloaks and legs than troops have.
// Heads are built in the space of a human head: its middle at 0, half its width 0.07.
import { Vector3 } from "three";
import { type Kit, type Paint, shape } from "../kit";
import { curve } from "../motion";
import { elbow, lathe, type Ring, sheet, sweep, type V3 } from "../shapes";
import { point } from "./body";
import { type Drape, drape, gaze, visage } from "./hero-form";
import { both, type Dress, type EquipmentSet, limb, type Measures, type Race, shade, soldier } from "./soldier";

export const HALF = Math.PI / 2;
/** The bright edge of worked gold. */
export const PALE_GOLD = 0xffdf8a;

// ---- Legs ----

/** Where a foot stands, in tiles from the middle, and where its knee points. */
export interface Footing { x: number; z: number; knee: V3 }

/**
 * A soldier that stands in its own way: knees bent, feet apart. `soldier` stretches the legs; this one takes its place for
 * the two legs only. `thigh` clothes a thigh and moves with it.
 */
export function poised(k: Kit, race: Race, set: EquipmentSet, banner: number, feet: { L: Footing; R: Footing }, dress: Dress, thigh?: (k: Kit, hip: V3, knee: V3, side: 1 | -1) => void): void {
  const { m } = race;
  const leg = (side: 1 | -1): void => {
    const foot = side > 0 ? feet.L : feet.R;
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const { mid, end } = elbow(hip, [foot.x, 0.04 * m.unit, foot.z], m.thigh, m.shin, foot.knee);
    k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
    limb(k, hip, mid, [[-0.05, 0.043 * m.leg], [0.35, 0.044 * m.leg], [1.05, 0.034 * m.leg]], dress.legs, 0, 10);
    thigh?.(k, hip, mid, side);
    k.part(side > 0 ? "shinL" : "shinR", mid, () => race.foot(k, m, end, mid, dress, false));
  };
  const own = Object.create(k) as Kit;
  own.part = (name, pivot, build) => {
    k.part(name, pivot, name === "legL" ? () => leg(1) : name === "legR" ? () => leg(-1) : build);
    return own;
  };
  own.grip = (at) => {
    k.grip(at);
    return own;
  };
  soldier(own, race, set, banner);
}

export interface BootLook { colour: number; cuff?: number; shine?: number; /** How far up to the knee it goes. */ top?: number; wide?: number; out?: number; toe?: number }
/** A shaped boot with a heel. */
export function fineBoot(k: Kit, m: Measures, ankle: V3, knee: V3, { colour, cuff = colour, shine = 0, top = 0.9, wide = 1, out = 0.26, toe = 0 }: BootLook): void {
  const at = (t: number, back = 0): V3 => [ankle[0] + (knee[0] - ankle[0]) * t, ankle[1] + (knee[1] - ankle[1]) * t, ankle[2] + (knee[2] - ankle[2]) * t - back];
  const w = 0.027 * m.leg * wide;
  k.add(sweep([{ at: at(-0.15), w: w * 0.95 }, { at: at(0.12), w }, { at: at(0.55, 0.005), w: w * 1.32 }, { at: at(top), w: w * 1.34 }], { sides: 10, ends: ["open", 0] }), colour, { shine });
  if (cuff !== colour) k.add(sweep([{ at: at(top - 0.17), w: w * 1.46 }, { at: at(top + 0.02), w: w * 1.62 }], { sides: 10, ends: ["open", 0] }), cuff, { shine });
  k.group({ x: ankle[0], y: 0, z: ankle[2], ry: Math.sign(ankle[0]) * out, s: m.unit }, () => {
    k.add(sweep([{ at: [0, 0.022, -0.034], w: 0.022 * wide, h: 0.021 }, { at: [0, 0.028, 0.004], w: 0.029 * wide, h: 0.028 }, { at: [0, 0.019, 0.044], w: 0.028 * wide, h: 0.019 }, { at: [0, 0.013 + toe, 0.068 + toe], w: 0.015 * wide, h: 0.011 }], { sides: 10, ends: [0.008, 0.008], square: 2.6 }), shade(colour, 0.88), { shine });
    k.add(shape.box(0.034 * wide, 0.014, 0.022), shade(colour, 0.7), { y: 0.008, z: -0.03 });
  });
}

// ---- Heads ----

export interface FaceLook {
  skin: number;
  brow: number;
  /** The colour of the lips. */
  lips?: number;
  eye?: number;
  /** Eyes that shine. */
  glow?: number;
  jaw?: number;
  nose?: number;
  /** Below 0 the brows go down to the nose: a hard look. */
  tilt?: number;
  /** Painted lashes and a finer chin. */
  lashes?: boolean;
  /** How far pointed ears reach out; round ones without it, none with 0. */
  ears?: number;
  neck?: number;
}
export function face(k: Kit, { skin, brow, lips = shade(skin, 0.68), eye = 0x221a1c, glow, jaw = 1, nose = 1, tilt = 0.14, lashes = false, ears, neck = 0.031 }: FaceLook): void {
  visage(k, skin, jaw);
  k.add(sweep([{ at: [0, -0.135, -0.012], w: neck * 1.25 }, { at: [0, -0.05, -0.004], w: neck }], { sides: 9, ends: ["open", "open"] }), shade(skin, 0.88));
  k.add(sweep([{ at: [0, 0.012, 0.062], w: 0.006 * nose }, { at: [0, -0.014, 0.075 + 0.003 * nose], w: 0.0105 * nose, h: 0.01 }, { at: [0, -0.024, 0.066], w: 0.011 * nose, h: 0.006 }], { sides: 6, ends: [0.003, 0.004] }), shade(skin, 0.96));
  k.add(sweep([{ at: [-0.018, -0.045, 0.054], w: 0.0035 }, { at: [0, -0.047, 0.0605], w: 0.0065, h: 0.005 }, { at: [0.018, -0.045, 0.054], w: 0.0035 }], { sides: 5, ends: [0.002, 0.002], side: [0, 1, 0] }), lips);
  both((s) => {
    if (glow !== undefined) k.add(shape.ball(0.0115, 7), glow, { x: s * 0.027, y: 0.002, z: 0.0595, s: [1.15, 0.8, 0.6], rz: s * 0.25, glow: true });
    else gaze(k, s, [0.0275, 0, 0.0595], lashes ? 0.0138 : 0.0125, eye, { tall: lashes ? 1.16 : 1.08 });
    if (lashes) k.add(sweep([{ at: [s * 0.015, 0.012, 0.063], w: 0.0025 }, { at: [s * 0.03, 0.017, 0.0615], w: 0.0042 }, { at: [s * 0.046, 0.014, 0.05], w: 0.0018 }], { sides: 4, ends: [0.001, 0.001], side: [0, 1, 0] }), 0x2a1c22);
    k.add(sweep([{ at: [s * 0.011, 0.026 + (tilt < 0 ? tilt * 0.05 : 0), 0.0655], w: 0.0045 }, { at: [s * 0.03, 0.03, 0.062], w: lashes ? 0.004 : 0.006 }, { at: [s * 0.049, 0.027 - tilt * 0.03, 0.048], w: 0.002 }], { sides: 5, ends: [0.002, 0.002], side: [0, 1, 0] }), brow);
    if (ears === 0) return;
    if (ears === undefined) k.add(shape.ball(0.016, 7), shade(skin, 0.94), { x: s * 0.067, y: -0.008, z: -0.004, s: [0.5, 1.1, 0.8] });
    else k.add(point([s * 0.06, -0.014, 0], [s * (0.07 + ears * 0.4), 0.014 + ears * 0.12, -0.018], [s * (0.07 + ears), 0.045 + ears * 0.35, -0.05], 0.02, { flat: 0.42, sides: 6 }), shade(skin, 0.96));
  });
}

// ---- Hands ----

export interface HandLook { size?: number; /** Where the palm looks. */ palm: V3; /** Where the fingers point, in place of along the arm. */ way?: V3; curl?: number; shine?: number; side: 1 | -1 }
/** An open hand with five fingers. */
export function openHand(k: Kit, colour: number, at: V3, from: V3, { size = 0.036, palm, way, curl = 0.5, shine = 0, side }: HandLook): void {
  const f = way ? new Vector3(...way).normalize() : new Vector3(...at).sub(new Vector3(...from)).normalize();
  const n = new Vector3(...palm).addScaledVector(f, -f.dot(new Vector3(...palm))).normalize();
  const s = new Vector3().crossVectors(f, n);
  const p = (a: number, b: number, c: number): V3 => {
    const v = new Vector3(...at).addScaledVector(f, a * size).addScaledVector(s, b * size).addScaledVector(n, c * size);
    return [v.x, v.y, v.z];
  };
  const across = s.toArray() as unknown as V3;
  k.add(sweep([{ at: p(-0.8, 0, 0), w: size * 0.55, h: size * 0.45 }, { at: p(0, 0, 0), w: size * 0.88, h: size * 0.44 }, { at: p(0.8, 0, 0.03), w: size * 0.84, h: size * 0.33 }], { sides: 8, ends: [size * 0.2, size * 0.12], side: across }), colour, { shine });
  for (const i of [-1.5, -0.5, 0.5, 1.5]) {
    const long = Math.abs(i) > 1 ? 0.86 : 1;
    k.add(sweep([{ at: p(0.7, i * 0.44, 0), w: size * 0.23 }, { at: p(0.75 + 0.75 * long, i * 0.52, curl * 0.45), w: size * 0.21 }, { at: p(0.75 + 1.25 * long, i * 0.55, curl * 1.25), w: size * 0.15 }], { sides: 5, ends: ["open", size * 0.1], side: across }), colour, { shine });
  }
  const t = -side;
  k.add(sweep([{ at: p(-0.3, t * 0.6, 0.05), w: size * 0.27 }, { at: p(0.35, t * 1.2, 0.35), w: size * 0.23 }, { at: p(0.85, t * 1.35, 0.65), w: size * 0.16 }], { sides: 5, ends: ["open", size * 0.1], side: across }), colour, { shine });
}

/** Points on the way from a hand (0) to its elbow (1). */
export const along = (at: V3, from: V3) => (t: number): V3 => [at[0] + (from[0] - at[0]) * t, at[1] + (from[1] - at[1]) * t, at[2] + (from[2] - at[2]) * t];

// ---- Cloth ----

export interface GownLook {
  colour: Paint;
  /** Half its width and depth at the hem. */
  wide: number;
  deep: number;
  top?: number;
  hem?: number;
  /** Folds of one half, and how deep they are. */
  folds?: number;
  fold?: number;
  /** Where it opens in front, in radians from straight ahead. */
  from?: number;
  /** How far every second point of the hem hangs lower. */
  torn?: number;
  /** Under 1 it spreads at once below the belt, over 1 only near the ground. */
  bell?: number;
  thick?: number;
}
/** One half of a robe or of the skirts of a coat; it swings with its leg. */
export function gown(k: Kit, m: Measures, side: 1 | -1, { colour, wide, deep, top = m.waist.y, hem = 0.014, folds = 5, fold = 0.06, from = 0, torn = 0, bell = 0.8, thick = 0 }: GownLook): void {
  const { waist } = m;
  const long = top - hem;
  const n = Math.round(folds * 1.4) * 2;
  const at = (t: number, i: number): V3 => {
    const a = from + ((Math.PI - from) * i) / n;
    const grow = t ** bell;
    const ends = i === 0 || i === n;
    const r = 1 - Math.sin((i * Math.PI) / 2) * 1.3 * fold * t;
    const drop = ends ? 0.5 : (1 - Math.sin((i * Math.PI) / 2)) / 2;
    return [side * Math.sin(a) ** 0.95 * (waist.w * 1.0 + (wide - waist.w) * grow) * r, top - t * long + (t === 1 ? (1 - drop) * torn : 0), Math.cos(a) * (waist.h * 1.0 + (deep - waist.h) * grow) * r];
  };
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85, () => {
    const rows = [1, 0.93, 0.7, 0.42, 0.18, 0].map((t) => Array.from({ length: n + 1 }, (_, i) => at(t, i)));
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), thick), colour, { crisp: true });
  });
}
/** A strip of cloth down the front or the back of a robe, between the legs. */
export function panel(k: Kit, m: Measures, { colour, half, deep, top = m.waist.y, hem = 0.02, back = false, bell = 0.8, flare = 0.3 }: { colour: Paint; half: number; deep: number; top?: number; hem?: number; back?: boolean; bell?: number; flare?: number }): void {
  k.soft(() => 0, () => {
    const rows = [1, 0.93, 0.6, 0.3, 0].map((t): V3[] => [-1, -0.5, 0, 0.5, 1].map((s) => {
      const z = m.waist.h + (deep - m.waist.h) * t ** bell + 0.01 - s * s * 0.004;
      return [s * half * (1 + t * flare), top - t * (top - hem), back ? -z : z];
    }));
    k.add(sheet(back ? rows.map((r) => r.reverse()) : rows, 0.004), colour, { crisp: true });
  });
}

export interface CloakLook extends Pick<Drape, "colour" | "trim" | "crest" | "edge" | "lining" | "from" | "folds"> {
  /** Half its width at the shoulders and at the hem. */
  wide?: readonly [number, number];
  top?: number;
  long: number;
  /** How far it stands off behind, at the shoulders and at the hem. */
  back?: readonly [number, number];
  fold?: number;
  torn?: number;
  /** Moves it sideways, for a cloak on one shoulder. */
  x?: number;
}
/** A cloak in folds down the back; a part of its own (`tail`) that swings from the shoulders. */
export function cloak(k: Kit, m: Measures, { wide = [m.shoulder.x * 0.95, m.shoulder.x * 1.35], top = m.shoulder.y + 0.03, long, back = [m.chest.h * 1.15, m.chest.h * 1.15 + 0.07], fold = 0.016, x = 0, ...look }: CloakLook): void {
  k.part("tail", [x, top, -back[0]], () => k.soft((_x, y) => (top - y) / long, () => k.group({ x }, () => drape(k, { y: top, end: top - long, top: wide[0], hem: wide[1], z: back[0], back: back[1] - back[0], wrap: [0.05, 0.045], depth: fold, ...look }))));
}

/** A closed collar or band round the body at `y`. */
export const band = (k: Kit, y: number, [w, h]: readonly [number, number], high: number, colour: number, shine = 0, sides = 14, square = 2.3): void => void k.add(lathe([[0.96, -high], [1.04, -high * 0.5], [1.04, high * 0.5], [0.96, high]], sides, { square, ends: ["open", "open"] }), colour, { y, s: [w, 1, h], shine });

/** A trunk through half widths and depths at heights, bottom first. */
export const trunkOf = (k: Kit, rings: readonly (readonly [number, number, number, number?])[], colour: Paint, { shine = 0, sides = 16, square = 2.3, crisp = false } = {}): void => void k.add(sweep(rings.map(([y, w, h, z = 0]): Ring => ({ at: [0, y, z], w, h })), { sides, square, ends: ["open", "open"] }), colour, { shine, crisp });

/** A strand of hair, a ribbon or a flame's tongue through points, `w` wide in the middle. */
export function strand(k: Kit, line: readonly V3[], w: number, colour: Paint, { flat = 0.6, sides = 6, root = 0.8, side = [1, 0, 0] as V3, glow = false } = {}): void {
  const n = line.length - 1;
  k.add(sweep(line.map((at, i) => { const r = w * (i === 0 ? root : i === n ? 0.12 : 1 - (i / n) ** 3 * 0.4); return { at, w: r, h: r * flat }; }), { sides, ends: [w * 0.2, w * 0.1], side }), colour, { glow });
}

/** Whole turns over a motion, counted so that they start and end at 0. */
export const turns = (t: number, times: number): number => (t * times - Math.round(t * times)) * Math.PI * 2;
/** A rise to 1 at `up`, held to `down`, and back. */
export const hold = (p: number, up: number, down: number): number => curve(p, [[0, 0], [up, 1], [down, 1], [1, 0]]);
/** An outline for the figure's side `s`; the given one is for its left. */
export const mirrored = (outline: readonly (readonly [number, number])[], s: 1 | -1): [number, number][] => (s > 0 ? outline.map(([x, y]) => [x, y] as [number, number]) : outline.map(([x, y]) => [-x, y] as [number, number]).reverse());

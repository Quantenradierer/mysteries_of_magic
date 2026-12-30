// Pieces that the heroes of batch 14 share (docs/art/models-3d.md, F): measures of a person, faces, robes, cloaks, bows, and
// motions laid over the common ones.
import { type Kit, type Paint, shape } from "../kit";
import { add, envelope, MARCH_RATE, poseOf, TAU } from "../motion";
import type { Gait, OwnMotions, Pose } from "../rig";
import { lathe, plate, type Ring, sheet, sweep, type V3 } from "../shapes";
import { mix } from "./body";
import { byCell, type Drape, drape, gaze, visage } from "./hero-form";
import { both, CREAM, DARK_LEATHER, type Fit, fist, GOLD, type Measures, shade, STEEL } from "./soldier";

export interface Build {
  /** Size against a human troop. */
  s: number;
  /** Length of the legs, the trunk and the arms against a human's. */
  legs?: number;
  torso?: number;
  reach?: number;
  /** Half widths and half depths on a human's scale. */
  shoulder?: number;
  chest?: readonly [number, number];
  waist?: readonly [number, number];
  hip?: number;
  head?: number;
  headZ?: number;
  arm?: number;
  leg?: number;
  /** A bent back, on a human's scale. */
  lean?: number;
  /** How far the head stands over the shoulders. */
  neck?: number;
}

/** The measures of a person; the feet always reach the ground. */
export function person({ s, legs = 1, torso = 1, reach = 1, shoulder = 0.096, chest = [0.09, 0.064], waist = [0.072, 0.054], hip = 0.046, head = 0.07, headZ = 0.012, arm = 1, leg = 1, lean = 0, neck = 0.106 }: Build): Measures {
  const [thigh, shin] = [0.085 * legs * s, 0.078 * legs * s];
  const y = 0.04 * s + (thigh + shin) * 0.985;
  const top = y + 0.166 * torso * s;
  return {
    unit: s,
    hip: { x: hip * s, y },
    thigh,
    shin,
    shoulder: { x: shoulder * s, y: top, z: lean * s },
    upper: 0.085 * reach * s,
    fore: 0.085 * reach * s,
    head: { y: top + neck * s, z: headZ * s, r: head * s },
    chest: { y: y + 0.125 * torso * s, w: chest[0] * s, h: chest[1] * s },
    waist: { y: y + 0.048 * s, w: waist[0] * s, h: waist[1] * s },
    arm: arm * s,
    leg: leg * s,
    lean: lean * s,
  };
}

export interface Face {
  skin: number;
  /** Brows; the lids of a woman are drawn in it too. */
  hair: number;
  iris?: number;
  jaw?: number;
  /** Large eyes under lids, a small nose and red lips. */
  woman?: boolean;
  nose?: number;
  /** How far the brows fall to the nose. */
  frown?: number;
  ears?: boolean;
  mouth?: number | false;
}

/** A whole head without its hair, in the space of a human head (its middle at 0, half its width 0.07). */
export function face(k: Kit, { skin, hair, iris = 0x221a18, jaw = 1, woman = false, nose = 1, frown = 0.16, ears = true, mouth = woman ? 0xc0564e : shade(skin, 0.66) }: Face): void {
  visage(k, skin, jaw);
  k.add(sweep([{ at: [0, -0.13, -0.012], w: woman ? 0.029 : 0.037 }, { at: [0, -0.05, -0.006], w: woman ? 0.027 : 0.034 }], { sides: 9, ends: ["open", "open"] }), shade(skin, 0.88));
  k.add(sweep([{ at: [0, 0.008, 0.062], w: 0.006 * nose }, { at: [0, -0.012, 0.0735], w: 0.0095 * nose }, { at: [0, -0.025, 0.07], w: 0.0125 * nose, h: 0.009 * nose }], { sides: 6, ends: ["open", 0.004] }), shade(skin, 0.95));
  both((s) => {
    gaze(k, s, [0.028, -0.001, 0.0585], woman ? 0.0142 : 0.0122, iris, { tall: woman ? 1.16 : 1.05 });
    if (woman) k.add(sweep([{ at: [s * 0.014, 0.0135, 0.066], w: 0.003 }, { at: [s * 0.029, 0.018, 0.0625], w: 0.0045 }, { at: [s * 0.046, 0.0095, 0.05], w: 0.002 }], { sides: 4, ends: [0.001, 0.003], side: [0, 1, 0] }), 0x33211d);
    k.add(sweep([{ at: [s * 0.011, 0.027 - frown * 0.03, 0.066], w: woman ? 0.003 : 0.0055 }, { at: [s * 0.029, 0.03, 0.063], w: woman ? 0.0036 : 0.0068 }, { at: [s * 0.05, 0.023 + frown * 0.02, 0.047], w: 0.002 }], { sides: 5, ends: [0.002, 0.002], side: [0, 1, 0] }), hair);
    if (ears) k.add(shape.ball(0.0165, 7), shade(skin, 0.94), { x: s * 0.067, y: -0.008, z: -0.002, s: [0.5, 1.1, 0.8] });
    if (woman) k.add(shape.ball(0.011, 6), 0xe58f7c, { x: s * 0.0405, y: -0.026, z: 0.0465, s: [1, 0.62, 0.25], ry: s * 0.72 });
  });
  if (mouth !== false) k.add(sweep([{ at: [-0.014, -0.0455, 0.0525], w: 0.0018 }, { at: [0, -0.047, 0.0575], w: woman ? 0.0045 : 0.0032 }, { at: [0.014, -0.0455, 0.0525], w: 0.0018 }], { sides: 5, ends: [0.001, 0.001], side: [0, 1, 0] }), mouth);
}

/** A lock of hair, a strand of a beard, a strap: a flat sweep along `line`; `w` runs from its first to its last point. */
export function strand(k: Kit, line: readonly V3[], w: readonly number[], colour: Paint, { flat = 0.6, sides = 7, side = [1, 0, 0] as V3 } = {}): void {
  k.add(sweep(line.map((at, i): Ring => ({ at, w: w[i]!, h: w[i]! * flat })), { sides, ends: [0.004, 0.006], side }), colour);
}

/** A plait from `a` down to `b`: a row of knots, a gold ring near its end. */
export function plait(k: Kit, line: readonly V3[], w: number, colour: number, ring: number = GOLD): void {
  const rings: Ring[] = [];
  const steps = (line.length - 1) * 4;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (line.length - 1);
    const j = Math.min(line.length - 2, Math.floor(t));
    const thin = 1 - (i / steps) * 0.35;
    rings.push({ at: mix(line[j]!, line[j + 1]!, t - j), w: w * (i % 2 ? 1.12 : 0.72) * thin });
  }
  k.add(sweep(rings, { sides: 7, ends: ["open", 0.006] }), colour);
  const [end, before] = [line[line.length - 1]!, line[line.length - 2]!];
  k.add(sweep([{ at: mix(end, before, 0.16), w: w * 1.02 }, { at: mix(end, before, -0.12), w: w * 1.02 }], { sides: 8 }), ring, { shine: 0.8 });
  strand(k, [mix(end, before, -0.1), mix(end, before, -0.5), mix(end, before, -0.95)], [w * 0.7, w * 0.95, w * 0.15], colour, { flat: 1, sides: 6 });
}

/** A closed hand with a thumb. */
export function hand(k: Kit, colour: number, size: number, at: V3, side: number): void {
  fist(k, colour, size, at, 9);
  k.add(shape.ball(size * 0.42, 6), shade(colour, 0.95), { x: at[0] - side * size * 0.45, y: at[1] + size * 0.45, z: at[2] + size * 0.6, s: [1.2, 0.8, 0.9] });
}
/** A band round the forearm, from the share `from` to `to` of the way from the hand to the elbow. */
export function bracer(k: Kit, at: V3, elbow: V3, from: number, to: number, w: number, colour: number, shine = 0, flare = 1): void {
  k.add(sweep([{ at: mix(at, elbow, to), w: w * 1.18 * flare }, { at: mix(at, elbow, from), w }], { sides: 10 }), colour, { shine });
}

export interface RobeLook {
  colour: number;
  trim?: number;
  /** The strip down the front. */
  front?: number;
  /** Half width and depth at the hem against the waist. */
  wide?: number;
  deep?: number;
  /** The height of its hem over the ground, in tiles. */
  hem?: number;
  /** The share of its length that the trim takes. */
  edge?: number;
  fold?: number;
  /** The colour of every second gore. */
  gore?: number;
  /** How far it follows the legs. */
  follow?: number;
  /** Straight (1) or bell-shaped (less). */
  bell?: number;
}
/** One half of a skirt or robe, from the belt down; it swings with its leg. */
export function robe(k: Kit, { m }: Fit, side: 1 | -1, { colour, trim = colour, front, wide = 2, deep = 2.1, hem = 0.014, edge = 0.09, fold = 0.08, follow = 0.85, bell = 0.62, gore = colour }: RobeLook): void {
  const { waist } = m;
  const top = waist.y - 0.002;
  const long = top - hem;
  const at = (t: number, a: number, f: number): V3 => {
    const grow = t ** bell;
    const r = 1 + f * fold * t;
    return [side * Math.max(0, Math.sin(a)) ** 0.92 * waist.w * (0.98 + (wide - 0.98) * grow) * r, top - t * long, Math.cos(a) * waist.h * (0.98 + (deep - 0.98) * grow) * r];
  };
  const n = 14;
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * follow, () => {
    const rows = [1, 1 - edge, 0.7, 0.42, 0.18, 0].map((t) => Array.from({ length: n + 1 }, (_, i) => at(t, (i / n) * Math.PI, -Math.sin((i * Math.PI) / 2) * 1.25)));
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), byCell(n, (j, i) => (j === 0 ? trim : i % 4 < 2 ? colour : gore)));
  });
  if (side < 0 || front === undefined) return;
  k.soft(() => 0, () => {
    const half = 0.024 * m.unit;
    k.add(sheet([1.004, 0.6, 0.3, 0.12, 0].map((t): V3[] => [-1, 0, 1].map((s) => [s * half * (0.75 + t * 0.6), top - t * long, at(t, 0, 0)[2] + 0.008 - Math.abs(s) * 0.004])), 0), front);
  });
}

export interface CloakLook extends Pick<Drape, "crest" | "edge" | "lining" | "from"> {
  colour: number;
  trim?: number;
  /** Half its width at the top and at the hem, and where the hem hangs, in tiles. */
  top?: number;
  bottom?: number;
  hem?: number;
  /** How far the hem stands out behind. */
  out?: number;
  torn?: number;
  fold?: number;
  folds?: number;
}
/** A cloak on the back. It is the part `tail`, so that a walk can let it fly. */
export function cloak(k: Kit, { m }: Fit, { colour, trim = colour, top = m.shoulder.x * 0.95, bottom = m.shoulder.x * 1.45, hem = 0.05, out = 0.07 * m.unit, torn = 0, fold = 0.016, folds = 5, edge, lining, from, crest }: CloakLook): void {
  const y0 = m.shoulder.y + 0.022 * m.unit;
  const z0 = -m.chest.h * 1.02 - 0.006;
  k.part("tail", [0, y0, z0], () => k.soft((_x, y) => Math.max(0, (y0 - y) / (y0 - hem)) ** 1.3, () => drape(k, { y: y0, end: hem, top, hem: bottom, z: -z0, back: out, wrap: [m.chest.h * 0.62, m.chest.h * 0.62 + 0.03], folds, depth: fold, torn, colour, trim, edge, lining, from, crest })));
}

/** Loose cloth from the front of the belt, `long` down, moving a little with the legs. */
export function tabard(k: Kit, { m, trunk }: Fit, colour: number, { half = 0.032, long = 0.13, z = 1.2, back = false, trim = colour, tip = 0.02 } = {}): void {
  const [u, dir] = [m.unit, back ? -1 : 1];
  const y0 = m.waist.y - 0.004;
  const rows = [1, 0.88, 0.5, 0].map((t): V3[] => [-1, 0, 1].map((s) => [s * dir * half * u * (0.85 + t * 0.35), y0 - t * long * u - (t === 1 && s === 0 ? tip * u : 0), dir * (m.waist.h * z + t * 0.03 * u + (s === 0 ? 0.006 : 0))]));
  k.add(sheet(rows, 0.006), (_x, y) => (y < y0 - long * u * 0.9 ? trim : colour), { crisp: true, ry: trunk });
}

export interface BowLook {
  /** From the grip to a tip, on a human's scale. */
  tip: number;
  /** How far the tips lie behind the grip, and how far they turn forward again. */
  sweep: number;
  recurve?: number;
  wood: number;
  ends?: number;
  fletch?: number;
  thick?: number;
}
/** A bow in the left hand, its string drawn to where the right hand is. */
export function bow(k: Kit, f: Fit, { tip, sweep: back, recurve = 0, wood, ends = GOLD, fletch = 0xc8402f, thick = 1 }: BowLook): void {
  const nock: V3 = [-f.shaft[0], -f.shaft[1], -f.shaft[2]];
  const at = (t: number): V3 => {
    const a = Math.abs(t);
    return [0, t * tip, 0.012 - back * a * a + (a > 0.7 ? recurve * ((a - 0.7) / 0.3) ** 1.5 : 0)];
  };
  const steps = [-1, -0.9, -0.76, -0.55, -0.3, 0, 0.3, 0.55, 0.76, 0.9, 1];
  k.add(sweep(steps.map((t) => ({ at: at(t), w: (0.0155 - Math.abs(t) * 0.0065) * thick, h: (0.0135 - Math.abs(t) * 0.005) * thick })), { sides: 7, ends: [0.006, 0.006] }), wood);
  k.add(lathe([[0.02, -0.034], [0.021, 0], [0.02, 0.034]], 8), DARK_LEATHER, { z: 0.012 });
  both((s) => {
    k.add(lathe([[0.0205, -0.006], [0.0205, 0.006]], 8), ends, { y: s * 0.038, z: 0.011, shine: 0.7 });
    k.add(sweep([{ at: at(s * 0.88), w: 0.0135 * thick }, { at: at(s * 1.02), w: 0.0125 * thick }], { sides: 7, ends: [0, 0.005] }), ends, { shine: 0.7 });
  });
  const end = (s: number): V3 => at(s * 0.93);
  k.part("string", nock, () => {
    k.soft((_x, y) => 1 - Math.abs(y - nock[1]) / tip, () => both((s) => k.add(sweep([{ at: nock, w: 0.0036 }, { at: end(s), w: 0.0036 }], { sides: 3, ends: ["open", "open"] }), 0xf6f0e0)));
    k.part("arrow", nock, () => {
      const head: V3 = [nock[0] * 0.2 - 0.012, nock[1] * 0.2 + 0.006, 0.1];
      k.add(sweep([{ at: nock, w: 0.0062 }, { at: head, w: 0.0062 }], { sides: 5 }), CREAM);
      k.add(shape.cone(0.0165, 0.05, 4), STEEL, { x: head[0], y: head[1], z: head[2] + 0.022, rx: Math.PI / 2, shine: 0.8 });
      for (const [w, h] of [[0.032, 0.005], [0.005, 0.032]] as const) k.add(shape.box(w, h, 0.045), fletch, { x: nock[0] * 0.88, y: nock[1] * 0.88, z: nock[2] + 0.034 });
    });
  });
}

/** Arrows in a quiver standing at 0, its mouth up; on a human's scale. */
export function quiver(k: Kit, colour: number, band: number, feathers: readonly number[]): void {
  k.add(lathe([[0.024, -0.11], [0.03, -0.04], [0.037, 0.075]], 10, { ends: [0.01, "open"] }), colour);
  k.add(lathe([[0.04, 0.056], [0.0415, 0.066], [0.04, 0.078]], 10, { ends: ["open", 0] }), band, { shine: 0.7 });
  k.add(lathe([[0.0275, -0.085], [0.0285, -0.07]], 10, { ends: ["open", "open"] }), band, { shine: 0.7 });
  feathers.forEach((c, i) => {
    const a = (i / feathers.length) * TAU;
    const [x, z, y] = [Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0.095 + (i % 2) * 0.014];
    k.add(shape.cylinder(0.0032, 0.0032, 0.05, 4), 0xc9a872, { x, y, z });
    for (const ry of [a, a + Math.PI / 2]) k.add(plate([[-0.012, -0.024], [0.012, -0.024], [0.012, 0.016], [0, 0.026], [-0.012, 0.016]], 0.004), c, { x, y: y + 0.036, z, ry });
  });
}

/** The common walk with a cloak that flies behind, and more on top if `more` says so (`a` is the phase, `k` the strength). */
export function flowing(gait: Gait, by = 0.4, more?: (a: number, k: number) => Pose): OwnMotions["walk"] {
  return (at, cells, offset) => {
    const [a, k] = [(at * MARCH_RATE + offset * 0.18) * TAU, envelope(at, cells, 0.25)];
    const pose = add(poseOf(gait, { walk: { at, cells } }, offset), { tail: { rx: k * by * (1 + 0.22 * Math.sin(a * 2)) } });
    return more ? add(pose, more(a, k)) : pose;
  };
}
/** The common blow at `p`, for a motion that adds to it. `poseOf` gives each figure its own part of the time; this undoes it. */
export const common = (gait: Gait, kind: "strike" | "hit" | "idle", p: number): Pose => poseOf(gait, { [kind]: p * 0.84 });

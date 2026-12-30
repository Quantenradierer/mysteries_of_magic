// Pieces that the creatures of Death share (docs/art/models-3d.md, E): limbs with claws, bat wings, and blows with bare hands.
import { type Kit, type Paint, shape } from "../kit";
import { curve } from "../motion";
import type { Pose } from "../rig";
import { type Ring, sheet, sweep, type V3 } from "../shapes";
import { mix } from "./body";
import { followsFinger, muscle, nearBone } from "./pelt";

export type Side = 1 | -1;

/** A colour between two others. */
export const tint = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};

/** The point of the left side on side `s`. */
export const on = (s: Side, [x, y, z]: V3): V3 => [s * x, y, z];

const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V3, ...more: readonly (readonly [V3, number])[]): V3 => more.reduce<V3>((p, [v, f]) => [p[0] + v[0] * f, p[1] + v[1] * f, p[2] + v[2] * f], a);
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export interface HandLook {
  size: number;
  skin: number;
  /** The colour of the claws. */
  claw: number;
  fingers?: number;
  /** How long the fingers are, and how far they spread. */
  long?: number;
  spread?: number;
  /** Where the finger tips bend to. */
  curl?: V3;
  sides?: number;
}

/** An open hand at the end of an arm that comes from `from`: a broad palm, fingers that end in claws, and a thumb inside. */
export function clawHand(k: Kit, s: Side, at: V3, from: V3, { size, skin, claw, fingers = 3, long = 1, spread = 0.5, curl = [0, -0.6, 0.5], sides = 4 }: HandLook): void {
  const d = unit(minus(at, from));
  // Across the hand: sideways, square to the arm.
  const n = unit(cross(d, [1, 0, 0.001]));
  const a = unit(cross(n, d));
  k.add(sweep([{ at: plus(at, [d, -size * 0.25]), w: size * 0.42, h: size * 0.36 }, { at: plus(at, [d, size * 0.3]), w: size * 0.68, h: size * 0.42 }, { at: plus(at, [d, size * 0.8]), w: size * 0.6, h: size * 0.32 }], { sides: sides + 1, ends: ["open", size * 0.12], side: a }), skin);
  const finger = (root: V3, way: V3, l: number, w: number): void => {
    const joint = plus(root, [way, l * 0.42]);
    const nail = plus(joint, [way, l * 0.24], [curl, l * 0.16]);
    const tip = plus(nail, [way, l * 0.26], [curl, l * 0.4]);
    k.add(sweep([{ at: root, w }, { at: joint, w: w * 0.92 }, { at: nail, w: w * 0.72 }], { sides, ends: ["open", "open"] }), skin);
    k.add(sweep([{ at: nail, w: w * 0.86 }, { at: tip, w: w * 0.08 }], { sides, ends: [0, "open"] }), claw, { shine: 0.2 });
  };
  for (let i = 0; i < fingers; i++) {
    const t = fingers === 1 ? 0 : (i / (fingers - 1)) * 2 - 1;
    finger(plus(at, [d, size * 0.7], [a, t * size * 0.46]), unit(plus(d, [a, t * spread])), size * 1.7 * long * (1 - Math.abs(t) * 0.12), size * 0.23);
  }
  finger(plus(at, [d, size * 0.2], [a, -s * size * 0.45]), unit(plus(d, [a, -s * 1.1])), size * 1.15 * Math.sqrt(long), size * 0.22);
}

/** Half widths along the two parts of a limb: at the root, at its thickest, at the middle joint, below it, and at the end. */
export type Widths = readonly [number, number, number, number, number];

/** Where the bend of a limb opens to. */
const inside = (a: V3, b: V3, c: V3): V3 => unit(minus(mix(a, c, 0.5), b));

/** An arm of the parts `arm` and `fore`; places are those of the left side. With `form` its muscles show. */
export function arm(k: Kit, s: Side, shoulder: V3, elbow: V3, wrist: V3, w: Widths, skin: Paint, sides: number, hand: (at: V3, from: V3) => void, form = false): void {
  const [a, b, c] = [on(s, shoulder), on(s, elbow), on(s, wrist)];
  const bend = inside(a, b, c);
  k.part(s > 0 ? "armL" : "armR", a, () => {
    k.add(sweep(form ? muscle(a, b, w[0], w[1], w[2], bend, 0.42) : [{ at: a, w: w[0] }, { at: mix(a, b, 0.4), w: w[1] }, { at: b, w: w[2] }], { sides, ends: [w[0] * 0.6, w[2] * 0.5] }), skin);
    k.part(s > 0 ? "foreL" : "foreR", b, () => {
      k.add(sweep(form ? muscle(b, c, w[2] * 0.98, w[3], w[4], plus([0, 0, 0], [bend, -1]), 0.3) : [{ at: b, w: w[2] * 0.98 }, { at: mix(b, c, 0.35), w: w[3] }, { at: c, w: w[4] }], { sides, ends: [w[2] * 0.4, "open"] }), skin);
      hand(c, b);
    });
  });
}

/** A leg of the parts `leg` and `shin`; with a `hock` it stands on its toes like an animal's. With `form` its muscles show. */
export function leg(k: Kit, s: Side, hip: V3, knee: V3, hock: V3 | undefined, ankle: V3, w: Widths, skin: Paint, sides: number, foot: (at: V3) => void, form = false): void {
  const [a, b, d] = [on(s, hip), on(s, knee), on(s, ankle)];
  const bend = inside(a, b, hock ? on(s, hock) : d);
  k.part(s > 0 ? "legL" : "legR", a, () => {
    k.add(sweep(form ? muscle(a, b, w[0], w[1], w[2], plus([0, 0, 0], [bend, -1])).map((r) => ({ ...r, w: r.w * 0.92, h: r.w * 1.06 })) : [{ at: a, w: w[0] * 0.9, h: w[0] }, { at: mix(a, b, 0.4), w: w[1] * 0.9, h: w[1] }, { at: b, w: w[2] }], { sides, ends: [w[0] * 0.5, w[2] * 0.5] }), skin);
    k.part(s > 0 ? "shinL" : "shinR", b, () => {
      const c = hock && on(s, hock);
      k.add(sweep([...(form ? muscle(b, c ?? d, w[2] * 0.98, w[3], w[4] * 1.1, bend, 0.32).slice(0, 3) : [{ at: b, w: w[2] * 0.98 }, { at: mix(b, c ?? d, 0.4), w: w[3] }]), ...(c ? [{ at: c, w: w[4] * 1.12 }] : []), { at: d, w: w[4] }], { sides, ends: [w[2] * 0.4, "open"] }), skin);
      foot(d);
    });
  });
}

/** A paw on the ground: `at` is the ankle. */
export function paw(k: Kit, s: Side, [x, y, z]: V3, size: number, skin: Paint, claw: number, { toes = 3, turn = 0.2, sides = 6 } = {}): void {
  k.group({ x, z, ry: s * turn }, () => {
    k.add(sweep([{ at: [0, y, -size * 0.35], w: size * 0.42, h: size * 0.4 }, { at: [0, size * 0.42, size * 0.25], w: size * 0.62, h: size * 0.4 }, { at: [0, size * 0.27, size * 0.95], w: size * 0.7, h: size * 0.26 }], { sides, ends: [size * 0.2, size * 0.15], square: 2.5, turn: Math.PI / sides }), skin);
    for (let i = 0; i < toes; i++) {
      const t = toes === 1 ? 0 : (i / (toes - 1)) * 2 - 1;
      k.add(shape.cone(size * 0.2, size * 0.75, 4), claw, { x: t * size * 0.5, y: size * 0.2, z: size * (1.3 - Math.abs(t) * 0.12), rx: Math.PI / 2 + 0.2, ry: t * 0.3, shine: 0.2 });
    }
  });
}

export interface WingLook {
  root: V3;
  elbow: V3;
  wrist: V3;
  /** The ends of the fingers, from the top down. */
  tips: readonly V3[];
  /** Where the last skin meets the body. */
  foot: V3;
  bone: number;
  /** The skin at the arm and at the hem. */
  inner: number;
  outer: number;
  /** How thick the bones are. */
  thick?: number;
  /** How deep the hem is cut between two fingers. */
  cut?: number;
  rows?: number;
  cols?: number;
  sides?: number;
  claw?: number;
  /** Lets the skin hang in rags: every second point of the hem reaches this much further. */
  torn?: number;
}

/** A bat's wing of the parts `wing` and `tip`; places are those of the left side. */
export function batWing(k: Kit, s: Side, look: WingLook): void {
  const { bone, inner, outer, thick = 0.02, cut = 0.2, rows = 4, cols = 5, sides = 5, torn = 0 } = look;
  const [root, elbow, wrist, foot] = [look.root, look.elbow, look.wrist, look.foot].map((p) => on(s, p)) as [V3, V3, V3, V3];
  const tips = look.tips.map((p) => on(s, p));
  const reach = Math.hypot(...minus(tips[0]!, wrist));
  const finger = (i: number, t: number): V3 => plus(mix(wrist, tips[i]!, t), [[s * 0.35, 1, -0.3], Math.sin(t * Math.PI) * reach * 0.1 * (1 - i * 0.2)]);
  // Paler towards the hem and between the bones, where light shines through.
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], reach * 0.16);
  const paint: Paint = (x, y, z) => tint(tint(inner, outer, (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach - 0.2) * 1.2), bone, near(x, y, z) * 0.6);
  const skin = (edge: (t: number, u: number) => V3): void => {
    const grid = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i): V3 => {
      const [t, u] = [j / (rows - 1), i / (cols - 1)];
      const arc = Math.sin(u * Math.PI);
      const rag = j === rows - 1 && i > 0 && i < cols - 1 ? (i % 2 ? torn : -torn) : 0;
      const p = edge(t * (1 - cut * arc + rag), u);
      return [p[0], p[1] - arc * t * reach * 0.03, p[2] - arc * t * reach * 0.09];
    }));
    if (s < 0) for (const r of grid) r.reverse();
    k.add(sheet(grid, 0.004), paint);
  };
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep([{ at: root, w: thick * 1.7 }, { at: elbow, w: thick * 1.15 }, { at: wrist, w: thick }], { sides, ends: [thick, thick * 0.6], side: [0, 0, 1] }), bone);
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      tips.forEach((_, i) => k.add(sweep([0, 0.35, 0.7, 1].map((t): Ring => ({ at: finger(i, t), w: thick * 0.8 * (1 - t * 0.8) })), { sides: sides - 1, ends: ["open", thick * 0.4], side: [0, 0, 1] }), bone));
      for (let i = 0; i + 1 < tips.length; i++) skin((t, u) => mix(finger(i, t), finger(i + 1, t), u));
      if (look.claw !== undefined) k.add(sweep([{ at: wrist, w: thick * 0.8 }, { at: plus(wrist, [[s * 0.1, 0.8, 0.5], thick * 3]), w: thick * 0.55 }, { at: plus(wrist, [[0, 0.75, 1], thick * 4.6]), w: 0.001 }], { sides: 4, ends: ["open", "open"] }), look.claw, { shine: 0.3 });
      const arms = (u: number): V3 => (u < 0.5 ? mix(root, elbow, u * 2) : mix(elbow, wrist, u * 2 - 1));
      // The skin to the body follows the arm on one side and the last finger on the other.
      const last = tips.length - 1;
      k.soft(followsFinger([foot, root, elbow, wrist], (t) => finger(last, t)), () => {
        skin((t, u) => (u <= 0.001 ? finger(last, t) : mix(arms(1 - u), mix(tips[last]!, foot, u), t)));
      });
    });
  });
}

/** A blow with both claws: first the right one, from high outside down across the body, then the left. `high` is how far they go up. */
export function rake(p: number, { high = 1.5, lean = 0.26, forward = 0.05 } = {}): Pose {
  const right = curve(p, [[0, 0], [0.34, -high], [0.54, -high * 0.12], [0.66, 0], [1, 0]]);
  const left = curve(p, [[0, 0], [0.24, 0], [0.5, -high * 0.9], [0.7, -high * 0.1], [0.82, 0], [1, 0]]);
  const turn = curve(p, [[0, 0], [0.34, -0.42], [0.55, 0.5], [0.74, -0.3], [1, 0]]);
  const bow = curve(p, [[0, 0], [0.32, -lean * 0.45], [0.55, lean], [0.74, lean * 0.85], [1, 0]]);
  return {
    body: { rx: bow * 0.6, z: curve(p, [[0, 0], [0.32, -forward * 0.5], [0.56, forward], [0.74, forward], [1, 0]]) },
    chest: { ry: turn, rx: bow * 0.6 },
    head: { ry: -turn * 0.7, rx: -bow * 0.5 },
    jaw: { rx: curve(p, [[0, 0], [0.3, 0.4], [0.7, 0.4], [1, 0]]) },
    armR: { rx: right, rz: right * 0.2 },
    armL: { rx: left, rz: -left * 0.2 },
    foreR: { rx: right * 0.25 },
    foreL: { rx: left * 0.25 },
    legL: { rx: -bow * 1.5 },
    legR: { rx: bow * 1.4 },
    tail: { ry: -turn * 0.5 },
  };
}

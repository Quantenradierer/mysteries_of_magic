// What the creatures of Chaos share (docs/art/models-3d.md, E): flames, glowing seams, wings of skin, and points on a body.
import { type Kit, type Paint, shape } from "../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { followsFinger, nearBone } from "./pelt";

export const FLAME = { root: 0xffefa0, middle: 0xff9620, tip: 0xbe260f } as const;
export type Fire = { root: number; middle: number; tip: number };
export const EMBER = 0xff8a24;

export const mix = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const fireAt = (t: number, fire: Fire = FLAME): number => (t < 0.45 ? mix(fire.root, fire.middle, t / 0.45) : mix(fire.middle, fire.tip, (t - 0.45) / 0.55));

/** A ring of a sweep in one line. */
export const ring = (x: number, y: number, z: number, w: number, h = w): Ring => ({ at: [x, y, z], w, h });

/** The middle and the size of a line of rings at `t` (counted in rings). */
function between(rings: readonly Ring[], t: number): Required<Ring> {
  const j = Math.min(rings.length - 2, Math.max(0, Math.floor(t)));
  const [a, b, f] = [rings[j]!, rings[j + 1]!, t - j];
  return { at: lerp(a.at, b.at, f), w: a.w + (b.w - a.w) * f, h: (a.h ?? a.w) + ((b.h ?? b.w) - (a.h ?? a.w)) * f };
}

/**
 * A point on the skin of a sweep that runs forward or up (its sideways is x): `t` counts rings, `turn` goes round from +x
 * over the back (forward) or over the front (upright), in radians; `out` stands off the skin.
 */
export function skin(rings: readonly Ring[], t: number, turn: number, out = 0): V3 {
  const { at, w, h } = between(rings, t);
  const [p, q] = [between(rings, Math.max(0, t - 0.5)).at, between(rings, Math.min(rings.length - 1, t + 0.5)).at];
  const [dy, dz] = [q[1] - p[1], q[2] - p[2]];
  const len = Math.hypot(dy, dz) || 1;
  // Upright, the way round goes over the front; a body that lies goes over its back.
  const up = dz > Math.abs(dy) ? 1 : -1;
  const [c, d] = [Math.cos(turn) * (w + out), Math.sin(turn) * (h + out) * up];
  return [at[0] + c, at[1] + (d * dz) / len, at[2] - (d * dy) / len];
}

/** A glowing seam along points on a skin, thin at its ends. */
export function seam(k: Kit, points: readonly V3[], width = 0.007, colour: number = EMBER): void {
  k.add(sweep(points.map((at, i) => ({ at, w: i === 0 || i === points.length - 1 ? width * 0.25 : width })), { sides: 4 }), colour, { glow: true });
}

export interface Tongue {
  height: number;
  width: number;
  /** Where its tip leans to, in tiles. */
  lean?: readonly [number, number];
  /** How far it swings out on the way. */
  curl?: number;
  sides?: number;
  fire?: Fire;
  /** Where on the way from root to tip its colour starts: 0 is bright. */
  from?: number;
  flat?: number;
}

/** One tongue of flame: a drop that leans and swings back at its tip. */
export function tongue(k: Kit, at: V3, { height, width, lean = [0, 0], curl = 0.25, sides = 6, fire = FLAME, from = 0, flat = 1 }: Tongue): void {
  const wide = [0.62, 1, 0.86, 0.52, 0.03];
  const rings = [0, 0.2, 0.45, 0.72, 1].map((t, i): Ring => {
    const swing = Math.sin(t * Math.PI * 1.35) * curl * width;
    const far = t * t;
    return ring(at[0] + lean[0] * far + swing, at[1] + height * t, at[2] + lean[1] * far, width * wide[i]!, width * wide[i]! * flat);
  });
  k.add(sweep(rings, { sides, ends: [width * 0.3, 0.001] }), (_x, y) => fireAt(from + ((y - at[1]) / height) * (1 - from), fire), { glow: true });
}

/** A round eye that shines, with a slit of dark if `slit`. */
export function eye(k: Kit, at: V3, r: number, colour: number, side: number, slit = true): void {
  k.add(shape.ball(r, 6), colour, { x: at[0], y: at[1], z: at[2], s: [0.7, 0.9, 1.1], glow: true });
  if (slit) k.add(shape.gem(r * 0.5), 0x1a0b08, { x: at[0] + side * r * 0.5, y: at[1], z: at[2] + r * 0.62, s: [0.6, 1.3, 0.6] });
}

/** A tooth or claw: a thin cone from `a` to its point `b`. */
export function spike(k: Kit, a: V3, b: V3, w: number, colour: Paint, sides = 4, shine = 0.3): void {
  k.add(sweep([{ at: a, w }, { at: b, w: w * 0.06 }], { sides, ends: ["open", 0.001], side: Math.abs(b[0] - a[0]) > Math.hypot(b[1] - a[1], b[2] - a[2]) ? [0, 0, 1] : [1, 0, 0] }), colour, { shine });
}

export interface Webbed {
  /** All for the left wing; the right one is its mirror image. */
  root: V3;
  elbow: V3;
  wrist: V3;
  /** The ends of the fingers, the foremost first. */
  tips: readonly V3[];
  /** Where the skin meets the body. */
  foot: V3;
  /** Thickness of the arm at its root. */
  arm: number;
  bone: number;
  /** The colour of the skin at a share of the way out. */
  web: (far: number) => number;
  sides?: number;
  /** How finely the skin is made: rows out along a finger, columns between two. */
  rows?: number;
  cols?: number;
  cut?: number;
  thick?: number;
  shine?: number;
  /** Flames along the hem, this long. */
  fire?: number;
  /** A claw on the wrist. */
  claw?: number;
}

/** A wing of skin between fingers, in the parts `wingL`/`tipL` or `wingR`/`tipR`. */
export function webbed(k: Kit, s: 1 | -1, w: Webbed): void {
  const { sides = 6, rows = 4, cols = 5, cut = 0.2, thick = 0.004, shine = 0 } = w;
  const at = ([x, y, z]: V3): V3 => [s * x, y, z];
  const [root, elbow, wrist, foot] = [w.root, w.elbow, w.wrist, w.foot].map((p) => at(p)) as [V3, V3, V3, V3];
  const tips = w.tips.map(at);
  const reach = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));
  const finger = (i: number, t: number): V3 => {
    const p = lerp(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * 0.045;
    return [p[0] + s * b * 0.3, p[1] + b, p[2]];
  };
  const steps = (n: number): number[] => Array.from({ length: n }, (_, i) => i / (n - 1));
  // Dark beside the bones, warmer between them, where light shines through.
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], reach * 0.15);
  const colour: Paint = (x, y, z) => mix(w.web(Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach), mix(w.bone, w.web(0), 0.5), near(x, y, z) * 0.7);
  const put = (all: V3[][], turn: boolean): void => {
    if (turn) for (const r of all) r.reverse();
    k.add(sheet(all, thick), colour, { shine });
  };
  /** Flames that stand off a hem, the way the skin runs there. */
  const burn = (hem: (u: number) => V3, inner: (u: number) => V3): void => {
    if (!w.fire) return;
    const n = 9;
    const line = steps(n).map((u, i): V3[] => {
      const [p, q] = [hem(u), inner(u)];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) || 1;
      const far = (i % 2 ? 1 : 0.32) * w.fire! * (0.75 + ((i * 5) % 7) * 0.06);
      const out = (t: number): V3 => [p[0] + ((p[0] - q[0]) / d) * far * t, p[1] + ((p[1] - q[1]) / d) * far * t, p[2] + ((p[2] - q[2]) / d) * far * t];
      return [out(-0.35), out(0.35), out(1)];
    });
    const strip = [0, 1, 2].map((r) => line.map((c) => c[r]!));
    // Bright at the hem, red at the ends: painted row by row.
    k.add(sheet(strip.slice(0, 2), 0), (x, y, z) => (strip[0]!.some((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 1e-5) ? FLAME.root : FLAME.middle), { glow: true });
    k.add(sheet(strip.slice(1), 0), (x, y, z) => (strip[1]!.some((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 1e-5) ? FLAME.middle : FLAME.tip), { glow: true });
  };
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep([{ at: root, w: w.arm }, { at: lerp(root, elbow, 0.5), w: w.arm * 0.8 }, { at: elbow, w: w.arm * 0.58 }], { sides, ends: [w.arm * 0.3, w.arm * 0.3], side: [0, 0, 1] }), w.bone, { shine });
    k.add(sweep([{ at: elbow, w: w.arm * 0.58 }, { at: wrist, w: w.arm * 0.48 }], { sides, ends: [w.arm * 0.2, w.arm * 0.3], side: [0, 0, 1] }), w.bone, { shine });
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      tips.forEach((_, i) => k.add(sweep([0, 0.35, 0.7, 1].map((t) => ({ at: finger(i, t), w: w.arm * 0.4 * (1 - t * 0.75) })), { sides: Math.max(3, sides - 2), ends: ["open", 0.012], side: [0, 0, 1] }), w.bone, { shine }));
      for (let i = 0; i + 1 < tips.length; i++) {
        const p = (t: number, u: number): V3 => {
          const arc = Math.sin(u * Math.PI);
          const [a, b, c] = [finger(i, t * (1 - cut * arc)), finger(i + 1, t * (1 - cut * arc)), 0.045 * arc * t];
          const m = lerp(a, b, u);
          return [m[0], m[1] - c * 0.4, m[2] - c];
        };
        put(steps(rows).map((t) => steps(cols).map((u) => p(t, u))), s < 0);
        burn((u) => p(1, u), (u) => p(0.8, u));
      }
      if (w.claw) spike(k, wrist, [wrist[0] - s * w.claw * 0.1, wrist[1] + w.claw * 0.8, wrist[2] + w.claw * 0.6], w.arm * 0.4, 0xeadcbc);
      const last = tips.length - 1;
      k.soft(followsFinger([foot, root, elbow, wrist], (t) => finger(last, t)), () => {
        const arm = (u: number): V3 => (u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1));
        const p = (t: number, u: number): V3 => {
          if (u > 0.999) return finger(last, t);
          const arc = Math.sin(u * Math.PI);
          const d = lerp(arm(u), lerp(foot, tips[last]!, u), t * (1 - cut * arc));
          return [d[0], d[1], d[2] - 0.03 * arc * t];
        };
        put(steps(rows).map((t) => steps(cols).map((u) => p(t, u))), s > 0);
        burn((u) => p(1, u), (u) => p(0.8, u));
      });
    });
  });
}

export interface BeastLeg {
  /** For the left side: hip or shoulder, then down to the paw. `hock` is the heel of a hind leg. */
  top: V3;
  knee: V3;
  hock?: V3;
  paw: V3;
  /** Half widths at the top, the knee and over the paw. */
  w: readonly [number, number, number];
  /** Size of the paw. */
  foot: number;
  coat: Paint;
  sock: Paint;
  claw?: number;
  sides?: number;
}

/** A leg of a dog or a lion, in the parts of a four-legged body: a broad shoulder or haunch, a lean shank, and toes. */
export function beastLeg(k: Kit, s: 1 | -1, front: boolean, l: BeastLeg): void {
  const at = ([x, y, z]: V3): V3 => [s * x, y, z];
  const [top, knee, paw] = [at(l.top), at(l.knee), at(l.paw)];
  const hock = l.hock && at(l.hock);
  const { sides = 7 } = l;
  const [a, b, c] = l.w;
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    const mid = lerp(top, knee, 0.62);
    const back = front ? 0 : a * 0.12;
    k.add(sweep(smooth([{ at: [top[0] - s * a * 0.2, top[1] + a * 0.95, top[2] - back], w: a * 0.42, h: a * 0.72 }, { at: [top[0], top[1] - a * 0.1, top[2] - back * 0.5], w: a * 0.92, h: a * (front ? 1.22 : 1.5) }, { at: mid, w: b * 1.12, h: b * (front ? 1.35 : 1.7) }, { at: knee, w: b * 0.86, h: b * 1.02 }], 5), { sides, ends: [a * 0.2, b * 0.35] }), l.coat);
    k.part(names[1], knee, () => {
      const ankle: V3 = [paw[0], paw[1] + l.foot * 0.75, paw[2] - l.foot * 0.35];
      k.add(sweep([{ at: knee, w: b * 0.84, h: b }, ...(hock ? [{ at: lerp(knee, hock, 0.4), w: b * 0.8, h: b * 1.12 }, { at: hock, w: c * 0.74, h: c * 1.2 }] : [{ at: lerp(knee, ankle, 0.28), w: b * 0.88, h: b * 1.08 }, { at: lerp(knee, ankle, 0.74), w: c * 0.8, h: c * 0.9 }]), { at: ankle, w: c * 0.98 }], { sides, ends: ["open", "open"] }), l.sock);
      const f = l.foot;
      k.add(sweep([{ at: [paw[0], paw[1] + f * 0.1, paw[2] - f * 0.75], w: f * 0.62, h: f * 0.55 }, { at: [paw[0], paw[1] + f * 0.12, paw[2] + f * 0.2], w: f * 0.92, h: f * 0.68 }, { at: [paw[0], paw[1] - f * 0.02, paw[2] + f * 0.62], w: f * 0.86, h: f * 0.5 }], { sides, ends: [f * 0.2, f * 0.1], square: 2.6 }), l.sock);
      for (const x of [-0.56, 0, 0.56]) k.add(sweep([{ at: [paw[0] + x * f, paw[1] + f * 0.06, paw[2] + f * 0.5], w: f * 0.3, h: f * 0.36 }, { at: [paw[0] + x * f * 1.08, paw[1] - f * 0.1, paw[2] + f * (1.12 - Math.abs(x) * 0.25)], w: f * 0.29, h: f * 0.3 }], { sides: 5, ends: ["open", f * 0.16] }), l.sock);
      if (l.claw !== undefined) for (const x of [-0.5, 0, 0.5]) spike(k, [paw[0] + x * f, paw[1] - f * 0.05, paw[2] + f], [paw[0] + x * f * 1.1, paw[1] - f * 0.42, paw[2] + f * 1.6], f * 0.17, l.claw, 3);
    });
  });
}

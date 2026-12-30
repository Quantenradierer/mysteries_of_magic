// Fur, manes and muscle for the summoned creatures (docs/art/models-3d.md, E): locks that lie on the skin of a sweep, limbs
// that swell where a muscle is, and hides that are dark above and pale below.
import { BufferAttribute, BufferGeometry, type Vector3 } from "three";
import type { Kit } from "../kit";
import { type Ring, smooth, sweep, type SweepOptions, type V3 } from "../shapes";

export const tone = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};
const add = (a: V3, ...more: readonly (readonly [V3, number])[]): V3 => more.reduce<V3>((p, [v, f]) => [p[0] + v[0] * f, p[1] + v[1] * f, p[2] + v[2] * f], a);
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};

export type Dye = (x: number, y: number, z: number, n: Vector3) => number;
/** A hide: `back` where it looks up, `belly` where it looks down, `side` between; soft edges. */
export const hide = (back: number, side: number, belly: number, front = 0): Dye => (_x, _y, _z, n) => {
  const up = n.y - n.z * front;
  return up > 0 ? tone(side, back, up * 1.35 - 0.15) : tone(side, belly, -up * 1.5 - 0.25);
};

/** A place on the skin of a sweep whose sideways is x. */
export interface Spot {
  at: V3;
  /** Away from the skin, and along the sweep. */
  out: V3;
  way: V3;
}
/** `t` runs from 0 to 1 along `rings`; `turn` goes round as the corners of `sweep` do: from +x over the top if it runs towards +z, over the back if it runs up. */
export function spot(rings: readonly Ring[], t: number, turn: number): Spot {
  const u = Math.min(0.9999, Math.max(0, t)) * (rings.length - 1);
  const j = Math.floor(u);
  const f = u - j;
  const [a, b] = [rings[j]!, rings[j + 1]!];
  const [w, h] = [a.w + (b.w - a.w) * f, (a.h ?? a.w) + ((b.h ?? b.w) - (a.h ?? a.w)) * f];
  const way = unit(add(b.at, [a.at, -1]));
  const side = unit(add([1, 0, 0], [way, -way[0]]));
  const up = cross(way, side);
  const [c, d] = [Math.cos(turn), Math.sin(turn)];
  return { at: add(add(a.at, [add(b.at, [a.at, -1]), f]), [side, c * w], [up, d * h]), out: unit(add([0, 0, 0], [side, c / w], [up, d / h])), way };
}

export interface Lock {
  long: number;
  w: number;
  /** Where the hair falls; it is laid along the skin. */
  flow: V3;
  /** How far the tip stands off the skin, as a share of its length. */
  lift?: number;
  colour: number;
  tip?: number;
  /** How high its ridge is, as a share of its width. */
  ridge?: number;
  /** Lit like the skin it lies on, so that a whole coat reads as fur and not as scales. */
  flat?: boolean;
}
/** One lock of hair on the skin: a leaf with a ridge, 8 triangles. */
export function lock(k: Kit, { at, out }: Pick<Spot, "at" | "out">, { long, w, flow, lift = 0.25, colour, tip = colour, ridge = 0.5, flat = false }: Lock): void {
  const along = unit(add(flow, [out, -dot(flow, out)]));
  const side = cross(along, out);
  const root = add(at, [out, -w * 0.25]);
  const mid = add(at, [along, long * 0.45], [out, long * lift * 0.75]);
  const end = add(at, [along, long], [out, long * lift]);
  const points: V3[] = [add(root, [side, w * 0.8]), add(root, [side, -w * 0.8]), add(mid, [side, w]), add(mid, [out, w * ridge]), add(mid, [side, -w]), end];
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points.flat()), 3));
  g.setIndex([0, 3, 1, 0, 2, 3, 1, 3, 4, 2, 5, 3, 3, 5, 4, 0, 1, 5, 0, 5, 2, 1, 4, 5]);
  if (flat) g.setAttribute("normal", new BufferAttribute(new Float32Array(points.flatMap(() => [...out])), 3));
  else g.computeVertexNormals();
  k.add(g, tip === colour ? colour : (x, y, z) => (Math.hypot(x - end[0], y - end[1], z - end[2]) < long * 0.2 ? tip : colour));
}

/** Locks in rows on the skin of `rings`, each row between the locks of the last. */
export function pelt(k: Kit, rings: readonly Ring[], rows: readonly { t: number; from: number; to: number; n: number }[], look: (t: number, turn: number, i: number) => Lock): void {
  rows.forEach(({ t, from, to, n }, r) => {
    for (let i = 0; i < n; i++) {
      const turn = n === 1 ? (from + to) / 2 : from + ((to - from) * (i + (r % 2 ? 0.25 : -0.25) + 0.25)) / (n - 0.5);
      lock(k, spot(rings, t, turn), look(t, turn, r * 7 + i));
    }
  });
}

/** A body or limb with the soft outline of `smooth`, through `n` cross-sections. */
export const flesh = (rings: readonly Ring[], n: number, options?: SweepOptions): BufferGeometry => sweep(smooth(rings, n), options);

/** The cross-sections of one half of a limb from `a` to `b`: `root`, `belly` and `end` are half widths; the muscle swells towards `bulge`. */
export function muscle(a: V3, b: V3, root: number, belly: number, end: number, bulge: V3 = [0, 0, 0], high = 0.36): Ring[] {
  const at = (t: number, out: number): V3 => add(a, [add(b, [a, -1]), t], [bulge, out]);
  return [{ at: a, w: root }, { at: at(high, belly * 0.22), w: belly }, { at: at(0.74, belly * 0.08), w: (belly + end) * 0.45 }, { at: b, w: end }];
}

/**
 * How far the skin between arm and flank follows the last finger of a wing, for `Kit.soft`: not at all along the `edge` (flank,
 * shoulder, elbow, wrist), fully on the `finger` (its place at 0 to 1 from the wrist to its tip). So no gap opens at the elbow when the wing folds.
 */
export function followsFinger(edge: readonly V3[], finger: (t: number) => V3): (x: number, y: number, z: number) => number {
  const line = Array.from({ length: 13 }, (_, i) => finger(i / 12));
  const off = (p: V3, a: V3, b: V3): number => {
    const d = add(b, [a, -1]);
    const t = Math.min(1, Math.max(0, dot(add(p, [a, -1]), d) / dot(d, d)));
    return Math.hypot(...add(p, [a, -1], [d, -t]));
  };
  return (x, y, z) => {
    const [held, free] = [edge, line].map((way) => Math.min(...way.slice(1).map((b, i) => off([x, y, z], way[i]!, b)))) as [number, number];
    return held / (held + free + 1e-6);
  };
}

/** How near a place is to one of the bones of a wing: 1 on it, 0 from `reach` away. Skin is darker there, and light shines through between them. */
export function nearBone(bones: readonly (readonly [V3, V3])[], reach: number): (x: number, y: number, z: number) => number {
  return (x, y, z) => {
    let least = Infinity;
    for (const [a, b] of bones) {
      const d = add(b, [a, -1]);
      const t = Math.min(1, Math.max(0, dot(add([x, y, z], [a, -1]), d) / dot(d, d)));
      least = Math.min(least, Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t));
    }
    return Math.max(0, 1 - least / reach);
  };
}

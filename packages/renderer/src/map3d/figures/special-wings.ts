// Feathers and feathered wings of the flying special troops (docs/art/models-3d.md, D).
import { BufferGeometry, Vector3 } from "three";
import type { Kit } from "../kit";
import { sheet, sweep, type V3 } from "../shapes";

/** A flat feather from `from` along `way`, `long` and `w` wide (half), lying across `face`. 12 triangles. */
export function feather(from: V3, way: V3, long: number, w: number, face: V3, bend = 0): BufferGeometry {
  const d = new Vector3(...way).normalize();
  const side = new Vector3().crossVectors(d, new Vector3(...face)).normalize();
  const up = new Vector3().crossVectors(side, d);
  return sheet(
    ([[0, 0.55], [0.4, 1], [0.8, 0.86], [1, 0.12]] as const).map(([t, wide]) => {
      const p = new Vector3(...from).addScaledVector(d, long * t).addScaledVector(up, bend * t * t);
      return [-1, 1].map((e): V3 => p.clone().addScaledVector(side, e * w * wide).toArray());
    }),
    0.005,
  );
}

export interface WingLook {
  /** The shoulder, the elbow, the wrist and the end of the hand, on the left side (+x). */
  root: V3;
  elbow: V3;
  wrist: V3;
  hand: V3;
  /** Where the first feather of the hand, the feathers at the wrist and the last one at the body point. */
  first: V3;
  middle: V3;
  last: V3;
  /** The length of the feathers at the hand, the wrist and the body. */
  long: V3;
  arm: number;
  covert: number;
  quill: number;
  tips: number;
  thick?: number;
}
/** One wing, held up: an arm with small feathers over its long ones. `s` is 1 on the figure's left. */
export function featherWing(k: Kit, s: 1 | -1, look: WingLook): void {
  const m = (p: V3): V3 => [s * p[0], p[1], p[2]];
  const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const { root, elbow, wrist, hand, first, middle, last, long, thick = 1 } = look;
  const span = new Vector3(...wrist).sub(new Vector3(...root));
  // The side of the wing that looks up and inwards.
  const face = new Vector3().crossVectors(span, new Vector3(...middle)).normalize();
  if (face.x > 0) face.negate();
  const n: V3 = [face.x, face.y, face.z];
  const off = (p: V3, by: number): V3 => [p[0] + n[0] * by, p[1] + n[1] * by, p[2] + n[2] * by];
  const lay = (from: V3, way: V3, l: number, w: number, layer: number, tip: number, base: number, bend = -0.03): void => {
    const at = off(from, layer);
    const [a, d] = [m(at), new Vector3(...m(way)).normalize()];
    k.add(feather(a, m(way), l, w, m(n), bend), (x, y, z) => ((x - a[0]) * d.x + (y - a[1]) * d.y + (z - a[2]) * d.z > l * 0.72 ? tip : base), { crisp: true, thin: 0.4 });
  };
  k.part(s > 0 ? "wingL" : "wingR", m(root), () => {
    k.add(sweep([{ at: m(root), w: 0.034 * thick, h: 0.05 * thick }, { at: m(elbow), w: 0.026 * thick, h: 0.034 * thick }, { at: m(wrist), w: 0.02 * thick, h: 0.026 * thick }], { sides: 6, ends: [0.02, 0.012], side: [0, 0, 1] }), look.arm);
    const arm = (t: number): V3 => (t < 0.5 ? lerp(root, elbow, t * 2) : lerp(elbow, wrist, t * 2 - 1));
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.6) / 7;
      lay(arm(t), lerp(last, middle, t), long[2] + (long[1] - long[2]) * t, 0.036, i * 0.0015, look.tips, look.quill);
    }
    for (const side of [1, -1]) for (let i = 0; i < 5; i++) {
      const t = (i + 0.6) / 5;
      lay(arm(t), lerp(last, middle, t), (long[2] + (long[1] - long[2]) * t) * 0.5, 0.042, side * 0.014, look.covert, look.covert, -0.0075);
    }
    k.part(s > 0 ? "tipL" : "tipR", m(wrist), () => {
      k.add(sweep([{ at: m(wrist), w: 0.02 * thick, h: 0.026 * thick }, { at: m(hand), w: 0.011 * thick, h: 0.014 * thick }], { sides: 6, ends: [0.012, 0.012], side: [0, 0, 1] }), look.arm);
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        lay(lerp(wrist, hand, t), lerp(middle, first, t), long[1] + (long[0] - long[1]) * t, 0.032, 0.012 - i * 0.0015, look.tips, look.quill);
      }
      for (const side of [1, -1]) for (let i = 0; i < 4; i++) {
        const t = i / 3;
        lay(lerp(wrist, hand, t), lerp(middle, first, t), (long[1] + (long[0] - long[1]) * t) * 0.46, 0.036, side * 0.016, look.covert, look.covert, -0.0075);
      }
    });
  });
}

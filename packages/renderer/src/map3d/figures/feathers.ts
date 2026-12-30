// Feathered wings of upright figures (docs/art/models-3d.md, E, Life): an arm with a fan of single feathers in two layers.
import type { Kit } from "../kit";
import type { PartName } from "../rig";
import { sheet, sweep, type V3 } from "../shapes";
import { mix } from "./body";
import { shade } from "./soldier";

export interface WingLook {
  /** Where it grows out of the back, on the left side (+x). */
  root: V3;
  size: number;
  /** Turns the open wing in its own plane; less than 0 lets it hang down. */
  turn?: number;
  /** How far the wing is swept back. */
  back?: number;
  /** The long feathers, the short ones over them, and the ends of the long ones. */
  long: number;
  short: number;
  tip: number;
  shine?: number;
  /** Fewer feathers, for the smaller wings of a second pair. */
  sparse?: boolean;
}

/** Sunlight shines through the feathers, or a white wing is grey from behind. */
const THIN = 0.7;

const blend = (a: number, b: number, t: number): number => {
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return part(16) | part(8) | part(0);
};

/** One feather from `at`, `angle` up from sideways, in the plane of the wing; its edges fall behind its middle. */
export function feather(k: Kit, s: 1 | -1, at: V3, angle: number, long: number, wide: number, colour: number, tip: number, { thin = 0, glow = false, curl = 0.16 } = {}): void {
  const [c, d] = [Math.cos(angle), Math.sin(angle)];
  const rows = [[0, 0.45], [0.3, 0.85], [0.68, 1], [0.9, 0.7], [1, 0.12]].map(([t, w]) =>
    [-1, 0, 1].map((e): V3 => {
      const along = t! * long;
      const off = e * w! * wide;
      // One edge lies over the next feather, and the end curls back and droops.
      return [s * (at[0] + c * along - d * off), at[1] + d * along + c * off - curl * 0.35 * long * t! * t! * Math.abs(c), at[2] - curl * long * t! * t! - e * wide * 0.3 - Math.abs(e) * wide * 0.22];
    }),
  );
  if (s > 0) for (const r of rows) r.reverse();
  k.add(sheet(rows, 0), (x, y) => { const t = Math.hypot(x - s * at[0], y - at[1]) / long; return t > 0.8 ? tip : blend(shade(colour, 0.9), colour, Math.min(1, t * 1.6)); }, { thin, glow });
}

/** An open wing; `names` are the parts of its arm and of its outer half. */
export function featherWing(k: Kit, s: 1 | -1, names: readonly [PartName, PartName], { root, size, turn = 0, back = 0.32, long, short, tip, shine = 0.1, sparse = false }: WingLook): void {
  const elbow: V3 = [0.105, 0.1, 0];
  const wrist: V3 = [0.2, 0.215, 0.012];
  const end: V3 = [0.245, 0.285, 0.008];
  const [few, wider] = sparse ? [1, 1.18] : [0, 1];
  const flip = ([x, y, z]: V3): V3 => [s * x, y, z];
  k.group({ x: s * root[0], y: root[1], z: root[2], ry: s * back, rz: s * turn, s: size }, () =>
    k.part(names[0], [0, 0, 0], () => {
      k.add(sweep([{ at: flip([-0.03, -0.02, 0.01]), w: 0.034, h: 0.03 }, { at: flip([0.04, 0.045, 0.006]), w: 0.036, h: 0.03 }, { at: flip(elbow), w: 0.031, h: 0.026 }, { at: flip(wrist), w: 0.027, h: 0.023 }], { sides: 8, ends: [0.01, 0.014], side: [0, 0, 1] }), short, { shine });
      const fan = (n: number, a: V3, b: V3, from: number, to: number, l0: number, l1: number, wide: number, z: number, colour: number, end: number): void => {
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0.5 : i / (n - 1);
          const at = mix(a, b, t);
          feather(k, s, [at[0], at[1], at[2] + z - i * 0.0016], from + (to - from) * t, l0 + (l1 - l0) * t, wide * wider, colour, end, { thin: THIN });
        }
      };
      fan(6 - few, wrist, [-0.01, 0, 0], -0.12, -1.42, 0.27, 0.17, 0.034, -0.012, long, tip);
      fan(5 - few, wrist, [0, 0.01, 0], -0.05, -1.35, 0.15, 0.1, 0.033, 0.012, short, short);
      k.part(names[1], flip(wrist), () => {
        k.add(sweep([{ at: flip(wrist), w: 0.027, h: 0.023 }, { at: flip(end), w: 0.017, h: 0.015 }], { sides: 8, ends: [0.012, 0.016], side: [0, 0, 1] }), short, { shine });
        fan(7 - few, end, wrist, 1.12, 0.02, 0.36, 0.29, 0.033, -0.01, long, tip);
        fan(5 - few, end, wrist, 1.0, 0.05, 0.18, 0.155, 0.034, 0.012, short, short);
      });
    }),
  );
}

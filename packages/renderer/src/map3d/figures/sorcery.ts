// What the creatures of Sorcery share (docs/art/models-3d.md, E): smooth lines, colours between two, and whirlwinds.
import type { BufferGeometry } from "three";
import { TAU } from "../motion";
import { type Ring, sheet, type V3 } from "../shapes";

/** The colour a part `t` of the way from `a` to `b`. */
export const blend = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};
export const between = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A place on a line and how thick the body is there: half width and, if it is not round, half height. */
export type Knot = readonly [x: number, y: number, z: number, w: number, h?: number];

/** `steps` + 1 rings on a smooth curve through `knots`. */
export function flow(knots: readonly Knot[], steps: number): Ring[] {
  const of = (i: number, c: number): number => {
    const k = knots[Math.min(knots.length - 1, Math.max(0, i))]!;
    return c === 4 ? (k[4] ?? k[3]) : (k[c] as number);
  };
  return Array.from({ length: steps + 1 }, (_, s) => {
    const t = (s / steps) * (knots.length - 1);
    const i = Math.min(knots.length - 2, Math.floor(t));
    const u = t - i;
    const [x, y, z, w, h] = [0, 1, 2, 3, 4].map((c) => {
      const [a, b, d, e] = [of(i - 1, c), of(i, c), of(i + 1, c), of(i + 2, c)];
      return b + 0.5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a)));
    }) as [number, number, number, number, number];
    return { at: [x, y, z], w: Math.max(0.001, w), h: Math.max(0.001, h) };
  });
}

/** A whirling skin about the y axis, from (radius, height) pairs, bottom first: `ridges` run round it like the thread of a screw. */
export interface Whirl {
  profile: readonly (readonly [number, number])[];
  ridges: number;
  /** How far a ridge runs round on its way up, in turns. */
  twist: number;
  /** How far a ridge stands out, as a part of the radius. */
  deep: number;
  sides?: number;
}
const phase = ({ profile, ridges, twist }: Whirl, a: number, y: number): number => {
  const [low, high] = [profile[0]![1], profile[profile.length - 1]![1]];
  return Math.cos(ridges * (a - (twist * TAU * (y - low)) / (high - low)));
};
export function whirl(w: Whirl): BufferGeometry {
  const sides = w.sides ?? 24;
  return sheet(
    w.profile.map(([r, y]) =>
      Array.from({ length: sides + 1 }, (_, i): V3 => {
        const a = (i / sides) * TAU;
        const far = r * (1 + w.deep * phase(w, a, y));
        return [Math.sin(a) * far, y, Math.cos(a) * far];
      }),
    ),
    0,
  );
}
/** Paint for a whirl: `light` on its ridges, `dark` between them. */
export const windy = (w: Whirl, dark: number, light: number) => (x: number, y: number, z: number): number => blend(dark, light, phase(w, Math.atan2(x, z), y) * 0.6 + 0.45);

/** A streak of wind round the y axis from angle `from`, `turn` long, from (radius, height) to (radius, height); pointed at both ends. */
export function streak(from: number, turn: number, a: readonly [number, number], b: readonly [number, number], wide: number, steps = 12): BufferGeometry {
  const row = (side: number): V3[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const [r, y, at] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, from + turn * t];
      return [Math.sin(at) * r, y + side * wide * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)), Math.cos(at) * r];
    });
  return sheet([row(-0.5), row(0.5)], 0.004);
}

/** The turn after `done` turns in all, between half a turn back and half a turn on, so that whole turns end as they began. */
export const spun = (done: number): number => (done - Math.round(done)) * TAU;
/** Whole turns for a walk of `cells`, `rate` for each: how many are done at `at`. */
export const rolled = (at: number, cells: number, rate: number): number => (at / cells) * Math.max(1, Math.round(cells * rate));

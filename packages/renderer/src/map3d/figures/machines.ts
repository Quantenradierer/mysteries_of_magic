// What the engines and ships of batch 13 share (docs/art/models-3d.md, D): wheels, boxes, ropes, and small motions.
import { type Kit, type Paint, type Placed, shape } from "../kit";
import { envelope, LOOSE, TAU, curve } from "../motion";
import type { Turn } from "../rig";
import { lathe, sweep, type V3 } from "../shapes";
import { shade } from "./soldier";

export const HALF = Math.PI / 2;
export const OAK = 0xb27c48;
export const DARK_OAK = 0x8a5a34;
export const IRON = 0x7b858f;
export const ROPE = 0xd9c49a;

export const mixed = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};
export const between = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Whole turns over the whole way, so that what turns stands at the end as it stood; `turns` for each cell. */
export function rolled(at: number, cells: number, turns: number): number {
  const all = (at / cells) * Math.max(1, Math.round(cells * turns));
  return (all - Math.round(all)) * TAU;
}
/** Turns a wheel of this radius makes on one cell; the views draw a single figure a tenth larger than it is built. */
export const turnsOf = (radius: number): number => 1 / (TAU * radius * 1.1);

/** A line from `a` to `b`: a beam, a rope, a mast. */
export function line(k: Kit, a: V3, b: V3, w: number, colour: Paint, { sides = 5, to = w, shine = 0 } = {}): void {
  const steep = Math.abs(b[0] - a[0]) > Math.hypot(b[1] - a[1], b[2] - a[2]);
  k.add(sweep([{ at: a, w }, { at: b, w: to }], { sides, ends: sides > 3 ? [0, 0] : ["open", "open"], side: steep ? [0, 0, 1] : [1, 0, 0], turn: sides === 4 ? Math.PI / 4 : 0 }), colour, { shine, facet: sides === 4 });
}

/** A wheel in the y–z plane with its hub at 0; `s` is its outer side. */
export function spoked(k: Kit, r: number, s: 1 | -1, { wide = 0.018, spokes = 4, wood = OAK, tyre = IRON, hub = DARK_OAK, thick = 0.13, round = 16 } = {}): void {
  k.add(sweep(Array.from({ length: round + 1 }, (_, i) => { const a = (i / round) * TAU; const m = r * (1 - thick / 2); return { at: [0, Math.sin(a) * m, Math.cos(a) * m] as V3, w: wide, h: (r * thick) / 2 }; }), { sides: 4, turn: Math.PI / 4, square: 6, ends: ["open", "open"] }), (_x, y, z) => (Math.hypot(y, z) > r * (1 - thick * 0.2) ? tyre : wood), { crisp: true, shine: 0.15 });
  for (let i = 0; i < spokes; i++) k.add(shape.box(wide * 0.95, r * (2 - thick * 1.6), r * 0.13), shade(wood, 1.1), { rx: (i * Math.PI) / spokes });
  k.add(lathe([[r * 0.24, -wide * 1.3], [r * 0.24, wide * 1.2], [r * 0.13, wide * 2.1]], 8, { ends: [0, 0] }), hub, { rz: -s * HALF });
}

/** Heads of rivets along points. 8 triangles each. */
export const rivets = (k: Kit, points: readonly V3[], size: number, colour: number, shine = 0.6): void => { for (const [x, y, z] of points) k.add(shape.gem(size), colour, { x, y, z, shine }); };
/** Turns of rope round a beam that runs along y, `from` to `to`. */
export const lashing = (k: Kit, at: Placed, w: number, from: number, to: number, turns = 3): void => void k.group(at, () => { for (let i = 0; i < turns; i++) { const y = from + ((to - from) * (i + 0.5)) / turns; const h = (to - from) / turns / 2; k.add(lathe([[w * 0.94, y - h], [w * 1.08, y], [w * 0.94, y + h]], 6, { ends: ["open", "open"] }), i % 2 ? shade(ROPE, 0.86) : ROPE); } });

/** A puff of smoke or a flash: hidden at rest inside what it comes from, and grown by its part when it is wanted. */
export const puff = (k: Kit, r: number, colour: number, at: Placed, glow = false): void => void k.add(shape.rock(r, 1), colour, { ...at, glow });

/** How a machine rocks on its wheels over the ground. */
export const jolt = (at: number, cells: number): Turn => {
  const e = envelope(at, cells, 0.25);
  return { y: Math.abs(Math.sin(at * 9)) * 0.008 * e, rx: Math.sin(at * 9) * 0.014 * e, rz: Math.sin(at * 6.3) * 0.014 * e };
};
/** Pushed back by a blow. */
export const shaken = (p: number): Turn => ({ z: curve(p, [[0, 0], [0.25, -0.05], [1, 0]]), rx: curve(p, [[0, 0], [0.25, -0.07], [0.55, 0.03], [1, 0]]), rz: curve(p, [[0, 0], [0.25, 0.03], [0.6, -0.02], [1, 0]]) });

/** An arm that throws: drawn down a little, up with a snap as the shot leaves, slowly back. `far` is the whole swing. */
export const thrown = (p: number, far: number, back = 0.1): number => curve(p, [[0, 0], [LOOSE - 0.13, -back], [LOOSE - 0.09, -back], [LOOSE + 0.02, far], [LOOSE + 0.07, far * 0.93], [LOOSE + 0.12, far], [0.68, far], [1, 0]]);
/** The stone: gone from the moment the shot leaves until the arm is down again. */
export const stoneAt = (p: number): number => (p < LOOSE ? 1 : curve(p, [[0.93, 0], [1, 1]]));

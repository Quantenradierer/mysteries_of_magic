// Finer shapes that all heroes share (docs/art/models-3d.md, F): a cloak that falls in folds, combed hair, eyes, smooth heads,
// and the crests on their backs.
import type { BufferAttribute, BufferGeometry } from "three";
import { type Kit, type Paint, shape } from "../kit";
import { plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { shade } from "./soldier";

type Outline = readonly (readonly [number, number])[];

/**
 * A paint by the cell of a `sheet` (its columns less one) or a `sweep` (its sides): `of` gets the row and the column. The kit asks
 * for the corners in the order in which the shape was made, six for each cell; the caps of a sweep come last, as further rows.
 */
export function byCell(across: number, of: (row: number, col: number) => number): Paint {
  let n = 0;
  return () => {
    const cell = Math.floor(n++ / 6);
    return of(Math.floor(cell / across), cell % across);
  };
}

// ---- Cloaks ----

export interface Drape {
  /** Its upper edge and its hem, in tiles over the ground. */
  y: number;
  end: number;
  /** Half its width at the shoulders and at the hem. */
  top: number;
  hem: number;
  /** Where the upper edge is behind the middle, and how far the hem stands out behind that. */
  z: number;
  back: number;
  /** How far its sides come round to the front, at the shoulders and at the hem. */
  wrap?: readonly [number, number];
  /** An odd number of folds, how deep they are, and from where on they show (0 to 1 down). */
  folds?: number;
  depth?: number;
  from?: number;
  /** Cuts the hem into points. */
  torn?: number;
  colour: number;
  /** The border at the hem and down both sides. */
  trim?: number;
  /** The share of its length that the border at the hem takes. */
  edge?: number;
  /** The side that faces the body. */
  lining?: number;
  /** In place of `colour` and `trim`: from how far across (-1 to 1) and down (0 to 1). */
  pattern?: (across: number, down: number) => number;
  /** Moves the cloth. */
  blow?: (down: number, across: number) => V3;
  /** A sign on the back, how far down it sits and its size. */
  crest?: { outline: readonly Outline[]; colour: number; at?: number; size?: number; /** Dark parts on it. */ marks?: readonly Outline[] };
}
const ease = (v: number): number => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
/** A cloak that hangs from the shoulders, narrow over the back and wide at the hem, in round folds. */
export function drape(k: Kit, { y, end, top, hem, z, back, wrap = [0.05, 0.07], folds = 5, depth = 0.014, from = 0.08, torn = 0, colour, trim = colour, edge = 0.07, lining = shade(colour, 0.62), pattern, blow, crest }: Drape): void {
  const long = y - end;
  const at = (a: number, t: number, fold: number, lift = 0): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const [bx, by, bz] = blow?.(t, a) ?? [0, 0, 0];
    // The shoulder blades push it out, below them it falls in a little and then sweeps back; its corners hang higher.
    const behind = z + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [a * w + bx, y - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022 + lift + by, -behind + a * a * (wrap[0] + (wrap[1] - wrap[0]) * t) + fold + bz];
  };
  const cols = folds * 4;
  const down = [0, 0.1, 0.26, 0.46, 0.7, 1 - edge, 1];
  const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * depth * ease((t - from) / 0.55);
  const across = (i: number): number => (i / cols) * 2 - 1;
  const rows = down.map((t) => Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t), t === 1 && i % 4 === 0 ? torn : t === 1 && i % 2 ? torn * 0.5 : 0)));
  k.add(sheet(rows, 0), byCell(cols, (j, i) => (pattern ? pattern(across(i + 0.5), (down[j]! + down[j + 1]!) / 2) : j === down.length - 2 || i === 0 || i === cols - 1 ? trim : colour)));
  // The lining lies behind the innermost folds, so a few cells are enough.
  k.add(sheet([1 - (torn > 0 ? edge : 0), 0.7, 0.46, 0.26, 0].map((t) => Array.from({ length: 7 }, (_, i) => at(i / 3 - 1, t, depth * ease((t - from) / 0.55) + 0.007))), 0), lining);
  if (!crest) return;
  const down0 = crest.at ?? 0.36;
  const reach = ((crest.size ?? 0.06) * 1.15) / long;
  // It lies on the middle fold, along the line between the cloth at its top and at its foot.
  const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
  k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.006, ry: Math.PI }, () => k.group({ rx: Math.atan2(p[2] - q[2], p[1] - q[1]) * -1, s: crest.size ?? 0.06 }, () => {
    for (const o of crest.outline) k.add(plate(o, 0.12), crest.colour, { shine: 0.55 });
    for (const o of crest.marks ?? []) k.add(plate(o, 0.2), lining);
  }));
}

/** Signs for the backs of heroes, about 1 from the middle to the edge. */
const rays = (n: number, inner: number, turn = Math.PI / 2, long = 1): Outline => Array.from({ length: n * 2 }, (_, i): [number, number] => { const [a, r] = [turn + (i * Math.PI) / n, i % 2 ? inner : i % 4 ? long : 1]; return [Math.cos(a) * r, Math.sin(a) * r]; });
const mirror = (half: Outline): Outline => [...half, ...[...half].reverse().filter(([x]) => x !== 0).map(([x, y]): [number, number] => [-x, y])];
export const CREST = {
  sun: [rays(8, 0.5, Math.PI / 2, 0.76)],
  star: [rays(4, 0.3, Math.PI / 2, 0.86)],
  leaf: [mirror([[0, -1.1], [0.1, -0.7], [0.62, -0.42], [0.56, 0.1], [0.3, 0.6], [0, 1.1]])],
  cross: [mirror([[0, -1.35], [0.2, -1.25], [0.13, -0.16], [0.72, -0.24], [0.72, 0.3], [0.13, 0.2], [0.2, 0.8], [0, 0.9]])],
  hammer: [mirror([[0, -1.2], [0.15, -1.2], [0.13, 0.12], [0.82, 0.06], [0.92, 0.84], [0, 0.72]])],
  skull: [mirror([[0, -0.86], [0.42, -0.8], [0.44, -0.32], [0.8, -0.06], [0.82, 0.5], [0.46, 0.92], [0, 1]])],
  sword: [mirror([[0, -1.3], [0.17, -1.02], [0.17, 0.3], [0.66, 0.42], [0.66, 0.62], [0.13, 0.62], [0.13, 1.05], [0, 1.15]])],
  moon: [[...Array.from({ length: 10 }, (_, i): [number, number] => { const a = 0.75 + (i / 9) * 4.78; return [Math.cos(a), Math.sin(a)]; }), ...Array.from({ length: 7 }, (_, i): [number, number] => { const a = 5.2 - (i / 6) * 4.1; return [0.34 + Math.cos(a) * 0.74, Math.sin(a) * 0.74]; })]],
  tree: [mirror([[0, -1.1], [0.36, -1.1], [0.13, -0.78], [0.13, -0.42], [0.78, -0.36], [0.96, 0.12], [0.62, 0.62], [0, 1]])],
  claw: [[-0.62, 0.1], [0, 0], [0.62, -0.1]].map(([x, y]): Outline => [[x! + 0.22, y! + 1], [x! - 0.08, y! + 0.15], [x! - 0.22, y! - 1], [x! + 0.16, y! - 0.1]]),
} satisfies Record<string, readonly Outline[]>;

// ---- Hair and heads ----

/** Combs a `sweep` of hair or fur: every second side lies deeper, and with `tips` its first ring ends in points that much longer. */
export function combed(g: BufferGeometry, sides: number, rings: number, depth = 0.12, tips = 0): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  for (let j = 0; j < rings; j++) {
    let [x, y, z] = [0, 0, 0];
    for (let i = 0; i < sides; i++) [x, y, z] = [x + p.getX(j * sides + i) / sides, y + p.getY(j * sides + i) / sides, z + p.getZ(j * sides + i) / sides];
    const d = depth * (j === rings - 1 ? 0.4 : 1);
    for (let i = 1; i < sides; i += 2) {
      const n = j * sides + i;
      p.setXYZ(n, p.getX(n) + (x - p.getX(n)) * d, p.getY(n) + (y - p.getY(n)) * d + (j === 0 ? tips : 0), p.getZ(n) + (z - p.getZ(n)) * d);
    }
  }
  g.computeVertexNormals();
  return g;
}
/** A mass of hair through `rings`, lowest first: a soft curve, combed into strands of two shades that end in points. */
export function hair(k: Kit, rings: readonly Ring[], colour: number, { sides = 18, steps = rings.length + 1, depth = 0.1, tips = 0.02, light = 1.13 } = {}): void {
  k.add(combed(sweep(smooth(rings, steps), { sides, ends: ["open", 0.006] }), sides, steps, depth, tips), byCell(sides, (j, i) => (j < steps - 1 && i % 4 < 2 ? colour : shade(colour, light))));
}

/** A face whose crown the hair or a hat hides. */
export const visage = (k: Kit, skin: number, jaw = 1): void => void k.add(sweep(smooth([{ at: [0, -0.084, 0.018], w: 0.022 * jaw, h: 0.02 }, { at: [0, -0.064, 0.01], w: 0.045 * jaw, h: 0.045 }, { at: [0, -0.024, 0.004], w: 0.0625, h: 0.0635 }, { at: [0, 0.024, 0], w: 0.066, h: 0.066 }, { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 }], 6), { sides: 14, ends: [0.004, 0.014] }), skin);
/** A bare head without corners, in the space of a human head. */
export function smoothSkull(k: Kit, skin: number, jaw = 1, shine = 0): void {
  k.add(sweep(smooth([{ at: [0, -0.086, 0.018], w: 0.024 * jaw, h: 0.02 }, { at: [0, -0.064, 0.01], w: 0.046 * jaw, h: 0.046 }, { at: [0, -0.024, 0.003], w: 0.0635, h: 0.064 }, { at: [0, 0.022, -0.002], w: 0.0675, h: 0.0685 }, { at: [0, 0.056, -0.006], w: 0.056, h: 0.059 }, { at: [0, 0.078, -0.008], w: 0.03, h: 0.033 }], 9), { sides: 16, ends: [0.004, 0.005] }), skin, { shine });
}

/** An eye that looks ahead: white, a large iris and a spark of light. `at` is for the left one. */
export function gaze(k: Kit, s: 1 | -1, at: V3, r: number, iris: number, { tall = 1.2, turn = 0.32, white = 0xf8f4ec } = {}): void {
  k.group({ x: s * at[0], y: at[1], z: at[2], ry: s * turn }, () => {
    const rings: Ring[] = [{ at: [0, 0, -r * 0.2], w: r, h: r * tall }, { at: [0, 0, r * 0.3], w: r * 0.88, h: r * tall * 0.9 }, { at: [-s * r * 0.1, 0, r * 0.5], w: r * 0.6, h: r * tall * 0.78 }];
    k.add(sweep(rings, { sides: 8, ends: ["open", r * 0.12] }), byCell(8, (j) => (j < 2 ? white : iris)), { shine: 0.25 });
    k.add(shape.gem(r * 0.27), 0xffffff, { x: r * 0.18, y: r * 0.42, z: r * 0.62 });
  });
}

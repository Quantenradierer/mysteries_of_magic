// The lettering of the game's title: our own capitals, drawn here as outlines (no font file). The page shows them as an SVG
// picture at once; the 3D scene cuts the very same shapes out of gold (`title3d.ts`). Pure, no three.js: it is in the first load.
export type Point = readonly [number, number];
/** One filled shape: its outline runs counter-clockwise (y up), its holes clockwise. Shapes of a letter may overlap. */
export interface Shape2 {
  outline: Point[];
  holes: Point[][];
}
interface Glyph {
  width: number;
  shapes: Shape2[];
}

/** Heavy and light strokes of a capital that is 1 high, and the reach of its serifs. */
const [HEAVY, LIGHT, SERIF] = [0.165, 0.07, 0.075];

const area = (p: readonly Point[]): number => p.reduce((sum, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]!; return sum + x * v - u * y; }, 0);
const solid = (p: Point[]): Shape2 => ({ outline: area(p) < 0 ? [...p].reverse() : p, holes: [] });

/** An upright stroke with a waist and curved serifs; `foot` and `head` switch them. */
function stem(x: number, w: number, { from = 0, to = 1, foot = true, head = true, left = 1, right = 1 } = {}): Shape2 {
  const h = w / 2;
  const waist = h * 0.93;
  const out: Point[] = [];
  const side = (s: 1 | -1, reach: number): Point[] => {
    const q: Point[] = [];
    if (foot) for (const [k, y] of [[1, 0], [1, 0.03], [0.55, 0.045], [0.22, 0.075], [0.05, 0.14]] as const) q.push([x + s * (h + SERIF * k * reach), from + y]);
    else q.push([x + s * h, from]);
    q.push([x + s * waist, (from + to) / 2]);
    if (head) for (const [k, y] of [[0.05, 0.14], [0.22, 0.075], [0.55, 0.045], [1, 0.03], [1, 0]] as const) q.push([x + s * (h + SERIF * k * reach), to - y]);
    else q.push([x + s * h, to]);
    return q;
  };
  out.push(...side(1, right), ...side(-1, left).reverse());
  return solid(out);
}

/** A slanted stroke, cut level at both ends. */
const slant = (x0: number, y0: number, x1: number, y1: number, w: number): Shape2 => {
  const h = ((w / 2) * Math.hypot(x1 - x0, y1 - y0)) / Math.abs(y1 - y0);
  return solid([[x0 - h, y0], [x0 + h, y0], [x1 + h, y1], [x1 - h, y1]]);
};
/** A serif on its own, for the end of a slanted stroke: `up` is 1 at the foot and -1 at the head. */
const foot = (x: number, y: number, half: number, up: 1 | -1): Shape2 => {
  const line = [[1, 0], [1, 0.03], [0.68, 0.042], [0.45, 0.085]] as const;
  return solid([...line.map(([k, dy]): Point => [x + half * k, y + up * dy]), ...[...line].reverse().map(([k, dy]): Point => [x - half * k, y + up * dy])]);
};

/** A stroke of changing width along a smooth curve through (x, y, width). */
function pen(path: readonly (readonly [number, number, number])[], steps = 7): Shape2 {
  const at = (i: number): readonly [number, number, number] => path[Math.max(0, Math.min(path.length - 1, i))]!;
  const line: [number, number, number][] = [];
  for (let i = 0; i < path.length - 1; i++)
    for (let s = 0; s < steps + (i === path.length - 2 ? 1 : 0); s++) {
      const t = s / steps;
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      line.push([0, 1, 2].map((k) => 0.5 * (2 * b[k]! + (c[k]! - a[k]!) * t + (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]!) * t * t + (3 * b[k]! - a[k]! - 3 * c[k]! + d[k]!) * t ** 3)) as [number, number, number]);
    }
  const side = (s: number): Point[] => line.map(([x, y, w], i) => {
    const [p, q] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const len = Math.hypot(dx, dy) || 1;
    return [x - (dy / len) * w * 0.5 * s, y + (dx / len) * w * 0.5 * s];
  });
  return solid([...side(1), ...side(-1).reverse()]);
}

/** A bar to the right with a beak at its end; `beak` is how far that goes down (below 0) or up. */
const bar = (x0: number, x1: number, y: number, beaks: readonly number[]): Shape2[] => [
  solid([[x0, y - LIGHT / 2], [x1 - 0.02, y - LIGHT / 2], [x1 - 0.02, y + LIGHT / 2], [x0, y + LIGHT / 2]]),
  ...beaks.map((b) => solid([[x1 - 0.1, y - (LIGHT / 2) * Math.sign(b) * -1], [x1 - 0.035, y + b * 0.62], [x1 + 0.018, y + b], [x1 + 0.034, y + b], [x1, y - (LIGHT / 2) * Math.sign(b)], [x1 - 0.1, y - (LIGHT / 2) * Math.sign(b)]])),
];

const GLYPHS: Readonly<Record<string, () => Glyph>> = {
  I: () => ({ width: 0.4, shapes: [stem(0.2, HEAVY)] }),
  T: () => {
    const wing = (s: 1 | -1): Shape2 => solid([[0.39, 1], [0.39 + s * 0.36, 1], [0.39 + s * 0.385, 0.76], [0.39 + s * 0.36, 0.76], [0.39 + s * 0.325, 0.86], [0.39 + s * 0.25, 0.915], [0.39, 0.925]]);
    return { width: 0.78, shapes: [stem(0.39, HEAVY, { head: false, to: 0.99 }), wing(1), wing(-1)] };
  },
  E: () => ({ width: 0.68, shapes: [stem(0.19, HEAVY, { right: 0.3 }), ...bar(0.19, 0.59, 0.965, [-0.21]), ...bar(0.19, 0.5, 0.52, [-0.1, 0.1]), ...bar(0.19, 0.63, 0.035, [0.23])] }),
  F: () => ({ width: 0.64, shapes: [stem(0.19, HEAVY), ...bar(0.19, 0.59, 0.965, [-0.21]), ...bar(0.19, 0.5, 0.52, [-0.1, 0.1])] }),
  R: () => ({
    width: 0.76,
    shapes: [
      stem(0.19, HEAVY),
      pen([[0.18, 0.965, LIGHT], [0.38, 0.965, LIGHT], [0.52, 0.905, 0.115], [0.575, 0.745, 0.165], [0.52, 0.585, 0.12], [0.38, 0.515, LIGHT], [0.18, 0.51, LIGHT]]),
      pen([[0.36, 0.51, 0.13], [0.48, 0.32, 0.155], [0.62, 0.11, 0.15], [0.74, 0.02, 0.07], [0.82, 0.02, 0.02]]),
    ],
  }),
  M: () => ({
    width: 1.08,
    shapes: [stem(0.17, LIGHT * 1.15, { head: false, to: 0.96 }), foot(0.13, 1, 0.13, -1), slant(0.55, 0.0, 0.175, 1, 0.15), slant(0.592, 0.0, 0.885, 1, LIGHT), stem(0.89, HEAVY, { left: 0.7 })],
  }),
  Y: () => ({ width: 0.8, shapes: [stem(0.41, HEAVY, { head: false, to: 0.47 }), slant(0.41, 0.42, 0.12, 0.98, 0.145), slant(0.42, 0.42, 0.69, 0.98, LIGHT), foot(0.115, 1, 0.155, -1), foot(0.695, 1, 0.125, -1)] }),
  S: () => ({
    width: 0.6,
    shapes: [
      pen([[0.5, 0.79, 0.03], [0.43, 0.925, 0.055], [0.3, 0.97, 0.075], [0.155, 0.9, 0.12], [0.12, 0.76, 0.15], [0.21, 0.62, 0.17], [0.37, 0.48, 0.18], [0.475, 0.34, 0.165], [0.475, 0.17, 0.14], [0.36, 0.05, 0.09], [0.24, 0.025, 0.065], [0.13, 0.08, 0.055], [0.06, 0.23, 0.03]]),
      solid([[0.485, 0.985], [0.525, 0.985], [0.53, 0.72], [0.495, 0.72], [0.45, 0.85]]),
      solid([[0.045, 0.015], [0.085, 0.015], [0.125, 0.14], [0.07, 0.29], [0.035, 0.29]]),
    ],
  }),
  O: () => {
    const ring = (rx: number, ry: number, tilt: number): Point[] => Array.from({ length: 44 }, (_, i) => { const a = (i / 44) * Math.PI * 2; const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry]; return [0.47 + x * Math.cos(tilt) - y * Math.sin(tilt), 0.5 + x * Math.sin(tilt) + y * Math.cos(tilt)]; });
    return { width: 0.94, shapes: [{ outline: ring(0.415, 0.52, 0), holes: [ring(0.26, 0.445, 0.13).reverse()] }] };
  },
  A: () => ({ width: 0.88, shapes: [slant(0.13, 0.01, 0.43, 1.0, LIGHT), slant(0.7, 0.01, 0.415, 1.03, HEAVY * 0.94), solid([[0.22, 0.3], [0.62, 0.3], [0.6, 0.365], [0.24, 0.365]]), foot(0.125, 0, 0.12, 1), foot(0.71, 0, 0.165, 1)] }),
  C: () => ({
    width: 0.82,
    shapes: [pen([[0.735, 0.76, 0.03], [0.65, 0.91, 0.06], [0.485, 0.98, 0.075], [0.29, 0.9, 0.12], [0.155, 0.7, 0.16], [0.13, 0.48, 0.175], [0.175, 0.26, 0.155], [0.32, 0.08, 0.11], [0.5, 0.02, 0.075], [0.66, 0.07, 0.055], [0.77, 0.21, 0.02]]), solid([[0.7, 0.99], [0.74, 0.99], [0.755, 0.69], [0.72, 0.69], [0.665, 0.86]])],
  }),
  G: () => ({
    width: 0.9,
    shapes: [
      pen([[0.735, 0.76, 0.03], [0.65, 0.91, 0.06], [0.485, 0.98, 0.075], [0.29, 0.9, 0.12], [0.155, 0.7, 0.16], [0.13, 0.48, 0.175], [0.175, 0.26, 0.155], [0.32, 0.08, 0.11], [0.5, 0.02, 0.075], [0.66, 0.05, 0.07], [0.74, 0.1, 0.07]]),
      solid([[0.7, 0.99], [0.74, 0.99], [0.755, 0.69], [0.72, 0.69], [0.665, 0.86]]),
      stem(0.715, HEAVY * 0.95, { from: 0.03, to: 0.46, foot: false }),
    ],
  }),
};

export interface Lettering {
  /** The title is 1 wide; this is its height. y runs up from 0. */
  height: number;
  shapes: Shape2[];
}

const GAP = 0.055;
interface Line { width: number; height: number; shapes: Shape2[] }

function setLine(words: readonly string[]): Line | undefined {
  let x = 0;
  const shapes: Shape2[] = [];
  const tall = words.length > 1 ? 1 : 1.24;
  for (const [i, word] of words.entries()) {
    // A short word beside a long one ("of") is small and stands at mid height; a line of one word has a tall first letter.
    const small = words.length > 1 && word.length < 3;
    for (const [n, char] of [...word.toUpperCase()].entries()) {
      const glyph = GLYPHS[char]?.();
      if (!glyph) return undefined;
      const s = small ? 0.5 : words.length === 1 && n === 0 ? tall : 1;
      const up = small ? 0.25 : 0;
      const move = (p: Point): Point => [x + p[0] * s, up + p[1] * s];
      shapes.push(...glyph.shapes.map((g) => ({ outline: g.outline.map(move), holes: g.holes.map((h) => h.map(move)) })));
      x += (glyph.width + GAP) * s;
    }
    if (i < words.length - 1) x += 0.16;
  }
  return { width: x - GAP, height: tall, shapes };
}

/** The title in two lines of the same width: its first word, and the rest. Undefined when a letter has no shape here. */
export function lettering(text: string): Lettering | undefined {
  const [first, ...rest] = text.trim().split(/\s+/);
  const lines = [first ? [first] : [], rest].filter((w) => w.length > 0).map(setLine);
  if (lines.length === 0 || lines.some((l) => l === undefined)) return undefined;
  const shapes: Shape2[] = [];
  let y = 0;
  for (const line of (lines as Line[]).reverse()) {
    const s = 1 / line.width;
    const move = ([px, py]: Point): Point => [px * s, y + py * s];
    shapes.push(...line.shapes.map((g) => ({ outline: g.outline.map(move), holes: g.holes.map((h) => h.map(move)) })));
    y += line.height * s + 0.035;
  }
  return { height: y - 0.035, shapes };
}

/** The lettering as an SVG path in a box 1000 wide, y down. */
export function letteringPath(l: Lettering): string {
  const loop = (p: readonly Point[]): string => `M${p.map(([x, y]) => `${(x * 1000).toFixed(1)} ${((l.height - y) * 1000).toFixed(1)}`).join("L")}Z`;
  return l.shapes.map((s) => [s.outline, ...s.holes].map(loop).join("")).join("");
}

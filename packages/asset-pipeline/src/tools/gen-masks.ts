// One-off generator for packages/skins/<skin>/src/masks/mask-NN.svg (T-866).
// Run: node packages/asset-pipeline/src/tools/gen-masks.ts <skin>
// Two canonical shapes, a corner and a side, are sampled as wobbling polylines; the other six are 90 degree rotations.
// Every edge piece is a union of these (`shapeField` in masks.ts).
// Mask bits: 1 = NW, 2 = NE, 4 = SE, 8 = SW. Every boundary crosses a tile edge only at its midpoint
// (24 of 48), leaving the edge at right angles, so neighbouring tiles join without seams.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { skinDir } from "../skin.ts";

type Pt = [number, number];
const R = 24;

/** How many shape variants each mask has (v0 is `mask-NN.svg`, the others `mask-NN-V.svg`). */
const VARIANTS = 6;

/** Knots, amplitude (48-units) and wiggle per variant: gentle and long, tight and busy, one big bay, and so on. */
const SHAPES = [
  { knots: 3, amp: 6.3 },
  { knots: 6, amp: 9.1 },
  { knots: 4, amp: 11.9 },
  { knots: 9, amp: 5.6 },
  { knots: 5, amp: 9.8 },
  { knots: 7, amp: 7.7 },
] as const;

function rand(seed: number): () => number {
  let s = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const smoothstep = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Catmull-Rom through values `p` at t = 0 .. 1. */
function spline(p: number[], t: number): number {
  const n = p.length - 1;
  const f = Math.min(n - 1e-9, t * n);
  const i = Math.floor(f);
  const u = f - i;
  const g = (k: number): number => p[Math.min(n, Math.max(0, k))]!;
  const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
  return 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
}

/**
 * Irregular, non-periodic displacement in 48-units, zero with zero slope at both ends (so tiles join at the edge midpoint,
 * leaving at right angles). `shape` picks the knot count and strength; `seed` gives each canonical shape its own curve.
 * The knot values are random with a random strength each, so lobes differ in size and spacing along one curve.
 */
function wobble(t: number, v: number, seed: number): number {
  const shape = SHAPES[v % SHAPES.length]!;
  const r = rand(v * 131 + seed * 17);
  const knots: number[] = [];
  for (let i = 0; i < shape.knots + 2; i++) knots.push((r() * 2 - 1) * shape.amp * (0.35 + r() * 0.65));
  // A guaranteed lean to one side so that lobes are not all balanced about the mean line.
  const lean = (r() - 0.5) * shape.amp * 0.8;
  const env = smoothstep(t / 0.16) * smoothstep((1 - t) / 0.16);
  return env * (spline(knots, t) + lean * Math.sin(Math.PI * t));
}

/** Quarter circle about the NW corner from T(24,0) to L(0,24), pushed along its normal by the wobble. */
function arcNW(v: number, seed: number): Pt[] {
  const pts: Pt[] = [];
  const n = 48;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const phi = (t * Math.PI) / 2;
    const w = wobble(t, v, seed) * 0.75;
    pts.push([(R + w) * Math.cos(phi), (R + w) * Math.sin(phi)]);
  }
  return pts;
}

/** Wave from L(0,24) to R(48,24). */
function wave(v: number, seed: number): Pt[] {
  const pts: Pt[] = [];
  const n = 64;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([48 * t, 24 + wobble(t, v, seed)]);
  }
  return pts;
}

const rot = ([x, y]: Pt): Pt => [48 - y, x]; // 90 degrees clockwise about (24,24)
const rotMask = (m: number): number => ((m << 1) | (m >> 3)) & 15;

const fmt = (n: number): string => String(Math.round(n * 100) / 100);
const path = (loops: Pt[][]): string => loops.map((l) => "M" + l.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(" L") + " Z").join(" ");

const rotN = (pts: Pt[], n: number): Pt[] => {
  let out = pts;
  for (let i = 0; i < n; i++) out = out.map(rot);
  return out;
};

/** All 8 masks for shape variant `v`: two canonical shapes plus their 90 degree rotations. */
function build(v: number): Map<number, Pt[][]> {
  const shapes = new Map<number, Pt[][]>();
  shapes.set(1, [[[0, 0], ...arcNW(v, 1)]]); // corner blob
  shapes.set(3, [[[0, 0], [48, 0], ...wave(v, 2).reverse()]]); // adjacent pair (NW, NE): above the wave
  const all = new Map<number, Pt[][]>();
  for (const [m, loops] of shapes) {
    let mm = m;
    let cur = loops;
    for (let i = 0; i < 4; i++) {
      if (!all.has(mm)) all.set(mm, cur);
      cur = cur.map((l) => l.map(rot));
      mm = rotMask(mm);
    }
  }
  return all;
}

const skin = process.argv[2];
if (!skin) throw new Error("usage: gen-masks.ts <skin>");
const dir = join(skinDir(skin), "src", "masks");
mkdirSync(dir, { recursive: true });
let count = 0;
for (let v = 0; v < VARIANTS; v++) {
  for (const [m, loops] of [...build(v)].sort(([a], [b]) => a - b)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" shape-rendering="geometricPrecision" viewBox="0 0 48 48" width="48" height="48"><path d="${path(loops)}" fill="#000"/></svg>\n`;
    writeFileSync(join(dir, `mask-${String(m).padStart(2, "0")}${v === 0 ? "" : `-${v}`}.svg`), svg);
    count++;
  }
}
console.log(`wrote ${count} masks to ${dir}`);

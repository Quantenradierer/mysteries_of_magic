// Mountains (T-869): scree-flecked grass; the feature layer is a small shaded relief that fills the tile and runs out over its neighbours.
import { bigDoc, facet, flat, lcg, texDoc, lattice, interior, oval, type V3 } from "../lib.ts";

export const variants = 4;
export const base = "grass-base";
export const overhang = 0;

// Grey scree thinning out.
export const fringe = {
  wobble: { amp: 1.2, freq: 3, seed: 2 },
  inner: [{ color: "rock-base", width: 5, alpha: 0.2 }],
  outer: [{ color: "rock-base", width: 6, alpha: 0.12 }],
};
export const coast = {
  wobble: { amp: 1.2, freq: 3, seed: 2 },
  inner: [
    { color: "rock-base", width: 3.5, alpha: 0.95 },
    { color: "rock-shadow", width: 1.8, alpha: 0.8 },
  ],
  outer: [
    { color: "shallow-shadow", width: 6, alpha: 0.45 },
    { color: "foam-soft", width: 1.2, alpha: 0.5, dash: 3, offset: 1.2 },
  ],
};

export default function mountains(variant: number): string {
  const rv = lcg(9100 + variant);
  // Grassy scree: close to the grass so no rectangle shows around a range; the peaks stand on top.
  return texDoc(
    flat("grass-base") +
      lattice(9002, 3, (x, y, r) => oval(x, y, 7 + r() * 3, 4, "rock-base", 0.28, r() * 60 - 30, true), 0.5) +
      lattice(9003, 4, (x, y, r) => oval(x, y, 3 + r() * 2, 2, "grass-base", 0.35, r() * 90, true), 0.25, 1) +
      lattice(9004, 4, (x, y, r) => oval(x, y, 1.3, 0.9, "rock-light", 0.5, r() * 90), 0.1, 1) +
      interior(rv, 4, (x, y) => oval(x, y, 2, 1.2, "rock-light", 0.3, 0, true)),
  );
}

const n2 = (n: number): string => (Math.round(n * 100) / 100).toString();

/** A summit in tile coordinates of the ground (x 0..48 to the right, y 0..48 to the front), its height and the radius of its foot. */
type Summit = [x: number, y: number, height: number, radius: number];

// Each tile is one small relief that fills the tile and runs out over its neighbours: a main summit and lower shoulders.
const SUMMITS: Summit[][] = [
  [[19, 20, 46, 33], [40, 29, 29, 22], [5, 34, 21, 19], [25, 41, 14, 19]],
  [[30, 19, 48, 33], [9, 29, 30, 22], [44, 35, 20, 18], [22, 41, 14, 19]],
  [[12, 24, 36, 27], [34, 18, 44, 30], [45, 36, 17, 17], [24, 41, 16, 20]],
  [[24, 17, 50, 34], [7, 31, 24, 20], [41, 32, 25, 20], [25, 40, 18, 21]],
  [[14, 18, 38, 29], [36, 25, 38, 28], [23, 34, 26, 22], [6, 39, 14, 15]],
];
// How far the feet reach: a range (`interior`, `edge`) overlaps more than a mountain that stands alone.
const SPREAD: Record<string, number> = { isolated: 1.14, edge: 1.24, interior: 1.32 };
export const featureGroups = Object.keys(SPREAD);
export const featureVariants = SUMMITS.length;

/** The mesh of the relief, in pixels; the canvas is 72 x 88 (12 px over the sides and below, 28 px above the tile). */
const STEP = 3.4;
const TILT = 0.8;
const M = 12;

const ROCK = ["rock-shadow", "rock-base", "rock-light", "rock-highlight"] as const;
const SNOW = ["snow-shadow", "snow-base", "snow-highlight"] as const;
const FOOT = ["grass-shadow", "grass-base"] as const;

export function feature(group: string, variant: number): string {
  const v = variant % SUMMITS.length;
  const spread = SPREAD[group]!;
  const r = lcg(9700 + v * 22 + group.length);
  const top = Math.max(...SUMMITS[v]!.map((p) => p[2]));
  const phase = SUMMITS[v]!.map(() => r() * 6.28);
  // Ridges and gullies run down from each summit: the foot reaches further along some directions than along others.
  const height = (x: number, y: number): number => {
    let h = 0;
    SUMMITS[v]!.forEach(([px, py, ph, pr], i) => {
      const dx = x - px;
      const dy = (y - py) * 1.05;
      const a = Math.atan2(dy, dx);
      const ridge = 1 + 0.2 * Math.cos(5 * a + phase[i]!) + 0.08 * Math.cos(9 * a - phase[i]!);
      const d = (Math.abs(dx) ** 2.4 + Math.abs(dy) ** 2.4) ** (1 / 2.4) / (pr * spread * ridge);
      if (d < 1) h = Math.max(h, ph * (1 - d) ** 1.4);
    });
    // Nothing reaches the canvas border: the relief sinks to the ground before it.
    const rim = Math.min(x + M - 1.5, 48 + M - 1.5 - x, 48 + M - 2 - y, y + M) / 7;
    return h * Math.max(0, Math.min(1, rim));
  };
  const nx = Math.ceil((48 + 2 * M) / STEP);
  const ny = Math.ceil((48 + 2 * M) / STEP);
  const grid: V3[][] = [];
  for (let j = 0; j <= ny; j++) {
    const row: V3[] = [];
    for (let i = 0; i <= nx; i++) {
      const x = -M + i * STEP + (r() - 0.5) * STEP * 0.6;
      const y = -M + j * STEP + (r() - 0.5) * STEP * 0.6;
      const h = height(x, y);
      row.push([x, y, h <= 0 ? 0 : Math.max(0, h + (r() - 0.5) * 2.6 * Math.min(1, h / 8))]);
    }
    grid.push(row);
  }
  let s = oval(24, 33, 27, 19, "grass-shadow", 0.35, 0, true);
  const draw = (a: V3, b: V3, c: V3): void => {
    const h = (a[2] + b[2] + c[2]) / 3;
    if (h < 0.9) return;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const n: V3 = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    const len = Math.hypot(...n) * (n[2] < 0 ? -1 : 1);
    // Light from the top left, a little from the front so that the near slopes do not drown.
    const lit = (n[0] * -0.86 + n[1] * 0.02 + n[2] * 0.5) / len;
    const light = Math.max(0, Math.min(1, 0.3 + lit * 0.85));
    const points = [a, b, c].map(([x, y, z]) => `${n2(x)} ${n2(y * TILT + 11.5 - z)}`).join(" L");
    const cap = top * 0.56 + (r() - 0.5) * 5;
    if (h > cap) s += facet(points, SNOW, light * 1.15);
    else if (h < (group === "isolated" ? 2.4 : 1.4) + r() * 1.8) s += facet(points, FOOT, light);
    else s += facet(points, ROCK, light * (0.72 + 0.28 * Math.min(1, h / (top * 0.5))));
  };
  // Back to front, so that near slopes cover far ones.
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = grid[j]![i]!, b = grid[j]![i + 1]!, c = grid[j + 1]![i]!, d = grid[j + 1]![i + 1]!;
      if ((i + j) % 2) {
        draw(a, b, c);
        draw(b, d, c);
      } else {
        draw(a, b, d);
        draw(a, d, c);
      }
    }
  return bigDoc(72, 88, s);
}

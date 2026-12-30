// Hills (T-869): grassland ground with faint soft swells; the hills are the feature layer, a low rounded relief built like the mountains.
import { bigDoc, facet, flat, lcg, texDoc, lattice, interior, oval, type V3 } from "../lib.ts";

export const variants = 4;
export const base = "grass-base";
export const overhang = 0;

// Slope shading instead of a ragged edge.
export const fringe = {
  wobble: { amp: 2.4, freq: 2, seed: 1 },
  inner: [{ color: "grass-shadow", width: 6, alpha: 0.14 }],
  outer: [{ color: "grass-shadow", width: 8, alpha: 0.08 }],
};
// Rock cliffs, not a beach.
export const coast = {
  wobble: { amp: 2.4, freq: 2, seed: 1 },
  inner: [
    { color: "rock-base", width: 3.5, alpha: 0.95 },
    { color: "rock-shadow", width: 1.5, alpha: 0.7 },
  ],
  outer: [
    { color: "shallow-shadow", width: 6, alpha: 0.4 },
    { color: "shallow-highlight", width: 1.2, alpha: 0.5, dash: 3, offset: 1.2 },
  ],
};

export default function hills(variant: number): string {
  // Faint swells in the grass colour so no patch shows around a range; the hills are the feature layer.
  const swell = (x: number, y: number, r: () => number): string => {
    const w = 9 + r() * 4;
    return oval(x + 1.5, y + 2, w, w * 0.45, "grass-shadow", 0.22, 0, true) + oval(x - 1, y - 1, w * 0.8, w * 0.3, "grass-light", 0.3, 0, true);
  };
  const rv = lcg(8100 + variant);
  return texDoc(
    flat("grass-base") +
      lattice(8001, 3, swell, 0.3, 0.8) +
      interior(rv, 4, (x, y) => oval(x, y, 3, 1.4, "grass-light", 0.2, 0, true) + oval(x + 4, y + 5, 3, 1.4, "grass-shadow", 0.2, 0, true)),
  );
}

/** One hill in tile coordinates of the ground (x 0..48 to the right, y 0..48 to the front): its middle, height, and the half width and depth of its foot. */
type Hill = [x: number, y: number, height: number, rx: number, ry: number];

// Each tile holds a few broad rounded hills. No foot is cut off (all stay on the canvas), so ranges show no tile grid.
const HILLS: Hill[][] = [
  [[35, 10, 13, 22, 14], [21, 24, 18, 29, 18], [37, 38, 12, 20, 14], [9, 41, 9, 18, 12]],
  [[12, 9, 12, 21, 14], [29, 22, 17, 28, 18], [11, 36, 13, 20, 15], [35, 42, 9, 21, 12]],
  [[22, 7, 11, 27, 14], [36, 22, 14, 21, 16], [18, 31, 17, 27, 18], [41, 42, 8, 16, 11]],
  [[13, 12, 14, 22, 15], [34, 18, 15, 23, 16], [24, 34, 16, 30, 17], [7, 43, 7, 16, 10]],
  [[34, 7, 10, 22, 13], [13, 19, 15, 22, 16], [31, 30, 18, 26, 18], [11, 41, 10, 20, 13]],
];
// A lone hill field leaves out the hill at the back; the hills of a range grow a little.
const GROUPS: Record<string, { skip: number; grow: number }> = { isolated: { skip: 1, grow: 0.96 }, edge: { skip: 0, grow: 0.98 }, interior: { skip: 0, grow: 1.03 } };
export const featureGroups = Object.keys(GROUPS);
export const featureVariants = HILLS.length;

const TILT = 0.86;
const TURF = ["grass-shadow", "hill-shadow", "hill-base", "hill-light", "grass-light", "grass-highlight"] as const;
const FOOT = ["grass-shadow", "grass-base"] as const;
const EARTH = ["earth-shadow", "earth-base", "earth-light", "earth-highlight"] as const;
const n2 = (n: number): string => (Math.round(n * 100) / 100).toString();
const at = ([x, y, z]: V3): [number, number] => [x, y * TILT + 8.5 - z];

/** One hill: rings of small shaded facets over a rounded profile whose foot runs out into the grass. */
function hill([hx, hy, top, rx, ry]: Hill, r: () => number): string {
  const rings = 8;
  const sectors = 26;
  const p1 = r() * 6.28, p2 = r() * 6.28;
  // The back of the hill is a short rounded ridge, not a point.
  const lean = (r() - 0.5) * 0.24;
  const ridge = 0.3 + r() * 0.14;
  const mesh: V3[][] = [];
  for (let i = 0; i <= rings; i++) {
    const row: V3[] = [];
    for (let j = 0; j < sectors; j++) {
      const a = ((j + (i % 2) / 2) / sectors) * 2 * Math.PI;
      const d = i / rings;
      const foot = 0.93 + 0.05 * Math.cos(3 * a + p1) + 0.02 * Math.cos(5 * a + p2);
          const x = hx + lean * rx * (1 - d) + Math.cos(a) * (ridge * (1 - d) ** 1.5 * 0.8 + d) * rx * foot * (d < 1 ? 1 - 0.12 * ridge : 1);
      const y = hy + Math.sin(a) * d * ry * foot;
      const h = top * ((1 + Math.cos(Math.PI * d)) / 2) ** 0.72 * (1 - 0.13 * (1 - d) * Math.abs(Math.cos(a)) - 0.05 * Math.sin(Math.PI * d) * (1 + Math.cos(4 * a + p2)));
      row.push([x, y, i === rings ? 0 : h + (r() - 0.5) * 0.35]);
    }
    mesh.push(row);
  }
  const crown = mesh[0]!;
  const facets: { y: number; svg: string }[] = [];
  const draw = (a: V3, b: V3, c: V3, d: number): void => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const n: V3 = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    const len = Math.hypot(...n) * (n[2] < 0 ? -1 : 1);
    if (len === 0) return;
    const lit = (n[0] * -0.8 + n[1] * -0.12 + n[2] * 0.42) / len;
    const light = Math.max(0, Math.min(1, 0.1 + lit * 0.8 + (r() - 0.5) * 0.05));
    const points = [a, b, c].map((p) => at(p).map(n2).join(" ")).join(" L");
    const bare = d > 0.35 && d < 0.75 && n[0] / len > 0.2 && r() < 0.1;
    facets.push({ y: (a[1] + b[1] + c[1]) / 3, svg: d > 0.86 + r() * 0.08 ? facet(points, FOOT, 0.5 + light * 0.9) : facet(points, bare ? EARTH : TURF, light) });
  };
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < sectors; j++) {
      const k = (j + 1) % sectors;
      const a = mesh[i]![j]!, b = mesh[i]![k]!, c = mesh[i + 1]![j]!, e = mesh[i + 1]![k]!;
      const d = (i + 0.5) / rings;
      if (i % 2) { draw(a, b, e, d); draw(a, e, c, d); } else { draw(a, b, c, d); draw(b, e, c, d); }
    }
  const mid: V3 = [0, 1, 2].map((k) => crown.reduce((t, p) => t + p[k]!, 0) / sectors) as V3;
  crown.forEach((p, j) => draw(mid, p, crown[(j + 1) % sectors]!, 0));
  facets.sort((a, b) => a.y - b.y);
  return facets.map((f) => f.svg).join("");
}

const stone = (x: number, y: number, w: number): string =>
  `<path d="M${n2(x - w)} ${n2(y)} L${n2(x - w * 0.6)} ${n2(y - w)} L${n2(x + w * 0.2)} ${n2(y - w * 1.2)} L${n2(x + w)} ${n2(y)} Z" fill="var(--rock-shadow)"/>` +
  `<path d="M${n2(x - w)} ${n2(y)} L${n2(x - w * 0.6)} ${n2(y - w)} L${n2(x + w * 0.2)} ${n2(y - w * 1.2)} L${n2(x)} ${n2(y)} Z" fill="var(--rock-light)"/>`;
const bush = (x: number, y: number, w: number): string =>
  oval(x + w * 0.4, y + w * 0.4, w * 1.1, w * 0.55, "grass-clump", 0.5) + oval(x, y - w * 0.2, w, w * 0.8, "forest-base") + oval(x - w * 0.3, y - w * 0.5, w * 0.5, w * 0.35, "forest-light");

export function feature(group: string, variant: number): string {
  const v = variant % HILLS.length;
  const { skip, grow } = GROUPS[group]!;
  const r = lcg(8323 + v * 22 + group.length);
  let s = "";
  HILLS[v]!.slice(skip).forEach(([x, y, h, rx, ry], i) => {
    s += hill([x, y, h * grow, Math.min(rx * grow, x + 9.5, 57.5 - x), ry * grow], r);
    // A few bushes and stones on the slopes, away from the top.
    for (let k = 0; k < 2; k++) {
      const a = 0.4 + r() * 2.4;
      const [px, py] = at([x + Math.cos(a) * rx * 0.55, y + Math.sin(a) * ry * 0.55, h * 0.45]);
      s += (i + k) % 3 === 0 ? stone(px, py, 1 + r() * 0.7) : bush(px, py, 1.1 + r() * 0.8);
    }
  });
  return bigDoc(68, 72, s);
}

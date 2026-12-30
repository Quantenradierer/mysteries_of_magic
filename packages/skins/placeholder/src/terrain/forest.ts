// Forest (T-869): dark forest floor with soft litter patches. The tree crowns are the feature layer (feature below).
import { crown, featureDoc, flat, lcg, texDoc, lattice, interior, oval } from "../lib.ts";

export const variants = 4;
export const featureVariants = 5;
export const base = "forest-shadow";
export const overhang = 2;

export const fringe = {
  wobble: { amp: 1.6, freq: 3, seed: 0 },
  inner: [{ color: "forest-shadow", width: 4, alpha: 0.5 }],
  outer: [{ color: "forest-shadow", width: 4, alpha: 0.3 }],
};
export const coast = {
  wobble: { amp: 1.6, freq: 3, seed: 0 },
  inner: [
    { color: "sand-wet", width: 2.6, alpha: 0.8 },
    { color: "forest-shadow", width: 3.5, alpha: 0.4 },
  ],
  outer: [{ color: "shallow-base", width: 7, alpha: 0.4 }],
};

export default function forest(variant: number): string {
  // Shared layer: clustered canopies of three sizes, wrapped (the same in every variant, so tiles join).
  const canopy = (x: number, y: number, r: () => number): string => {
    const s = 4.2 + r() * 2;
    return oval(x + s * 0.25, y + s * 0.5, s, s * 0.6, "forest-shadow", 0.5) + oval(x, y, s, s, "forest-base", 0.78) + oval(x - s * 0.3, y - s * 0.35, s * 0.55, s * 0.5, "forest-light", 0.5, 0, true);
  };
  const rv = lcg(7100 + variant);
  return texDoc(
    flat("forest-shadow") +
      lattice(7001, 4, canopy) +
      lattice(7002, 4, (x, y, r) => canopy(x, y, r), 0.5, 0.8) +
      // variant layer: small bright and dark pairs, kept off the edges
      interior(rv, 5, (x, y) => oval(x, y, 2, 1.6, "forest-light", 0.3, 0, true) + oval(x + 5, y + 4, 2, 1.6, "forest-shadow", 0.45, 0, true)),
  );
}

// Crown layouts (cx, cy, radius) in the 48 x 48 sprite; the renderer draws the sprite 2 px up.
const LAYOUT: Record<string, Array<Array<[number, number, number]>>> = {
  isolated: [
    [[24, 26, 9], [14, 36, 5.5]],
    [[22, 28, 8.5], [35, 34, 5.5]],
    [[15, 20, 6.5], [31, 27, 8], [18, 37, 7]],
    [[27, 20, 7], [13, 31, 7.5], [33, 38, 6.5]],
    [[25, 30, 10], [12, 19, 5]],
  ],
  edge: [
    [[13, 22, 8], [34, 20, 7.5], [24, 38, 8]],
    [[11, 30, 8], [30, 24, 8.5], [38, 40, 6]],
    [[22, 14, 7.5], [10, 36, 7], [37, 33, 8.5]],
    [[12, 13, 6.5], [27, 27, 9], [40, 14, 6], [11, 41, 6]],
    [[36, 15, 8], [16, 24, 7], [31, 39, 7.5], [8, 40, 5.5]],
  ],
  interior: [
    [[12, 12, 9], [34, 11, 9.5], [23, 28, 10], [8, 38, 8], [39, 37, 9]],
    [[10, 18, 9.5], [30, 9, 9], [38, 28, 9.5], [20, 38, 10], [6, 40, 6]],
    [[20, 11, 10], [40, 14, 7], [9, 28, 8], [30, 29, 9], [16, 42, 7], [41, 41, 7]],
    [[9, 9, 7], [26, 17, 9.5], [42, 24, 7], [11, 33, 9], [32, 39, 9.5]],
    [[15, 13, 8], [33, 9, 7], [40, 27, 8], [22, 28, 7.5], [8, 39, 8], [30, 41, 8]],
  ],
};
export const featureGroups = Object.keys(LAYOUT);

export function feature(group: string, variant: number): string {
  const list = LAYOUT[group]![variant % featureVariants]!;
  // Paint back (small y) to front.
  const sorted = [...list].sort((a, b) => a[1] - b[1]);
  return featureDoc(sorted.map(([x, y, rad]) => crown(x, y, rad, "forest-shadow", "forest-base", "forest-light")).join(""));
}

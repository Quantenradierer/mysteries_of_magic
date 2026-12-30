// Tundra (T-869): grey-white snowy ground with faint moss specks and thin cracks. Flat base, balanced marks.
import { flat, lcg, texDoc, lattice, latticeInner, interior, oval } from "../lib.ts";

export const variants = 8;
export const base = "snow-base";

export const fringe = {
  wobble: { amp: 1.8, freq: 3, seed: 5 },
  inner: [{ color: "snow-highlight", width: 3.5, alpha: 0.8 }],
  outer: [{ color: "snow-base", width: 3.5, alpha: 0.4 }],
};
export const coast = {
  wobble: { amp: 1.8, freq: 3, seed: 5 },
  inner: [
    { color: "snow-light", width: 4, alpha: 0.95 },
    { color: "snow-shadow", width: 1.4, alpha: 0.55 },
  ],
  outer: [
    { color: "shallow-base", width: 8, alpha: 0.45 },
    { color: "foam", width: 1.2, alpha: 0.6, dash: 3, offset: 1.4 },
  ],
};

// What looks out of the snow, per variant.
const stone = (x: number, y: number, s: number): string => oval(x + 0.6, y + 0.8, s * 1.2, s * 0.8, "snow-shadow", 0.7) + oval(x, y, s, s * 0.7, "rock-light") + oval(x - s * 0.2, y - s * 0.3, s * 0.7, s * 0.35, "snow-highlight");
const crack = (x: number, y: number): string => `<path d="M${x - 5} ${y - 1} l3 1.6 l2.4 -1 l3 2.2 l2.6 -0.4 M${x + 0.4} ${y + 0.6} l0.8 3" fill="none" stroke="var(--snow-shadow)" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.8"/>`;
const EXTRA: Array<(x: number, y: number) => string> = [
  () => "",
  (x, y) => stone(x, y, 1.8) + stone(x + 3.2, y + 1.3, 1.1),
  () => "",
  crack,
  () => "",
  (x, y) => oval(x, y, 2.6, 1.3, "swamp-light", 0.5, 0, true) + stone(x + 3.6, y + 1, 1.1),
  (x, y) => crack(x, y),
  () => "",
];

export default function tundra(variant: number): string {
  // Snow drifts: a bright top-left lip and a cool blue shadow on the lee side.
  const drift = (x: number, y: number, r: () => number): string => {
    const w = 8 + r() * 3;
    const rot = -12 + r() * 24;
    return oval(x + 1.5, y + 2, w, w * 0.4, "snow-shadow", 0.3, rot, true) + oval(x - 1, y - 0.8, w * 0.85, w * 0.3, "snow-highlight", 0.8, rot, true);
  };
  const rv = lcg(6100 + variant);
  return texDoc(
    flat("snow-base") +
      latticeInner(6001, variant, 3, 12, drift) +
      latticeInner(6002, variant, 3, 12, drift, 0.5, 0.8) +
      latticeInner(6003, variant, 5, 2, (x, y) => oval(x, y, 0.9, 0.6, "swamp-light", 0.35), 0, 0.9) +
      interior(rv, 4, (x, y) => oval(x, y, 2.5, 1.2, "snow-highlight", 0.6, 0, true) + oval(x + 5, y + 3, 2.5, 1.2, "snow-shadow", 0.3, 0, true)) +
      EXTRA[variant]!(14 + rv() * 18, 14 + rv() * 18),
  );
}

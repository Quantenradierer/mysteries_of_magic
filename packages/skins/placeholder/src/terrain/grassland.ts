// Grassland (T-869, modern restyle): a flat green field with balanced soft patches and a few tiny tufts.
// No gradient or vignette: every variant has the same base and the same coverage, so tiles join without a grid.
import { flat, lcg, texDoc, lattice, latticeInner, interior, oval } from "../lib.ts";

export const variants = 8;
export const base = "grass-base";

export const fringe = {
  wobble: { amp: 1.0, freq: 2, seed: 3 },
  inner: [{ color: "grass-shadow", width: 3, alpha: 0.35 }],
  outer: [{ color: "grass-shadow", width: 3, alpha: 0.3 }],
};
export const coast = {
  wobble: { amp: 1.0, freq: 2, seed: 3 },
  inner: [
    { color: "sand-base", width: 4, alpha: 0.95 },
    { color: "sand-wet", width: 1.6, alpha: 0.8 },
  ],
  // A thin, translucent, broken foam line (dash) tinted with the water's light tone, over a soft shallow band.
  outer: [
    { color: "shallow-base", width: 8, alpha: 0.45 },
    { color: "shallow-highlight", width: 1.3, alpha: 0.55, dash: 3, offset: 1.4 },
  ],
};

// What lies in the grass, per variant: mostly nothing, now and then flowers, stones or a bush. Small, so that no tile stands out.
const flowers = (colour: string) => (r: () => number): string => {
  const cx = 15 + r() * 18, cy = 15 + r() * 18;
  return Array.from({ length: 7 }, () => { const x = cx + (r() - 0.5) * 13, y = cy + (r() - 0.5) * 9; return oval(x + 0.3, y + 0.7, 1, 0.6, "grass-shadow", 0.6) + oval(x, y, 0.85, 0.75, colour, 0.95); }).join("");
};
const stone = (x: number, y: number, s: number): string => oval(x + 0.5, y + 0.7, s * 1.15, s * 0.8, "grass-shadow", 0.7) + oval(x, y, s, s * 0.7, "rock-base") + oval(x - s * 0.25, y - s * 0.25, s * 0.5, s * 0.3, "rock-highlight", 0.8);
const bush = (x: number, y: number, s: number): string => oval(x + 0.6, y + 1, s * 1.1, s * 0.75, "grass-shadow", 0.7) + oval(x, y, s, s * 0.8, "grass-clump") + oval(x - s * 0.25, y - s * 0.3, s * 0.6, s * 0.4, "grass-lush", 0.9);
const EXTRA: Array<(r: () => number) => string> = [
  () => "",
  flowers("grass-highlight"),
  () => "",
  (r) => { const x = 14 + r() * 18, y = 15 + r() * 18; return stone(x, y, 1.9) + stone(x + 3.6, y + 1.4, 1.2); },
  () => "",
  (r) => { const x = 15 + r() * 16, y = 15 + r() * 16; return bush(x, y, 2.6) + bush(x + 4, y + 1.6, 1.9); },
  flowers("flower"),
  (r) => stone(14 + r() * 18, 14 + r() * 18, 1.4),
];

export default function grassland(variant: number): string {
  // Tonal drift (broad lighter and darker patches) with tufts of blades; the shared layer is identical in all variants.
  const tuft = (x: number, y: number, r: () => number): string => {
    const s = 1 + r() * 0.4;
    return (
      `<path d="M${x - 1.6 * s} ${y + 1.2 * s} l0.7 -3.2 l0.8 2.4 l0.7 -3.6 l0.8 3.4 l0.8 -2.6 l0.4 3.6 z" fill="var(--grass-shadow)" fill-opacity="0.55"/>` +
      `<path d="M${x - 1.3 * s} ${y + 1 * s} l0.5 -2.6 l0.7 2 l0.6 -3 l0.6 2.8 z" fill="var(--grass-light)" fill-opacity="0.7"/>`
    );
  };
  const rv = lcg(1100 + variant);
  return texDoc(
    flat("grass-base") +
      lattice(1001, 3, (x, y, r) => oval(x, y, 9, 6.5, "grass-clump", 0.16, r() * 180, true)) +
      lattice(1002, 3, (x, y, r) => oval(x, y, 8, 6, "grass-sun", 0.22, r() * 180, true), 0.5) +
      latticeInner(1003, variant, 5, 5, tuft, 0, 0.8) +
      interior(rv, 4, (x, y) => oval(x, y, 2.5, 1.5, "grass-highlight", 0.3, 0, true) + oval(x + 5, y + 5, 2.5, 1.5, "grass-shadow", 0.4, 0, true)) +
      EXTRA[variant]!(lcg(1200 + variant)),
  );
}

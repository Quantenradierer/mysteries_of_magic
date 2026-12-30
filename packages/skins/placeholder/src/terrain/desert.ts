// Desert (T-869): pale sand with soft dune crests and a few pebbles. Flat base, balanced marks.
import { flat, lcg, texDoc, lattice, latticeInner, interior, oval } from "../lib.ts";

export const variants = 8;
export const base = "sand-base";

export const fringe = {
  wobble: { amp: 2.2, freq: 2, seed: 4 },
  inner: [{ color: "sand-light", width: 4, alpha: 0.9 }],
  outer: [{ color: "sand-shadow", width: 3, alpha: 0.3 }],
};
export const coast = {
  wobble: { amp: 2.2, freq: 2, seed: 4 },
  inner: [
    { color: "sand-pale", width: 4, alpha: 0.95 },
    { color: "sand-wet", width: 1.6, alpha: 0.8 },
  ],
  outer: [
    { color: "shallow-base", width: 8, alpha: 0.45 },
    { color: "shallow-highlight", width: 1.3, alpha: 0.55, dash: 3, offset: 1.4 },
  ],
};

// What lies in the sand, per variant.
const stone = (x: number, y: number, s: number): string => oval(x + 0.6, y + 0.8, s * 1.2, s * 0.8, "sand-shadow", 0.7) + oval(x, y, s, s * 0.7, "sand-wet") + oval(x - s * 0.25, y - s * 0.25, s * 0.5, s * 0.3, "sand-highlight", 0.8);
const cactus = (x: number, y: number): string =>
  oval(x + 1.6, y + 3, 3, 0.9, "sand-shadow", 0.6) + `<path d="M${x} ${y + 3} v-7 M${x} ${y} h-2.4 v-2.4 M${x} ${y + 1} h2.4 v-3" fill="none" stroke="var(--grass-base)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`;
const grass = (x: number, y: number): string => oval(x + 0.5, y + 1, 2.2, 0.7, "sand-shadow", 0.6) + `<path d="M${x} ${y + 1} l-1.8 -3 M${x} ${y + 1} l-0.4 -3.8 M${x} ${y + 1} l1.4 -3.2" fill="none" stroke="var(--earth-base)" stroke-width="0.7" stroke-linecap="round"/>`;
const EXTRA: Array<(x: number, y: number) => string> = [
  () => "",
  (x, y) => stone(x, y, 1.8) + stone(x + 3.4, y + 1.2, 1.1),
  () => "",
  cactus,
  () => "",
  (x, y) => grass(x, y) + grass(x + 5, y + 2.5),
  () => "",
  (x, y) => stone(x, y, 1.3),
];

export default function desert(variant: number): string {
  // Dunes: a lit crest line and a soft shaded lee side, repeated as gentle crescents, plus fine ripples.
  const n = (v: number): string => v.toFixed(2);
  const dune = (x: number, y: number, w: number, k: number): string => {
    const crest = `M${x - w} ${y + 2} Q${x - w * 0.1} ${y - 4} ${x + w} ${y + 1}`;
    return (
      `<path d="${crest} L${x + w} ${y + 8} Q${x} ${y + 5} ${x - w} ${y + 8} Z" fill="var(--sand-shadow)" fill-opacity="${n(0.2 * k)}" filter="url(#fb)"/>` +
      `<path d="${crest}" fill="none" stroke="var(--sand-highlight)" stroke-width="1.8" stroke-linecap="round" stroke-opacity="${n(0.55 * k)}"/>`
    );
  };
  const rv = lcg(5400 + variant);
  return texDoc(
    flat("sand-base") +
      // Faint dunes run across the tile edge, the same in every variant; the clear ones lie inside and differ.
      lattice(5001, 3, (x, y, r) => dune(x, y, 10 + r() * 4, 0.4), 0, 0.5) +
      Array.from({ length: 4 }, (_, i) => { const w = 7 + rv() * 5; return dune(w + 2 + rv() * (44 - 2 * w), 7 + i * 7 + rv() * 4, w, 0.8); }).join("") +
      latticeInner(5002, variant, 6, 4, (x, y, r) => `<path d="M${x - 3} ${y} q1.5 -1.2 3 0 t3 0" fill="none" stroke="var(--sand-shadow)" stroke-width="0.6" stroke-linecap="round" stroke-opacity="${(0.25 + r() * 0.1).toFixed(2)}"/>`, 0, 0.9) +
      interior(rv, 4, (x, y) => oval(x, y, 2.2, 1, "sand-pale", 0.4, 0, true) + oval(x + 4, y + 4, 2.2, 1, "sand-wet", 0.35, 0, true)) +
      EXTRA[variant]!(14 + rv() * 18, 14 + rv() * 18),
  );
}

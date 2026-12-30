// Swamp (T-869): dark olive ground with murky water patches, soft tussocks and thin reed tufts. Flat base, balanced marks.
import { flat, lcg, texDoc, lattice, latticeInner, interior, oval } from "../lib.ts";

export const variants = 8;
export const base = "swamp-base";

export const fringe = {
  wobble: { amp: 2.8, freq: 3, seed: 6 },
  inner: [{ color: "swamp-shadow", width: 3.5, alpha: 0.4 }],
  outer: [{ color: "swamp-shadow", width: 3.5, alpha: 0.3 }],
};
// Mud flats and reeds instead of a beach.
export const coast = {
  wobble: { amp: 2.8, freq: 3, seed: 6 },
  inner: [
    { color: "sand-wet", width: 3.2, alpha: 0.85 },
    { color: "swamp-light", width: 1.4, alpha: 0.6 },
  ],
  outer: [
    { color: "shallow-base", width: 7, alpha: 0.4 },
    { color: "swamp-shadow", width: 2.5, alpha: 0.3 },
  ],
};

export default function swamp(variant: number): string {
  // Murky pools with a pale muddy rim, tall reed clumps and a few dead stumps, on lighter olive wet ground.
  const pool = (x: number, y: number, r: () => number): string => {
    const w = 7 + r() * 3;
    const rot = r() * 180;
    return (
      oval(x, y, w + 1.6, w * 0.6 + 1.6, "swamp-highlight", 0.25, rot, true) +
      oval(x, y, w, w * 0.58, "swamp-shadow", 0.7, rot, true) +
      oval(x + 0.6, y + 0.6, w * 0.78, w * 0.4, "shallow-shadow", 0.55, rot, true) +
      oval(x - w * 0.25, y - w * 0.18, w * 0.4, w * 0.13, "shallow-highlight", 0.35, rot, true)
    );
  };
  const reed = (x: number, y: number, r: () => number): string => {
    let s = "";
    for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * 1.2;
      const h = 5 + r() * 4;
      const lean = (r() - 0.5) * 2.4;
      const x0 = x + dx;
      const y0 = y + 2.5;
      const f = (n: number): string => (Math.round(n * 100) / 100).toString();
      s += `<path d="M${f(x0 - 0.45)} ${f(y0)} L${f(x0 + lean - 0.2)} ${f(y0 - h)} L${f(x0 + lean + 0.2)} ${f(y0 - h)} L${f(x0 + 0.45)} ${f(y0)} Z" fill="var(--swamp-highlight)" fill-opacity="0.85"/>`;
      if (i % 2 === 0) s += `<path d="M${f(x0 + lean - 0.7)} ${f(y0 - h + 0.6)} L${f(x0 + lean)} ${f(y0 - h - 2)} L${f(x0 + lean + 0.7)} ${f(y0 - h + 0.6)} Z" fill="var(--earth-shadow)" fill-opacity="0.8"/>`;
    }
    return s;
  };
  const stump = (x: number, y: number): string =>
    oval(x + 0.5, y + 2.4, 3, 1, "swamp-shadow", 0.6, 0, true) +
    `<path d="M${x - 1.3} ${y + 2} L${x - 1.1} ${y - 3} L${x - 0.2} ${y - 4.2} L${x + 0.6} ${y - 3} L${x + 1.4} ${y - 3.8} L${x + 1.4} ${y + 2} Z" fill="var(--earth-shadow)"/>` +
    `<path d="M${x - 1.3} ${y + 2} L${x - 1.1} ${y - 3} L${x - 0.2} ${y - 4.2} L${x - 0.1} ${y + 2} Z" fill="var(--earth-base)" opacity="0.6"/>`;
  const rv = lcg(4100 + variant);
  const sx = 8 + rv() * 28;
  const sy = 12 + rv() * 24;
  // The seeds and phases below were searched for: the marks cover the tile edge as much as its middle, so no grid shows (`join` check).
  const glaze = (opacity: number): string => `<rect width="48" height="48" fill="var(--bog-base)" fill-opacity="${opacity}"/>`;
  return texDoc(
    flat("swamp-base") +
      glaze(0.48) +
      lattice(5068, 4, (x, y, r) => oval(x, y, 5 + r() * 3, 3, "swamp-light", 0.35, r() * 180, true), 0.25, 1) +
      latticeInner(4068, variant, 3, 10.5, pool, 0.15, 0.6) +
      latticeInner(6068, variant, 4, 7, reed, 4, 0.6) +
      (variant % 3 === 0 ? stump(sx, sy) : "") +
      interior(rv, 4, (x, y) => oval(x, y, 2.2, 1.2, "swamp-shadow", 0.35, 0, true)) +
      glaze(0.13),
  );
}

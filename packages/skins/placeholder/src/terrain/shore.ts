// Shore (T-869, modern restyle): flat turquoise shallows, lighter than the ocean, with balanced caustic ripples.
import { flat, latticeBlobs, latticeStreaks, lcg, oval, wrapDoc } from "../lib.ts";

export const variants = 8;
// The light shallow shade is the field, so the shore reads apart from grass in greyscale too (spec section 8).
export const base = "shallow-light";
export const fringe = {
  // Irregular wavy border, and a wide soft gradient into the deep water: the shallows fade out over most of a tile.
  wobble: { amp: 5, freq: 2, seed: 11 },
  inner: [
    { color: "shore-teal", width: 6, alpha: 0.18 },
    { color: "shore-teal", width: 3, alpha: 0.15 },
  ],
  outer: [
    { color: "shore-mid", width: 18, alpha: 0.25 },
    { color: "shore-mid", width: 12, alpha: 0.35 },
    { color: "shore-turq", width: 7, alpha: 0.3 },
    { color: "shallow-highlight", width: 1.6, alpha: 0.35 },
  ],
};

const BLUR = `<filter id="fb" x="-0.4" y="-0.4" width="1.8" height="1.8"><feGaussianBlur stdDeviation="1.6"/></filter>`;
/** A bank of sand shining through the water. */
const bank = (r: () => number): string => { const x = 17 + r() * 12, y = 17 + r() * 12; return BLUR + oval(x, y, 8, 4.2, "shore-turq", 0.5, -20, true) + oval(x, y, 5.5, 2.6, "shallow-highlight", 0.6, -20, true); };
/** Seaweed: a few dark blades in the stream. */
const weed = (r: () => number): string => {
  const x = 16 + r() * 12, y = 18 + r() * 14;
  return Array.from({ length: 5 }, (_, i) => `<path d="M${x + i * 2.2} ${y + (i % 2) * 2} q-1.4 -2 0 -3.6 t0.4 -3" fill="none" stroke="var(--shallow-shadow)" stroke-width="1" stroke-linecap="round" stroke-opacity="0.55"/>`).join("");
};
const ripples = (r: () => number): string => Array.from({ length: 4 }, (_, i) => { const x = 10 + r() * 20, y = 10 + i * 8 + r() * 3; return `<path d="M${x} ${y} q2.5 -2 5 0 t5 0" fill="none" stroke="var(--foam-soft)" stroke-width="0.9" stroke-linecap="round" stroke-opacity="0.6"/>`; }).join("");
const pebbles = (r: () => number): string => { const x = 17 + r() * 12, y = 17 + r() * 12; return [[0, 0, 1.6], [3.4, 1.2, 1.1], [1.4, 3, 0.9]].map(([a, b, s]) => oval(x + a!, y + b!, s! * 1.2, s! * 0.8, "shallow-shadow", 0.6) + oval(x + a! - 0.2, y + b! - 0.3, s!, s! * 0.6, "shallow-base", 0.9)).join(""); };
// What the shallows show, per variant.
const EXTRA: Array<(r: () => number) => string> = [() => "", ripples, bank, weed, () => "", pebbles, weed, ripples];

export default function shore(variant: number): string {
  const r = lcg((variant < 6 ? 3000 : 3050) + variant);
  return wrapDoc(
    flat("shallow-light") +
      latticeBlobs("t1", r, 3, "shore-teal", 7, 0.16, 3.6) +
      latticeBlobs("t2", r, 3, "shore-turq", 6, 0.2, 3.2, 1, 0.5) +
      latticeStreaks("s1", r, 3, "shallow-highlight", 8, 0.8, 0.4, 0.5) +
      EXTRA[variant]!(lcg(3100 + variant)),
  );
}

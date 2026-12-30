// Ocean (T-869, modern restyle): mid blue (no dark blobs) with soft swells and faint light streaks.
import { flat, latticeBlobs, latticeStreaks, lcg, oval, wrapDoc } from "../lib.ts";

export const variants = 10;
export const base = "deep-base";

const BLUR = `<filter id="fb" x="-0.4" y="-0.8" width="1.8" height="2.6"><feGaussianBlur stdDeviation="1.6"/></filter>`;
/** A wave: a lit crest with a soft dark trough under it. */
const wave = (x: number, y: number, w: number, op: number): string =>
  `<path d="M${x - w} ${y} q${w * 0.5} ${-w * 0.42} ${w} ${-w * 0.1} t${w} ${w * 0.1}" fill="none" stroke="var(--shallow-highlight)" stroke-width="0.9" stroke-linecap="round" stroke-opacity="${op}"/>` +
  `<path d="M${x - w * 0.8} ${y + 1.7} q${w * 0.45} ${-w * 0.3} ${w * 0.85} ${-w * 0.06} t${w * 0.8} ${w * 0.06}" fill="none" stroke="var(--sea-mid)" stroke-width="1.3" stroke-linecap="round" stroke-opacity="${op * 0.8}"/>`;
const waves = (count: number, op: number) => (r: () => number): string => Array.from({ length: count }, (_, i) => wave(11 + r() * 26, 9 + ((i + r() * 0.7) * 32) / count, 3.5 + r() * 3.5, op)).join("");
/** A breaking crest: a short white cap with drops behind it. */
const cap = (r: () => number): string => {
  const x = 14 + r() * 18, y = 14 + r() * 18;
  return wave(x, y, 6, 0.6) + oval(x - 1, y - 1.6, 3, 0.7, "foam-soft", 0.75) + oval(x + 3.6, y - 1, 0.8, 0.5, "foam-soft", 0.6) + oval(x + 5.4, y - 0.2, 0.5, 0.4, "foam-soft", 0.5);
};
/** A lighter and a darker current. */
const current = (r: () => number): string => { const y = 14 + r() * 14; return BLUR + oval(24, y, 12, 2.4, "shore-turq", 0.22, -8, true) + oval(25, y + 7, 12, 2.4, "sea-mid", 0.3, -8, true); };
/** A shoal just under the surface. */
const shoal = (r: () => number): string => {
  const x = 17 + r() * 12, y = 17 + r() * 12;
  return Array.from({ length: 6 }, (_, i) => { const a = x + (i % 3) * 4 + r() * 1.5, b = y + Math.floor(i / 3) * 3.4 + r() * 1.5; return `<path d="M${a} ${b} q1.3 -1 2.6 0 q-1.3 1 -2.6 0 l-1 -0.7 v1.4 z" fill="var(--sea-mid)" fill-opacity="0.65"/>`; }).join("");
};
// What the sea does, per variant: calm, small waves, currents, now and then a white cap or a shoal.
const EXTRA: Array<(r: () => number) => string> = [() => "", waves(3, 0.4), current, waves(4, 0.3), cap, () => "", (r) => current(r) + waves(2, 0.35)(r), waves(2, 0.5), shoal, waves(5, 0.28)];

export default function ocean(variant: number): string {
  const r = lcg(2000 + variant);
  return wrapDoc(
    flat("shore-mid") +
      latticeBlobs("d1", r, 3, "shore-teal", 7, 0.1, 4) +
      latticeBlobs("d2", r, 3, "shore-turq", 6, 0.12, 3.8, 1, 0.5) +
      latticeStreaks("s1", r, 3, "shore-turq", 9, 0.8, 0.1, 0.5) +
      EXTRA[variant]!(lcg(2100 + variant)),
  );
}

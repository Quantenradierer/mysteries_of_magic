// Volcano (T-869): dark ash ground with glowing cracks; the cone, crater and smoke are the feature layer, plus a glow frame.
import { bigDoc, groundShadow, flat, texDoc, lattice, oval } from "../lib.ts";

export const variants = 1;
export const base = "vent-rock";
export const overhang = 0;

// A dark ash band, no bright outline.
export const fringe = {
  wobble: { amp: 0.8, freq: 3, seed: 7 },
  inner: [
    { color: "rock-shadow", width: 3, alpha: 0.85 },
  ],
  outer: [{ color: "rock-shadow", width: 3.5, alpha: 0.4 }],
};
export const coast = {
  wobble: { amp: 0.8, freq: 3, seed: 7 },
  inner: [
    { color: "rock-shadow", width: 3.5, alpha: 0.95 },
  ],
  outer: [
    { color: "shallow-shadow", width: 6, alpha: 0.45 },
    { color: "foam-soft", width: 1.2, alpha: 0.45, dash: 3, offset: 1.2 },
  ],
};

export default function volcano(_variant: number): string {
  // Dark ash plates split by thin glowing cracks. Cracks stay inside the tile and are low in opacity, so units read on top.
  const plate = (x: number, y: number, r: () => number): string => {
    const w = 7 + r() * 3;
    return oval(x + 1, y + 1.5, w, w * 0.7, "rock-shadow", 0.35, r() * 180, true) + oval(x - 1, y - 1.2, w * 0.7, w * 0.45, "vent-rock", 0.9, r() * 180, true);
  };
  const crack = (x: number, y: number, r: () => number): string => {
    const a = r() * 6.28;
    const len = 8 + r() * 7;
    const c = (r() - 0.5) * 5;
    const ex = Math.cos(a) * len;
    const ey = Math.sin(a) * len;
    const d = `M${x} ${y} q${ex * 0.5 - c * Math.sin(a)} ${ey * 0.5 + c * Math.cos(a)} ${ex} ${ey}`;
    return `<path d="${d}" fill="none" stroke="var(--lava-shadow)" stroke-width="3" stroke-linecap="round" stroke-opacity="0.15" filter="url(#fb)"/>` + `<path d="${d}" fill="none" stroke="var(--lava-base)" stroke-width="1.2" stroke-linecap="round" stroke-opacity="0.1"/>`;
  };
  return texDoc(flat("vent-rock") + `<rect width="48" height="48" fill="var(--rock-shadow)" opacity="0.2"/>` + lattice(10001, 3, plate) + lattice(10005, 2, crack, 0.5, 1.1));
}

function cone(glow: boolean): string {
  const crater = glow ? "lava-highlight" : "lava-light";
  return bigDoc(72, 76,
    // smoke plume
    `<ellipse cx="30" cy="-13" rx="9" ry="5" fill="var(--rock-base)" opacity="0.55" filter="url(#fb)"/>` +
      `<ellipse cx="24" cy="-7" rx="6.5" ry="4" fill="var(--rock-light)" opacity="0.55" filter="url(#fb)"/>` +
      `<ellipse cx="24" cy="46" rx="38" ry="10" fill="var(--rock-shadow)" opacity="0.8" filter="url(#fb)"/>` +
      `<g transform="translate(24 46) scale(1.42 1.7) translate(-24 -43)">` +
      groundShadow(27, 43, 19, 3.4, "rock-shadow") +
      // dark cone: near-black silhouette, a lit left flank, a very dark right flank
      `<path d="M4 43 L17 18 L31 18 L44 43 Z" fill="var(--rock-shadow)"/>` +
      `<path d="M5.6 42.4 L17.8 19.2 L25.5 19.2 L24 42.4 Z" fill="var(--rock-base)"/>` +
      `<path d="M8 42.4 L16 26 L19 27 L13 42.4 Z" fill="var(--rock-light)" opacity="0.45"/>` +
      `<path d="M24 42.4 L25.5 19.2 L30.2 19.2 L42.4 42.4 Z" fill="var(--rock-shadow)"/>` +
      // two bold lava streams
      `<path d="M23 20 Q20.5 28 23.4 33 Q25.4 37 22.4 42.4" stroke="var(--lava-shadow)" stroke-width="3.6" fill="none" stroke-linecap="round"/>` +
      `<path d="M23 20 Q20.5 28 23.4 33 Q25.4 37 22.4 42.4" stroke="var(--lava-base)" stroke-width="2.2" fill="none" stroke-linecap="round"/>` +
      `<path d="M23 21 Q21.2 28 23.6 32" stroke="var(--lava-light)" stroke-width="0.9" fill="none" stroke-linecap="round"/>` +
      `<path d="M28 20.5 Q31 27 29.5 31 Q28.6 34 31 37" stroke="var(--lava-shadow)" stroke-width="3" fill="none" stroke-linecap="round"/>` +
      `<path d="M28 20.5 Q31 27 29.5 31 Q28.6 34 31 37" stroke="var(--lava-base)" stroke-width="1.7" fill="none" stroke-linecap="round"/>` +
      // glowing crater
      (glow ? `<ellipse cx="24" cy="18" rx="12" ry="5.5" fill="var(--lava-light)" opacity="0.4" filter="url(#fb)"/>` : "") +
      `<ellipse cx="24" cy="18" rx="8.6" ry="3.4" fill="var(--rock-shadow)"/>` +
      `<ellipse cx="24" cy="18.2" rx="7" ry="2.6" fill="var(--lava-shadow)"/>` +
      `<ellipse cx="24" cy="18.2" rx="5.6" ry="2" fill="var(--lava-base)"/>` +
      `<ellipse cx="23.2" cy="17.9" rx="3.6" ry="1.2" fill="var(--${crater})"/>` +
      `</g>`,
  );
}

export const featureGroups = ["isolated"];
export function feature(_group: string, _variant: number): string {
  return cone(false);
}
export const featureVariants = 1;
export function glow(): string {
  return cone(true);
}

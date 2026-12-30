// Generates features/corruption.svg: blackened cracked ground with a soft irregular edge and a sickly green glow.
import { writeFileSync } from "node:fs";

let seed = 4242;
const r = (): number => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const f = (n: number): string => (Math.round(n * 100) / 100).toString();

// irregular blob outline
const blob = (cx: number, cy: number, rx: number, ry: number): string => {
  const n = 14;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.72 + r() * 0.4;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  let d = "";
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % n]!;
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    d += (i === 0 ? `M${f(m[0]!)} ${f(m[1]!)}` : "") + `Q${f(q[0])} ${f(q[1])} ${f(((q[0] + pts[(i + 2) % n]![0]) / 2))} ${f(((q[1] + pts[(i + 2) % n]![1]) / 2))}`;
  }
  return d + "Z";
};

const crack = (x: number, y: number, a: number, len: number, depth: number): string => {
  let d = `M${f(x)} ${f(y)}`;
  let px = x;
  let py = y;
  let out = "";
  const segs = 3;
  for (let i = 0; i < segs; i++) {
    a += (r() - 0.5) * 1.2;
    px += Math.cos(a) * (len / segs);
    py += Math.sin(a) * (len / segs);
    d += `L${f(px)} ${f(py)}`;
    if (depth > 0 && i > 0 && r() < 0.7) out += crack(px, py, a + (r() < 0.5 ? 0.9 : -0.9), len * 0.5, depth - 1);
  }
  return `<path d="${d}" stroke="#7fb04a" stroke-width="${depth ? 1.1 : 0.7}" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.8"/>` + out;
};

let b = "";
b += `<defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>` +
  `<filter id="t"><feGaussianBlur stdDeviation="1.1"/></filter>` +
  `<radialGradient id="g" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#9be85a" stop-opacity="0.45"/><stop offset="1" stop-color="#9be85a" stop-opacity="0"/></radialGradient></defs>`;
// sickly glow halo, soft dark stain, then solid blackened core
b += `<ellipse cx="24" cy="25" rx="24" ry="22" fill="url(#g)"/>`;
b += `<path d="${blob(24, 25, 18.6, 16.4)}" fill="#3a2b34" opacity="0.6" filter="url(#s)"/>`;
b += `<path d="${blob(24, 25, 16.4, 14)}" fill="#241a22" opacity="0.78" filter="url(#t)"/>`;
b += `<path d="${blob(20, 22, 11, 8)}" fill="#150e14" opacity="0.6" filter="url(#t)"/>`;
// glowing cracks from the middle
for (let i = 0; i < 6; i++) b += crack(24 + (r() - 0.5) * 4, 25 + (r() - 0.5) * 4, (i / 6) * 6.28 + r() * 0.5, 11 + r() * 4, 1);
// bright hot spots
for (const [x, y] of [[24, 25], [14, 18], [33, 17], [31, 32], [14, 32]] as const) {
  b += `<circle cx="${x}" cy="${y}" r="3.2" fill="url(#g)"/><circle cx="${x}" cy="${y}" r="0.7" fill="#b8dc84"/>`;
}
writeFileSync(new URL("../features/corruption.svg", import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" shape-rendering="geometricPrecision"><title>Corruption</title>${b}</svg>\n`);
console.log("wrote corruption");

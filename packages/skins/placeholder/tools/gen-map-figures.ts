// Generates the city and map-feature figures (batch A restyle): `node tools/gen-map-figures.ts` from this folder.
// Figures are plain SVG files (colours as hex, the browser rasterises them); art is authored in a 48 x 48 viewBox
// and drawn into one tile. Light comes from the top left, shadows fall to the bottom right.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const n = (v: number): string => (Math.round(v * 100) / 100).toString();

let uid = 0;
/** Collects gradient definitions for one document. */
class Doc {
  defs = "";
  body = "";
  private id = 0;
  private readonly p: string;
  constructor(p: string) {
    this.p = p;
  }
  lin(stops: Array<[number, string, number?]>, x1 = 0, y1 = 0, x2 = 1, y2 = 0): string {
    const id = `${this.p}${this.id++}`;
    this.defs += `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops
      .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`)
      .join("")}</linearGradient>`;
    return `url(#${id})`;
  }
  rad(stops: Array<[number, string, number?]>, cx = 0.5, cy = 0.5, r = 0.5, fx = cx, fy = cy): string {
    const id = `${this.p}${this.id++}`;
    this.defs += `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" fx="${fx}" fy="${fy}">${stops
      .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`)
      .join("")}</radialGradient>`;
    return `url(#${id})`;
  }
  add(s: string): void {
    this.body += s;
  }
  svg(title: string, fit = 1): string {
    const g = fit === 1 ? ["", ""] : [`<g transform="translate(24 46) scale(${fit}) translate(-24 -46)">`, "</g>"];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" shape-rendering="geometricPrecision"><title>${title}</title><defs>${this.defs}</defs>${g[0]}${this.body}${g[1]}</svg>\n`;
  }
}

const files: Record<string, string> = {};

// The six city tiers are drawn by gen-town-figures.ts (dense settlements on a soft ground patch).

// ---- Features -----------------------------------------------------------------------------------------------

{
  // Road: runs west to east through the tile centre; both ends are flush so neighbouring tiles join.
  const d = new Doc("r");
  const edge = "#6d5a3c";
  const g = d.lin([[0, "#d8bf8c"], [0.5, "#c3a672"], [1, "#a68b5c"]], 0, 0, 0, 1);
  d.add(`<path d="M0 25.5 H48" stroke="#2b2218" stroke-opacity="0.18" stroke-width="10" />`);
  d.add(`<path d="M0 24 H48" stroke="${edge}" stroke-width="9.4"/>`);
  d.add(`<path d="M0 24 H48" stroke="#8b7650" stroke-width="8.2"/>`);
  d.add(`<rect x="0" y="20" width="48" height="8" fill="${g}"/>`);
  d.add(`<rect x="0" y="20" width="48" height="1.2" fill="#ecd9ac" opacity="0.8"/>`);
  for (const [x, y, r] of [[5, 23, 0.8], [12, 26, 0.7], [20, 22.5, 0.6], [27, 25.5, 0.9], [35, 23, 0.7], [42, 26, 0.8], [15, 24.5, 0.5], [31, 21.8, 0.5]] as const)
    d.add(`<ellipse cx="${x}" cy="${y}" rx="${r * 1.3}" ry="${r}" fill="#8b7650" opacity="0.7"/>`);
  d.add(`<path d="M0 24 H48" stroke="#a68b5c" stroke-width="0.7" stroke-dasharray="3 4" opacity="0.7"/>`);
  files["features/road.svg"] = d.svg("Road");
  const e = new Doc("e");
  e.add(`<path d="M0 24 H48" stroke="#8ae0ff" stroke-opacity="0.3" stroke-width="13"/>`);
  e.add(`<path d="M0 24 H48" stroke="#2f3a6b" stroke-width="9.4"/>`);
  const eg = e.lin([[0, "#7b83b8"], [0.5, "#5a6396"], [1, "#454c7d"]], 0, 0, 0, 1);
  e.add(`<rect x="0" y="20" width="48" height="8" fill="${eg}"/>`);
  e.add(`<rect x="0" y="20" width="48" height="1.1" fill="#b9c0ec" opacity="0.8"/>`);
  for (let i = 0; i < 6; i++) {
    const x = 4 + i * 8;
    e.add(`<path d="M${x} 24 l1.6 -2.2 l1.6 2.2 l-1.6 2.2 Z" fill="#bff3ff"/>`);
    e.add(`<circle cx="${x + 1.6}" cy="24" r="2.8" fill="${e.rad([[0, "#9fe8ff", 0.6], [1, "#9fe8ff", 0]])}"/>`);
  }
  files["features/road-enchanted.svg"] = e.svg("Enchanted road");
}
{
  const d = new Doc("w");
  const path = "M0 24 C10 17 15 31 24 24 C33 17 38 31 48 24";
  d.add(`<path d="${path}" stroke="#1f4e8c" stroke-opacity="0.45" stroke-width="11" fill="none"/>`);
  d.add(`<path d="${path}" stroke="#2f84b4" stroke-width="9" fill="none"/>`);
  d.add(`<path d="${path}" stroke="#4fa3c7" stroke-width="6.4" fill="none"/>`);
  d.add(`<path d="${path}" stroke="#76b7d0" stroke-width="2.6" fill="none" opacity="0.8" transform="translate(0 -1.2)"/>`);
  d.add(`<path d="M5 19 q3 -1 6 0 M30 29 q3 1 6 0 M17 22 q2 1 4 0" stroke="#e4f3fa" stroke-width="0.8" fill="none" stroke-linecap="round" opacity="0.85"/>`);
  files["features/river.svg"] = d.svg("River");
}

// Nodes, tower, lair, ruins and minerals are drawn by gen-map-places.ts; corruption by gen-corruption.ts.

void uid;
for (const [f, text] of Object.entries(files)) writeFileSync(join(root, f), text);
console.log(`wrote ${Object.keys(files).length} figures`);

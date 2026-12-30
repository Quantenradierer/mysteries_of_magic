// Drawing kit for the settlements of the map (`gen-town-figures.ts`). Plain SVG, no filters or rasters.
// Light comes from the top left: left faces are light, right faces dark; shadows fall to the right.
import { INK, mix, n } from "./figure-kit.ts";

const G = 90; // ground line of a 100 x 100 sprite

export const P = {
  plaster: "#e4d7b8", stone: "#b4aca0", stoneD: "#8d877f", wood: "#8b5e3a", woodD: "#5b3c24",
  terra: "#c0583b", slate: "#5e6d86", thatch: "#cda75c", blue: "#3f74b8",
};

export class Art {
  defs = "";
  body = "";
  private id = 0;
  private cache = new Map<string, string>();
  private p: string;
  constructor(p: string) {
    this.p = p;
  }
  grad(stops: Array<[number, string, number?]>, x1 = 0, y1 = 0, x2 = 1, y2 = 0): string {
    const key = JSON.stringify([stops, x1, y1, x2, y2]);
    const hit = this.cache.get(key);
    if (hit) return hit;
    const id = `${this.p}${this.id++}`;
    this.defs += `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("")}</linearGradient>`;
    const r = `url(#${id})`;
    this.cache.set(key, r);
    return r;
  }
  rad(stops: Array<[number, string, number?]>, cx = 0.5, cy = 0.5, r = 0.5): string {
    const id = `${this.p}${this.id++}`;
    this.defs += `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("")}</radialGradient>`;
    return `url(#${id})`;
  }
  /** Horizontal light-to-dark shading of one colour (left lit). */
  side(base: string, vertical = false): string {
    return this.grad([[0, mix(base, "#ffffff", 0.3)], [0.55, base], [1, mix(base, "#1a1030", 0.38)]], 0, 0, vertical ? 0 : 1, vertical ? 1 : 0.25);
  }
  add(s: string): void {
    this.body += s;
  }
  path(d: string, base: string, o: { op?: number; flat?: boolean; line?: boolean; vertical?: boolean } = {}): void {
    const fill = o.flat ? base : this.side(base, o.vertical);
    const stroke = o.line === false ? "" : ` stroke="${mix(base, INK, 0.55)}" stroke-width="0.6" stroke-opacity="0.7" stroke-linejoin="round"`;
    this.add(`<path d="${d}" fill="${fill}"${stroke}${o.op === undefined ? "" : ` opacity="${o.op}"`}/>`);
  }
  /** Wall block standing on the ground (or on y0). */
  block(x: number, w: number, h: number, base: string, y0 = G): void {
    this.path(`M${n(x)} ${n(y0)}V${n(y0 - h)}H${n(x + w)}V${n(y0)}Z`, base);
    // masonry courses
    for (let y = y0 - 5; y > y0 - h + 2; y -= 6) this.add(`<path d="M${n(x + 0.5)} ${n(y)}H${n(x + w - 0.5)}" stroke="${mix(base, INK, 0.5)}" stroke-width="0.35" opacity="0.25"/>`);
    this.add(`<path d="M${n(x)} ${n(y0 - h)}H${n(x + w)}" stroke="#fff" stroke-width="0.8" opacity="0.35"/>`);
    this.add(`<rect x="${n(x)}" y="${n(y0 - 3)}" width="${n(w)}" height="3" fill="#1b1030" opacity="0.14"/>`);
  }
  /** Gabled roof over a wall of width w starting at x; apex height h. */
  gable(x: number, w: number, y: number, h: number, base: string, over = 3): void {
    const l = x - over, r = x + w + over, m = x + w / 2;
    this.add(`<path d="M${n(l)} ${n(y)}L${n(m)} ${n(y - h)}V${n(y)}Z" fill="${mix(base, "#ffffff", 0.22)}" stroke="${mix(base, INK, 0.5)}" stroke-width="0.6" stroke-linejoin="round"/>`);
    this.add(`<path d="M${n(m)} ${n(y - h)}L${n(r)} ${n(y)}H${n(m)}Z" fill="${mix(base, "#1a1030", 0.34)}" stroke="${mix(base, INK, 0.5)}" stroke-width="0.6" stroke-linejoin="round"/>`);
    this.add(`<path d="M${n(l)} ${n(y)}H${n(r)}" stroke="${mix(base, INK, 0.6)}" stroke-width="1.2" opacity="0.5"/>`);
  }
  cone(cx: number, w: number, y: number, h: number, base: string): void {
    this.add(`<path d="M${n(cx - w / 2)} ${n(y)}L${n(cx)} ${n(y - h)}V${n(y)}Z" fill="${mix(base, "#ffffff", 0.22)}"/><path d="M${n(cx)} ${n(y - h)}L${n(cx + w / 2)} ${n(y)}H${n(cx)}Z" fill="${mix(base, "#1a1030", 0.32)}"/>`);
  }
  win(x: number, y: number, w = 4, h = 6, lit = "#ffd982"): void {
    this.add(`<path d="M${n(x)} ${n(y + h)}V${n(y + w / 2)}A${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(x + w)} ${n(y + w / 2)}V${n(y + h)}Z" fill="${lit}" stroke="#3a2a1a" stroke-width="0.55"/>`);
    this.add(`<path d="M${n(x + w / 2)} ${n(y + 0.5)}V${n(y + h)}M${n(x)} ${n(y + h * 0.55)}H${n(x + w)}" stroke="#3a2a1a" stroke-width="0.4" opacity="0.7"/>`);
  }
  door(x: number, w: number, h: number, base = "#4b3220", y0 = G): void {
    this.add(`<path d="M${n(x)} ${n(y0)}V${n(y0 - h + w / 2)}A${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(x + w)} ${n(y0 - h + w / 2)}V${n(y0)}Z" fill="${base}" stroke="#2a1c10" stroke-width="0.7"/>`);
    this.add(`<circle cx="${n(x + w * 0.75)}" cy="${n(y0 - h * 0.4)}" r="0.7" fill="#e0b13c"/>`);
  }
  svg(title: string, w = 100, h = 100): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="geometricPrecision"><title>${title}</title><defs>${this.defs}</defs>${this.body}</svg>\n`;
  }
}

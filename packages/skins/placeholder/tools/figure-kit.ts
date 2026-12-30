// Shared drawing kit for the unit figure generator: gradient document, colour maths, soft shadow.
// Art is authored in a 48 x 48 viewBox; light comes from the top left, shadows fall to the bottom right.
export const n = (v: number): string => (Math.round(v * 100) / 100).toString();

export const INK = "#2b2218";

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
/** Linear mix of two "#rrggbb" colours: t = 0 is a, t = 1 is b. */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  const c = x.map((v, i) => Math.round(v + (y[i]! - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
/** Light, mid and dark tone of one base colour; `clear` for icons, which are not part of the landscape. */
export function tones(base: string, clear = false): [string, string, string] {
  if (clear) return [mix(base, "#ffffff", 0.38), base, mix(base, "#140c24", 0.42)];
  return [mix(base, "#fff2d2", 0.26), base, mix(base, "#1a2024", 0.44)];
}
/**
 * Sets a colour into the landscape: a little less saturated and pulled towards the green light of the ground, so that a
 * figure on the map looks painted with the same paint as the terrain. Glows (`rad`) keep their own colours.
 */
export function grade(hex: string): string {
  const [r, g, b] = rgb(hex);
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  const to = (v: number): string => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
  return mix(`#${[r, g, b].map((v) => to(grey + (v - grey) * 0.8)).join("")}`, "#5f6a45", 0.1);
}

export class Doc {
  defs = "";
  body = "";
  private id = 0;
  private cache = new Map<string, string>();
  private readonly p: string;
  private readonly clear: boolean;
  /** `clear` keeps the colours as given: the icons of the panels are not set into the landscape (`grade`). */
  constructor(p: string, clear = false) {
    this.p = p;
    this.clear = clear;
  }
  /** A cached three-tone gradient of a base colour; `dir` is x1,y1,x2,y2 in bounding-box units (default top left to bottom right). */
  tone(base: string, dir: [number, number, number, number] = [0, 0, 1, 1]): string {
    const key = `${base}|${dir.join()}`;
    const hit = this.cache.get(key);
    if (hit !== undefined) return hit;
    const id = `${this.p}${this.id++}`;
    const [l, m, dk] = tones(base, this.clear);
    this.defs += `<linearGradient id="${id}" x1="${dir[0]}" y1="${dir[1]}" x2="${dir[2]}" y2="${dir[3]}"><stop offset="0" stop-color="${l}"/><stop offset="0.5" stop-color="${m}"/><stop offset="1" stop-color="${dk}"/></linearGradient>`;
    const ref = `url(#${id})`;
    this.cache.set(key, ref);
    return ref;
  }
  rad(stops: Array<[number, string, number?]>, cx = 0.5, cy = 0.5, r = 0.5): string {
    const id = `${this.p}${this.id++}`;
    this.defs += `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops
      .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}!"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`)
      .join("")}</radialGradient>`;
    return `url(#${id})`;
  }
  add(s: string): void {
    this.body += s;
  }
  /** A filled shape with a thin soft outline: `geo` is the attribute text (`d="..."`, `cx=".."`). */
  shape(tag: "path" | "ellipse" | "circle" | "rect", geo: string, base: string, o: { sw?: number; dir?: [number, number, number, number]; op?: number; flat?: boolean; line?: string } = {}): void {
    const fill = o.flat ? base : this.tone(base, o.dir);
    // A thin edge in a darker tone of the same colour, not an ink outline.
    const sw = (o.sw ?? 0.7) * (this.clear ? 1 : 0.55);
    const stroke = sw > 0 ? ` stroke="${o.line ?? mix(base, INK, this.clear ? 0.62 : 0.55)}" stroke-width="${sw}" stroke-linejoin="round"` : "";
    this.add(`<${tag} ${geo} fill="${fill}"${stroke}${o.op === undefined ? "" : ` opacity="${o.op}"`}/>`);
  }
  /** A stroked line or curve, with a darker under-stroke for a soft edge. */
  line(dpath: string, colour: string, w: number, o: { cap?: "round" | "butt"; outline?: boolean } = {}): void {
    const cap = o.cap ?? "round";
    if (o.outline !== false) this.add(`<path d="${dpath}" fill="none" stroke="${mix(colour, INK, this.clear ? 0.65 : 0.55)}" stroke-width="${n(w + (this.clear ? 1.1 : 0.6))}" stroke-linecap="${cap}" stroke-linejoin="round"/>`);
    this.add(`<path d="${dpath}" fill="none" stroke="${colour}" stroke-width="${n(w)}" stroke-linecap="${cap}" stroke-linejoin="round"/>`);
  }
  /** Draws `inner` in a transformed group. */
  group(transform: string, inner: () => void): void {
    this.add(`<g transform="${transform}">`);
    inner();
    this.add("</g>");
  }
  svg(title: string): string {
    const art = `<defs>${this.defs}</defs>${this.body}`.replace(/#([0-9a-f]{6})(!?)/gi, (_, hex: string, keep: string) => (keep || this.clear ? `#${hex}` : grade(hex)));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" shape-rendering="geometricPrecision"><title>${title}</title>${art}</svg>\n`;
  }
}

/** Soft ground shadow: stacked translucent ellipses. */
export function shadow(d: Doc, cx: number, cy: number, rx: number, ry: number, a = 0.15): void {
  for (const k of [1, 0.8, 0.6, 0.4]) d.add(`<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx * k)}" ry="${n(ry * k)}" fill="#1c2a14" opacity="${a}"/>`);
}

/** A glowing spark or magic orb. */
export function glow(d: Doc, cx: number, cy: number, r: number, colour: string): void {
  d.add(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r * 2.1)}" fill="${d.rad([[0, colour, 0.65], [1, colour, 0]])}"/>`);
  d.add(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${d.rad([[0, "#ffffff"], [0.45, mix(colour, "#ffffff", 0.55)], [1, colour]], 0.4, 0.35, 0.65)}"/>`);
}

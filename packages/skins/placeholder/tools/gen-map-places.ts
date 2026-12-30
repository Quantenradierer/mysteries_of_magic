// The places on the map (magic nodes, wizard tower, lair, ruins, a general mineral) and the ground every map object
// stands in. Run from packages/skins/placeholder: `node tools/gen-map-places.ts`
//
// Ground (`ground/<plane>/<kind>/<back|front>`): `back` is a worn or cleared patch drawn under an object, `front` is
// grass, sand, snow, reeds, rubble or foam drawn over its foot. The renderer picks the kind by the terrain of the tile.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Doc, INK, glow, mix, n, shadow } from "./figure-kit.ts";
import { addEntries } from "./manifest-kit.ts";
import { boulder } from "./unit-beasts.ts";

const ROOT = new URL("../", import.meta.url).pathname;
const STONE = "#98948a";
const MOSS = "#6a8f46";

const save = (key: string, d: Doc, title: string): void => writeFileSync(`${ROOT}features/${key}.svg`, d.svg(title));
const moss = (d: Doc, x: number, y: number, w: number): void =>
  d.add(`<path d="M${n(x - w)} ${n(y + 0.8)} Q${n(x)} ${n(y - 1.4)} ${n(x + w)} ${n(y + 0.7)} Q${n(x + w * 0.4)} ${n(y + 0.6)} ${n(x + w * 0.2)} ${n(y + 1.8)} Q${n(x)} ${n(y + 0.7)} ${n(x - w * 0.4)} ${n(y + 1.6)} Z" fill="${MOSS}"/>`);

/** A ring of half-buried stones around a sunken pool; `back` and `front` go behind and before the pool. */
function node(key: string, title: string, k: { stone: string; deep: string; mid: string; light: string }, inside: (d: Doc) => void): void {
  const d = new Doc(`p${key.slice(5, 7)}`);
  shadow(d, 24.6, 33.6, 19, 9, 0.09);
  d.add(`<circle cx="24" cy="28" r="20" fill="${d.rad([[0, k.light, 0.3], [0.5, k.light, 0.12], [1, k.light, 0]])}"/>`);
  // Trodden earth, then the hollow: a dark near rim reads as depth.
  d.add(`<path d="M7 31 Q8 22 18 21.4 Q30 19.6 38 24 Q43 28 40 34 Q35 41 23 40.6 Q9 40 7 31 Z" fill="#6f6547" opacity="0.8"/>`);
  d.add(`<path d="M10.6 30.6 Q12 24 21 23.4 Q31 22.6 36 26.4 Q39 30 36 34 Q31 38 22.6 37.6 Q12 36.6 10.6 30.6 Z" fill="${mix(k.deep, INK, 0.5)}"/>`);
  d.add(`<path d="M12.4 31.4 Q14 26 22 25.4 Q31 25 34.8 28.2 Q37 31 34.4 33.8 Q30 37 22.8 36.6 Q14 36 12.4 31.4 Z" fill="${d.rad([[0, k.light], [0.45, k.mid], [1, k.deep]], 0.5, 0.5, 0.6)}"/>`);
  const ring: [number, number, number][] = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * 2 * Math.PI + 0.2;
    ring.push([24 + Math.cos(a) * (15.4 + (i % 3) * 0.7), 30.6 + Math.sin(a) * (8.4 + (i % 2) * 0.6), 2 + ((i * 7) % 5) * 0.34]);
  }
  ring.sort((a, b) => a[1] - b[1]);
  ring.filter((p) => p[1] < 31).forEach(([x, y, r], i) => boulder(d, x, y - 0.6, r * 1.15, r, k.stone, i + 3));
  inside(d);
  ring.filter((p) => p[1] >= 31).forEach(([x, y, r], i) => { boulder(d, x, y, r * 1.25, r, k.stone, i + 11); if (i % 2) moss(d, x, y - r * 0.8, r * 0.8); });
  save(key, d, title);
}

/** A leaning standing stone, lit from the left, with an optional glowing rune. */
function menhir(d: Doc, x: number, by: number, w: number, h: number, stone: string, rune?: string): void {
  d.add(`<path d="M${n(x - w)} ${n(by)} L${n(x - w * 0.8)} ${n(by - h * 0.8)} L${n(x - w * 0.1)} ${n(by - h)} L${n(x + w * 0.1)} ${n(by)} Z" fill="${mix(stone, "#fff2d2", 0.2)}"/>`);
  d.add(`<path d="M${n(x + w * 0.05)} ${n(by)} L${n(x - w * 0.1)} ${n(by - h)} L${n(x + w * 0.8)} ${n(by - h * 0.76)} L${n(x + w)} ${n(by)} Z" fill="${mix(stone, "#1a2024", 0.34)}"/>`);
  if (rune !== undefined) d.add(`<path d="M${n(x - w * 0.4)} ${n(by - h * 0.7)} v${n(h * 0.3)} l${n(w * 0.3)} ${n(-h * 0.14)}" fill="none" stroke="${rune}" stroke-width="0.7" stroke-linecap="round"/>`);
}

node("node-sorcery", "Sorcery node", { stone: "#8e94a2", deep: "#1f4a80", mid: "#3f86c4", light: "#bfe4ff" }, (d) => {
  menhir(d, 13.6, 27, 2.4, 11, "#8e94a2", "#a8dcff"); menhir(d, 24, 24.4, 2.6, 13.4, "#8e94a2", "#a8dcff"); menhir(d, 34.6, 27, 2.4, 10.4, "#8e94a2", "#a8dcff");
  d.add(`<path d="M16.4 31.4 Q19 27.6 25 28 Q31.4 28.6 30.6 31.4 Q29.4 34 24.4 33.6 Q20.4 33 21.4 31.2 Q23 29.8 26.2 31" fill="none" stroke="#d8f0ff" stroke-width="0.9" stroke-linecap="round" opacity="0.85"/>`);
  glow(d, 24.6, 31, 1.6, "#a8dcff");
});
node("node-nature", "Nature node", { stone: STONE, deep: "#1f5230", mid: "#4f9a4c", light: "#d4f4a4" }, (d) => {
  // An old tree whose roots reach into the pool.
  d.shape("path", `d="M21.6 32 Q22.8 26 21.8 20 L26 20 Q25.4 26 27.4 31.6 Q30 32.6 31.4 34 Q27 33.6 25.4 32.6 Q24.4 34.6 21.8 35.2 Q23 33.4 22.4 32.8 Q19.4 33.6 16.8 33 Q20 32.6 21.6 32 Z"`, "#6b4f34", { sw: 0.5 });
  d.line("M23.6 23 L18.6 17 M24.4 22 L30 16", "#6b4f34", 1.2);
  for (const [x, y, r] of [[17, 16, 5], [31, 15.6, 5.2], [24, 10.6, 6.2], [20.4, 18.6, 4], [28, 19, 4.2]] as const) {
    d.add(`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${n(r * 0.82)}" fill="#2f6a34"/><ellipse cx="${n(x - r * 0.14)}" cy="${n(y - r * 0.16)}" rx="${n(r * 0.84)}" ry="${n(r * 0.66)}" fill="#448443"/><ellipse cx="${n(x - r * 0.3)}" cy="${n(y - r * 0.34)}" rx="${n(r * 0.48)}" ry="${n(r * 0.34)}" fill="#77a85a"/>`);
  }
  for (const [x, y] of [[15, 14], [28.6, 9], [33.4, 17.6], [22, 20], [18, 30.6], [31, 30]] as const) glow(d, x, y, 0.6, "#dcff9a");
});
node("node-chaos", "Chaos node", { stone: "#56494a", deep: "#7a1e12", mid: "#e0622a", light: "#ffe08a" }, (d) => {
  menhir(d, 13, 27, 2.6, 9, "#4c4142"); menhir(d, 34.8, 26.6, 2.8, 10.6, "#4c4142");
  d.add(`<path d="M15 31 L20 29.6 L23 32 L28 29.8 L33 31.4 M20 29.6 L19 27.6 M23 32 L22 35 M28 29.8 L30 27.6" stroke="#5a1a12" stroke-width="0.9" fill="none" stroke-linejoin="round"/>`);
  const flame = (x: number, by: number, w: number, h: number): void => {
    d.add(`<path d="M${n(x - w)} ${n(by)} Q${n(x - w * 1.2)} ${n(by - h * 0.45)} ${n(x - w * 0.1)} ${n(by - h)} Q${n(x)} ${n(by - h * 0.6)} ${n(x + w * 0.6)} ${n(by - h * 0.66)} Q${n(x + w * 1.4)} ${n(by - h * 0.3)} ${n(x + w * 0.8)} ${n(by)} Z" fill="#e2682c" opacity="0.92"/>`);
    d.add(`<path d="M${n(x - w * 0.5)} ${n(by)} Q${n(x - w * 0.6)} ${n(by - h * 0.3)} ${n(x)} ${n(by - h * 0.62)} Q${n(x + w * 0.7)} ${n(by - h * 0.25)} ${n(x + w * 0.4)} ${n(by)} Z" fill="#ffd982"/>`);
  };
  flame(18, 31, 2.4, 8); flame(30, 31, 2.2, 7.4); flame(24, 33.6, 3.4, 13);
});

{
  // The wizard tower: old stone on a rocky foot, ivy up one side.
  const d = new Doc("z");
  shadow(d, 25.4, 40.4, 14, 3.8, 0.12);
  boulder(d, 14.6, 38, 4, 3.2, STONE, 2); boulder(d, 33.4, 37.6, 4.6, 3.6, STONE, 5);
  d.shape("path", `d="M16.4 40 Q18 30 17.8 17.4 L30.2 17.4 Q30 30 31.8 40 Q24 43 16.4 40 Z"`, "#a5a096", { dir: [0, 0, 1, 0.1] });
  // Courses of stone follow the round wall.
  for (let i = 0; i < 7; i++) {
    const y = 20.4 + i * 3, w = 6.3 + i * 0.2;
    d.add(`<path d="M${n(24 - w)} ${y} Q24 ${n(y + 1.9)} ${n(24 + w)} ${y}" fill="none" stroke="#5f5c58" stroke-width="0.4" opacity="0.55"/>`);
    for (let j = -1; j <= 1; j++) d.add(`<path d="M${n(24 + (j + (i % 2) * 0.5) * 3.8)} ${n(y + 0.9)} v2.6" stroke="#5f5c58" stroke-width="0.35" opacity="0.45"/>`);
  }
  d.shape("path", `d="M15.8 18.4 Q24 21.4 32.2 18.4 L32.2 15.6 L15.8 15.6 Z"`, "#8f8b84", { dir: [0, 0, 1, 0] });
  // Slate roof with rows of shingles.
  d.shape("path", `d="M14.4 16.6 Q21.6 11 24.4 1.6 Q26.8 11 33.8 16.6 Q24 20 14.4 16.6 Z"`, "#56657e", { dir: [0, 0, 1, 0.2] });
  for (const [y, w] of [[14.4, 7.4], [11.6, 4.9], [8.8, 3.1]] as const) d.add(`<path d="M${n(24.2 - w)} ${y} Q24 ${n(y + 2.2)} ${n(24.4 + w)} ${y}" fill="none" stroke="#2f3a4c" stroke-width="0.45" opacity="0.7"/>`);
  d.add(`<circle cx="24.4" cy="1.8" r="0.9" fill="#d8b050"/>`);
  d.add(`<path d="M21.6 40.9 V36 Q24 32.8 26.4 36 V41 Q24 41.6 21.6 40.9 Z" fill="#3a2a1e"/><path d="M21.2 36.2 Q24 32 26.8 36.2" fill="none" stroke="#c9c2b2" stroke-width="0.8"/>`);
  for (const [x, y] of [[23.2, 23], [26.8, 28.4]] as const) d.add(`<path d="M${x - 0.9} ${y + 3} V${y + 0.6} Q${x} ${y - 1} ${x + 0.9} ${y + 0.6} V${y + 3} Z" fill="#f0cf7a"/><path d="M${x} ${y} v3" stroke="#4a3a24" stroke-width="0.3"/>`);
  // Ivy.
  for (let i = 0; i < 15; i++) d.add(`<ellipse cx="${n(17.8 + Math.abs(Math.sin(i * 2.4)) * 3.2 - i * 0.02)}" cy="${n(39.6 - i * 1.15)}" rx="${n(1.5 - i * 0.05)}" ry="${n(1.1 - i * 0.03)}" fill="${i % 3 ? "#41703a" : "#6f9a4e"}"/>`);
  boulder(d, 28.8, 41, 2.8, 1.9, STONE, 8); boulder(d, 18.6, 41.2, 2.2, 1.5, STONE, 9);
  save("tower", d, "Wizard tower");
}
{
  // The lair: a cave under heaped boulders with turf on top.
  const d = new Doc("l");
  shadow(d, 25, 39, 20, 5, 0.12);
  const rocks: [number, number, number, number][] = [[24, 17.6, 9.6, 6.6], [13.6, 23, 8, 7.4], [34.6, 22.6, 8.4, 7.6], [9.4, 32.4, 6.6, 7.4], [39.2, 32, 6.6, 7.6]];
  rocks.forEach(([x, y, rx, ry], i) => boulder(d, x, y, rx, ry, STONE, i + 4));
  d.add(`<path d="M14.6 40 Q14 28 19 24.4 Q24 21.4 29.6 24.6 Q34 29 33.4 40 Z" fill="#4a423a"/>`);
  d.add(`<path d="M16.8 40 Q16.4 30 20 26.8 Q24 24.4 28.4 27 Q31.6 30.6 31.2 40 Z" fill="${d.rad([[0, "#0c0908"], [0.7, "#17110f"], [1, "#2a211c"]], 0.5, 0.6, 0.7)}"/>`);
  d.add(`<ellipse cx="22.4" cy="33.4" rx="0.8" ry="0.55" fill="#e8913a"/><ellipse cx="26" cy="33.4" rx="0.8" ry="0.55" fill="#e8913a"/>`);
  for (const [x, y, w] of [[23.4, 12, 6], [12, 16.8, 4.4], [35.4, 16.2, 4.8], [7.6, 26.6, 3], [41, 26.2, 3]] as const) moss(d, x, y, w);
  // Old bones in the trodden earth before the mouth.
  d.add(`<ellipse cx="24" cy="40.4" rx="10" ry="2.2" fill="#6b5c42" opacity="0.8"/>`);
  d.add(`<path d="M27.6 40.4 L32.6 39 M29 38.8 L31.4 41" stroke="#d2c8aa" stroke-width="0.9" stroke-linecap="round"/><circle cx="18" cy="40" r="1.5" fill="#d2c8aa"/><path d="M17.4 40 h0.5 M18.5 40 h0.4" stroke="${INK}" stroke-width="0.6"/>`);
  boulder(d, 11.4, 40, 3.2, 2.2, STONE, 12); boulder(d, 37, 40.4, 3.4, 2.2, STONE, 14);
  save("lair", d, "Lair");
}
{
  // Ruins: a broken hall, half sunk into the ground, overgrown.
  const d = new Doc("u");
  shadow(d, 25, 38, 20, 6, 0.11);
  d.add(`<path d="M6 35 L22 28 L43 33 L28 42 Z" fill="#8f8873" opacity="0.75"/><path d="M14 31.6 L35 37.6 M10 33.4 L30 40.6 M30 30 L15 38.6 M36.6 31.6 L22 40.4" stroke="#5f5a48" stroke-width="0.45" opacity="0.6"/>`);
  const s = "#aaa393";
  // Back wall with a window arch, crumbling to the right.
  d.shape("path", `d="M7 35 L7.4 17.6 L10 16.4 L11.6 18.4 L14.4 15 L17.6 17 L19 15.8 L21.4 20.4 L24 21.4 L25.6 25.4 L29 27 L29.4 31 L22 29.4 Z"`, s, { dir: [0, 0, 1, 0.6], sw: 0.6 });
  d.add(`<path d="M12.4 29.6 V23.6 Q14.8 19.6 17.2 23.4 V28.6 Z" fill="#4f5a3a"/><path d="M12.2 23.8 Q14.8 19 17.4 23.6" fill="none" stroke="#d6cfbb" stroke-width="0.9"/>`);
  d.add(`<path d="M7.6 21.6 L11.6 21 M7.6 26 L12 25 M18.4 20.4 L21 20.8 M18 25 L25 25.6 M7.4 30.4 L12 29.4 M20 25.4 v3.6 M9.8 21.4 v4" stroke="#6a6558" stroke-width="0.4" opacity="0.7"/>`);
  // Columns: one whole, one broken, one fallen.
  const column = (x: number, by: number, h: number, cap: boolean): void => {
    d.shape("path", `d="M${x - 2} ${by} L${x - 1.7} ${by - h} L${x + 1.7} ${cap ? by - h : by - h + 1.6} L${x + 2} ${by} Q${x} ${by + 1.2} ${x - 2} ${by} Z"`, "#b8b19f", { dir: [0, 0, 1, 0], sw: 0.5 });
    d.add(`<path d="M${x - 0.6} ${by - h + 1} V${by} M${x + 0.7} ${by - h + 1.6} V${by}" stroke="#6a6558" stroke-width="0.35" opacity="0.6"/>`);
    d.shape("path", `d="M${x - 2.8} ${by + 0.8} L${x - 2.6} ${by - 1} L${x + 2.6} ${by - 1} L${x + 2.8} ${by + 0.8} Q${x} ${by + 2} ${x - 2.8} ${by + 0.8} Z"`, "#a49d8b", { dir: [0, 0, 1, 0], sw: 0.45 });
    if (cap) d.shape("path", `d="M${x - 2.8} ${by - h - 1.8} L${x + 2.8} ${by - h - 1.8} L${x + 1.8} ${by - h + 0.6} L${x - 1.8} ${by - h + 0.6} Z"`, "#c2bba8", { sw: 0.45 });
  };
  column(38.6, 34.4, 16.6, true);
  column(32.4, 38.4, 8.4, false);
  d.shape("path", `d="M10.6 38.6 L21.4 35.6 Q22.8 36.8 22.2 38.8 L11.6 41.8 Q9.8 40.6 10.6 38.6 Z"`, "#b0a997", { sw: 0.5, dir: [0, 0, 0.2, 1] });
  d.add(`<ellipse cx="11.1" cy="40.2" rx="1" ry="1.6" fill="#cfc8b4" transform="rotate(-14 11.1 40.2)"/>`);
  boulder(d, 27.4, 39.8, 2.6, 1.8, s, 3); boulder(d, 41.6, 37.6, 2.2, 1.6, s, 6); boulder(d, 25, 33, 2, 1.4, s, 7); boulder(d, 5.6, 36.4, 2.4, 1.8, s, 8);
  for (const [x, y, w] of [[10, 17.4, 2.6], [22, 20.6, 2.4], [8.4, 33.4, 2.6], [32.2, 30.4, 1.8], [17, 36, 2.6], [38.6, 33.4, 2.6]] as const) moss(d, x, y, w);
  save("ruins", d, "Ruins");
}
{
  // A mineral of no known kind: crystals growing out of an outcrop.
  const d = new Doc("m");
  shadow(d, 25, 39, 17, 4.4, 0.12);
  boulder(d, 16, 32.4, 8.6, 7.4, STONE, 3); boulder(d, 32.6, 31.4, 9.4, 8.6, STONE, 6); boulder(d, 24, 36.6, 7.6, 5, STONE, 9);
  const crystal = (x: number, y: number, s: number, rot: number): void =>
    d.add(`<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><path d="M-1.8 0 L-2 -6 L0 -8.6 L0 0.6 Z" fill="#b4dcdc"/><path d="M0 0.6 L0 -8.6 L2 -5.8 L1.8 0 Z" fill="#5a9aa4"/></g>`);
  crystal(17, 29, 0.9, -20); crystal(22, 31, 1.2, -4); crystal(27, 33, 0.8, 12); crystal(33.6, 27, 1.1, 10); crystal(37.4, 30, 0.7, 26);
  boulder(d, 13, 39.4, 3, 2, STONE, 12); boulder(d, 36.4, 39, 3.4, 2.4, STONE, 13);
  moss(d, 14.6, 26, 3.4); moss(d, 30, 24.2, 3);
  save("mineral", d, "Mineral");
}

// ---- The ground objects stand in ---------------------------------------------------------------------------------
type Palette = Record<string, string>;
const palettes = JSON.parse(readFileSync(`${ROOT}src/palette.json`, "utf8")) as Record<string, Palette>;
const keys: Record<string, string> = {};
const wrap = (body: string, title: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" shape-rendering="geometricPrecision"><title>${title}</title>${body}</svg>\n`;

/** A soft patch: stacked ellipses, uneven at the edge. */
const patch = (colour: string, rx: number, ry: number, a: number): string =>
  [1, 0.86, 0.7, 0.5].map((k, i) => `<ellipse cx="${n(24 + (i % 2 ? 0.8 : -0.6))}" cy="${n(41.6 + (i % 2) * 0.3)}" rx="${n(rx * k)}" ry="${n(ry * k)}" fill="${colour}" opacity="${a}"/>`).join("");
let seed = 7;
const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Blades of grass or reed in a clump. */
function clump(x: number, y: number, h: number, w: number, dark: string, light: string, blades = 6): string {
  let s = "";
  for (let i = 0; i < blades; i++) {
    const t = i / (blades - 1) - 0.5;
    const bx = x + t * w, tx = bx + t * h * 0.9 + (rnd() - 0.4) * 1, ty = y - h * (0.65 + rnd() * 0.35) * (1 - Math.abs(t) * 0.5);
    s += `<path d="M${n(bx - 0.5)} ${n(y)} Q${n(bx - 0.2)} ${n((y + ty) / 2)} ${n(tx)} ${n(ty)} Q${n(bx + 0.5)} ${n((y + ty) / 2)} ${n(bx + 0.6)} ${n(y)} Z" fill="${i % 2 ? dark : light}"/>`;
  }
  return s;
}
/** The places along the front of the foot: thick at the sides, thin in the middle so that the object stays readable. */
const FRONT: [number, number, number][] = [[12.6, 42.6, 1], [16.6, 43.6, 1.1], [21, 44.2, 0.7], [25.4, 44.4, 0.6], [30, 44.2, 0.8], [33.6, 43.4, 1.1], [36.8, 42.2, 0.9]];
/** A low drift of sand or snow against the foot. */
const drift = (light: string, base: string, shade: string): string =>
  `<path d="M9 43.4 Q13 40.4 17.4 42 Q21 43.4 24.6 42.6 Q29 41.4 32 42 Q36.4 40.6 39.6 43.2 Q34 45.8 24 45.8 Q14 45.8 9 43.4 Z" fill="${base}"/>` +
  `<path d="M10.4 43 Q13.4 41 17.2 42.4 Q21 43.8 24.8 43 Q29 41.8 32 42.5 Q35.6 41.4 38.2 43" fill="none" stroke="${light}" stroke-width="0.9" stroke-linecap="round"/>` +
  `<path d="M13 44.6 Q24 46.4 35 44.5" fill="none" stroke="${shade}" stroke-width="0.7" opacity="0.5" stroke-linecap="round"/>`;
/** Loose rubble at both sides of the foot. */
const pebbles = (c: string): string => {
  const d = new Doc("g");
  for (const [i, [x, y, r]] of ([[11.6, 42.4, 1.7], [15, 43.8, 2.3], [18.6, 44.6, 1.2], [31.6, 44.6, 1.5], [35.4, 43, 2.5], [38.6, 42.6, 1.3]] as const).entries()) boulder(d, x, y, r, r * 0.7, c, i + 2);
  return d.body;
};

for (const plane of ["solarius", "lunarius"]) {
  const p = palettes[plane]!;
  const c = (name: string): string => p[name]!;
  const grass = (dark: string, light: string, h = 3.6): string => FRONT.map(([x, y, k]) => clump(x, y, h * k, 3.2, dark, light)).join("");
  const kinds: Record<string, [string, string]> = {
    grass: [patch(c("earth-base"), 14, 4.4, 0.16) + patch(c("grass-shadow"), 11, 3, 0.2), grass(c("grass-shadow"), c("grass-light"))],
    // A glade in the crowns: without it an object would stand on the tree tops.
    forest: [
      `<path d="M4 34 Q7 25 16 25.6 Q24 21.6 33 25.4 Q42 25.6 44 34 Q45.6 41 38 44 Q30 47.6 20 46.4 Q8 46 4 34 Z" fill="${c("forest-shadow")}"/>` +
        `<path d="M6.6 35.4 Q9 28.6 17 28.8 Q24.6 25.6 32 28.8 Q40.4 29 41.6 35.6 Q42 41 36 43 Q28 45.8 20.4 44.8 Q9.6 44 6.6 35.4 Z" fill="${c("grass-shadow")}"/>` +
        patch(c("grass-base"), 13.6, 5.6, 0.2),
      grass(c("forest-base"), c("grass-lush"), 4),
    ],
    rock: [
      `<path d="M7 40 L12 35.4 L21 34 L31 34.6 L38 37 L42 41 L36 45 L24 46.4 L12 44.6 Z" fill="${c("rock-shadow")}" opacity="0.75"/>` +
        `<path d="M8.6 39.6 L13 36.2 L21.4 35 L30.6 35.6 L37 37.8 L40 40.6 L34.6 43.2 L24 44.4 L13.4 42.8 Z" fill="${c("rock-base")}"/>` +
        `<path d="M8.6 39.6 L13 36.2 L21.4 35 L18 39 L13.4 42.8 Z" fill="${c("rock-light")}"/>`,
      pebbles(c("rock-base")),
    ],
    sand: [patch(c("sand-shadow"), 13, 3.8, 0.17), drift(c("sand-highlight"), c("sand-base"), c("sand-shadow"))],
    snow: [patch(c("snow-shadow"), 13, 3.8, 0.24), drift(c("snow-highlight"), c("snow-base"), c("snow-shadow"))],
    reed: [
      patch(c("swamp-shadow"), 15, 5, 0.24) + `<path d="M12 43 Q18 44.8 25 44.2" fill="none" stroke="${c("shallow-light")}" stroke-width="0.6" opacity="0.6"/>`,
      FRONT.map(([x, y, k], i) => clump(x, y, (i % 6 === 0 ? 7 : 4) * k, 2.8, c("swamp-shadow"), c("swamp-highlight"), 5)).join(""),
    ],
    water: [
      patch(c("deep-shadow"), 16, 4.2, 0.13),
      `<path d="M7 42.6 Q11 40.8 15 42.6 Q19 44.4 24 43 Q29 41.6 33 43.2 Q37 44.6 41.6 42.4" fill="none" stroke="${c("foam-soft")}" stroke-width="1" stroke-linecap="round" opacity="0.85"/>` +
        `<path d="M12 45 Q18 46.4 24 45.4 Q30 44.4 36 45.6" fill="none" stroke="${c("foam-soft")}" stroke-width="0.7" stroke-linecap="round" opacity="0.5"/>`,
    ],
  };
  mkdirSync(`${ROOT}ground/${plane}`, { recursive: true });
  for (const [kind, parts] of Object.entries(kinds))
    parts.forEach((body, i) => {
      const side = i === 0 ? "back" : "front";
      const file = `ground/${plane}/${kind}-${side}.svg`;
      writeFileSync(ROOT + file, wrap(body, `Ground: ${kind}, ${side}`));
      keys[`ground/${plane}/${kind}/${side}`] = file;
    });
}
addEntries(keys);
console.log(`wrote 7 places and ${Object.keys(keys).length} grounds`);

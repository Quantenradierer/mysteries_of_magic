// Overland map finds: ore and crystal deposits, wild game and nightshade. Run: node tools/gen-finds.ts (from this package).
// Each is a compact 48 x 48 figure (about half the tile) in the lower right quarter with a contact shadow.
import { writeFileSync } from "node:fs";
import { Doc, grade } from "./figure-kit.ts";
import { boulder, quad } from "./unit-beasts.ts";
import { fileURLToPath } from "node:url";

const out = (id: string): string => fileURLToPath(new URL(`../features/${id}.svg`, import.meta.url));
const n = (v: number): string => (Math.round(v * 100) / 100).toString();
const P = (pts: Array<[number, number]>, fill: string, op = 1): string =>
  `<path d="M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(" L")} Z" fill="${fill}"${op < 1 ? ` opacity="${op}"` : ""}/>`;
const E = (cx: number, cy: number, rx: number, ry: number, fill: string, op = 1): string =>
  `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"${op < 1 ? ` opacity="${op}"` : ""}/>`;
const shadow = (cx: number, cy: number, rx: number, ry: number): string =>
  [1, 0.78, 0.56].map((k) => E(cx, cy, rx * k, ry * k, "#1c2a14", 0.13)).join("");
const doc = (title: string, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" shape-rendering="geometricPrecision"><title>${title}</title>${body.replace(/#([0-9a-f]{6})(!?)/gi, (_, hex: string, keep: string) => (keep ? `#${hex}` : grade(`#${hex}`)))}</svg>`;

/** A faceted rock chunk, lit from the top left: light left facet, mid top, dark right. */
function rock(cx: number, by: number, w: number, h: number, c: [string, string, string]): string {
  const L: [number, number] = [cx - w / 2, by];
  const R: [number, number] = [cx + w / 2, by];
  const a: [number, number] = [cx - w * 0.44, by - h * 0.55];
  const t: [number, number] = [cx - w * 0.1, by - h];
  const b: [number, number] = [cx + w * 0.34, by - h * 0.78];
  const r: [number, number] = [cx + w * 0.5, by - h * 0.3];
  return (
    P([L, a, t, b, r, R], c[1]) +
    P([L, a, t, [cx - w * 0.04, by - h * 0.42], [cx - w * 0.12, by]], c[0], 0.9) +
    P([[cx + w * 0.1, by], [cx - w * 0.04, by - h * 0.42], b, r, R], c[2], 0.85)
  );
}
const greys: [string, string, string] = ["#aaa69c", "#807d78", "#5a5b63"];
const dark: [string, string, string] = ["#6d6a6a", "#4b4a50", "#2f2f37"];

/** A rock outcrop with two chunks, used by the ores. */
const outcrop = (c: [string, string, string] = greys): string => {
  const d = new Doc("o");
  boulder(d, 26, 35.6, 8, 6.4, c[1], 21);
  boulder(d, 36.6, 36.8, 6.6, 5, c[1], 22);
  boulder(d, 31, 39.4, 6.4, 3.8, c[1], 23);
  boulder(d, 20.4, 40.4, 2.6, 1.8, c[1], 24);
  boulder(d, 41.6, 40.8, 2.2, 1.5, c[1], 25);
  return shadow(31, 40.6, 13, 3) + d.body;
};

const nugget = (x: number, y: number, r: number, c: [string, string, string]): string => {
  const k = r * 0.78;
  return (
    P([[x - k * 1.1, y + k * 0.2], [x - k * 0.5, y - k * 0.9], [x + k * 0.6, y - k * 0.8], [x + k * 1.1, y + k * 0.1], [x + k * 0.4, y + k * 0.9], [x - k * 0.7, y + k * 0.8]], c[1]) +
    P([[x - k * 1.1, y + k * 0.2], [x - k * 0.5, y - k * 0.9], [x + k * 0.6, y - k * 0.8], [x - k * 0.1, y]], c[0]) +
    P([[x - k * 0.1, y], [x + k * 1.1, y + k * 0.1], [x + k * 0.4, y + k * 0.9], [x - k * 0.7, y + k * 0.8]], c[2], 0.6)
  );
};

const nuggets = (c: [string, string, string], pts: Array<[number, number, number]>): string => pts.map(([x, y, r]) => nugget(x, y, r, c)).join("");

const spike = (x: number, by: number, w: number, h: number, lean: number, c: [string, string, string]): string => {
  const tx = x + lean;
  return (
    P([[x - w / 2, by], [x - w / 2 + lean * 0.3, by - h * 0.7], [tx, by - h], [x, by]], c[0]) +
    P([[x, by], [tx, by - h], [x + w / 2 + lean * 0.3, by - h * 0.7], [x + w / 2, by]], c[2]) +
    P([[x - w / 2, by], [x - w / 2 + lean * 0.3, by - h * 0.7], [tx, by - h], [tx - w * 0.15, by - h * 0.55]], c[1], 0.55)
  );
};

const files: Record<string, [string, string]> = {};

// Iron: dark rock with rust-red ore veins and flecks.
files["iron-ore"] = [
  "Iron ore",
  outcrop(dark) +
    `<path d="M22 40 L27 33 L30 36 L35 31" fill="none" stroke="#a8552e" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M22 40 L27 33 L30 36 L35 31" fill="none" stroke="#d08a5a" stroke-width="0.5" stroke-linecap="round" stroke-linejoin="round"/>` +
    nuggets(["#e08a52", "#a8481f", "#6a2a10"], [[37, 40, 1.9], [24.5, 42.5, 1.5], [31, 41, 1.6]]),
];
// Coal: near-black glossy lumps.
files["coal"] = [
  "Coal",
  outcrop(["#4a4a54", "#33333a", "#0f0f14"]) + `<path d="M22 34.6 L25 32.6 M34.6 35.4 L37 34 M28.4 38.8 L30.6 37.6" stroke="#8a8a9c" stroke-width="0.7" stroke-linecap="round"/>`,
];
// Silver: grey rock, cool bright nuggets.
files["silver"] = [
  "Silver",
  outcrop() + nuggets(["#f4f7fb", "#bcc6d2", "#7b8796"], [[26, 36, 2.6], [35, 36.5, 2.2], [31, 41, 2.4], [38.5, 41.5, 1.5], [23.5, 42, 1.4]]),
];
// Gold: grey rock, warm yellow nuggets.
files["gold"] = [
  "Gold",
  outcrop() + nuggets(["#ffe27a", "#e9b020", "#9a6a0c"], [[26, 36, 2.7], [35, 36.5, 2.3], [31, 41, 2.5], [38.5, 41.5, 1.6], [23.5, 42, 1.5]]),
];
// Gems: grey rock, three bright cut stones (red, blue, green).
const gem = (x: number, y: number, s: number, c: [string, string, string]): string =>
  P([[x, y - s], [x + s * 0.9, y - s * 0.2], [x + s * 0.6, y + s * 0.8], [x - s * 0.6, y + s * 0.8], [x - s * 0.9, y - s * 0.2]], c[1]) +
  P([[x, y - s], [x - s * 0.9, y - s * 0.2], [x, y + s * 0.1]], c[0]) +
  P([[x, y + s * 0.1], [x + s * 0.9, y - s * 0.2], [x + s * 0.6, y + s * 0.8], [x - s * 0.6, y + s * 0.8]], c[2], 0.8) +
  `<circle cx="${n(x - s * 0.35)}" cy="${n(y - s * 0.45)}" r="${n(s * 0.18)}" fill="#fff" opacity="0.9"/>`;
files["gems"] = [
  "Gems",
  outcrop() +
    gem(25.5, 36.5, 3.2, ["#ff9aa8", "#e0304f", "#8f1030"]) +
    gem(36, 36.5, 3.4, ["#9ad8ff", "#2f8ee0", "#14509a"]) +
    gem(31, 41.5, 3, ["#a8f2b8", "#2fc062", "#117a3a"]),
];
// Mithril: pale steel-blue crystalline veins with a cold glow.
files["mithril"] = [
  "Mithril",
  outcrop(["#9aa3b4", "#6f7889", "#444b5c"]) +
    E(31, 37, 11, 6.5, "#9fe8ff", 0.12) +
    `<path d="M21.5 41 L26 34 L29.5 38 L33 32 L38 37 L40 41" fill="none" stroke="#5ec4e8" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M21.5 41 L26 34 L29.5 38 L33 32 L38 37 L40 41" fill="none" stroke="#e6fbff" stroke-width="0.5" stroke-linecap="round" stroke-linejoin="round"/>` +
    nuggets(["#e6fbff", "#7fd0ee", "#2f7da0"], [[26, 34.5, 1.7], [33, 32.5, 1.9], [38, 37.5, 1.5]]),
];
// Adamantium: very dark green-black rock with heavy emerald seams.
files["adamantium"] = [
  "Adamantium",
  outcrop(["#4a5a52", "#2c3a36", "#141e1d"]) +
    `<path d="M22 40 L27 33.5 L31 38 L35 32.5 L39 39" fill="none" stroke="#0c6a45" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M22 40 L27 33.5 L31 38 L35 32.5 L39 39" fill="none" stroke="#3ec88a" stroke-width="0.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    nuggets(["#9bffcc", "#22b574", "#0a5a3a"], [[27, 34, 1.7], [35, 33, 1.8], [31.5, 41, 1.7]]),
];
// Moonstone: a tight cluster of tall thin violet prisms.
files["moonstone"] = [
  "Moonstone",
  shadow(31, 41, 12, 3.2) +
    E(31, 41, 8, 2.4, "#5a3a78", 0.5) +
    spike(24.5, 41, 4.2, 15, -1.2, ["#c79bff", "#9a5ae8", "#5a2a9a"]) +
    spike(37.5, 41, 4, 13, 1.4, ["#c79bff", "#9a5ae8", "#5a2a9a"]) +
    spike(31, 42, 5.4, 22, 0.8, ["#e2c4ff", "#b57cf5", "#6a34b0"]) +
    spike(28, 42.5, 3.4, 10, -1, ["#d4aaff", "#a468ec", "#6a34b0"]) +
    `<circle cx="32.5" cy="23.5" r="0.9" fill="#fff" opacity="0.9"/>`,
];
// Starquartz: squat aqua octahedral gems lying in a heap, clearly rounder than the moonstone spikes.
const octa = (x: number, y: number, s: number, c: [string, string, string]): string =>
  P([[x, y - s], [x + s * 1.1, y], [x, y + s], [x - s * 1.1, y]], c[1]) +
  P([[x, y - s], [x - s * 1.1, y], [x, y + s * 0.15]], c[0]) +
  P([[x, y + s * 0.15], [x + s * 1.1, y], [x, y + s]], c[2], 0.85) +
  `<path d="M${n(x - s * 1.1)} ${n(y)} L${n(x + s * 1.1)} ${n(y)}" stroke="#fff" stroke-width="0.5" opacity="0.6"/>`;
files["starquartz"] = [
  "Starquartz",
  shadow(31, 41, 12, 3.2) +
    octa(25, 39, 4.6, ["#b8fff0", "#3fd6c0", "#128a86"]) +
    octa(37, 39.5, 4.2, ["#b8fff0", "#3fd6c0", "#128a86"]) +
    octa(31, 36, 6, ["#e4fffa", "#5ae8d0", "#18a09a"]) +
    octa(31, 41.5, 3.4, ["#b8fff0", "#3fd6c0", "#128a86"]) +
    `<circle cx="29.2" cy="33.5" r="1" fill="#fff"/>`,
];
// Wild game: a stag stepping out of cover.
const stag = (): string => {
  const d = new Doc("s");
  d.group("translate(30 42.4) scale(0.66) translate(-24 -42.4)", () => {
    quad(d, { head: "horse", body: "#94683e", tail: "#d8c8a4", belly: "#d0b48c", hoof: "#33241a" });
    for (const k of [0, 1]) d.line(k ? "M37.4 16 Q35 10 38.4 4.6 M36.6 11.4 L41.6 8 M37 8.4 L33.4 4.4" : "M35.6 16 Q31 11 30.4 5.4 M32.4 11.6 L27.6 9.4 M31 8.4 L33 3.4", k ? "#d8c8a0" : "#a8946c", 1.1);
  });
  return d.defs === "" ? d.body : `<defs>${d.defs}</defs>${d.body}`;
};
files["wild-game"] = ["Wild game", shadow(30, 42, 11, 2.4) + stag()];
// Nightshade: dark leafy plant with purple bell flowers and glossy black berries.
const leaf = (x: number, y: number, a: number, l: number): string =>
  `<g transform="translate(${n(x)} ${n(y)}) rotate(${a})">` +
  `<path d="M0 0 C${n(l * 0.3)} ${n(-l * 0.28)} ${n(l * 0.8)} ${n(-l * 0.22)} ${n(l)} 0 C${n(l * 0.8)} ${n(l * 0.22)} ${n(l * 0.3)} ${n(l * 0.28)} 0 0 Z" fill="#2f5a34"/>` +
  `<path d="M0 0 C${n(l * 0.3)} ${n(-l * 0.28)} ${n(l * 0.8)} ${n(-l * 0.22)} ${n(l)} 0 L0 0 Z" fill="#437a46"/>` +
  `<path d="M0 0 L${n(l * 0.95)} 0" stroke="#1c3a22" stroke-width="0.5"/></g>`;
const bell = (x: number, y: number): string =>
  P([[x - 2.2, y - 2], [x + 2.2, y - 2], [x + 2.7, y + 1.6], [x + 1, y + 2.4], [x, y + 1.2], [x - 1, y + 2.4], [x - 2.7, y + 1.6]], "#7a2fb0") +
  P([[x - 2.2, y - 2], [x, y - 2], [x - 0.6, y + 1.2], [x - 2.7, y + 1.6]], "#a05ee0", 0.9) +
  `<circle cx="${n(x)}" cy="${n(y - 2.2)}" r="0.7" fill="#d8b0ff"/>`;
files["nightshade"] = [
  "Nightshade",
  shadow(31, 41.5, 11, 2.8) +
    leaf(31, 41, -150, 9) +
    leaf(31, 41, -30, 9) +
    leaf(31, 41, -105, 8) +
    leaf(31, 41, -75, 7) +
    `<path d="M31 41 C30 36 32 32 31.5 28" fill="none" stroke="#25472b" stroke-width="1.2" stroke-linecap="round"/>` +
    leaf(31, 35, -135, 6) +
    leaf(31.4, 33, -45, 6) +
    bell(26, 31.5) +
    bell(36.5, 31) +
    bell(31.5, 27.5) +
    `<circle cx="27" cy="39" r="1.6" fill="#120d1c"/><circle cx="26.5" cy="38.5" r="0.5" fill="#b9a6e0"/>` +
    `<circle cx="36" cy="38" r="1.6" fill="#120d1c"/><circle cx="35.5" cy="37.5" r="0.5" fill="#b9a6e0"/>`,
];

for (const [id, [title, body]] of Object.entries(files)) writeFileSync(out(id), doc(title, body));
console.log(`wrote ${Object.keys(files).length} finds`);

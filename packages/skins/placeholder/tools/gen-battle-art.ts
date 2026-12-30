// Generates the tactical-combat art: battle/<terrain>/tile + alt, battle/prop/*, battle/wall/*, battle/town/*, ui/battle/* markers,
// and registers their manifest keys. Tiles are 64 x 32 iso diamonds (authored at 2x), props and houses 48 x 48, walls 64 x 48.
// Run from the skin folder: `node tools/gen-battle-art.ts`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const keys: Record<string, string> = {};

function lcg(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const n = (v: number): string => (Math.round(v * 100) / 100).toString();
const NS = 'xmlns="http://www.w3.org/2000/svg"';
let uid = 0;
const id = (p: string): string => `${p}${uid++}`;

/** Gradient helper: returns [defs, ref]. dir: top-left light to bottom-right dark. */
function lin(stops: [number, string][], x1 = 0, y1 = 0, x2 = 1, y2 = 1): [string, string] {
  const g = id("g");
  const d = `<linearGradient id="${g}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  return [d, `url(#${g})`];
}
function rad(stops: [number, string, number?][], cx = 0.5, cy = 0.5, r = 0.5): [string, string] {
  const g = id("r");
  const d = `<radialGradient id="${g}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("")}</radialGradient>`;
  return [d, `url(#${g})`];
}
const shadow = (cx: number, cy: number, rx: number, ry: number, a = 0.3): string =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#000" opacity="${a * 0.4}"/><ellipse cx="${cx}" cy="${cy}" rx="${rx * 0.75}" ry="${ry * 0.75}" fill="#000" opacity="${a * 0.6}"/>`;

// ---------- ground tiles (64 x 32 diamond) ----------
const DIAMOND = "M32 0L64 16L32 32L0 16Z";
interface Ground {
  base: string;
  dark: string;
  light: string;
  mark: (r: () => number, alt: boolean) => string;
}
/** Random point inside the diamond (with a margin). */
const inside = (r: () => number, m = 0.9): [number, number] => {
  const u = (r() - 0.5) * m;
  const v = (r() - 0.5) * m;
  return [32 + (u - v) * 32, 16 + (u + v) * 16];
};
const specks = (r: () => number, count: number, colour: string, rx: number, ry: number, op: number): string => {
  let s = "";
  for (let i = 0; i < count; i++) {
    const [x, y] = inside(r);
    s += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx * (0.6 + r() * 0.8))}" ry="${n(ry * (0.6 + r() * 0.8))}" fill="${colour}" opacity="${op}"/>`;
  }
  return s;
};
const blades = (r: () => number, count: number, colour: string, op: number): string => {
  let s = "";
  for (let i = 0; i < count; i++) {
    const [x, y] = inside(r);
    s += `<path d="M${n(x - 1)} ${n(y)}L${n(x)} ${n(y - 2.5)}L${n(x + 1)} ${n(y)}Z" fill="${colour}" opacity="${op}"/>`;
  }
  return s;
};
const GROUNDS: Record<string, Ground> = {
  grassland: { base: "#6fa84a", dark: "#4f8a3a", light: "#92c06a", mark: (r) => specks(r, 5, "#8fbb67", 5, 1.6, 0.5) + specks(r, 4, "#4f8a3a", 5, 1.5, 0.35) + blades(r, 10, "#4d8238", 0.6) + blades(r, 5, "#b7d496", 0.5) },
  forest: { base: "#3c7a3e", dark: "#2a5a30", light: "#5a9650", mark: (r) => specks(r, 6, "#2a5a30", 6, 2, 0.45) + specks(r, 4, "#5d8c54", 4, 1.4, 0.5) + blades(r, 8, "#2a5a30", 0.6) },
  hills: { base: "#8aa355", dark: "#6c8644", light: "#a6bb70", mark: (r) => specks(r, 4, "#a6bb70", 8, 2.6, 0.5) + specks(r, 4, "#6c8644", 7, 2.2, 0.4) + specks(r, 4, "#9c8a55", 3, 1.2, 0.45) },
  mountains: { base: "#8a8580", dark: "#6a6a70", light: "#a8a49a", mark: (r) => specks(r, 5, "#5b5d66", 6, 2, 0.35) + specks(r, 5, "#c5c2b5", 5, 1.5, 0.4) + specks(r, 6, "#6a6a70", 2, 1, 0.5) },
  desert: { base: "#e2c98a", dark: "#cfb26e", light: "#f1e4bb", mark: (r) => specks(r, 4, "#f1e4bb", 9, 2, 0.5) + specks(r, 4, "#cfb26e", 8, 1.8, 0.4) + specks(r, 8, "#b79c5d", 0.8, 0.5, 0.6) },
  tundra: { base: "#cdd8d8", dark: "#a9b9c4", light: "#eef1f1", mark: (r) => specks(r, 4, "#eef1f1", 8, 2.2, 0.6) + specks(r, 4, "#a9b9c4", 7, 2, 0.4) + specks(r, 5, "#8a8a78", 1.8, 1, 0.45) },
  swamp: { base: "#5d7249", dark: "#3f5a3f", light: "#7a8c67", mark: (r) => specks(r, 4, "#3f6a58", 7, 2.4, 0.55) + specks(r, 4, "#8fa07a", 3, 1, 0.5) + blades(r, 7, "#384b3b", 0.6) },
  ocean: { base: "#2f6aa8", dark: "#1f4e8c", light: "#4f8fc4", mark: (r) => waves(r, 4, "#8fbbe0", 0.5) + waves(r, 3, "#17407a", 0.35) },
  shore: { base: "#4fa3c7", dark: "#34729f", light: "#76b7d0", mark: (r) => waves(r, 3, "#d6ecf4", 0.55) + specks(r, 5, "#e8d59d", 3, 1, 0.5) },
  river: { base: "#4a9cc4", dark: "#34729f", light: "#76b7d0", mark: (r) => waves(r, 4, "#bfe0ee", 0.5) + waves(r, 2, "#2c6a98", 0.35) },
  volcano: { base: "#4a4040", dark: "#2f2828", light: "#6a5c58", mark: (r) => specks(r, 4, "#2a2222", 7, 2.2, 0.5) + cracks(r, 3) + specks(r, 4, "#6a5c58", 4, 1.4, 0.4) },
};
function waves(r: () => number, count: number, colour: string, op: number): string {
  let s = "";
  for (let i = 0; i < count; i++) {
    const [x, y] = inside(r, 0.8);
    s += `<path d="M${n(x - 5)} ${n(y)}Q${n(x - 2.5)} ${n(y - 2)} ${n(x)} ${n(y)}T${n(x + 5)} ${n(y)}" fill="none" stroke="${colour}" stroke-width="1.1" stroke-linecap="round" opacity="${op}"/>`;
  }
  return s;
}
function cracks(r: () => number, count: number): string {
  let s = "";
  for (let i = 0; i < count; i++) {
    const [x, y] = inside(r, 0.7);
    const d = `M${n(x - 5)} ${n(y - 1)}L${n(x - 1)} ${n(y + 1)}L${n(x + 2)} ${n(y - 1.5)}L${n(x + 6)} ${n(y + 0.5)}`;
    s += `<path d="${d}" fill="none" stroke="#e2512a" stroke-width="2.2" stroke-linecap="round" opacity="0.35"/><path d="${d}" fill="none" stroke="#f6a43c" stroke-width="0.9" stroke-linecap="round" opacity="0.95"/>`;
  }
  return s;
}

/** Wrap the diamond content: flat base, texture, gentle top-left light and bottom-right shade, a hairline bevel on the rim. */
function tileSvg(g: Ground, seed: number, extra = ""): string {
  const r = lcg(seed);
  const [d1, sheen] = lin([[0, g.light], [0.5, g.base], [1, g.dark]]);
  const clip = id("c");
  return (
    `<svg ${NS} viewBox="0 0 64 32" width="128" height="64"><defs><clipPath id="${clip}"><path d="${DIAMOND}"/></clipPath>${d1}</defs>` +
    `<g clip-path="url(#${clip})"><path d="${DIAMOND}" fill="${g.base}"/><path d="${DIAMOND}" fill="${sheen}" opacity="0.28"/>${g.mark(r, seed % 2 === 1)}${extra}` +
    `<path d="M0 16L32 0L64 16" fill="none" stroke="#fff" stroke-width="1.4" opacity="0.16"/><path d="M0 16L32 32L64 16" fill="none" stroke="#000" stroke-width="1.4" opacity="0.12"/></g></svg>`
  );
}

function put(rel: string, key: string, svg: string): void {
  const p = join(ROOT, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, svg);
  keys[key] = rel;
}

let seed = 11;
for (const [name, g] of Object.entries(GROUNDS)) {
  put(`battle/${name}/tile.svg`, `battle/${name}/tile`, tileSvg(g, seed++));
  put(`battle/${name}/alt.svg`, `battle/${name}/alt`, tileSvg(g, seed++ + 100));
}
// Town paving: flagstones.
{
  const g: Ground = {
    base: "#a39a88",
    dark: "#7f7868",
    light: "#c4bba6",
    mark: (r) => {
      let s = "";
      for (let i = 0; i < 9; i++) {
        const [x, y] = inside(r, 0.95);
        s += `<path d="M${n(x - 4)} ${n(y)}L${n(x)} ${n(y - 2)}L${n(x + 4)} ${n(y)}L${n(x)} ${n(y + 2)}Z" fill="${r() < 0.5 ? "#b6ad99" : "#8e8674"}" opacity="0.55" stroke="#6e6757" stroke-width="0.6" stroke-opacity="0.4"/>`;
      }
      return s;
    },
  };
  put("battle/town/paving.svg", "battle/town/paving", tileSvg(g, 77));
}

// ---------- props (48 x 48, base point at (24, 40)) ----------
const prop = (body: string): string => `<svg ${NS} viewBox="0 0 48 48" width="96" height="96">${body}</svg>`;
function ball(cx: number, cy: number, r: number, light: string, mid: string, dark: string): string {
  const [d, f] = rad([[0, light], [0.55, mid], [1, dark]], 0.35, 0.3, 0.75);
  return `<defs>${d}</defs><circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}"/>`;
}
const PROPS: Record<string, string> = {
  tree: prop(
    shadow(24, 41, 13, 4) +
      `<path d="M22 42L23 30H26L27 42Z" fill="#6b4a2f"/><path d="M24 30H26L27 42H25Z" fill="#4e3421"/>` +
      ball(24, 20, 13, "#8fbb67", "#4f8a3a", "#2f5f2e") + ball(16, 25, 8, "#7fb05a", "#43793a", "#2a5a30") + ball(32, 25, 8, "#6fa84a", "#3c7a3e", "#255028"),
  ),
  pine: prop(
    shadow(24, 42, 11, 3.5) +
      `<rect x="22.5" y="36" width="3.4" height="6" fill="#5a3d28"/>` +
      [["M24 5L34 20H14Z", "#2f6b34", "#1f4b2a"], ["M24 12L37 30H11Z", "#2a6030", "#1c4426"], ["M24 20L40 38H8Z", "#255628", "#183c22"]]
        .map(([d, a, b]) => {
          const [df, f] = lin([[0, a!], [1, b!]]);
          return `<defs>${df}</defs><path d="${d}" fill="${f}"/>`;
        }).join("") +
      `<path d="M24 5L21 12L18 20" fill="none" stroke="#97b589" stroke-width="1" opacity="0.5" stroke-linecap="round"/>`,
  ),
  "dead-tree": prop(
    shadow(24, 41, 10, 3) +
      `<path d="M22 42L23.5 24L26 24L27 42Z" fill="#5c4a3a"/><path d="M24.5 28L15 16M24.5 24L32 12M23.5 32L33 26M24 20L22 8" stroke="#5c4a3a" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M24.5 28L15 16" stroke="#8a7a66" stroke-width="0.8" fill="none" opacity="0.6"/>`,
  ),
  rock: prop(
    shadow(24, 40, 13, 4) +
      (() => {
        const [d, f] = lin([[0, "#c5c2b5"], [0.5, "#8a8580"], [1, "#5b5d66"]]);
        return `<defs>${d}</defs><path d="M10 40L12 28L20 20L30 22L38 30L39 40Z" fill="${f}"/><path d="M12 28L20 20L24 30Z" fill="#d8d5c8" opacity="0.5"/><path d="M24 30L30 22L38 30L39 40L28 40Z" fill="#3f4048" opacity="0.28"/>`;
      })(),
  ),
  boulder: prop(
    shadow(24, 40, 9, 3) +
      ball(24, 32, 9, "#cfcbbd", "#8a8580", "#4f5058") + `<path d="M19 30Q24 27 28 30" stroke="#fff" stroke-width="1" fill="none" opacity="0.3"/>`,
  ),
  cactus: prop(
    shadow(24, 42, 9, 3) +
      (() => {
        const [d, f] = lin([[0, "#7fb05a"], [1, "#3f7a3a"]], 0, 0, 1, 0);
        return `<defs>${d}</defs><rect x="20.5" y="12" width="7" height="30" rx="3.5" fill="${f}"/><path d="M20.5 30H15V20" fill="none" stroke="${f}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M27.5 26H33V17" fill="none" stroke="${f}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 14V40" stroke="#2f5f2e" stroke-width="0.7" opacity="0.5"/>`;
      })(),
  ),
  reeds: prop(
    shadow(24, 41, 11, 3, 0.2) +
      [[16, 40, 14, 14], [21, 41, 20, 8], [26, 41, 27, 10], [31, 40, 34, 16], [24, 41, 24, 6]]
        .map(([x, y, tx, ty]) => `<path d="M${x} ${y}Q${x} ${(y! + ty!) / 2} ${tx} ${ty}" stroke="#7a8c3a" stroke-width="1.8" fill="none" stroke-linecap="round"/><ellipse cx="${tx}" cy="${ty! + 1.5}" rx="1.6" ry="3.2" fill="#6b4a2f"/>`).join(""),
  ),
  flowers: prop(
    shadow(24, 40, 12, 3, 0.15) +
      [[14, 36, "#e86a6a"], [22, 40, "#f2d24a"], [30, 37, "#f4f0e8"], [36, 41, "#b57ad8"], [24, 34, "#f2a24a"]]
        .map(([x, y, c]) => `<path d="M${x} ${y}V${(y as number) + 4}" stroke="#4f8a3a" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="2.6" fill="${c}"/><circle cx="${x}" cy="${y}" r="1" fill="#f6e8a0"/>`).join(""),
  ),
  bones: prop(
    shadow(24, 40, 11, 3, 0.2) +
      `<ellipse cx="22" cy="36" rx="8" ry="5" fill="#e8e0cc"/><ellipse cx="20" cy="34.5" rx="5" ry="3" fill="#f6f1e2"/><circle cx="19" cy="35" r="1.4" fill="#4a4036"/><circle cx="24" cy="35" r="1.4" fill="#4a4036"/><path d="M28 40L40 34" stroke="#e8e0cc" stroke-width="3" stroke-linecap="round"/><circle cx="41" cy="33.5" r="2" fill="#e8e0cc"/><circle cx="27.5" cy="40.5" r="2" fill="#e8e0cc"/>`,
  ),
  lava: prop(
    (() => {
      const [d, f] = rad([[0, "#ffd36a"], [0.45, "#f6803a"], [1, "#a23a20"]], 0.5, 0.5, 0.55);
      return `<defs>${d}</defs><ellipse cx="24" cy="38" rx="16" ry="6" fill="#2a2222"/><ellipse cx="24" cy="37.5" rx="13" ry="4.6" fill="${f}"/><ellipse cx="21" cy="36" rx="5" ry="1.6" fill="#fff3b0" opacity="0.6"/>` +
        `<path d="M12 30Q14 22 16 28M32 28Q36 20 36 30" stroke="#f6803a" stroke-width="1.4" fill="none" opacity="0.5"/>`;
    })(),
  ),
  pool: prop(
    (() => {
      const [d, f] = lin([[0, "#a7d1df"], [0.5, "#4fa3c7"], [1, "#2c6a98"]]);
      return `<defs>${d}</defs><ellipse cx="24" cy="38" rx="15" ry="6" fill="#6b5a3a" opacity="0.6"/><ellipse cx="24" cy="37.5" rx="13" ry="4.8" fill="${f}"/><path d="M15 37Q19 35.5 23 37M26 39Q30 37.5 33 39" stroke="#e6f4f8" stroke-width="1" fill="none" opacity="0.7" stroke-linecap="round"/>`;
    })(),
  ),
  ice: prop(
    shadow(24, 41, 12, 3.5) +
      (() => {
        const [d, f] = lin([[0, "#ffffff"], [0.5, "#bfe0ee"], [1, "#6fa0c4"]]);
        return `<defs>${d}</defs><path d="M12 41L18 22L22 30L27 12L33 28L37 22L38 41Z" fill="${f}" opacity="0.95"/><path d="M27 12L33 28L38 41L27 41Z" fill="#5d86b0" opacity="0.3"/><path d="M18 22L22 30L21 41" stroke="#fff" stroke-width="0.9" fill="none" opacity="0.7"/>`;
      })(),
  ),
  bush: prop(
    shadow(24, 40, 11, 3.2) + ball(18, 33, 8, "#8fbb67", "#4f8a3a", "#2f5f2e") + ball(29, 33, 9, "#7fb05a", "#43793a", "#2a5a30") + ball(24, 28, 7, "#9ccb72", "#58903f", "#336b30"),
  ),
};
for (const [k, v] of Object.entries(PROPS)) put(`battle/props/${k}.svg`, `battle/prop/${k}`, v);

// ---------- town house (48 x 48) ----------
put(
  "battle/town/house.svg",
  "battle/town/house",
  (() => {
    const [dl, l] = lin([[0, "#d8c9ac"], [1, "#a9967a"]]);
    const [dr, rr] = lin([[0, "#a08a6c"], [1, "#6e5c46"]]);
    const [dt, t] = lin([[0, "#d27a52"], [1, "#9a3f24"]]);
    const [dt2, t2] = lin([[0, "#a8492a"], [1, "#6f2a18"]]);
    return (
      `<svg ${NS} viewBox="0 0 48 48" width="96" height="96"><defs>${dl}${dr}${dt}${dt2}</defs>` +
      shadow(26, 42, 17, 5) +
      `<path d="M8 22L24 30V42L8 34Z" fill="${l}"/><path d="M24 30L40 22V34L24 42Z" fill="${rr}"/>` +
      `<path d="M5 22L24 8L43 22L40 22L24 31L8 22Z" fill="none"/><path d="M4 22L22 9L24 30L8 24Z" fill="${t}"/><path d="M22 9L44 22L40 24L24 30Z" fill="${t2}"/>` +
      `<path d="M4 22L22 9" stroke="#f0b090" stroke-width="1" opacity="0.6"/>` +
      `<path d="M13 31L18 33.5V39L13 36.5Z" fill="#3b2c22"/><path d="M29 35.5L34 33V28.5L29 31Z" fill="#f2d98a" opacity="0.9"/></svg>`
    );
  })(),
);

// ---------- walls (64 x 48; the cell centre is at (32, 32)) ----------
const wallBlock = (top: string, left: string, right: string, extra: string): string =>
  `<svg ${NS} viewBox="0 0 64 48" width="128" height="96"><defs></defs>` +
  `<path d="M0 32L32 48L64 32L32 16Z" fill="#000" opacity="0.18"/>` +
  `<path d="M0 16L32 32V48L0 32Z" fill="${left}"/><path d="M32 32L64 16V32L32 48Z" fill="${right}"/><path d="M32 0L64 16L32 32L0 16Z" fill="${top}"/>${extra}</svg>`;
{
  const [a, ta] = lin([[0, "#b8bcc2"], [1, "#8a8f98"]]);
  const [b, la] = lin([[0, "#9a9fa8"], [1, "#6c717a"]], 0, 0, 0, 1);
  const [c, ra] = lin([[0, "#767b84"], [1, "#4a4e56"]], 0, 0, 0, 1);
  const joints =
    `<path d="M0 24L32 40M0 28L32 44" stroke="#4a4e56" stroke-width="0.8" opacity="0.4"/><path d="M32 40L64 24M32 44L64 28" stroke="#2f3238" stroke-width="0.8" opacity="0.4"/>` +
    `<path d="M6 19L16 24M12 14L22 19" stroke="#d6d9de" stroke-width="1.4" opacity="0.5" stroke-linecap="round"/>`;
  const svg = wallBlock(ta, la, ra, joints);
  put("battle/walls/stone.svg", "battle/wall/stone", svg.replace("<defs></defs>", `<defs>${a}${b}${c}</defs>`));
}
{
  const [d, f] = lin([[0, "#fff3b0"], [0.4, "#f6a43c"], [1, "#c8381e"]], 0, 1, 0, 0);
  const flame = (x: number, h: number): string => `<path d="M${x - 5} 36Q${x - 6} ${36 - h * 0.5} ${x} ${36 - h}Q${x + 6} ${36 - h * 0.5} ${x + 5} 36Z" fill="${f}"/>`;
  put(
    "battle/walls/fire.svg",
    "battle/wall/fire",
    `<svg ${NS} viewBox="0 0 64 48" width="128" height="96"><defs>${d}</defs><ellipse cx="32" cy="32" rx="28" ry="9" fill="#c8381e" opacity="0.3"/>${flame(14, 20)}${flame(50, 20)}${flame(24, 28)}${flame(40, 28)}${flame(32, 34)}</svg>`,
  );
}
{
  const [d, f] = rad([[0, "#6a3a9a", 0.9], [0.6, "#2a1a4a", 0.8], [1, "#0a0614", 0]], 0.5, 0.6, 0.55);
  put(
    "battle/walls/darkness.svg",
    "battle/wall/darkness",
    `<svg ${NS} viewBox="0 0 64 48" width="128" height="96"><defs>${d}</defs><ellipse cx="32" cy="26" rx="30" ry="20" fill="${f}"/><path d="M12 36Q16 20 20 34M28 38Q34 14 38 36M44 36Q50 22 54 34" stroke="#b58ae0" stroke-width="1.2" fill="none" opacity="0.5" stroke-linecap="round"/></svg>`,
  );
}

// ---------- markers (64 x 32 on the cell diamond) ----------
const marker = (body: string): string => `<svg ${NS} viewBox="0 0 64 32" width="128" height="64">${body}</svg>`;
const ring = (colour: string, rx: number, ry: number, w: number): string =>
  `<ellipse cx="32" cy="16" rx="${rx}" ry="${ry}" fill="none" stroke="${colour}" stroke-width="${w + 2}" opacity="0.3"/><ellipse cx="32" cy="16" rx="${rx}" ry="${ry}" fill="none" stroke="${colour}" stroke-width="${w}"/>`;
const rim = (colour: string, fillOp: number): string =>
  `<path d="M32 1.5L62 16L32 30.5L2 16Z" fill="${colour}" fill-opacity="${fillOp}" stroke="${colour}" stroke-width="2" stroke-linejoin="round"/>`;
const MARK: Record<string, string> = {
  reach: marker(`<path d="M32 1L63 16L32 31L1 16Z" fill="#fff" fill-opacity="0.22"/><path d="M32 1.5L62 16L32 30.5L2 16Z" fill="none" stroke="#fff" stroke-opacity="0.65" stroke-width="1.4"/>`),
  select: marker(ring("#ffd166", 27, 13, 2.4)),
  active: marker(ring("#ffffff", 25, 11.5, 1.8)),
  target: marker(ring("#ff3b3b", 27, 13, 2.4) + `<path d="M32 6V26M22 16H42" stroke="#ff3b3b" stroke-width="1.6" opacity="0.8"/>`),
  move: marker(rim("#9be39b", 0.16) + `<path d="M22 19H38L34 14M38 19L34 24" fill="none" stroke="#e8ffe8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`),
  melee: marker(rim("#ffd166", 0.16) + `<path d="M24 22L40 10M40 22L24 10" stroke="#fff6d8" stroke-width="2.6" stroke-linecap="round"/><path d="M22 20L26 24M42 20L38 24" stroke="#ffd166" stroke-width="2.4" stroke-linecap="round"/>`),
  ranged: marker(rim("#ffd166", 0.16) + `<path d="M26 7Q40 16 26 25" fill="none" stroke="#fff6d8" stroke-width="2.4" stroke-linecap="round"/><path d="M26 7V25M20 16H40" stroke="#ffd166" stroke-width="1.4" stroke-linecap="round"/><path d="M40 16L36 13.5M40 16L36 18.5" stroke="#ffd166" stroke-width="1.4" stroke-linecap="round"/>`),
  invalid: marker(rim("#ff3b3b", 0.14) + `<path d="M25 9L39 23M39 9L25 23" stroke="#ffd0d0" stroke-width="2.8" stroke-linecap="round"/>`),
};
for (const [k, v] of Object.entries(MARK)) put(`battle/markers/${k}.svg`, `ui/battle/${k}`, v);

// ---------- manifest ----------
const mp = join(ROOT, "manifest.json");
const lines = readFileSync(mp, "utf8").split("\n");
const own = /^\s*"(battle\/|ui\/battle\/)/;
const kept = lines.filter((l) => !own.test(l));
const last = kept.reduce((a, l, i) => (/^\s*"[a-z]+\/[^"]*":\s*"[^"]*",?\s*$/.test(l) ? i : a), -1);
const indent = (kept[last]!.match(/^\s*/) ?? [""])[0];
if (!/,\s*$/.test(kept[last]!)) kept[last] = `${kept[last]},`;
kept.splice(last + 1, 0, ...Object.entries(keys).map(([k, v]) => `${indent}"${k}": "${v}",`));
const out = kept.join("\n").replace(/,(\s*\n\s*\})/, "$1");
JSON.parse(out);
writeFileSync(mp, out);
console.log(`wrote ${Object.keys(keys).length} entries`);

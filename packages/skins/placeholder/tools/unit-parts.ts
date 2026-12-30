// Parts for the unit figures: race traits, heads, head gear, bodies and weapons. Local frame: 48 x 48, feet on y = 42,
// body centre x = 24, figure faces right, light from the top left.
import { Doc, INK, mix, n } from "./figure-kit.ts";

export const MET = { steel: "#aab3c0", dark: "#5e6878", gold: "#e2b53e", wood: "#8a5a30", leather: "#6e4527", bone: "#e8dcc0", red: "#b03a2e" };

export type HeadKind = "human" | "beast" | "gnashers" | "draco" | "klack" | "lizard" | "orc" | "troll";
export interface Race {
  id: string;
  skin: string;
  hair: string;
  cloth: string; // main tunic colour
  cloth2: string; // trim / sash colour
  boot: string;
  head: HeadKind;
  ear: "none" | "point" | "long" | "round";
  beard?: string;
  bare?: boolean; // light roles show skin instead of cloth
  tail?: boolean;
  w: number; // width scale
  h: number; // height scale
}

export const RACES: Record<string, Race> = {
  clansfolk: { id: "clansfolk", skin: "#d9a074", hair: "#a2501f", cloth: "#8b5a34", cloth2: "#c8b070", boot: "#5a3a22", head: "human", ear: "none", beard: "#a2501f", bare: true, w: 1.1, h: 1.04 },
  beastborn: { id: "beastborn", skin: "#b88a52", hair: "#5a3820", cloth: "#9a3f35", cloth2: "#d8a040", boot: "#4a2e1c", head: "beast", ear: "point", w: 1.06, h: 1.02 },
  dwarves: { id: "dwarves", skin: "#e2aa88", hair: "#c0621f", cloth: "#5f7896", cloth2: "#e0b040", boot: "#4a3a2c", head: "human", ear: "none", beard: "#c0621f", w: 1.26, h: 0.82 },
  gnashers: { id: "gnashers", skin: "#c9a255", hair: "#5a4020", cloth: "#6f7c38", cloth2: "#c85a2a", boot: "#4a3a22", head: "gnashers", ear: "round", w: 1.04, h: 1.03 },
  halflings: { id: "halflings", skin: "#ebbb92", hair: "#7a4a24", cloth: "#4f9a3c", cloth2: "#e8cc50", boot: "#7a5a38", head: "human", ear: "point", w: 0.92, h: 0.74 },
  "dark-elves": { id: "dark-elves", skin: "#7d6aa0", hair: "#ececf4", cloth: "#4d2a72", cloth2: "#b8b8d0", boot: "#2a1c3a", head: "human", ear: "long", w: 0.92, h: 1.06 },
  drakes: { id: "drakes", skin: "#46a58a", hair: "#2e7a68", cloth: "#a43a3a", cloth2: "#e0b040", boot: "#2e6a5a", head: "draco", ear: "none", tail: true, w: 1.04, h: 1.08 },
  "high-elves": { id: "high-elves", skin: "#f2d4b4", hair: "#ecc858", cloth: "#e8eef8", cloth2: "#3f72c0", boot: "#b0a070", head: "human", ear: "long", w: 0.9, h: 1.09 },
  "human": { id: "human", skin: "#ebbb92", hair: "#6a4224", cloth: "#3b5cb4", cloth2: "#e2b53e", boot: "#4a3422", head: "human", ear: "none", w: 1.0, h: 1.0 },
  mantids: { id: "mantids", skin: "#9a4a22", hair: "#d89a30", cloth: "#7a3a1c", cloth2: "#e0a830", boot: "#5a2a14", head: "klack", ear: "none", bare: true, w: 1.0, h: 1.0 },
  reptilians: { id: "reptilians", skin: "#5c9d46", hair: "#d8c040", cloth: "#2f7f82", cloth2: "#e8d868", boot: "#4a7a36", head: "lizard", ear: "none", bare: true, tail: true, w: 1.0, h: 1.02 },
  steppefolk: { id: "steppefolk", skin: "#c99362", hair: "#2a1c14", cloth: "#d9a447", cloth2: "#b8382c", boot: "#6a4a2a", head: "human", ear: "none", beard: "#2a1c14", w: 1.0, h: 1.02 },
  orcs: { id: "orcs", skin: "#6f9c3a", hair: "#2a2a22", cloth: "#4a4c58", cloth2: "#b02a22", boot: "#2e2e30", head: "orc", ear: "point", w: 1.18, h: 1.04 },
  trolls: { id: "trolls", skin: "#8ea678", hair: "#4a5236", cloth: "#6e5230", cloth2: "#e0d4b0", boot: "#4a3820", head: "troll", ear: "point", bare: true, w: 1.22, h: 1.1 },
};

export function skinOf(d: Doc, r: Race): string {
  return d.tone(r.skin);
}

// ---- heads (centre hx, hy; radius about 4.5) ----
export function head(d: Doc, r: Race, hx: number, hy: number): void {
  const sk = r.skin;
  const dark = mix(sk, INK, 0.45);
  // back ears and tails of hair first
  if (r.ear === "long") d.shape("path", `d="M${n(hx - 2.5)} ${n(hy - 1.6)} L${n(hx - 9.2)} ${n(hy - 4.6)} L${n(hx - 3.2)} ${n(hy + 1)} Z"`, sk, { sw: 0.6 });
  if (r.ear === "point") d.shape("path", `d="M${n(hx - 3)} ${n(hy - 1.2)} L${n(hx - 7)} ${n(hy - 3.6)} L${n(hx - 3.4)} ${n(hy + 1.4)} Z"`, sk, { sw: 0.6 });
  if (r.ear === "round") d.shape("circle", `cx="${n(hx - 2)}" cy="${n(hy - 4)}" r="2.1"`, mix(sk, INK, 0.2), { sw: 0.6 });
  if (r.head === "beast") {
    d.shape("path", `d="M${n(hx - 2.4)} ${n(hy - 3)} L${n(hx - 4.2)} ${n(hy - 8.2)} L${n(hx - 0.6)} ${n(hy - 4)} Z"`, mix(sk, INK, 0.15), { sw: 0.6 });
  }
  if (r.head === "troll") d.shape("path", `d="M${n(hx - 4)} ${n(hy - 1)} L${n(hx - 6.4)} ${n(hy + 5)} L${n(hx - 2)} ${n(hy + 2.4)} Z"`, r.hair, { sw: 0.5 });
  if (r.head === "draco") d.shape("path", `d="M${n(hx - 2.6)} ${n(hy - 2)} L${n(hx - 8)} ${n(hy - 5)} L${n(hx - 7)} ${n(hy)} L${n(hx - 8.2)} ${n(hy + 3)} L${n(hx - 3)} ${n(hy + 1.6)} Z"`, r.hair, { sw: 0.6 });
  if (r.head === "klack") {
    d.line(`M${n(hx)} ${n(hy - 3.8)} Q${n(hx - 2)} ${n(hy - 9)} ${n(hx - 5.5)} ${n(hy - 9.6)}`, "#5a2a14", 0.7);
    d.line(`M${n(hx + 1.6)} ${n(hy - 3.6)} Q${n(hx + 1.8)} ${n(hy - 9.4)} ${n(hx - 1.2)} ${n(hy - 10.6)}`, "#5a2a14", 0.7);
    d.shape("circle", `cx="${n(hx - 5.5)}" cy="${n(hy - 9.7)}" r="0.9"`, r.hair, { sw: 0.4 });
    d.shape("circle", `cx="${n(hx - 1.2)}" cy="${n(hy - 10.7)}" r="0.9"`, r.hair, { sw: 0.4 });
  }
  if (r.head === "lizard") d.shape("path", `d="M${n(hx - 3)} ${n(hy - 3)} L${n(hx - 5.5)} ${n(hy - 6.8)} L${n(hx - 3.4)} ${n(hy - 3.8)} L${n(hx - 3.2)} ${n(hy - 8)} L${n(hx - 1.6)} ${n(hy - 4.2)} L${n(hx - 0.2)} ${n(hy - 7)} L${n(hx + 0.6)} ${n(hy - 3.6)} Z"`, r.hair, { sw: 0.5 });
  // skull
  if (r.head === "human") d.shape("path", `d="M${n(hx - 4.2)} ${n(hy - 0.4)} Q${n(hx - 4.3)} ${n(hy - 4.7)} ${n(hx)} ${n(hy - 4.7)} Q${n(hx + 4)} ${n(hy - 4.7)} ${n(hx + 4)} ${n(hy - 1)} L${n(hx + 5.1)} ${n(hy + 1)} L${n(hx + 4.1)} ${n(hy + 1.4)} L${n(hx + 4)} ${n(hy + 2.9)} Q${n(hx + 3.5)} ${n(hy + 4.7)} ${n(hx + 1.5)} ${n(hy + 4.8)} Q${n(hx - 1.6)} ${n(hy + 4.4)} ${n(hx - 3)} ${n(hy + 2)} Z"`, sk, { dir: [0.1, 0, 0.9, 1] });
  else d.shape("ellipse", `cx="${n(hx)}" cy="${n(hy)}" rx="4.3" ry="4.5"`, sk, { dir: [0.1, 0, 0.9, 1] });
  // face
  const ex = hx + 1.9;
  switch (r.head) {
    case "beast":
      d.shape("path", `d="M${n(hx + 1)} ${n(hy - 0.6)} Q${n(hx + 5)} ${n(hy - 0.8)} ${n(hx + 6.4)} ${n(hy + 1.6)} Q${n(hx + 5.6)} ${n(hy + 3.6)} ${n(hx + 2.4)} ${n(hy + 3.4)} Z"`, mix(sk, "#ffffff", 0.2), { sw: 0.6 });
      d.add(`<circle cx="${n(hx + 6)}" cy="${n(hy + 1.1)}" r="0.7" fill="${INK}"/>`);
      d.shape("path", `d="M${n(hx - 1)} ${n(hy - 3.4)} Q${n(hx - 4)} ${n(hy - 8)} ${n(hx - 1)} ${n(hy - 10)} Q${n(hx - 3)} ${n(hy - 7)} ${n(hx + 0.4)} ${n(hy - 3.8)} Z"`, MET.bone, { sw: 0.6 });
      d.shape("path", `d="M${n(hx + 2.4)} ${n(hy - 3.4)} Q${n(hx + 5.4)} ${n(hy - 8)} ${n(hx + 3.2)} ${n(hy - 10.4)} Q${n(hx + 3.6)} ${n(hy - 7)} ${n(hx + 1.2)} ${n(hy - 3.8)} Z"`, MET.bone, { sw: 0.6 });
      break;
    case "gnashers":
      d.shape("path", `d="M${n(hx + 0.6)} ${n(hy - 0.8)} Q${n(hx + 5.6)} ${n(hy - 1.2)} ${n(hx + 7.4)} ${n(hy + 1.4)} Q${n(hx + 6.4)} ${n(hy + 3.8)} ${n(hx + 2.6)} ${n(hy + 3.6)} Z"`, "#7a5a30", { sw: 0.6 });
      d.add(`<ellipse cx="${n(hx + 7)}" cy="${n(hy + 1)}" rx="1" ry="0.8" fill="${INK}"/>`);
      d.add(`<path d="M${n(hx + 3)} ${n(hy + 3.2)} l0.8 1.2 l0.8 -1.2" fill="#fff" stroke="${INK}" stroke-width="0.3"/>`);
      d.shape("path", `d="M${n(hx - 3)} ${n(hy - 2)} L${n(hx - 4)} ${n(hy + 3)} L${n(hx - 1.6)} ${n(hy + 2)} Z"`, "#4a3418", { sw: 0.4 });
      break;
    case "draco":
      d.shape("path", `d="M${n(hx + 1)} ${n(hy - 0.8)} Q${n(hx + 5)} ${n(hy - 1)} ${n(hx + 6.6)} ${n(hy + 1.4)} Q${n(hx + 5.4)} ${n(hy + 3.6)} ${n(hx + 2.4)} ${n(hy + 3.2)} Z"`, mix(sk, "#ffffff", 0.18), { sw: 0.6 });
      d.shape("path", `d="M${n(hx - 1.4)} ${n(hy - 3.6)} L${n(hx - 3.4)} ${n(hy - 8.4)} L${n(hx + 0.4)} ${n(hy - 4.2)} Z"`, MET.bone, { sw: 0.5 });
      d.shape("path", `d="M${n(hx + 2)} ${n(hy - 3.8)} L${n(hx + 2.6)} ${n(hy - 9)} L${n(hx + 3.6)} ${n(hy - 3.2)} Z"`, MET.bone, { sw: 0.5 });
      break;
    case "klack":
      d.shape("ellipse", `cx="${n(hx + 1.8)}" cy="${n(hy - 0.8)}" rx="2.7" ry="2.5"`, "#e8a830", { sw: 0.6 });
      d.add(`<circle cx="${n(hx + 1.2)}" cy="${n(hy - 1.6)}" r="0.8" fill="#fff6c0" opacity="0.9"/>`);
      d.line(`M${n(hx + 2.4)} ${n(hy + 3)} L${n(hx + 5.4)} ${n(hy + 5)}`, "#3a1a0c", 0.9);
      d.line(`M${n(hx + 0.4)} ${n(hy + 3.4)} L${n(hx - 0.8)} ${n(hy + 5.6)}`, "#3a1a0c", 0.9);
      break;
    case "lizard":
      d.shape("path", `d="M${n(hx + 0.8)} ${n(hy - 1)} Q${n(hx + 5)} ${n(hy - 1.4)} ${n(hx + 7.2)} ${n(hy + 1.2)} Q${n(hx + 5.6)} ${n(hy + 3.4)} ${n(hx + 2.4)} ${n(hy + 3.2)} Z"`, mix(sk, "#ffffff", 0.2), { sw: 0.6 });
      d.add(`<circle cx="${n(hx + 6.2)}" cy="${n(hy + 0.4)}" r="0.4" fill="${INK}"/>`);
      d.line(`M${n(hx + 2.4)} ${n(hy + 2.6)} L${n(hx + 6.4)} ${n(hy + 2.2)}`, dark, 0.35, { outline: false });
      break;
    case "orc":
      d.shape("path", `d="M${n(hx - 3.4)} ${n(hy + 1.8)} Q${n(hx)} ${n(hy + 5.8)} ${n(hx + 4.6)} ${n(hy + 3)} L${n(hx + 3.2)} ${n(hy + 0.6)} Z"`, mix(sk, INK, 0.12), { sw: 0.6 });
      d.add(`<path d="M${n(hx + 1.2)} ${n(hy + 2.6)} l0.5 -2.2 l0.9 2.2 Z M${n(hx + 3.2)} ${n(hy + 2.4)} l0.4 -2 l0.9 2 Z" fill="${MET.bone}" stroke="${dark}" stroke-width="0.3"/>`);
      d.add(`<path d="M${n(ex - 1)} ${n(hy - 1.8)} L${n(ex + 2.2)} ${n(hy - 1)}" stroke="${INK}" stroke-width="0.9" stroke-linecap="round"/>`);
      break;
    case "troll":
      d.shape("ellipse", `cx="${n(hx + 3.8)}" cy="${n(hy + 0.6)}" rx="2.2" ry="1.8"`, mix(sk, "#d08070", 0.25), { sw: 0.5 });
      d.add(`<circle cx="${n(hx - 1)}" cy="${n(hy + 1.6)}" r="0.55" fill="${mix(sk, INK, 0.4)}"/><circle cx="${n(hx + 0.4)}" cy="${n(hy - 3)}" r="0.5" fill="${mix(sk, INK, 0.4)}"/>`);
      d.add(`<path d="M${n(ex - 1)} ${n(hy - 1.6)} L${n(ex + 2)} ${n(hy - 0.8)}" stroke="${INK}" stroke-width="1" stroke-linecap="round"/>`);
      d.add(`<path d="M${n(hx + 0.6)} ${n(hy + 2.8)} l0.5 -1.8 l0.8 1.8 Z" fill="${MET.bone}" stroke="${dark}" stroke-width="0.3"/>`);
      break;
    default:
      // human: a line for the mouth and a shaded cheek
      d.line(`M${n(hx + 2.3)} ${n(hy + 2.9)} L${n(hx + 3.8)} ${n(hy + 2.7)}`, dark, 0.45, { outline: false });
      d.add(`<ellipse cx="${n(hx - 0.8)}" cy="${n(hy + 1.8)}" rx="1.8" ry="1.6" fill="${dark}" opacity="0.18"/>`);
  }
  if (r.head !== "klack") {
    // A small dark eye under a brow; no round white eyes.
    const x = ex + (r.head === "human" ? 0.7 : 1);
    const iris = r.id === "dark-elves" ? "#d84a7a" : r.head === "draco" || r.head === "lizard" ? "#e0c040" : r.head === "orc" || r.head === "troll" ? "#d8a83a" : undefined;
    d.add(`<ellipse cx="${n(x)}" cy="${n(hy - 0.5)}" rx="0.8" ry="0.75" fill="${iris ?? INK}"/>`);
    if (iris !== undefined) d.add(`<circle cx="${n(x + 0.2)}" cy="${n(hy - 0.5)}" r="0.35" fill="${INK}"/>`);
    d.add(`<path d="M${n(x - 1.4)} ${n(hy - 1.7)} L${n(x + 1.2)} ${n(hy - 1.5)}" stroke="${mix(r.hair, INK, 0.4)}" stroke-width="0.65" stroke-linecap="round"/>`);
  }
  if (r.beard !== undefined) {
    const full = r.id === "dwarves";
    d.shape("path", `d="M${n(hx - 3.6)} ${n(hy + 0.6)} Q${n(hx - 4)} ${n(hy + (full ? 9.5 : 6))} ${n(hx + 1)} ${n(hy + (full ? 10.5 : 6.4))} Q${n(hx + 4)} ${n(hy + (full ? 8 : 5))} ${n(hx + 3.6)} ${n(hy + 1.6)} Q${n(hx + 1)} ${n(hy + 3.4)} ${n(hx - 1.4)} ${n(hy + 1)} Z"`, r.beard, { sw: 0.6 });
  }
}

/** Hair (bare head) drawn over the skull; hats cover it. */
export function hair(d: Doc, r: Race, hx: number, hy: number): void {
  if (r.head !== "human" && r.head !== "orc" && r.head !== "troll") return;
  const style = r.id === "clansfolk" ? "wild" : r.id === "high-elves" || r.id === "dark-elves" ? "long" : r.id === "steppefolk" ? "short" : r.id === "trolls" ? "lank" : r.id === "orcs" ? "mohawk" : "short";
  if (style === "mohawk") {
    d.shape("path", `d="M${n(hx - 3.6)} ${n(hy - 3.4)} L${n(hx - 3)} ${n(hy - 7.4)} L${n(hx - 1)} ${n(hy - 4.8)} L${n(hx + 0.6)} ${n(hy - 7.8)} L${n(hx + 1.8)} ${n(hy - 4.4)} L${n(hx + 3.2)} ${n(hy - 5.8)} L${n(hx + 3.4)} ${n(hy - 2.6)} Z"`, r.hair, { sw: 0.5 });
    return;
  }
  const back = style === "long" ? 8 : style === "wild" ? 6 : style === "lank" ? 5.4 : 2.6;
  d.shape("path", `d="M${n(hx - 4.4)} ${n(hy - 0.6)} Q${n(hx - 4.8)} ${n(hy - 5.4)} ${n(hx - 0.4)} ${n(hy - 5.2)} Q${n(hx + 3.8)} ${n(hy - 5.4)} ${n(hx + 4.2)} ${n(hy - 2)} Q${n(hx + 1.6)} ${n(hy - 3.6)} ${n(hx - 0.6)} ${n(hy - 2.4)} Q${n(hx - 2.2)} ${n(hy - 1.6)} ${n(hx - 2.6)} ${n(hy + back * 0.5)} L${n(hx - 4.2)} ${n(hy + back)} Z"`, r.hair, { sw: 0.5 });
  if (style === "wild") d.shape("path", `d="M${n(hx - 4.4)} ${n(hy - 4)} L${n(hx - 6.2)} ${n(hy - 6.4)} L${n(hx - 3)} ${n(hy - 5.4)} L${n(hx - 2)} ${n(hy - 7.8)} L${n(hx)} ${n(hy - 5.6)} Z"`, r.hair, { sw: 0.5 });
}

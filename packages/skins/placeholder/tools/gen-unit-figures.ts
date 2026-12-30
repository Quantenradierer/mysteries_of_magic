// Generates one figure per race unit: figures/unit-<id>.svg and the `unit/<id>/figure` manifest keys.
// Run from packages/skins/placeholder: `node tools/gen-unit-figures.ts`
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Doc, INK, glow, mix, n, shadow } from "./figure-kit.ts";
import { MET, RACES, type Race } from "./unit-parts.ts";
import { axe, bow, halberd, hammer, shield, spear, staff, sword } from "./unit-gear.ts";
import { person, type Kit } from "./unit-person.ts";
import { addEntries } from "./manifest-kit.ts";
import { VEHICLES } from "./unit-vehicles.ts";
import { airship, beetle, cannon, dragon, golem, griffin, mammoth, manticore, nightmare, pegasus, quad, turtle, wing, type Quad } from "./unit-beasts.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..", "..", "..");

const ids = (f: string): string[] =>
  (JSON.parse(readFileSync(join(repo, "data/core-content/content", f), "utf8")) as Array<{ id: string }>).map((u) => u.id.replace("core:unit/", ""));

type Role = "spearmen" | "swordsmen" | "halberdiers" | "bowmen" | "cavalry" | "shaman" | "priests" | "magicians" | "engineers" | "settlers" | "pikemen";

const quiver = (d: Doc): void => {
  d.shape("path", `d="M16.4 20 L19.4 18.6 L21.2 27 L18 28.4 Z"`, MET.leather, { sw: 0.5 });
  for (const x of [17.4, 18.6, 19.8]) d.add(`<path d="M${x} 19.4 l0.2 -2.6" stroke="#e8e0c8" stroke-width="0.6"/><path d="M${x - 0.5} 16.8 l0.5 -1 l0.5 1" fill="${MET.red}"/>`);
};
const pack = (d: Doc, r: Race): void => {
  d.shape("path", `d="M14.6 21.6 Q13.4 28 15.4 33.4 L20 32.6 L20 22 Z"`, mix(r.cloth2, MET.leather, 0.5), { sw: 0.6 });
  d.shape("rect", `x="13.4" y="24" width="2.4" height="5" rx="0.8"`, MET.leather, { sw: 0.4 });
  d.shape("path", `d="M12.4 22 Q14 19.6 16 21.4 L15.4 24 Z"`, "#d8c8a0", { sw: 0.4 });
};

/** Role kits per race; `hf` / `hb` are the hand positions. */
function kitOf(r: Race, role: Role): Kit {
  const ac = r.cloth2;
  const bare = r.bare === true;
  switch (role) {
    case "spearmen":
      return { torso: bare ? "bare" : "tunic", hat: r.head === "human" && !r.beard ? "cap" : "none", hb: [14.8, 30], hf: [31.4, 26], shield: (d) => { shield(d, 15.6, 28, 7.4, mix(r.cloth, INK, 0.1), ac, "round"); }, front: (d) => spear(d, 31.4, 5, 41, MET.steel, ac) };
    case "swordsmen":
      return { torso: "mail", hat: "helm", hb: [16, 31], hf: [33, 22.6], shield: (d) => shield(d, 16, 28.4, 6.6, r.cloth, ac, "kite"), front: (d) => sword(d, 33, 22.6, 17, 0.1) };
    case "halberdiers":
      return { torso: "plate", hat: "plume", cloth2: ac, hb: [30.2, 25.6], hf: [32.4, 21], front: (d) => halberd(d, 31.4, 4, 41) };
    case "bowmen":
      return { torso: bare ? "bare" : "tunic", hat: "hood", hb: [14.4, 24], hf: [32, 24.4], back: quiver, front: (d) => bow(d, 34.4, 24, 12, MET.wood, true) };
    case "cavalry":
      return { torso: "mail", hat: "helm", mounted: true, hb: [18, 26], hf: [30, 22], front: (d) => spear(d, 30, 4, 28, MET.steel, ac) };
    case "shaman":
      return { torso: "bare", hat: "feathers", cloth: mix(r.cloth, "#6a4a30", 0.4), cloak: mix(r.cloth2, INK, 0.2), hb: [16, 31], hf: [32.4, 24], front: (d) => staff(d, 32.4, 5, 41, "skull", "#7aff90") };
    case "priests":
      return { torso: "robe", hat: "mitre", cloth: mix(r.cloth, "#ffffff", 0.2), hb: [17, 30], hf: [33, 24], front: (d) => staff(d, 33, 5, 41, "cross", "#ffe890") };
    case "magicians":
      return { torso: "robe", hat: "wizard", cloth: mix(r.cloth, "#3a2a8a", 0.55), cloth2: "#e8c840", hb: [17, 30], hf: [33, 24], front: (d) => { staff(d, 33, 7, 41, "orb", "#7ad0ff"); glow(d, 33, 5, 1.6, "#7ad0ff"); } };
    case "engineers":
      return { torso: "apron", hat: "hardhat", hb: [17, 31], hf: [33.4, 25.4], front: (d) => hammer(d, 33.4, 25.4, 15, MET.steel, true) };
    case "settlers":
      return { torso: "tunic", hat: "straw", cloth: mix(r.cloth, "#b09a6a", 0.5), back: (d) => pack(d, r), hb: [15.6, 31], hf: [32, 30], front: (d) => { hammer(d, 32, 30, 14, MET.steel, false); } };
    case "pikemen":
      return { torso: "mail", hat: "morion", hb: [28.4, 27], hf: [31.6, 23.4], front: (d) => { spear(d, 31, 1, 43, MET.steel, ac); } };
  }
}

const MOUNTS: Record<string, Quad> = {
  clansfolk: { head: "horse", body: "#7a4a2a", mane: "#2a1a10", saddle: "#8b5a34" },
  "dark-elves": { head: "horse", body: "#241c30", mane: "#6a4a98", saddle: "#4d2a72", eye: "#b070ff" },
  "high-elves": { head: "horse", body: "#f2f2f6", mane: "#e6d68a", barding: "#4a7ac8", saddle: "#3f72c0" },
  "human": { head: "horse", body: "#e6e2d8", mane: "#b8a068", barding: "#8a96aa", saddle: "#3b5cb4" },
  orcs: { head: "boar", body: "#5a4a40", saddle: "#8a2a22", fur: true },
};

function scaled(d: Doc, r: Race, fn: () => void): void {
  d.group(`translate(24 42) scale(${n(r.w)} ${n(r.h)}) translate(-24 -42)`, fn);
}

function mounted(d: Doc, r: Race, q: Quad, k: Kit): void {
  quad(d, q);
  d.group("translate(22 28) scale(0.86) translate(-24 -31)", () => person(d, r, { ...k, mounted: true }));
}

function generic(d: Doc, r: Race, role: Role): void {
  const k = kitOf(r, role);
  if (role === "cavalry") {
    shadow(d, 24, 42.4, 17, 2.6);
    mounted(d, r, MOUNTS[r.id]!, k);
    return;
  }
  shadow(d, 24.5, 42.4, 9 * r.w, 2.2);
  scaled(d, r, () => person(d, r, k));
}

// ---- special units ----
function human(d: Doc, id: string, k: Kit, scale = 1): void {
  const r = RACES[id]!;
  shadow(d, 24.5, 42.4, 9 * r.w * scale, 2.2);
  d.group(`translate(24 42) scale(${n(r.w * scale)} ${n(r.h * scale)}) translate(-24 -42)`, () => person(d, r, k));
}

const SPECIAL: Record<string, (d: Doc) => void> = {
  berserkers: (d) => human(d, "clansfolk", { torso: "bare", hat: "helm", metal: "#8a8a90", cloth: "#6a3a22", hb: [30, 26], hf: [34, 22], noHair: false, front: (d) => { axe(d, 34, 22, 15, true); axe(d, 14, 25, 12, false); }, back: (d) => d.add(`<path d="M16 22 l-3 -2 M15 26 l-4 0" stroke="#b03a2e" stroke-width="1"/>`) }),
  centaurs: (d) => {
    shadow(d, 24, 42.4, 17, 2.6);
    quad(d, { head: "horse", nohead: true, body: "#8a5a34", mane: "#3a2414", tail: "#3a2414" });
    // replace the horse head with a rider torso growing from the neck
    d.group("translate(31 27.6) scale(0.9) translate(-24 -31)", () => person(d, RACES["human"]!, { torso: "bare", hat: "none", mounted: true, noLegs: true, cloth: "#8a5a34", hb: [18, 26], hf: [34, 22], front: (dd) => bow(dd, 35, 22, 13) }));
  },
  manticores: (d) => { shadow(d, 24, 42.4, 17, 2.6); manticore(d); },
  minotaurs: (d) => {
    const r = { ...RACES["beastborn"]!, skin: "#7a4a30", hair: "#2a1a10", head: "beast" as const, w: 1.3, h: 1.22, cloth: "#6a4a30" };
    shadow(d, 24.5, 42.4, 12.5, 2.4);
    d.group("translate(24 42) scale(1.3 1.22) translate(-24 -42)", () => {
      person(d, r, { torso: "bare", hat: "none", hb: [30, 26], hf: [34, 22], noHair: true, front: (dd) => axe(dd, 34, 22, 16, true, "#c8ccd4") });
      d.shape("path", `d="M20 11 Q15 8 15.4 4.6 Q17.6 7.6 21.4 9 Z M29.6 10.6 Q33.6 6.6 36.4 7 Q33.6 8.6 30.6 12.6 Z"`, MET.bone, { sw: 0.45 });
      d.add(`<circle cx="30.4" cy="18.2" r="0.9" fill="#d8d0c0" stroke="${INK}" stroke-width="0.3"/>`);
    });
  },
  shadowblades: (d) => human(d, "dark-elves", { torso: "mail", hat: "hood", metal: "#3a3248", cloak: "#2a1c3a", cloth: "#2a1c3a", cloth2: "#8a5ad0", hb: [16, 31], hf: [32, 26], front: (dd) => { sword(dd, 32, 26, 12, -0.5, "#c8b0ff"); sword(dd, 15.6, 31, 10, 0.6, "#c8b0ff"); } }),
  nightmares: (d) => { shadow(d, 24, 42.4, 17, 2.6); nightmare(d); },
  warlocks: (d) => human(d, "dark-elves", { torso: "robe", hat: "wizard", cloth: "#3a1a58", cloth2: "#c04ad0", hb: [17, 30], hf: [33, 24], front: (dd) => { staff(dd, 33, 8, 41, "skull", "#d070ff"); glow(dd, 15, 25, 2.4, "#d070ff"); } }),
  "ember-wyverns": (d) => { shadow(d, 24, 42.6, 15, 2.2); dragon(d, "#6a2a3a", "#d8a060", "#3a1a4a", true); },
  "air-ship": (d) => airship(d),
  ironfists: (d) => human(d, "dwarves", { torso: "plate", hat: "helm", metal: "#7a8aa0", cloth2: "#e0b040", hb: [30.4, 26], hf: [32.4, 22], front: (dd) => hammer(dd, 32.4, 22, 16, "#9aa8bc", true) }),
  golem: (d) => { shadow(d, 24, 42.4, 13, 2.4); golem(d); },
  "mortar": (d) => { shadow(d, 24, 42.4, 16, 2.4); cannon(d); },
  "dire-riders": (d) => {
    shadow(d, 24, 42.4, 17, 2.6);
    mounted(d, RACES["orcs"]!, { head: "wolf", body: "#6a6a72", tail: "#4a4a52", saddle: "#8a2a22", eye: "#e8c040" }, { torso: "mail", hat: "helm", hb: [18, 26], hf: [30, 22], front: (dd) => axe(dd, 30, 22, 12, false) });
  },
  slingers: (d) => human(d, "halflings", { torso: "tunic", hat: "straw", hb: [15, 30], hf: [31, 17], front: (dd) => { dd.line("M31 17 Q36 9 34 4", "#d8c8a0", 0.7, { outline: false }); dd.add(`<circle cx="34" cy="3.6" r="1.1" fill="#8a8a8a"/>`); dd.shape("path", `d="M14 29 Q12 33 15 34 Z"`, MET.leather, { sw: 0.4 }); } }),
  longbowmen: (d) => human(d, "high-elves", { torso: "tunic", hat: "hood", cloth: "#4a8a5a", cloth2: "#3f72c0", back: quiver, hb: [14.4, 24], hf: [32, 24.4], front: (dd) => bow(dd, 34.6, 24, 17, "#c8a060", true) }),
  "starwardens": (d) => human(d, "high-elves", { torso: "plate", hat: "plume", metal: "#dce4f0", cloak: "#3f72c0", cloth2: "#e2b53e", hb: [30.2, 25.6], hf: [32.4, 22], front: (dd) => { sword(dd, 32.4, 22, 18, 0.05, "#eef4ff", MET.gold); } }),
  pegasai: (d) => { shadow(d, 24, 42.4, 17, 2.6); pegasus(d, "#f4f4fa", "#dfe8ff"); },
  paladins: (d) => human(d, "human", { torso: "plate", hat: "plume", metal: "#e6ecf6", cloth2: "#e2b53e", cloak: "#e8e0c0", shield: (dd) => shield(dd, 14.6, 28, 6.8, "#e8e8f0", "#e2b53e", "kite"), hb: [16, 31], hf: [33, 22.6], front: (dd) => { sword(dd, 33, 22.6, 17, 0.1, "#f4f8ff", MET.gold); glow(dd, 33, 8, 1.2, "#ffe890"); } }),
  "iron-beetle": (d) => { shadow(d, 24, 42.4, 15, 2.4); beetle(d); },
  javelineers: (d) => human(d, "reptilians", { torso: "bare", hat: "none", hb: [17, 24], hf: [31, 20], back: (dd) => { for (let i = 0; i < 3; i++) spear(dd, 13 + i * 1.4, 12 + i, 33, MET.steel); }, front: (dd) => spear(dd, 33, 14, 31, MET.steel, "#e8d868") }),
  "sea-leviathan": (d) => { shadow(d, 24, 42.4, 16, 2.4); turtle(d); },
  horsebowmen: (d) => {
    shadow(d, 24, 42.4, 17, 2.6);
    mounted(d, RACES["steppefolk"]!, { head: "horse", body: "#a0743c", mane: "#2a1c14", saddle: "#b8382c" }, { torso: "tunic", hat: "turban", hb: [18, 26], hf: [31, 23], front: (dd) => bow(dd, 33.4, 23, 13) });
  },
  rangers: (d) => human(d, "human", { torso: "mail", hat: "hood", cloth: "#4a6a3a", cloth2: "#8a6a3a", metal: "#7a8a6a", cloak: "#3a5a30", back: quiver, hb: [14.4, 24], hf: [32, 24.4], front: (dd) => bow(dd, 34.6, 24, 13, MET.wood, true) }),
  griffins: (d) => { shadow(d, 24, 42.4, 17, 2.6); griffin(d, "#b8863a", "#e8d0a0"); },
  "wyvern-riders": (d) => {
    shadow(d, 24, 42.4, 15, 2.2);
    dragon(d, "#4a7a3a", "#d8d070", "#2a5a3a", false);
    d.group("translate(22 22.4) scale(0.58) translate(-24 -31)", () => person(d, RACES["drakes"]!, { torso: "mail", hat: "helm", mounted: true, hb: [18, 26], hf: [32, 20], front: (dd) => spear(dd, 32, 2, 24, MET.steel, "#a43a3a") }));
  },
  "war-trolls": (d) => human(d, "trolls", { torso: "plate", hat: "helm", metal: "#6a6e78", cloth2: "#b02a22", hb: [30, 26], hf: [34, 22], shield: (dd) => shield(dd, 14.6, 28, 7, "#5a4a30", "#aab3c0", "round"), front: (dd) => hammer(dd, 34, 24, 14, "#8a8a92", true) }, 1.0),
  "war-mammoths": (d) => { shadow(d, 24, 42.6, 18, 2.6); mammoth(d); },
};
void wing;

// ---- output ----
function build(id: string, draw: (d: Doc) => void): void {
  const d = new Doc(`u${id.replace(/[^a-z0-9]/g, "").slice(0, 10)}${(id.length * 7) % 97}-`);
  draw(d);
  writeFileSync(join(root, "figures", `unit-${id}.svg`), d.svg(id));
}

const generics = ids("units-race-generic.json");
const specials = ids("units-races.json");
const all: string[] = [];
for (const id of generics) {
  const m = /^(.*?)-(spearmen|swordsmen|halberdiers|bowmen|cavalry|shaman|priests|magicians|engineers|settlers|pikemen)$/.exec(id);
  if (m === null) throw new Error(`unrecognised generic unit ${id}`);
  const race = RACES[m[1]!];
  if (race === undefined) throw new Error(`no race for ${id}`);
  build(id, (d) => generic(d, race, m[2] as Role));
  all.push(id);
}
for (const id of specials) {
  const fn = SPECIAL[id];
  if (fn === undefined) throw new Error(`no figure for ${id}`);
  build(id, fn);
  all.push(id);
}

// The general figures, shown for a unit of no known kind and until a unit's own picture has loaded.
const PLAIN: Race = { ...RACES["human"]!, cloth: "#7a6a4c", cloth2: "#b8a878" };
const GENERAL: Record<string, (d: Doc) => void> = {
  infantry: (d) => generic(d, PLAIN, "swordsmen"),
  archer: (d) => generic(d, PLAIN, "bowmen"),
  cavalry: (d) => { shadow(d, 24, 42.4, 17, 2.6); mounted(d, PLAIN, { head: "horse", body: "#8a6440", mane: "#3a281a", saddle: "#6e4527" }, kitOf(PLAIN, "cavalry")); },
  settler: (d) => generic(d, PLAIN, "settlers"),
  hero: (d) => human(d, "human", { torso: "plate", hat: "plume", cloth: "#7a6a4c", cloth2: "#c8a040", cloak: "#7a3a30", hb: [16, 31], hf: [33, 22.6], front: (dd) => sword(dd, 33, 22.6, 17, 0.1, "#e4eaf4", MET.gold) }, 1.05),
  flyer: (d) => { shadow(d, 24, 42.4, 17, 2.6); griffin(d, "#9a7a48", "#d0bc94"); },
  fantastic: (d) => { shadow(d, 24, 42.6, 15, 2.2); dragon(d, "#6a7048", "#c8bc88", "#565a3c", false); },
  ship: VEHICLES["galley"]!,
};
for (const [id, draw] of Object.entries(GENERAL)) build(id, draw);
{
  const d = new Doc("spear-");
  generic(d, PLAIN, "spearmen");
  writeFileSync(join(root, "figures", "spearman.svg"), d.svg("spearman"));
}

addEntries(Object.fromEntries([...all].sort().map((id) => [`unit/${id}/figure`, `figures/unit-${id}.svg`])));
console.log(`wrote ${all.length} unit figures`);

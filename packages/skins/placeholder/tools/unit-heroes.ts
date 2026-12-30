// Hero figures: one individual per hero, varied by class, race, gear and colour.
import { INK, glow, n, shadow, type Doc } from "./figure-kit.ts";
import { MET, RACES, type Race } from "./unit-parts.ts";
import { axe, bow, halberd, hammer, shield, spear, staff, sword } from "./unit-gear.ts";
import { person, type Kit } from "./unit-person.ts";
import { wing } from "./unit-beasts.ts";
import { aura, claws } from "./unit-fx.ts";

type Draw = (d: Doc) => void;

function hero(raceKey: string, over: Partial<Race>, kit: Kit, extra?: (d: Doc) => void): Draw {
  return (d) => {
    const r: Race = { ...RACES[raceKey]!, ...over };
    shadow(d, 24.5, 42.4, 9 * r.w, 2);
    d.group(`translate(24 42) scale(${n(r.w)} ${n(r.h)}) translate(-24 -42)`, () => person(d, r, kit));
    extra?.(d);
  };
}
const hf: [number, number] = [34, 22];
const hb: [number, number] = [17, 27];
const swordK = (blade = "#d8dee8", hilt: string = MET.gold, len = 15): ((dd: Doc) => void) => (dd) => sword(dd, 34, 22.6, len, 0.12, blade, hilt);
const staffK = (top: "orb" | "cross" | "skull" | "crook" | "none", col: string, base = 40): ((dd: Doc) => void) => (dd) => staff(dd, 34, 6, base, top, col);
const sparkle = (d: Doc, x: number, y: number, c = "#fff0a0"): void => {
  d.add(`<path d="M${x} ${y - 2} l0.5 1.5 l1.5 0.5 l-1.5 0.5 l-0.5 1.5 l-0.5 -1.5 l-1.5 -0.5 l1.5 -0.5 Z" fill="${c}"/>`);
};

export const HEROES: Record<string, Draw> = {
  // Warriors
  dain: hero("dwarves", { hair: "#8a3a10", beard: "#8a3a10", cloth: "#4a6a90" }, {
    torso: "plate", hat: "helm", hb, hf, shield: (dd) => shield(dd, 16, 31, 11, "#4a6a90", MET.gold, "round"),
    front: (dd) => axe(dd, 34, 22, 15, true, "#c8ccd4"),
  }),
  torvald: hero("clansfolk", { hair: "#e0b060", beard: "#e0b060", cloth: "#6a4a2a" }, {
    torso: "bare", hat: "none", cloak: "#7a2a22", hb: [30, 26], hf,
    front: (dd) => { sword(dd, 34, 22, 19, 0.1, "#d0d6e0", "#5a3a22"); dd.add(`<path d="M32 22 l4 0" stroke="${INK}" stroke-width="1.2"/>`); },
  }),
  vaelen: hero("human", { skin: "#e8c4a0", hair: "#d8d8e0", beard: "#d8d8e0", cloth: "#2e4a8a", cloth2: "#e8d070" }, {
    torso: "robe", hat: "wizard", hb, hf: [34, 26], front: staffK("orb", "#80c0ff"),
  }, (d) => glow(d, 34, 6, 3, "#80c0ff")),
  riven: hero("dark-elves", { cloth: "#6a2a5a", cloth2: "#e8c060", skin: "#8a72ae" }, {
    torso: "tunic", hat: "plume", cloak: "#4a1e46", hb, hf, front: (dd) => sword(dd, 34, 22.6, 13, 0.1, "#e8e8f0", MET.gold),
  }),
  fenris: hero("high-elves", { hair: "#7ac0e0", cloth: "#f0f4ff", cloth2: "#50b0d8" }, {
    torso: "robe", hat: "hood", cloak: "#50b0d8", hb, hf: [34, 25], front: staffK("crook", "#9ae0ff"),
  }),
  elara: hero("human", { skin: "#f0cca8", hair: "#8a1e1e", cloth: "#8a2a4a", cloth2: "#f0d070" }, {
    torso: "robe", hat: "none", cloak: "#c8486a", hb, hf: [34, 25], front: staffK("orb", "#ff80c0"),
  }, (d) => sparkle(d, 38, 8, "#ffd0e8")),
  urgok: hero("orcs", {}, {
    torso: "plate", hat: "morion", hb: [30, 26], hf: [34, 24], front: (dd) => hammer(dd, 34, 24, 16, "#8a8a92", true),
  }),
  aurea: hero("human", { skin: "#f0d0b0", hair: "#f0d080", cloth: "#f4f0e0", cloth2: "#e8c040" }, {
    torso: "robe", hat: "mitre", cloak: "#e8c040", hb, hf: [34, 25], front: staffK("cross", "#fff0a0"),
  }, (d) => d.add(`<ellipse cx="24.8" cy="7.4" rx="5" ry="1.3" fill="none" stroke="#ffe070" stroke-width="0.9"/>`)),
  kiri: hero("steppefolk", { cloth: "#2a3a5a", cloth2: "#c04040" }, {
    torso: "tunic", hat: "turban", hb, hf, front: (dd) => { sword(dd, 34, 22.4, 16, 0.5, "#e8eef8", "#c04040"); sword(dd, 14, 27, 11, -0.5, "#e8eef8", "#c04040"); },
  }),
  sylvi: hero("beastborn", { skin: "#c89860", hair: "#3a1c10", cloth: "#3a8a5a", cloth2: "#e8d070" }, {
    torso: "tunic", hat: "feathers", hb, hf: [33, 23], front: (dd) => bow(dd, 35, 22, 14, "#6a4a28"),
  }),
  thorne: hero("human", { skin: "#d8b890", hair: "#a8a8b0", beard: "#a8a8b0", cloth: "#6a6e7a", cloth2: "#b0b4c0" }, {
    torso: "robe", hat: "hood", cloak: "#5a5e6a", hb, hf: [34, 25], front: staffK("none", "#c8c8d0"),
  }),
  ren: hero("halflings", { cloth: "#3a3a4a", cloth2: "#c8a040", hair: "#20202a" }, {
    torso: "tunic", hat: "cap", cloak: "#2a2a38", hb, hf: [32, 24], front: (dd) => { sword(dd, 32, 24, 9, 0.2, "#e0e6f0", "#8a6a30"); dd.add(`<path d="M12 28 l3 2" stroke="#c8a040" stroke-width="1"/>`); },
  }),
  zephyr: hero("human", { skin: "#e0b890", hair: "#4a8aa8", cloth: "#4aa0c0", cloth2: "#f0f8ff" }, {
    torso: "robe", hat: "hood", hb, hf: [34, 25], front: staffK("orb", "#c0f0ff"),
  }, (d) => { d.add(`<path d="M6 14 q4 -3 8 0 M3 20 q5 -3 9 0" stroke="#bfe8f4" stroke-width="1" fill="none"/>`); }),
  cinder: hero("dark-elves", { cloth: "#2a1a3a", cloth2: "#c040ff", skin: "#6a5a98", hair: "#c8c8e0" }, {
    torso: "robe", hat: "none", cloak: "#6a2a8a", hb, hf: [34, 25], front: staffK("skull", "#d070ff"),
  }, (d) => glow(d, 34, 8, 3, "#c040ff")),
  taro: hero("reptilians", {}, {
    torso: "bare", hat: "none", hb, hf, front: (dd) => { spear(dd, 34, 4, 42, "#5a8a5a"); dd.add(`<path d="M33 6 l-2 -3 M35 6 l2 -3" stroke="#e8dcc0" stroke-width="0.8"/>`); },
  }),
  pip: hero("high-elves", { hair: "#e8e8f8", cloth: "#bcd8f8", cloth2: "#6a9ae0", skin: "#f4dcc0" }, {
    torso: "robe", hat: "none", cloak: "#a0c8f0", hb, hf: [34, 25], front: staffK("orb", "#a0e0ff"),
  }, (d) => { d.add(`<path d="M8 30 q4 -3 8 0 M30 36 q4 -3 8 0" stroke="#ffffff" stroke-width="1" fill="none" opacity="0.8"/>`); }),
  titus: hero("human", { skin: "#d8a880", hair: "#5a3a20", beard: "#5a3a20", cloth: "#6a4a30", cloth2: "#9aa060" }, {
    torso: "mail", hat: "hood", cloak: "#4a5a30", hb, hf: [33, 24], front: (dd) => bow(dd, 35, 22, 14, "#5a3a20"),
  }),
  claw: hero("drakes", { skin: "#c86a30", hair: "#7a2a10", cloth: "#5a2a18", cloth2: "#ffc040", w: 1.1, h: 1.12 }, {
    torso: "plate", hat: "none", hb, hf, metal: "#8a4a30", front: swordK("#ffa860", "#5a2a18", 14),
  }, (d) => { wing(d, 18, 22, 20, "#a04a20", "bat", -1, -10); glow(d, 37, 26, 2.6, "#ff8a20"); }),
  lilith: hero("dark-elves", { skin: "#8a6aa8", hair: "#e04aa0", cloth: "#6a1a6a", cloth2: "#ff80d0" }, {
    torso: "robe", hat: "none", cloak: "#8a2a7a", hb, hf: [34, 25], front: staffK("orb", "#ff60c0"),
  }, (d) => { sparkle(d, 10, 18, "#ff90d8"); sparkle(d, 39, 12, "#ff90d8"); }),
  gideon: (d) => {
    aura(d, "arcane", 24, 24, 20, 0.35);
    shadow(d, 24.5, 42.4, 11, 2.2);
    const g = "#e2b53e";
    d.shape("path", `d="M16 42 L16.6 31 L23 31 L23.4 42 Z M25 42 L25 31 L31.4 31 L32 42 Z"`, g, { sw: 0.7 });
    d.shape("path", `d="M13 31 L14 19 Q24 15 34 19 L35 31 Z"`, g, { dir: [0, 0, 1, 1] });
    d.shape("path", `d="M8 30 L10 19 L15 19 L15.6 28 Z M33 28 L33.4 19 L38 19 L40 30 Z"`, g, { sw: 0.7 });
    d.shape("path", `d="M18 8 Q18 5 24 5 Q30 5 30 8 L30 15 L18 15 Z"`, "#f0c850", { dir: [0, 0, 1, 1] });
    d.add(`<path d="M20 11 L28 11" stroke="${INK}" stroke-width="1.4"/><circle cx="21.6" cy="11" r="0.8" fill="#80f0ff"/><circle cx="26.6" cy="11" r="0.8" fill="#80f0ff"/><circle cx="24" cy="23" r="2.4" fill="#80f0ff" opacity="0.85"/><path d="M19 27 h10" stroke="#9a7a20" stroke-width="0.8"/>`);
    glow(d, 24, 23, 3, "#80f0ff");
  },
  "jin": hero("steppefolk", { skin: "#e0c098", hair: "#14141c", cloth: "#2a2a38", cloth2: "#8a2a2a", boot: "#1c1c26" }, {
    torso: "tunic", hat: "hood", cloak: "#20202c", hb, hf, front: (dd) => { sword(dd, 33, 22, 15, 0.9, "#e8eef8", "#2a2a38"); dd.add(`<path d="M13 20 q-4 2 -3 6" stroke="#8a2a2a" stroke-width="1.4" fill="none"/>`); },
  }),
  shade: hero("halflings", { skin: "#e8b88c", hair: "#2a2a30", cloth: "#7a2a4a", cloth2: "#e8d070" }, {
    torso: "mail", hat: "feathers", cloak: "#5a1e3a", hb, hf, front: swordK("#e8e8f0", MET.gold, 11),
  }),
  astrid: hero("beastborn", { skin: "#b08050", hair: "#c03020", cloth: "#7a3a2a", cloth2: "#e8c070" }, {
    torso: "bare", hat: "none", hb, hf: [33, 22], front: (dd) => { spear(dd, 34, 3, 42, "#c8ccd4"); dd.add(`<path d="M10 22 l5 4 M10 26 l5 -3" stroke="${MET.bone}" stroke-width="1"/>`); },
  }),
  vane: hero("dark-elves", { skin: "#5a4a7a", hair: "#202030", cloth: "#2a2a3e", cloth2: "#50e0a0" }, {
    torso: "robe", hat: "hood", cloak: "#1a1a2a", hb, hf: [34, 25], front: staffK("skull", "#50e0a0"),
  }, (d) => glow(d, 34, 7, 3, "#50e0a0")),
  "enigma": hero("human", { skin: "#b0a090", hair: "#8a8aa0", cloth: "#4a4a60", cloth2: "#80a0ff" }, {
    torso: "robe", hat: "mitre", cloak: "#34344a", hb, hf: [34, 25], front: staffK("orb", "#8080ff"),
  }, (d) => { d.add(`<circle cx="24" cy="8" r="3" fill="none" stroke="#80a0ff" stroke-width="0.8"/><circle cx="24" cy="8" r="0.8" fill="#c0d0ff"/>`); }),
  celestia: hero("high-elves", { hair: "#f0a8d8", cloth: "#f8e8f8", cloth2: "#c070e0", skin: "#f8e0cc" }, {
    torso: "robe", hat: "none", cloak: "#d8a0f0", hb, hf: [34, 25], front: staffK("orb", "#e0a0ff"),
  }, (d) => { sparkle(d, 9, 22, "#f0c8ff"); sparkle(d, 40, 16, "#f0c8ff"); sparkle(d, 13, 36, "#f0c8ff"); }),
  "shadowfang": hero("dwarves", { skin: "#c8a888", hair: "#202028", beard: "#202028", cloth: "#2a2a34", cloth2: "#a02a2a", w: 1.18, h: 0.9 }, {
    torso: "plate", hat: "helm", metal: "#4a4e5c", cloak: "#6a1a1a", hb, hf, front: (dd) => halberd(dd, 35, 4, 42),
  }),
  seraphina: hero("human", { skin: "#f4d4b4", hair: "#6a3a20", cloth: "#4aa070", cloth2: "#f0f0d0" }, {
    torso: "robe", hat: "hood", hb, hf: [34, 25], front: staffK("crook", "#90f0b0"),
  }, (d) => glow(d, 34, 9, 3, "#90f0b0")),
  godfrey: hero("human", { skin: "#e8c09a", hair: "#c89a40", cloth: "#2a4a8a", cloth2: "#f0d060" }, {
    torso: "plate", hat: "plume", cloak: "#2a4a8a", hb, hf, shield: (dd) => shield(dd, 16, 30, 12, "#3a5aa0", MET.gold, "kite"),
    front: swordK("#f0f4ff", MET.gold, 17),
  }, (d) => glow(d, 34, 12, 3, "#c0e0ff")),
  morte: hero("reptilians", { skin: "#5a6a4a", hair: "#3a4a2a", cloth: "#3a3a2a", cloth2: "#b8a860" }, {
    torso: "mail", hat: "none", metal: "#6a6a58", hb, hf, shield: (dd) => shield(dd, 16, 30, 11, "#5a4a30", "#b8a860", "round"),
    front: (dd) => axe(dd, 34, 22, 16, false, "#8a8a7a"),
  }),
  thalindra: hero("high-elves", { hair: "#c88a3a", cloth: "#4a8a4a", cloth2: "#e8e0a0", skin: "#f0d2b0" }, {
    torso: "tunic", hat: "feathers", cloak: "#3a6a3a", hb, hf: [33, 23], front: (dd) => bow(dd, 35, 22, 15, "#7a5a30"),
  }),
  "sir-gawain": hero("human", { skin: "#e8c8a8", hair: "#d0d0d8", beard: "#d0d0d8", cloth: "#a82a2a", cloth2: "#f0f0f0" }, {
    torso: "plate", hat: "kettle", metal: "#d0d6e0", cloak: "#a82a2a", hb, hf, shield: (dd) => shield(dd, 16, 30, 12, "#f4f4f4", "#a82a2a", "tower"),
    front: swordK("#f0f4ff", "#a82a2a", 16),
  }),
  mordecai: hero("dark-elves", { skin: "#7a5a90", hair: "#e8e0f0", cloth: "#3a1a4a", cloth2: "#e04060" }, {
    torso: "robe", hat: "mitre", cloak: "#5a1a3a", hb, hf: [34, 25], front: staffK("skull", "#e04060"),
  }, (d) => { glow(d, 34, 7, 3, "#e04060"); d.add(`<path d="M9 36 q3 -6 6 0" stroke="#e04060" stroke-width="0.8" fill="none"/>`); }),
  grom: hero("orcs", { skin: "#6a8a44", cloth: "#5a2a2a", cloth2: "#e8c040" }, {
    torso: "plate", hat: "helm", metal: "#7a4a3a", cloak: "#4a1e1e", hb, hf: [34, 22], front: (dd) => { staffK("orb", "#ff8a40")(dd); },
  }, (d) => glow(d, 34, 8, 3, "#ff8a40")),
  gabriel: hero("dwarves", { hair: "#e8e8f0", beard: "#e8e8f0", cloth: "#6a3a8a", cloth2: "#e0c050", w: 1.1, h: 0.86 }, {
    torso: "robe", hat: "wizard", hb, hf: [34, 28], front: (dd) => { staff(dd, 34, 12, 41, "orb", "#d090ff"); },
  }, (d) => glow(d, 34, 12, 3, "#d090ff")),
};
void claws; void wing; void halberd;

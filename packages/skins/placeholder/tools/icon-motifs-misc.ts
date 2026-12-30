// WizardTrait, race, resource and level-badge motifs. Local coordinates +-10.
import { C, mix, type Look, type Pen2 } from "./icon-kit.ts";

type M = (p: Pen2) => void;

export const WIZARD_TRAIT_LOOK = (tint: string): Look => ({ shape: "round", rim: "#e8c050", inner: mix(tint, "#ffffff", 0.15), edge: mix(tint, "#000000", 0.5), glow: mix(tint, "#ffffff", 0.6) });
export const WIZARD_TRAITS: Record<string, [string, M]> = {
  alchemy: ["#5a9a70", (p) => { p.flask(-2, 0, 1.1, C.green); p.coin(7, 6, 3.4); }],
  grand-magus: ["#6a48b8", (p) => { p.ln("M-6 10 L6 -6", C.brown, 1.5); p.orb(7, -8, 3.4, C.violet); p.star(-6, -6, 2.6, 5, C.gold); p.star(-8, 2, 1.7, 5, C.gold); }],
  artificer: ["#8a7a58", (p) => { p.gear(-2, 1, 1, C.steel); p.hammer(7, -3, 0.8, 30); p.gem(-7, -8, 0.5, C.blue); }],
  ley-weaver: ["#4a78c8", (p) => { p.hand(0, 3, 0.95, 0, C.skin, C.gold); p.spiral(0, -4, 0.75, C.violet); p.spark(8, -7, 2.6); }],
  charismatic: ["#c86a8a", (p) => { p.face(0, 0, 1.1, C.skin, "#2a1a10", true); p.heart(7, -7, 0.55, C.red); p.spark(-8, -7, 2.4); }],
  summoner: ["#8a5ab8", (p) => { p.rune(0, 1, 9.5, C.violet); p.hand(0, 1, 0.8, 0, C.skin, C.gold); p.spark(0, -10, 2.6); }],
  "sacred-boon": ["#e0c870", (p) => { p.sun(0, 0, 1.1); p.cross(0, 0, 0.8, 0, C.white); }],
  "dark-pact": ["#a83a2a", (p) => { p.horns(0, -2, 1.2, C.bone); p.flame(0, 4, 0.9); }],
  renowned: ["#c8a050", (p) => { p.laurel(0, 1, 1.1, C.green); p.star(0, 0, 4.5, 5, C.gold); }],
  "mana-well": ["#4a68c8", (p) => { for (const a of [0, 60, 120, 180, 240, 300]) p.at(0, 0, 1, a, () => p.ln("M0 -10 L0 -5", C.blue, 1, false)); p.gem(0, 0, 1, C.blue); }],
  lunarias: ["#5a48a8", (p) => { p.globe(0, 0, 1, C.purple); p.moon(7, -6, 0.6, 0, C.bone); p.spiral(-1, 1, 0.5, C.violet, 1.6); }],
  "nexus-mastery": ["#3a8a78", (p) => { p.rune(0, 0.5, 7.5, C.white); p.circ(0, -7, 3.6, C.red); p.circ(-6.5, 4.4, 3.6, C.green); p.circ(6.5, 4.4, 3.6, C.blue); p.star(0, 0.8, 3.4, 4, C.white); }],
  runemaster: ["#5a5a7a", (p) => { p.rect(-6, -9, 12, 18, C.stone, { rx: 2 }); p.rune(0, -2, 3.6, C.violet); p.ln("M-3 5 H3", C.violet, 1, false); }],
  "loremaster": ["#6a68b0", (p) => { p.book(-2, 2, 1.05, -4, C.blueD); p.scroll(6, -3, 0.7, 20); p.star(-4, -8, 2, 5, C.gold); }],
  tactician: ["#a85a3a", (p) => { p.helm(0, 3, 1.05, 0, C.steel, C.red); p.sword(-8, -4, 0.7, -30); p.sword(8, -4, 0.7, 30); }],
  "chaos-mastery": ["#c84a2a", (p) => { p.flame(-3, 0, 1.05); p.bolt(6, -1, 0.8, 0, C.fireY); }],
  "nature-mastery": ["#3a9a48", (p) => { p.leaf(-3, 0, 1.2, -15); p.drop(6, 5, 0.7, C.blue); p.leaf(5, -5, 0.6, 40, C.greenD); }],
  "sorcery-mastery": ["#3a68c0", (p) => { p.eye(0, 1, 1.2, 0, C.blue); p.bolt(0, -8, 0.5, 0, C.fireY); }],
};


const DISC = (rim: string, inner: string, edge = mix(inner, "#000000", 0.55)): Look => ({ shape: "disc", rim, inner, edge, glow: mix(inner, "#ffffff", 0.6) });
export const RESOURCES: Record<string, [Look, M]> = {
  gold: [DISC("#f0be30", "#f8d868", "#b07a14"), (p) => { p.coin(0, 3, 6.5); p.coin(-1, -2.5, 6.5); }],
  mana: [DISC("#5a88e0", "#6ab0f8"), (p) => { p.gem(0, 0, 1.2, C.blue); }],
  food: [DISC("#d0a840", "#f0d070", "#a07a20"), (p) => { p.wheat(-3, 0, 1.1, -12); p.wheat(4, 1, 1, 14); }],
  production: [DISC("#8a98b0", "#b0bcd0", "#5a6880"), (p) => { p.hammer(0, 0, 1.2, 40, C.steelD); p.gear(-4, 5, 0.55, C.goldD); }],
  research: [DISC("#8a68d0", "#b898f0", "#5a3a98"), (p) => { p.scroll(0, 1, 1, 0); p.spark(6, -7, 3.2); }],
  power: [DISC("#a850d0", "#d080f0", "#6a2a98"), (p) => { p.star(0, 0, 9, 8, C.fireY, 0, 0.4); p.bolt(0, 0, 0.8, 0, "#ffffff"); }],
  fame: [DISC("#e0b030", "#f8e080", "#a07a14"), (p) => { p.laurel(0, 1, 0.95, C.greenD); p.star(0, -1, 4.6, 5, C.gold); }],
  unrest: [DISC("#c83a3a", "#f06a5a", "#7a1a1a"), (p) => { p.face(0, 0, 1.2, "#f8d0a0", "#2a1010", false); p.ln("M-4.5 -4 L-1.2 -2 M4.5 -4 L1.2 -2 M-3 6 Q0 3 3 6", "#7a1a1a", 1.1, false); }],
  upkeep: [DISC("#c8a050", "#e8c878", "#8a6020"), (p) => { p.coin(-2.5, -2, 6.4); p.path("M4 -5 H8 V2.5 H11 L6 9.5 L1 2.5 H4Z", C.red); }],
};

/** Level badges: three metal tiers, one to three chevrons, plus an emblem on the upper tiers. */
export const BADGE_LOOKS: Look[] = [
  DISC("#c88a50", "#e0a870", "#7a4a24"),
  DISC("#c88a50", "#e0a870", "#7a4a24"),
  DISC("#c88a50", "#e0a870", "#7a4a24"),
  DISC("#b8c4d8", "#e0e8f4", "#6a7890"),
  DISC("#b8c4d8", "#e0e8f4", "#6a7890"),
  DISC("#b8c4d8", "#e0e8f4", "#6a7890"),
  DISC("#f0be30", "#fbe080", "#b07a14"),
  DISC("#f0be30", "#fbe080", "#b07a14"),
  DISC("#f0be30", "#fbe080", "#b07a14"),
];
export function badgeMotif(level: number): M {
  const tier = Math.floor((level - 1) / 3);
  const rows = ((level - 1) % 3) + 1;
  const col = ["#7a4a24", "#4a5870", "#8a5a10"][tier];
  return (p) => {
    for (let i = 0; i < rows; i++) p.chevron(0, -1 + i * 4.2 - (rows - 1) * 2.4 + (tier > 0 ? 2.5 : 0), 7, col);
    if (tier === 1) p.star(0, -7.5, 2.8, 5, "#ffffff");
    if (tier === 2) p.crown(0, -7.5, 0.6, "#ffffff");
  };
}

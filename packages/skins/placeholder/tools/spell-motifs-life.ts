// Life spell motifs (batch S1).
import { C, type Pen } from "./spell-kit.ts";
import { horseHead } from "./spell-heads.ts";

type M = (p: Pen) => void;
const G = C.gold;
const HEAL = "#ff6a8a";
export const LIFE: Record<string, M> = {
  "bless": (p) => { p.sun(24, 14, 0.95); p.hand(24, 29, 1.35, 0, C.skin, C.blueD); p.spark(10, 24, 3); p.spark(38, 24, 3); },
  "endurance": (p) => { p.shield(24, 25, 1.6, 0, C.blueD, G); p.ln("M20 22 L24 27 L30 18", C.white, 2.2); },
  "guardian-spirit": (p) => { p.wings(24, 22, 1.5, 0, C.white); p.shield(24, 29, 1, 0, C.blueD, G); p.halo(24, 12, 7, G); },
  "healing": (p) => { p.cross(24, 24, 1.9, 0, HEAL); p.spark(11, 11, 3); p.spark(37, 37, 3); },
  "heroism": (p) => { p.sword(24, 22, 1.5, 0); p.laurel(24, 30, 1.3); },
  "holy-armor": (p) => { p.shield(24, 24, 1.8, 0, C.steelD, G); p.cross(24, 22, 0.8, 0, C.white); },
  "holy-weapon": (p) => { p.sword(24, 24, 1.8, 45); p.halo(24, 24, 14, G); p.spark(11, 11, 4); },
  "noble-cause": (p) => { p.ln("M24 9 V38", C.steel, 2.4); p.ln("M10 15 H38", C.steel, 2.4); p.circ(24, 9, 2.4, G); p.ln("M10 15 L6 28 M10 15 L14 28 M38 15 L34 28 M38 15 L42 28", C.steelD, 1, false); p.path("M5 28 H15 C15 33 5 33 5 28Z M33 28 H43 C43 33 33 33 33 28Z", G, { sw: 0.8 }); p.ell(24, 39, 7, 2.4, G); },
  "star-fires": (p) => { p.star(24, 24, 14, 8, G, 0, 0.35); p.flame(24, 24, 0.7); },
  "true-light": (p) => { p.sun(24, 24, 1.6, C.fireY); p.orb(24, 24, 5, C.white); },
  "dispel-evil": (p) => { p.skull(24, 24, 1.9); p.cross(37, 11, 1.0, 0, G); p.ln("M8 40 L40 8", C.white, 1.6); },
  "heavenly-light": (p) => { p.streaks("M24 12 V40 M12 17 L8 34 M36 17 L40 34", G, 1.2); p.cloud(24, 15, 1.4, "#ffffff"); p.sun(24, 31, 0.8); },
  "planar-seal": (p) => { p.globe(24, 24, 1.4, C.blue); p.ln("M10 10 L38 38", C.red, 2.2); p.ring(24, 24, 16, G, 1.6); },
  "planar-travel": (p) => { p.globe(18, 24, 1, C.blue); p.globe(32, 22, 0.8, C.green); p.ln("M20 38 H38 L34 34 M38 38 L34 42", G, 1.6); },
  "plane-shift": (p) => { p.gate(24, 24, 1.6, G); p.carrow(24, 24, 15, C.white, 60); },
  "prayer": (p) => { p.halo(24, 14, 9, G); for (const a of [-60, -30, 0, 30, 60]) p.at(24, 22, 1, a, () => p.ln("M0 -13 V-16.5", G, 1.6, false)); p.praying(24, 25, 1.25, C.skin, C.blueD); },
  "raise-dead": (p) => { p.wings(24, 23, 1.38, 0, C.white); p.tomb(24, 28, 1.25, C.stone); p.path("M9 38 H39 V42 H9Z", "#8a6a44", { sw: 0.5 }); p.sun(24, 10, 0.5); },
  "resurrection": (p) => { p.wings(24, 22, 1.38, 0, C.white); p.heart(24, 28, 1.25, C.red); p.sun(24, 10, 0.55); },
  "true-sight": (p) => { p.eye(24, 24, 2.1, 0, G); p.sun(24, 10, 0.5); p.streaks("M8 36 L16 30 M40 36 L32 30", G, 1.4); },
  "unicorns": (p) => { horseHead(p, 22, 27, 2.0, 0); p.spark(38, 11, 4); p.spark(10, 12, 3); },
  "altar-of-battle": (p) => { p.rect(11, 28, 26, 9, C.stone); p.flame(24, 20, 0.9); p.sword(14, 22, 0.9, -20); p.sword(34, 22, 0.9, 20); },
  "angel": (p) => { p.wings(24, 24, 1.8, 0, C.white); p.face(24, 22, 0.9, C.skin); p.halo(24, 11, 7, G); p.ring(24, 11, 4, G, 1.3); },
  "holy-word": (p) => { p.book(24, 27, 1.8, 0, C.white); p.cross(24, 27, 1.1, 0, G); p.streaks("M8 10 L16 17 M40 10 L32 17 M24 4 V12", G, 1.4); },
  "incarnation": (p) => { p.wings(24, 25, 1.38, 0, C.white); p.face(24, 26, 1.25, C.skin); p.ring(24, 11, 5, G, 1.8); },
  "invulnerability": (p) => { p.shield(24, 24, 1.8, 0, G, C.white); p.ring(24, 24, 18, C.white, 1.6, 0.7); },
  "lion-heart": (p) => { p.heart(24, 25, 1.9, C.red); p.crown(24, 10, 0.9); p.sword(24, 28, 0.8, 0); },
  "mass-healing": (p) => { p.cross(14, 16, 0.72, 0, HEAL); p.cross(34, 16, 0.72, 0, HEAL); p.cross(24, 32, 0.95, 0, HEAL); },
  "prosperity": (p) => { p.circ(17, 30, 6, G); p.circ(31, 30, 6, G); p.circ(24, 20, 6, G); p.ln("M24 17 V23", C.goldD, 1.2, false); p.crown(24, 8, 0.6); },
  "righteousness": (p) => { p.shield(24, 26, 1.5, 0, C.white, G); p.sun(24, 9, 0.5); p.ln("M18 28 H30 M24 21 V35", C.goldD, 1.6, false); },
  "spring-of-life": (p) => { p.ln("M8 30 C16 18 24 40 32 26 C35 21 38 22 40 18", C.blue, 3.5); p.leaf(33, 14, 1.2, 20); p.leaf(14, 38, 1.0, -40); },
  "seraph": (p) => { p.wings(24, 22, 2.0, 0, C.white); p.sword(24, 26, 1.1, 0); p.halo(24, 9, 7, G); p.ring(24, 9, 3.6, G, 1.3); },
  "astral-gate": (p) => { p.gate(24, 24, 1.8, C.blue); p.star(24, 24, 5, 4, C.white); p.star(14, 12, 2.6, 4, G); },
  "charm-of-life": (p) => { p.amulet(24, 21, 1.5, HEAL); p.cross(24, 31, 0.5, 0, C.white); },
  "consecration": (p) => { p.tower(24, 25, 1.7, 0, C.stone); p.cross(24, 12, 0.7, 0, G); p.halo(24, 24, 18, G); },
  "crusade": (p) => { p.shield(24, 24, 1.5, 0, C.white, C.red); p.cross(24, 24, 1.2, 0, C.red); p.sword(38, 14, 0.9, 40); },
  "high-prayer": (p) => { p.sun(24, 21, 1.7); p.praying(24, 26, 1.2, C.skin, C.red); },
  "holy-arms": (p) => { p.sword(17, 24, 1.3, -30); p.shield(31, 26, 1.1, 0, C.blueD, G); p.halo(24, 24, 15, G); },
  "inspirations": (p) => { p.book(24, 30, 1.2, 0, G); p.bolt(24, 14, 1.1, 0, C.white); p.spark(10, 14, 3); p.spark(38, 14, 3); },
  "life-force": (p) => { p.heart(24, 24, 1.9, C.red); p.ln("M10 24 H17 L20 18 L24 31 L27 22 H38", C.white, 1.4, false); },
  "tranquility": (p) => { p.drop(24, 20, 1.2, C.blue); p.ln("M10 34 Q17 30 24 34 T38 34 M12 40 Q18 37 24 40 T36 40", C.blue, 2); p.leaf(35, 14, 0.8, 20); },
};

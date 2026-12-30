// Sorcery spell motifs (batch S2). Each maps a spell id to a drawing function over the shared Pen kit.
import { C, type Pen } from "./spell-kit.ts";
import { boot, brain, clock, dragonHead, ghostFigure, lock, person } from "./spell-heads.ts";

type M = (p: Pen) => void;
const W = "#ffffff";
const SK = "#d8f0ff";
const swirl = (p: Pen, dp: string, c = W, w = 2) => p.ln(dp, c, w);

export const SORCERY: Record<string, M> = {
  "confusion": (p) => {
    p.at(5.2, 4.6, 0.88, 0, () => {
    p.face(24, 28, 1.5, "#ffe2c0", "#1a1a2a", false);
    p.ln("M18 28 m-2 0 a2 2 0 1 1 2 2 M30 28 m-2 0 a2 2 0 1 1 2 2", "#1a1a2a", 1.1, false);
    p.ln("M20 35 q2 -2 4 0 t4 0", "#3a1a1a", 1.2, false);
    });
    p.spark(38, 8, 3.4, C.fireY); p.spark(40, 22, 2.6);
    p.ln("M8 17 C8 11 17 11 16 17 C15.6 20 12 20 12 23.5", W, 1.9, false); p.circ(12, 27.4, 1.2, W, { flat: true, sw: 0 });
  },
  "counter-magic": (p) => {
    p.shield(24, 25, 1.9, 0, C.blueD, SK);
   
    p.carrow(24, 25, 7, C.violet, 0); p.spark(40, 8, 3.4);
  },
  "dispel-magic-true": (p) => {
    p.orb(24, 24, 9, C.violet);
    p.ring(24, 24, 15, "#ff5a4a", 2.6); p.ln("M13 13 L35 35", "#ff5a4a", 2.6);
  },
  "sky-isle": (p) => {
    p.path("M8 22 H40 C40 30 32 32 28 40 L24 44 L20 40 C16 32 8 30 8 22Z", "#8a6a44");
    p.path("M8 22 C10 16 38 16 40 22Z", "#6cc04e");
    p.circ(18, 16, 4, "#3c8030"); p.circ(24, 14, 5, "#4aa840"); p.ln("M24 17 V22", C.brown, 1.5, false);
    p.cloud(10, 38, 0.55, W); p.cloud(38, 36, 0.5, W);
  },
  "guardian-wind": (p) => { p.shield(24, 26, 1.6, 0, "#e0f0ff", C.blueD); swirl(p, "M6 14 Q16 8 22 16", W); swirl(p, "M42 30 Q32 40 26 32", W); swirl(p, "M8 36 Q14 30 18 36", SK, 1.6); },
  "nagas": (p) => {
    p.path("M8 24 C8 10 16 6 24 6 C32 6 40 10 40 24 C38 32 30 34 29 40 H19 C18 34 10 32 8 24Z", "#2f8a78");
    p.path("M17 34 C14 20 20 12 24 12 C28 12 34 20 31 34 C28 38 20 38 17 34Z", "#8adfc0");
    p.circ(20, 22, 2.2, "#ffe040", { flat: true, sw: 0 }); p.circ(28, 22, 2.2, "#ffe040", { flat: true, sw: 0 });
    p.ln("M24 34 V43 M24 43 L21 46 M24 43 L27 46", "#ff4a5a", 1.2, false);
    p.ln("M14 14 Q10 24 16 30 M34 14 Q38 24 32 30", "#1a5a4a", 1, false);
  },
  "phantom-warriors": (p) => { p.helm(24, 24, 1.8, 0, "#b8d8f0", "#8ad0ff"); p.halo(24, 24, 15, "#d8f0ff", 0.5); p.sword(39, 28, 0.9, 20, "#d8f0ff", "#8ac0e0"); },
  "psionic-blast": (p) => { brain(p, 24, 24, 1.6); p.ring(24, 24, 15, "#ffe27a", 1.4, 0.8); p.ring(24, 24, 19, "#ffe27a", 1, 0.5); p.bolt(38, 38, 0.8, 0); p.bolt(10, 10, 0.8, 180); },
  "resist-magic": (p) => { p.shield(24, 25, 1.9, 0, "#c8d8f0", C.blueD); p.gem(24, 24, 0.8, C.violet); p.ring(24, 24, 18, "#d8c0ff", 1, 0.7); },
  "word-of-recall": (p) => { p.carrow(24, 24, 15, SK, 30); p.tower(24, 24, 0.9, 0, "#d8d0c4"); p.spark(38, 38, 3); },
  "aura-of-majesty": (p) => { for (let i = 0; i < 12; i++) p.at(24, 24, 1, i * 30, () => p.ln("M0 -14 V-18", "#ffe27a", 1.6, false)); p.crown(24, 25, 1.25); },
  "blur": (p) => { ghostFigure(p, 13.5, 25, 1.35, SK); ghostFigure(p, 34.5, 25, 1.35, SK); person(p, 24, 25, 1.45, "#e8f4ff"); },
  "disenchant-true": (p) => {
    p.gem(24, 22, 1.7, C.violet);
    p.ln("M20 12 L25 20 L21 26 L27 34", "#0f2352", 1.4, false);
    p.spark(10, 12, 3.4); p.spark(38, 38, 3.4); p.path("M34 12 L40 10 L37 16Z M10 36 L15 38 L12 42Z", "#e0c8ff", { sw: 0.3 });
  },
  "enchant-road": (p) => {
    p.path("M20 8 H28 L42 42 H6Z", "#6a7a98");
    p.ln("M24 10 V16 M24 22 V28 M24 34 V40", "#fff0a0", 1.8, false);
    p.spark(14, 30, 3.6); p.spark(34, 24, 3.2, C.fireY); p.spark(24, 6, 3);
  },
  "flight": (p) => { p.wings(24, 25, 1.5, 0, W); p.spark(24, 38, 3); },
  "phantom-beast": (p) => {
    p.path("M7 12 L13 20 C20 16 28 16 35 20 L41 12 L43 28 C43 38 34 43 24 43 C14 43 5 38 5 28Z", "#bcd8f4", { op: 0.85 });
    p.circ(17, 28, 3, "#2a6ad0", { flat: true, sw: 0 }); p.circ(31, 28, 3, "#2a6ad0", { flat: true, sw: 0 });
    p.path("M21 35 L24 38 L27 35Z", "#2a3a6a", { flat: true, sw: 0 }); p.ln("M18 40 L20 36 M30 40 L28 36", W, 1.3, false);
    p.halo(24, 28, 17, "#d8f0ff", 0.4);
  },
  "spell-blast": (p) => { p.star(24, 24, 19, 10, "#ffe27a", 0, 0.5); p.star(24, 24, 11, 8, W, 22, 0.5); p.circ(24, 24, 4, "#8a50c8"); },
  "spell-lock": (p) => { lock(p, 24, 24, 1.6); p.ring(24, 27, 17, C.violet, 1, 0.6); },
  "vertigo": (p) => { p.spiral(24, 24, 1.5, W, 2); p.star(10, 38, 4, 5, "#ffe27a"); p.star(38, 10, 4, 5, "#ffe27a"); p.star(38, 38, 3, 5, "#ffe27a"); },
  "wind-mastery": (p) => {
    swirl(p, "M6 16 H30 C38 16 38 6 30 7", W, 2.4); swirl(p, "M6 25 H36 C44 25 44 36 36 35", W, 2.4); swirl(p, "M10 34 H24 C30 34 30 42 24 41", SK, 2.2);
    p.hand(12, 8, 0.5, 0, "#f0e0c8");
  },
  "air-elemental": (p) => {
    p.path("M6 8 H42 C40 14 36 16 34 20 C36 24 32 28 30 30 C30 34 28 38 24 42 C20 38 18 34 18 30 C16 28 12 24 14 20 C12 16 8 14 6 8Z", "#e0f0ff");
    p.ln("M10 12 H38 M16 20 H32 M20 28 H28", "#8ab8e0", 1.2, false);
    p.circ(19, 13, 1.6, "#2a4a9a", { flat: true, sw: 0 }); p.circ(29, 13, 1.6, "#2a4a9a", { flat: true, sw: 0 });
  },
  "banish": (p) => { p.gate(15, 24, 1.3, C.violet); person(p, 15, 28, 0.75, W); p.arrow(33, 24, 0.95, 90, "#ff8a7a"); },
  "sever-magic-true": (p) => {
    p.at(24, 24, 1, 0, () => { p.ring(0, 0, 14, C.violet, 3); });
    p.ln("M24 4 L19 15 L29 22 L21 33 L26 44", "#0f2352", 3.6, false);
    p.ln("M24 4 L19 15 L29 22 L21 33 L26 44", "#ffe27a", 1.6, false);
    p.spark(10, 24, 3.4); p.spark(38, 24, 3.4);
  },
  "haste": (p) => { boot(p, 26, 24, 1.6, 0, "#d8e8ff"); p.wings(14, 16, 0.7, -30, W, 1); p.ln("M3 30 H12 M2 36 H10 M5 24 H10", W, 1.6); },
  "invisibility": (p) => { ghostFigure(p, 24, 25, 1.75, W); p.spark(38, 11, 3); p.spark(10, 36, 2.4); },
  "magic-immunity": (p) => { p.shield(24, 25, 2, 0, "#e0e8f8", C.violet); p.star(24, 24, 7, 6, "#ffe27a"); p.ring(24, 25, 18, "#d8c0ff", 1, 0.6); },
  "mind-storm": (p) => { p.cloud(24, 15, 1.6, "#5a5a8a"); brain(p, 24, 33, 0.9); p.bolt(24, 24, 1.2, 0, "#ffe040"); },
  "stasis": (p) => {
    p.path("M8 12 L24 4 L40 12 V36 L24 44 L8 36Z", "#9fe0ff", { op: 0.75 });
    p.path("M8 12 L24 4 L40 12 L24 20Z", W, { flat: true, sw: 0, op: 0.4 });
    person(p, 24, 27, 1.15, "#ffffff");
  },
  "storm-giant": (p) => {
    p.cloud(24, 12, 1.7, "#6a7a98");
    p.face(24, 26, 1.5, "#e8c0a0", "#ffffff", false);
    p.path("M12 30 C12 42 36 42 36 30 C32 36 16 36 12 30Z", "#e8e8f0");
    p.bolt(40, 24, 0.9, 8, "#ffe040"); p.bolt(8, 24, 0.9, -8, "#ffe040");
  },
  "wind-walking": (p) => { p.cloud(24, 38, 1.6, W); boot(p, 24, 20, 1.4, 0, "#d8e8ff"); swirl(p, "M6 20 Q10 14 14 18 M38 18 Q42 12 44 16", W, 1.6); },
  "creature-binding": (p) => { dragonHead(p, 24, 24, 1.4, 0, "#6ad08a"); p.ring(24, 24, 18, "#cfd8e8", 2.8); p.ln("M10 36 L38 12", "#aab6cc", 2.2); p.chain(24, 24, 1.2, 0, "#cfd8e8"); },
  "djinn": (p) => {
    p.path("M20 40 C26 36 18 30 24 26 C28 32 34 34 30 42 C26 46 22 44 20 40Z", "#8ad0ff", { op: 0.8 });
    p.face(24, 22, 1.4, "#6a9ae8", "#ffffff", true);
    p.path("M12 14 C12 4 36 4 36 14 C32 12 16 12 12 14Z", "#ffd24a"); p.spark(24, 8, 3.2, "#ff5a8a");
    p.circ(14, 24, 1.8, "#ffd24a", { sw: 0.3 }); p.circ(34, 24, 1.8, "#ffd24a", { sw: 0.3 });
  },
  "flying-fortress": (p) => { p.wings(24, 23, 1.45, 0, W); p.tower(24, 23, 1.15, 0, "#c0baae"); p.cloud(24, 38, 1.0, W); },
  "great-unsummoning": (p) => {
    p.rune(24, 25, 17, C.violet); dragonHead(p, 24, 25, 1.1, 0, "#a8c8f0", "#ece4cc", "#ffffff");
    p.ring(24, 25, 20, "#ff5a4a", 2.4); p.ln("M10 11 L38 39", "#ff5a4a", 2.4);
  },
  "mass-invisibility": (p) => { ghostFigure(p, 13, 28, 0.95, W); ghostFigure(p, 35, 28, 0.95, W); ghostFigure(p, 24, 20, 1.05, W); },
  "storm-drake": (p) => { p.wings(24, 22, 2.0, 0, "#9fd0ff", 1.3); dragonHead(p, 24, 28, 1.3, 0, "#3a74d8", "#ece4cc", "#ffe040"); },
  "spell-binding": (p) => { p.orb(24, 24, 9, C.violet); p.ln("M10 12 L38 36 M38 12 L10 36", "#cfd8e8", 2.4); p.chain(24, 24, 1, 45, "#cfd8e8"); },
  "spell-ward": (p) => { p.path("M8 39 C8 9 40 9 40 39Z", "#9fd8ff", { op: 0.55 }); p.ln("M8 39 C8 9 40 9 40 39", W, 1.8); p.ln("M6.5 39 H41.5", W, 2.2); p.rune(24, 29, 7, "#ffe27a"); },
  "suppress-magic": (p) => { p.star(24, 33, 8.5, 8, C.violet, 0, 0.5); p.hand(24, 16, 1.0, 180, C.skin, C.blueD); p.arrow(10, 22, 0.8, 180, SK); p.arrow(38, 22, 0.8, 180, SK); },
  "time-stop": (p) => { clock(p, 24, 24, 1.7); p.rect(19, 18, 3.6, 12, "#ff6a5a", { rx: 1 }); p.rect(26, 18, 3.6, 12, "#ff6a5a", { rx: 1 }); },
};

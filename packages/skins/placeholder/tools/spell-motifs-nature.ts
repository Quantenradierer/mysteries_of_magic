// Nature spell motifs (batch S2). Each maps a spell id to a drawing function over the shared Pen kit.
import { C, type Pen } from "./spell-kit.ts";
import { bearHead, boot, dragonHead, fist, mountain, rock, snow, spider, tree } from "./spell-heads.ts";

type M = (p: Pen) => void;
const W = "#ffffff";
const LEAF = "#9bf070";
const waves = (p: Pen, y: number, c = "#9fe0ff") => p.ln(`M8 ${y} Q12 ${y - 3} 16 ${y} T24 ${y} T32 ${y} T40 ${y}`, c, 1.8);

export const NATURE: Record<string, M> = {
  "earth-lore": (p) => { p.book(24, 26, 1.6, 0, C.brown); mountain(p, 24, 24, 0.7, "#c8c0b0"); p.spark(36, 10, 4); },
  "earth-to-mud": (p) => {
    p.ell(24, 33, 15, 6, "#6a4424");
    p.ell(22, 31.5, 9, 3, "#8a5a34", { flat: true, sw: 0 });
    rock(p, 24, 22, 0.9, 12, "#b0aaa0");
    p.circ(11, 26, 2.4, "#6a4424"); p.circ(37, 27, 2, "#6a4424"); p.circ(32, 37, 1.6, "#8a5a34");
    p.drop(37, 14, 0.5, "#8a5a34");
  },
  "giant-strength": (p) => { fist(p, 24, 28, 1.9, 0); p.ln("M10 14 V4 M6 8 L10 4 L14 8", "#fff0a0", 1.8); p.ln("M38 14 V4 M34 8 L38 4 L42 8", "#fff0a0", 1.8); },
  "resist-elements": (p) => {
    p.shield(24, 24, 1.9, 0, "#d6d0c4", "#4a7a3a");
    p.flame(18, 20, 0.5); p.drop(30, 20, 0.6, C.blue); p.bolt(18, 32, 0.5); snow(p, 30, 32, 0.4);
  },
  "sprites": (p) => {
    p.wings(24, 22, 1.3, 0, "#d8f4ff", 1.3);
    p.face(24, 26, 0.8, "#ffe2c0", "#1a1a2a", true);
    p.path("M17 21 C18 12 30 12 31 21 C27 17 21 17 17 21Z", "#7ad04e");
    p.spark(10, 11, 3.5); p.spark(38, 38, 3);
  },
  "stone-skin": (p) => {
    fist(p, 24, 26, 1.8, 0, "#a8a4a0");
    p.ln("M16 18 L21 24 L18 30 M30 17 L27 25 L31 31", "#4a463e", 1);
    p.spark(37, 11, 3, "#ffffff");
  },
  "wall-of-stone": (p) => { p.wall(24, 24, 2.1, "#b0aaa0"); p.ln("M10 19 H38 M10 28 H38", "#4a463e", 0.8, false); },
  "battle-bears": (p) => { bearHead(p, 24, 25, 1.7); },
  "water-walking": (p) => { waves(p, 36); p.ln("M12 40 Q16 37 20 40 T28 40", "#d8f4ff", 1.2); boot(p, 22, 22, 1.5); p.ln("M10 36 Q14 31 18 36 M30 36 Q34 31 38 36", W, 1.3, false); },
  "web": (p) => {
    p.ln("M24 6 V42 M7 15 L41 33 M41 15 L7 33", "#f4f0e8", 1);
    p.ln("M24 14 L33 19 V29 L24 34 L15 29 V19Z M24 20 L28 22 V26 L24 29 L20 26 V22Z M24 8.5 L37 16 V32 L24 39.5 L11 32 V16Z", "#f4f0e8", 0.9, false);
    spider(p, 33, 30, 0.6);
  },
  "basilisk": (p) => {
    dragonHead(p, 24, 26, 1.9, 0, "#c8a838", "#7a5a1a", "#ff5a2a");
    p.ln("M14 14 L11 8 M19 12 L17 6 M24 11 L24 5", "#7a5a1a", 1.6);
  },
  "change-terrain": (p) => {
    mountain(p, 14, 20, 0.85, "#8a8478"); tree(p, 35, 19, 0.85);
    p.ln("M8 36 H38", C.brown, 1.6, false);
    p.carrow(24, 35, 7, "#fff0a0", 200);
  },
  "cockatrices": (p) => {
    p.path("M14 38 C10 28 12 14 22 11 C30 9 36 16 33 24 C31 30 28 32 28 38Z", "#d8a040");
    p.path("M19 13 C17 7 21 4 22.5 8 C23 4 27 4 26.5 9 C29 7 31 11 28 13Z", "#e03a2a");
    p.path("M33 20 L42 23 L33 26Z", "#ffcc40");
    p.path("M31 26 C34 28 34 33 31 35 C29 33 29 29 31 26Z", "#e03a2a");
    p.circ(27.5, 18, 2.2, W, { sw: 0.3 }); p.circ(28, 18.2, 1, "#1a1a2a", { flat: true, sw: 0 });
    p.ln("M14 26 Q18 24 22 28 M14 31 Q18 29 22 33", "#a87020", 1, false);
  },
  "cracks-call": (p) => {
    p.rect(6, 22, 36, 16, "#8a6a44", { rx: 2 });
    p.path("M24 22 L28 27 L23 31 L29 37 L24 40 L19 34 L24 29 L20 25Z", "#2a0c08", { flat: true, sw: 0 });
    p.path("M23 31 L25 32 L24 36Z", "#ff8a2a", { flat: true, sw: 0 });
    p.ln("M24 22 L34 14 M24 22 L14 15 M12 22 H8", "#4a2a14", 1.2, false);
    p.ln("M6 22 H42", "#6ac04a", 2.4);
  },
  "giant-spiders": (p) => { spider(p, 24, 24, 1.8); },
  "ice-bolt": (p) => {
    p.path("M38 8 L28 15 L31 18 L20 28 L24 29 L12 40 L10 38 L16 26 L13 25 L24 13 L22 10Z", "#d8f4ff");
    p.path("M38 8 L28 15 L31 18Z", W, { flat: true, sw: 0 });
    snow(p, 11, 14, 0.8); p.spark(36, 33, 3.5); p.spark(34, 36, 2, C.ice);
  },
  "natures-cures": (p) => { p.cross(24, 24, 1.7, 0, "#f4fff0"); p.leaf(33, 15, 0.95, 40, LEAF); p.leaf(15, 33, 0.95, 220, LEAF); },
  "natures-eye": (p) => { p.eye(24, 24, 2.1, 0, "#4ac04a"); p.leaf(9, 15, 0.9, -40, LEAF); p.leaf(39, 15, 0.9, 40, LEAF); p.leaf(24, 39, 0.8, 180, LEAF); },
  "pathfinding": (p) => {
    p.path("M8 40 C16 34 18 30 20 26 C22 22 28 20 34 14 L38 8 L42 12 L36 20 C30 28 28 30 32 40Z", "#d6b480");
    p.ln("M24 38 L25 32 M26 27 L28 23", "#fff4c8", 1.4, false);
    p.arrow(24, 14, 0.9, 0, "#fff0a0"); p.leaf(12, 22, 0.9, -30, LEAF);
  },
  "transmute": (p) => { rock(p, 13, 24, 0.9, 0, "#b0aaa0"); p.gem(35, 24, 0.9, "#ffe27a"); p.ln("M20 24 H28 M25 20 L29 24 L25 28", W, 1.8); p.spark(35, 11, 3.2); },
  "earth-elemental": (p) => {
    p.path("M7 36 L8 22 L13 10 L24 6 L35 10 L40 22 L41 36 L33 41 L15 41Z", "#9a948a");
    p.path("M13 10 L24 6 L35 10 L24 15Z", W, { flat: true, sw: 0, op: 0.3 });
    p.path("M14 21 L21 23 L19 27 L14 26Z M34 21 L27 23 L29 27 L34 26Z", "#ffcc40", { flat: true, sw: 0 });
    p.ln("M18 34 H30 M12 29 L8 33 M36 29 L40 33", "#3a362e", 1.4, false);
  },
  "earthquake": (p) => {
    p.ln("M4 36 L12 34 L18 38 L24 33 L30 38 L36 34 L44 37", "#3a2410", 2.4);
    p.tower(21, 22, 1.4, -14, "#c0baae");
    rock(p, 38, 18, 0.45, 20); rock(p, 9, 14, 0.4, -20);
    p.ln("M32 10 L36 14 M14 8 L12 4", W, 1.2, false);
  },
  "elemental-armor": (p) => {
    p.path("M10 12 L24 7 L38 12 L36 26 C35 34 29 38 24 41 C19 38 13 34 12 26Z", "#d6dae4");
    p.path("M24 7 L24 41 C19 38 13 34 12 26 L10 12Z", W, { flat: true, sw: 0, op: 0.35 });
    p.flame(18, 18, 0.45); p.drop(30, 18, 0.5, C.blue); p.bolt(18, 30, 0.4); p.leaf(30, 30, 0.7, 20, C.green);
  },
  "gaias-blessing": (p) => { p.halo(24, 22, 20, "#fff4a0", 0.8); p.sun(24, 14, 0.9); tree(p, 24, 28, 1.5); p.spark(9, 30, 3); p.spark(39, 30, 3); },
  "gorgons": (p) => {
    for (const [a, x, y] of [[-70, 9, 20], [-35, 13, 10], [0, 24, 5], [35, 35, 10], [70, 39, 20]] as const) p.at(x, y, 1, a, () => p.ln("M0 8 C-4 4 4 0 0 -6", "#78d050", 2.6));
    p.face(24, 27, 1.5, "#c8d8a0", "#ffe040", false);
    p.ln("M20 33 Q24 35 28 33", "#4a5a30", 0.9, false);
  },
  "ice-storm": (p) => {
    p.cloud(24, 14, 1.3, "#c0d0e4");
    for (const x of [14, 24, 34]) p.path(`M${x} 24 L${x + 3} 31 L${x} 40 L${x - 3} 31Z`, "#d8f4ff");
    snow(p, 9, 34, 0.5); snow(p, 40, 28, 0.5);
  },
  "iron-skin": (p) => {
    p.path("M8 16 C8 10 14 8 17 8 C20 13 28 13 31 8 C34 8 40 10 40 16 L36 40 H12Z", "#aab6cc");
    p.path("M8 16 C8 10 14 8 17 8 C19 12 22 13 24 13 L24 40 H12Z", W, { flat: true, sw: 0, op: 0.3 });
    p.ln("M24 14 V40 M13 26 H35", "#5a6680", 1.1, false);
    for (const [x, y] of [[14, 14], [34, 14], [15, 34], [33, 34]] as const) p.circ(x, y, 1.3, "#e8eef8", { sw: 0.3 });
  },
  "move-fortress": (p) => {
    p.tower(24, 20, 1.6, 0, "#c0baae");
    p.circ(14, 37, 4.5, C.brown); p.circ(34, 37, 4.5, C.brown); p.ln("M10 41 H38", "#3a2418", 1.2, false);
    p.ln("M4 24 H9 M3 29 H8 M40 24 H45", "#ffffff", 1.2);
  },
  "petrify": (p) => {
    p.face(24, 25, 1.9, "#a8a4a0", "#ffffff", false);
    p.ln("M17 14 L22 19 L19 24 M31 16 L28 22 L32 27", "#4a463e", 1);
    p.ln("M20 33 H28", "#4a463e", 1.4, false);
    p.halo(24, 25, 16, "#c8ff90", 0.5);
  },
  "stone-giant": (p) => {
    p.path("M8 40 V18 L13 8 H35 L40 18 V40Z", "#a8a29a");
    p.path("M13 8 H35 L40 18 L8 18Z", W, { flat: true, sw: 0, op: 0.25 });
    p.path("M10 20 H38 V22 H10Z", "#4a463e", { flat: true, sw: 0 });
    p.circ(17, 25, 2.4, "#ffcc40", { flat: true, sw: 0 }); p.circ(31, 25, 2.4, "#ffcc40", { flat: true, sw: 0 });
    p.path("M21 28 L24 34 L27 28Z", "#7a766e", { sw: 0.3 });
    p.ln("M16 38 H32 M12 30 L9 35", "#4a463e", 1.4, false);
  },
  "behemoth": (p) => {
    p.path("M5 16 C2 8 8 4 12 6 C10 10 14 12 18 13 H30 C34 12 38 10 36 6 C40 4 46 8 43 16 C43 28 38 38 24 42 C10 38 5 28 5 16Z", "#6a8a4a");
    p.path("M5 16 C2 8 8 4 12 6 C10 10 14 12 18 13 H30 C34 12 38 10 36 6 C40 4 46 8 43 16 L34 15 H14Z", "#ece4cc");
    p.path("M17 33 C14 40 12 44 9 45 C14 46 17 42 18 36Z M31 33 C34 40 36 44 39 45 C34 46 31 42 30 36Z", "#fff8e8");
    p.circ(16, 22, 2.2, "#ffd24a", { flat: true, sw: 0 }); p.circ(32, 22, 2.2, "#ffd24a", { flat: true, sw: 0 });
    p.ell(19, 33, 1.6, 1.2, "#1c2a14", { flat: true, sw: 0 }); p.ell(29, 33, 1.6, 1.2, "#1c2a14", { flat: true, sw: 0 });
    p.ln("M18 18 L23 22 M30 18 L25 22", "#1c2a14", 1.6, false);
  },
  "call-lightning": (p) => { p.cloud(24, 12, 1.5, "#6a7a98"); p.bolt(25, 28, 1.7); p.spark(10, 34, 3); p.spark(38, 38, 3.4); },
  "colossus": (p) => {
    p.path("M4 42 L6 28 C8 22 14 21 18 20 C16 14 18 6 24 6 C30 6 32 14 30 20 C34 21 40 22 42 28 L44 42Z", "#b0aaa0");
    p.path("M18 20 C16 14 18 6 24 6 L24 20Z", W, { flat: true, sw: 0, op: 0.3 });
    p.ln("M20 13 H28", "#3a362e", 1.4, false);
    p.circ(21, 12, 1.2, "#ffcc40", { flat: true, sw: 0 }); p.circ(27, 12, 1.2, "#ffcc40", { flat: true, sw: 0 });
    p.ln("M24 20 V42 M10 33 H38", "#6a665e", 0.9, false);
  },
  "earth-gate": (p) => {
    p.path("M6 42 V22 C6 8 42 8 42 22 V42Z", "#8a8478");
    p.path("M13 42 V24 C13 15 35 15 35 24 V42Z", "#241438", { flat: true, sw: 0 });
    p.ln("M24 17 V10 M13 18 L9 14 M35 18 L39 14", "#d8c8a0", 1.2, false);
    p.spark(24, 30, 6, "#c8a0ff"); p.ring(24, 30, 4, C.violet, 1);
  },
  "entangle": (p) => {
    p.ln("M8 40 C8 28 20 30 20 20 C20 10 30 14 30 6 M40 40 C40 30 28 32 26 24 C24 16 14 18 16 8", "#78d050", 3);
    p.ln("M8 30 C16 34 24 30 32 36 M10 14 C18 20 26 14 36 18", "#3c8030", 2.2);
    for (const [x, y] of [[20, 22], [27, 26], [30, 8], [14, 11]] as const) p.path(`M${x} ${y} l2 -4 l1 4Z`, "#fff0a0", { sw: 0.3 });
  },
  "earth-wyrm": (p) => {
    p.path("M6 10 L12 22 L8 24Z M42 10 L36 22 L40 24Z", "#2a7a40");
    dragonHead(p, 24, 26, 2.0, 0, "#3a9a54", "#ffe27a", "#ff5a2a");
    p.ln("M8 40 C14 44 22 44 30 40", "#2a7a40", 2);
  },
  "herb-mastery": (p) => { p.leaf(15, 22, 1.2, -32, LEAF); p.leaf(33, 22, 1.2, 32, LEAF); p.leaf(24, 19, 1.3, 0, "#7ad04e"); p.path("M13 32 H35 L32.5 41 H15.5Z", C.brown, { sw: 0.6 }); p.rect(11.5, 30.5, 25, 3.6, "#b07a48", { rx: 1.4 }); },
  "natures-all-seeing": (p) => {
    p.globe(24, 24, 1.7, "#4aa0e0");
    p.path("M14 18 C18 14 22 18 20 22 C18 26 14 24 12 22Z M26 28 C30 24 34 28 32 33 C30 36 26 33 26 28Z", "#6cc04e", { flat: true, sw: 0 });
    p.spark(38, 10, 3.5); p.ring(24, 24, 17, "#fff0a0", 0.9, 0.7);
  },
  "natures-wrath": (p) => {
    tree(p, 22, 22, 1.8);
    p.path("M17 17 L22 20 L17 21Z M29 17 L24 20 L29 21Z", "#e8201a", { flat: true, sw: 0 });
    p.ln("M20 27 Q23 25 26 27", "#1c2a14", 1.2, false);
    p.bolt(38, 14, 1, 10, "#ffe040"); p.bolt(9, 12, 0.7, -10, "#ffe040");
  },
  "regeneration": (p) => { p.carrow(24, 24, 14, "#c8ff90", 40); p.leaf(24, 22, 1.6, 0, "#9bf070"); p.cross(24, 24, 0.6, 0, W); p.ln("M24 28 V34", "#4a7a30", 1.6); },
};

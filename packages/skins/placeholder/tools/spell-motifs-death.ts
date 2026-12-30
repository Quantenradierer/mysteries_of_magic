// Death spell motifs (batch S1).
import { C, type Pen } from "./spell-kit.ts";
import { brain, ear, wolfHead } from "./spell-heads.ts";

type M = (p: Pen) => void;
const P = C.violet;
const GRN = "#8ae060";
export const DEATH: Record<string, M> = {
  "dark-slumber": (p) => { p.eye(24, 29, 1.7, 0, P); p.path("M7 29 C15.5 15.4 32.5 15.4 41 29 C32 32 16 32 7 29Z", "#8a68c0", { sw: 0.5 }); p.ln("M12 33 L9.5 36.5 M18 36 L16.5 39.5 M30 36 L31.5 39.5 M36 33 L38.5 36.5", C.bone, 1.4, false); p.moon(34, 12, 0.7, 0, C.bone); },
  "cloak-of-fear": (p) => { p.path("M24 7 C14 11 11 24 9 38 L15 41 L19 37 L24 41 L29 37 L33 41 L39 38 C37 24 34 11 24 7Z", "#9a78d0", { sw: 0.8 }); p.ell(24, 20, 6, 7.4, "#10081c", { flat: true, sw: 0 }); p.path("M19.8 17.4 L23.2 19.6 L20.4 21Z M28.2 17.4 L24.8 19.6 L27.6 21Z", "#ff4a3a", { flat: true, sw: 0 }); },
  "dark-rituals": (p) => { p.rune(24, 26, 14, P); p.path("M20 24 H28 L26 33 H22Z", C.red, { sw: 0.5 }); p.flame(24, 20, 0.5, 0, C.purple, P); },
  "darkness": (p) => { p.circ(24, 24, 15, "#d8c8ff", { sw: 0.8 }); p.circ(29, 21, 13, "#0a0414", { flat: true, sw: 0 }); p.spark(13, 36, 3, C.white); p.spark(36, 38, 2.5, C.white); },
  "ghouls": (p) => { p.face(24, 26, 1.5, "#7a9a6a"); p.path("M16 31 L19 36 L22 31 L26 31 L29 36 L32 31Z", C.bone, { sw: 0.4 }); p.hand(38, 38, 0.6, 20, "#7a9a6a"); },
  "life-drain": (p) => { p.heart(24, 20, 1.5, C.red); p.drop(24, 36, 0.8, C.red); p.ln("M12 40 L24 28 M36 40 L24 28", P, 1.6, false); },
  "mana-leak": (p) => { p.gem(24, 19, 1.35, C.blue); p.ln("M20 11 L24 17 L21 21 L25 27", "#0f2352", 1.4, false); p.drop(24, 37, 0.5, C.blue); p.drop(14, 32, 0.42, C.blue); p.drop(34, 32, 0.42, C.blue); },
  "skeletons": (p) => { p.skull(24, 22, 1.4); p.ln("M12 38 L36 30 M12 30 L36 38", C.bone, 2.4); },
  "terror": (p) => { p.face(24, 23, 1.5, "#c8b0e8"); p.ell(24, 27, 3, 4, "#10081c"); p.streaks("M8 12 L13 17 M40 12 L35 17 M24 5 V10", P, 1.6); },
  "weakness": (p) => { p.sword(24, 24, 1.6, 40, C.steelD); p.ln("M12 40 L38 14", C.dark, 2.2, false); p.ln("M30 34 L34 38 M33 31 L37 35", C.red, 1.4, false); },
  "berserk": (p) => { p.face(24, 25, 1.6, C.red, "#ffe05a", false); p.ln("M14 15 L21.5 20 M34 15 L26.5 20", C.dark, 2.4); p.path("M16.5 29 C20 27.6 28 27.6 31.5 29 C31 35.5 17 35.5 16.5 29Z", "#2a0a10", { flat: true, sw: 0 }); p.path("M18 28.9 L19.6 31.6 L21.2 28.5Z M26.8 28.5 L28.4 31.6 L30 28.9Z M21.6 33.4 L23 31 L24.4 33.6Z", C.white, { sw: 0.2 }); },
  "black-channels": (p) => { p.ln("M10 10 C18 12 18 20 24 24 C30 28 30 36 38 38", C.purple, 3.4); p.skull(34, 14, 0.6); p.skull(14, 36, 0.6); },
  "black-prayer": (p) => { p.moon(24, 14, 0.95, 0, P); p.praying(24, 27, 1.15, "#b8a8d8", C.red); },
  "drain-power": (p) => { p.star(24, 17, 11.5, 8, C.fireY, 0, 0.5); p.orb(24, 17, 4.4, P); p.ln("M24 27 V38 M17 33 L24 40.5 L31 33", C.red, 3, false); },
  "lycanthropy": (p) => { p.circ(24, 21, 15, "#fff0b8", { sw: 0.6 }); wolfHead(p, 24, 27, 1.25); },
  "shadow-stalker": (p) => { p.bat(24, 26, 1.8, 0, "#2c1a44"); p.circ(22, 25, 1, C.red, { flat: true, sw: 0 }); p.circ(27, 25, 1, C.red, { flat: true, sw: 0 }); p.moon(36, 10, 0.5); },
  "possession": (p) => { p.skull(30, 28, 1.1); p.hand(16, 20, 1.1, -30, P); p.spark(12, 38, 4, P); },
  "shadow-demons": (p) => { p.horns(24, 20, 1.5, C.red); p.face(24, 28, 1.1, "#3a2858", C.red); },
  "subversion": (p) => { p.crown(24, 18, 1.5); p.ln("M10 36 L38 36", C.red, 2.4); p.ln("M12 12 L36 28", C.red, 2, false); },
  "wall-of-darkness": (p) => { p.wall(24, 27, 1.7, "#7a60b0"); p.moon(24, 11, 0.55, 0, C.bone); p.spark(10, 13, 3, P); p.spark(38, 13, 3, P); },
  "black-wind": (p) => { p.streaks("M7 15 C20 8 30 22 40 13 M6 26 C18 19 28 33 41 24 M9 37 C20 31 30 43 39 36", "#e6dcff", 2.8); p.skull(36, 9, 0.55); },
  "cloud-of-shadow": (p) => { p.cloud(24, 20, 1.6, "#8a78b8"); p.ln("M15 32 V38 M24 34 V41 M33 32 V38", P, 2, false); },
  "cursed-lands": (p) => { p.path("M6 36 H42 V42 H6Z", "#4a3a2c", { sw: 0.6 }); p.tomb(16, 26, 0.9); p.hand(32, 28, 0.9, 0, GRN); p.ln("M10 36 L16 42", "#10081c", 1.2, false); },
  "evil-presence": (p) => { p.eye(24, 24, 2.1, 0, C.red); p.horns(24, 10, 1.0, C.red); },
  "famine": (p) => { ear(p, 15, 20, 1, -16); ear(p, 24, 17, 1.1, 0); ear(p, 33, 20, 1, 16); p.path("M9 29 H39 C38 36 33 40 24 40 C15 40 10 36 9 29Z", "#cfc8d8", { sw: 0.7 }); p.ln("M10 10 L38 39", C.red, 2.6, false); },
  "warp-node": (p) => { p.orb(24, 24, 5, P); p.spiral(24, 24, 1.7, P, 1.6); p.ln("M24 4 V12 M24 36 V44 M4 24 H12 M36 24 H44", C.red, 1.8, false); },
  "torment": (p) => { p.ln("M10 40 L24 14 L38 40", C.brown, 3); p.ln("M12 34 H36", C.brown, 2.4); p.circ(24, 14, 3, C.red); p.chain(10, 24, 0.7, 40); p.chain(38, 24, 0.7, -40); },
  "wraiths": (p) => { p.path("M24 6 C13 6 11 18 11 30 L15 26 L19 36 L24 28 L29 36 L33 26 L37 30 C37 18 35 6 24 6Z", "#e6dcff", { sw: 0.7 }); p.ell(19, 17, 2.4, 3.4, "#10081c"); p.ell(29, 17, 2.4, 3.4, "#10081c"); p.ell(24, 25, 2, 3, "#10081c"); p.ln("M8 42 H40", C.red, 2, false); },
  "wraithform": (p) => { p.path("M24 8 C16 8 14 20 14 34 L18 30 L24 36 L30 30 L34 34 C34 20 32 8 24 8Z", "#cfc0f0", { sw: 0.5, op: 0.72 }); p.ell(21, 19, 1.8, 2.8, "#10081c", { flat: true, sw: 0 }); p.ell(27, 19, 1.8, 2.8, "#10081c", { flat: true, sw: 0 }); p.ring(24, 23, 17, P, 1.4, 0.9); },
  "zombie-mastery": (p) => { p.hand(24, 22, 1.3, 0, "#7a9a6a"); p.crown(24, 36, 0.8, C.goldD); p.spark(10, 12, 3, GRN); },
  "animate-dead": (p) => { p.skull(24, 16, 0.9); p.ln("M24 26 V40 M16 30 H32 M18 34 H30", C.bone, 2, false); p.spark(36, 10, 4, GRN); },
  "mind-shatter": (p) => { brain(p, 24, 24, 1.6); p.bolt(24, 24, 1.7, 12, P); },
  "death-knights": (p) => { p.helm(24, 24, 1.7, 0, "#4a3a68", C.red); p.circ(22, 22, 1.1, C.red, { flat: true, sw: 0 }); p.circ(27, 22, 1.1, C.red, { flat: true, sw: 0 }); },
  "death-spell": (p) => { p.skull(24, 24, 1.8); p.ln("M10 10 L18 18 M38 10 L30 18", P, 2, false); p.spark(24, 6, 4, P); },
  "death-wish": (p) => { p.skull(24, 22, 1.2); p.heart(24, 36, 0.7, C.red); p.star(10, 12, 3, 4, P); p.star(38, 12, 3, 4, P); },
  "demon-lord": (p) => { p.horns(24, 16, 1.9, C.red); p.face(24, 28, 1.3, "#6a2040", C.fireY); p.crown(24, 8, 0.6, C.goldD); },
  "eternal-night": (p) => { p.moon(22, 25, 1.55, 0, "#fff4c8"); p.star(33, 14, 4, 5, C.white); p.star(38, 27, 2.6, 5, C.white); p.star(11, 10, 2.2, 5, C.white); },
  "evil-omens": (p) => { p.bat(24, 17, 1.5, 0, "#8a68c0"); p.skull(24, 34, 0.75); },
  "pestilence": (p) => { p.circ(24, 24, 8, "#6a9a40"); for (const [x, y] of [[24, 12], [24, 36], [12, 24], [36, 24], [15, 15], [33, 33], [33, 15], [15, 33]]) p.circ(x, y, 2.4, "#6a9a40", { sw: 0.5 }); p.circ(22, 22, 1.2, "#c8f090", { flat: true, sw: 0 }); },
  "word-of-death": (p) => { p.skull(24, 20, 1.3); p.streaks("M8 36 H40 M12 41 H36", P, 2); p.ln("M16 34 L20 34 M24 34 L28 34", C.bone, 2, false); },
};

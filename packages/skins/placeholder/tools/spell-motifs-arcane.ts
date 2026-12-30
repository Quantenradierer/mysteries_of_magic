// Arcane spell motifs (batch S1). Each maps a spell id to a drawing function over the shared Pen kit.
import { C, type Pen } from "./spell-kit.ts";

type M = (p: Pen) => void;
const V = C.violet;
export const ARCANE: Record<string, M> = {
  "dispel-magic": (p) => { p.rune(24, 24, 13, V); p.ln("M12 12 L36 36 M36 12 L12 36", C.red, 2.4); },
  "magic-spirit": (p) => { p.face(24, 26, 1.5, "#cfa8ff"); p.halo(24, 24, 16, V, 0.5); p.spark(35, 11, 4); p.spark(11, 35, 3); },
  "rite-of-recall": (p) => { p.carrow(24, 24, 13, V, 20); p.star(24, 24, 5, 4, C.gold); },
  "summoning-circle": (p) => { p.rune(24, 25, 15, V); p.rune(24, 25, 8, C.gold); p.spark(24, 25, 5); p.orb(24, 25, 2.2, V); },
  "detect-magic": (p) => { p.magnifier(22, 22, 1.5); p.spark(19, 18, 4); p.spark(27, 25, 3, V); },
  "disenchant-area": (p) => { p.rune(24, 24, 15, V); p.star(24, 24, 7, 6, C.steel); p.ln("M9 39 L39 9", C.red, 2.4); },
  "enchant-item": (p) => { p.sword(22, 26, 1.5, 35); p.spark(33, 12, 5); p.spark(12, 14, 3, V); p.spark(38, 30, 3, V); },
  "recall-hero": (p) => { p.helm(22, 25, 1.4, 0, C.steel, C.red); p.carrow(24, 24, 16, V, 150); },
  "call-champion": (p) => { p.helm(24, 29, 1.5, 0, C.steel, C.gold); p.rune(24, 36, 11, V); p.spark(24, 10, 5, C.gold); },
  "all-seeing": (p) => { p.eye(24, 24, 2.1, 0, C.blue); p.spark(10, 11, 3); p.spark(38, 12, 3); p.spark(24, 38, 3, V); },
  "forge-relic": (p) => { p.gem(24, 22, 1.7, V); p.ln("M10 38 H38", C.gold, 2.4); p.spark(36, 11, 4); p.spark(11, 14, 3); },
  "sever-magic": (p) => { p.orb(24, 24, 6, V); p.ln("M10 10 L38 38 M10 38 L38 10", C.steel, 2); p.ring(24, 24, 14, C.red, 1.4); },
  "call-legend": (p) => { p.sword(24, 24, 1.8, 0); p.crown(24, 10, 1.1); p.rune(24, 39, 9, V); },
  "spell-of-dominion": (p) => { p.book(24, 26, 1.8, 0, C.purple); p.crown(24, 10, 1.4); p.star(24, 27, 5, 5, C.gold); },
};

// Creature heads and extra motif shapes shared by the Nature, Sorcery and revised Life/Death motifs (batch S2).
import { C, type Pen } from "./spell-kit.ts";

/** Horse head in profile facing right, with a spiral horn. About +-11 wide, horn reaches y -19. */
export function horseHead(p: Pen, x: number, y: number, s = 1, rot = 0, coat = "#fbf6ec", mane = "#e8a0d8", horn = true): void {
  p.at(x, y, s, rot, () => {
    p.path("M-10 6 C-9 -2 -8 -6 -5 -9 L-3.5 -12.5 L-1.5 -8 C2 -8.5 6 -5 8 0 C9.5 2.5 11 4.5 10.5 7.5 C9.5 9 6 8.5 4.5 7 C3 8 2 10 1 12 L-6 12Z", coat);
    p.path("M-6 -9 C-12 -8 -13 0 -11 8 C-9 3 -9 -2 -4.5 -5 Z", mane, { sw: 0.5 });
    p.path("M-4.5 -4 C-8 -2 -9 3 -8 7 C-6 4 -5 1 -2 -1Z", mane, { sw: 0.4 });
    p.circ(2, -1.5, 1.5, "#2a1a3c", { flat: true, sw: 0 });
    p.circ(1.5, -2, 0.5, "#ffffff", { flat: true, sw: 0 });
    p.ell(8.8, 5.2, 0.9, 0.6, "#8a6a7a", { flat: true, sw: 0 });
    if (horn) {
      p.path("M0.5 -6 L5 -7.5 L9.5 -20Z", "#ffe27a", { sw: 0.6 });
      p.ln("M2.2 -9 L5.5 -10 M3.6 -12.8 L6.6 -13.4 M5.2 -16.8 L7.6 -17", "#c88a1a", 0.7, false);
    }
  });
}

/** Bear head, front view. */
export function bearHead(p: Pen, x: number, y: number, s = 1, rot = 0, c = "#8a5a34"): void {
  p.at(x, y, s, rot, () => {
    p.circ(-6.5, -6.5, 3.6, c);
    p.circ(6.5, -6.5, 3.6, c);
    p.circ(-6.5, -6.5, 1.7, "#d8a07a", { flat: true, sw: 0 });
    p.circ(6.5, -6.5, 1.7, "#d8a07a", { flat: true, sw: 0 });
    p.ell(0, 0, 9.5, 9, c);
    p.ell(0, 3.5, 4.8, 3.8, "#e2bd94");
    p.path("M-2 1.2 H2 L0 3.4Z", "#1c1018", { flat: true, sw: 0 });
    p.ln("M0 3.4 V5.5 M-2 6 Q0 7 2 6", "#1c1018", 0.6, false);
    p.circ(-4, -2.5, 1.3, "#1c1018", { flat: true, sw: 0 });
    p.circ(4, -2.5, 1.3, "#1c1018", { flat: true, sw: 0 });
    p.circ(-3.6, -2.9, 0.4, "#ffffff", { flat: true, sw: 0 });
    p.circ(4.4, -2.9, 0.4, "#ffffff", { flat: true, sw: 0 });
  });
}

export function spider(p: Pen, x: number, y: number, s = 1, rot = 0, c = "#3a2a3a"): void {
  p.at(x, y, s, rot, () => {
    for (const m of [1, -1]) {
      p.ln(`M${3 * m} -1 L${8 * m} -7 L${11 * m} -4 M${3 * m} 0 L${10 * m} -2 L${12 * m} 2 M${3 * m} 1 L${10 * m} 4 L${11 * m} 9 M${2 * m} 2.5 L${6 * m} 9 L${6 * m} 12`, c, 1);
    }
    p.ell(0, 5.5, 5, 6, c);
    p.circ(0, -2, 3.4, c);
    p.circ(-1.2, -2.8, 0.8, "#ff4a3a", { flat: true, sw: 0 });
    p.circ(1.2, -2.8, 0.8, "#ff4a3a", { flat: true, sw: 0 });
    p.path("M0 3 L-2 6 L0 10 L2 6Z", "#c83a3a", { flat: true, sw: 0 });
  });
}

export function rock(p: Pen, x: number, y: number, s = 1, rot = 0, c = "#9a948a"): void {
  p.at(x, y, s, rot, () => {
    p.path("M-9 6 L-7 -3 L-2 -9 L5 -8 L9 -1 L8 7 L0 9Z", c);
    p.path("M-2 -9 L5 -8 L9 -1 L2 0Z", "#ffffff", { flat: true, sw: 0, op: 0.28 });
    p.ln("M-7 -3 L-1 1 L0 9 M-1 1 L2 0", "#4a463e", 0.6, false);
  });
}

export function mountain(p: Pen, x: number, y: number, s = 1, c = "#8a8478"): void {
  p.at(x, y, s, 0, () => {
    p.path("M-12 9 L-3 -8 L1 -2 L5 -9 L12 9Z", c);
    p.path("M-3 -8 L-6.2 -2.2 L-4 -3.4 L-2.6 -1.6 L-0.4 -3.4 L1 -2Z", "#ffffff", { flat: true, sw: 0 });
    p.path("M5 -9 L2.4 -3.8 L4 -4.6 L5.2 -3 L7.4 -4.4Z", "#ffffff", { flat: true, sw: 0 });
  });
}

export function snow(p: Pen, x: number, y: number, s = 1, c = "#e8f8ff"): void {
  p.at(x, y, s, 0, () => {
    for (let i = 0; i < 3; i++) p.at(0, 0, 1, i * 60, () => p.ln("M0 -9.5 V9.5 M-3 -6.5 L0 -4 L3 -6.5 M-3 6.5 L0 4 L3 6.5", c, 1.3));
  });
}

export function boot(p: Pen, x: number, y: number, s = 1, rot = 0, c = C.brown): void {
  p.at(x, y, s, rot, () => {
    p.path("M-4 -10 H3 V1 C3 3 6 3.5 9 5.5 C10.5 6.5 10 9 8 9 H-6 C-7 9 -7 8 -7 7 V-8 Z", c);
    p.rect(-4.5, -10.5, 8, 3, "#d8c8a0", { rx: 1 });
    p.ln("M-7 7 H9.5", "#3a2418", 1.2, false);
  });
}

export function tree(p: Pen, x: number, y: number, s = 1, c = C.green): void {
  p.at(x, y, s, 0, () => {
    p.path("M-1.8 10 L-1.2 1 L1.2 1 L1.8 10Z", C.brown);
    p.circ(-4.5, -1, 5.5, C.greenD);
    p.circ(4.5, -1, 5.5, C.greenD);
    p.circ(0, -5.5, 6.5, c);
    p.circ(-1.8, -7.2, 2.2, "#ffffff", { flat: true, sw: 0, op: 0.25 });
  });
}

export function fist(p: Pen, x: number, y: number, s = 1, rot = 0, c = C.skin): void {
  p.at(x, y, s, rot, () => {
    p.path("M-7 8 V-1 C-7 -4 -5 -5 -3 -5 C-2 -7 2 -7 3 -5 C5 -6 8 -5 8 -2 V8 C8 10 -7 10 -7 8Z", c);
    p.ln("M-2 -4.8 V1 M3 -5 V1 M-7 1 H8", "#7a4a2c", 0.6, false);
    p.path("M-7 2 C-11 2 -11 7 -7 7Z", c);
  });
}

export function clock(p: Pen, x: number, y: number, s = 1, c = C.gold): void {
  p.at(x, y, s, 0, () => {
    p.circ(0, 0, 10, c);
    p.circ(0, 0, 7.6, "#f4ecd4", { sw: 0.4 });
    p.ln("M0 -6 V-4.2 M6 0 H4.2 M0 6 V4.2 M-6 0 H-4.2", "#5a4a30", 0.8, false);
    p.ln("M0 0 V-5 M0 0 L3.6 2.4", "#2a1a3c", 1.1, false);
  });
}

export function brain(p: Pen, x: number, y: number, s = 1, c = "#f0a0c0"): void {
  p.at(x, y, s, 0, () => {
    p.path("M-9 0 C-10 -6 -5 -9 -1 -8 C3 -10 9 -7 9 -1 C11 3 8 8 3 7 C1 9 -4 9 -5 6 C-9 6 -11 2 -9 0Z", c);
    p.ln("M0 -8 V7 M-5 -3 Q-3 -1 -1 -3 M2 -3 Q5 -1 7 -3 M-6 2 Q-3 4 -1 2 M2 3 Q5 5 7 3", "#b06a88", 0.7, false);
  });
}

export function lock(p: Pen, x: number, y: number, s = 1, c = C.gold): void {
  p.at(x, y, s, 0, () => {
    p.d.add(`<path d="M-5 -1 V-5 C-5 -11 5 -11 5 -5 V-1" fill="none" stroke="#2a1a3c" stroke-width="3.6"/><path d="M-5 -1 V-5 C-5 -11 5 -11 5 -5 V-1" fill="none" stroke="#c8d0e0" stroke-width="2"/>`);
    p.rect(-8, -1, 16, 12, c, { rx: 2 });
    p.circ(0, 4, 1.7, "#3a2a10", { flat: true, sw: 0 });
    p.rect(-0.7, 4, 1.4, 4, "#3a2a10", { flat: true, sw: 0 });
  });
}

/** A wolf's head, front view. */
export function wolfHead(p: Pen, x: number, y: number, s = 1, c = "#8a80b0"): void {
  p.at(x, y, s, 0, () => {
    p.path("M-9 -11 L-4 -6 H4 L9 -11 L9.6 -1 L12 3 L7.6 4.4 L3.4 10.5 H-3.4 L-7.6 4.4 L-12 3 L-9.6 -1Z", c);
    p.path("M-7.6 -7.6 L-4.8 -4.6 L-7.4 -2.6Z M7.6 -7.6 L4.8 -4.6 L7.4 -2.6Z", "#3a2858", { flat: true, sw: 0 });
    p.path("M0 -3 L3.2 3 L2.6 9.4 H-2.6 L-3.2 3Z", "#d8d0ec", { sw: 0.4 });
    p.path("M-2 5.6 H2 L0 8Z", "#1c1018", { flat: true, sw: 0 });
    p.path("M-7 -0.6 L-2.8 1.4 L-5.4 2.4Z M7 -0.6 L2.8 1.4 L5.4 2.4Z", C.fireY, { flat: true, sw: 0 });
  });
}

/** An ear of wheat, bent over at the top. */
export function ear(p: Pen, x: number, y: number, s = 1, rot = 0, c = C.gold): void {
  p.at(x, y, s, rot, () => {
    p.ln("M0 11 C0 4 -0.4 0 0 -4", "#a8903a", 1.3, false);
    for (let i = 0; i < 4; i++) for (const m of [-1, 1]) p.at(m * 1.9, -5 + i * 3, 1, m * 28, () => p.path("M0 -2.8 C1.9 -1 1.9 1.4 0 2.8 C-1.9 1.4 -1.9 -1 0 -2.8Z", c, { sw: 0.3 }));
    p.path("M0 -11 C1.8 -9 1.8 -7 0 -5.6 C-1.8 -7 -1.8 -9 0 -11Z", c, { sw: 0.3 });
  });
}

/** A solid little person. */
export function person(p: Pen, x: number, y: number, s = 1, c = "#ffffff"): void {
  p.at(x, y, s, 0, () => { p.path("M-7 10 V4 C-7 -1 -4 -2.6 0 -2.6 C4 -2.6 7 -1 7 4 V10Z", c); p.circ(0, -6.2, 3.8, c); });
}

/** A short ghostly figure outline used for invisibility spells. */
export function ghostFigure(p: Pen, x: number, y: number, s = 1, c = "#dff0ff"): void {
  p.at(x, y, s, 0, () => {
    p.d.add(`<path d="M0 -10 C-3.4 -10 -4.6 -6 -3 -3.6 C-6 -2.5 -8 0 -8 4 V10 H8 V4 C8 0 6 -2.5 3 -3.6 C4.6 -6 3.4 -10 0 -10Z" fill="${c}" fill-opacity="0.22" stroke="${c}" stroke-width="1.2" stroke-dasharray="2.6 2.2"/>`);
  });
}

/** Dragon head in profile facing right. */
export function dragonHead(p: Pen, x: number, y: number, s = 1, rot = 0, c = "#4aa860", horn = C.bone, eye = C.fireY): void {
  p.at(x, y, s, rot, () => {
    p.path("M-4 -5 C-8 -10 -11 -10 -13 -6 C-10 -7.5 -8 -5 -6 -2Z", horn);
    p.path("M-9 4 C-8 -3 -3 -6 2 -6 C6 -6 9 -3 10.5 -1 V1 C8.5 1 7.5 1.5 6.5 2.5 L7.5 3.5 C5.5 5.5 0 6.5 -3 6.5 C-5 7.5 -7 9 -10 10Z", c);
    p.path("M-9 4 C-8 -3 -3 -6 2 -6 C-4 -3 -6 0 -9 4Z", "#ffffff", { flat: true, sw: 0, op: 0.22 });
    p.path("M4.5 2.4 L5.3 5 L6.5 2.6 M7.4 1.6 L8 4 L9 1.4", C.white, { flat: true, sw: 0.3 });
    p.circ(0.5, -2.2, 1.7, eye, { sw: 0.4 });
    p.ell(0.5, -2.2, 0.5, 1.3, "#1c1018", { flat: true, sw: 0 });
    p.ell(9, -1.5, 0.8, 0.5, "#1c1018", { flat: true, sw: 0 });
  });
}

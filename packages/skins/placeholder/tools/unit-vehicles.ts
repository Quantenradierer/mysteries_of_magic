// Generic vehicle figures: siege engine and ships (48x48, facing right).
import { INK, mix, n, shadow, type Doc } from "./figure-kit.ts";
import { MET } from "./unit-parts.ts";

function foam(d: Doc, y = 41): void {
  d.add(`<ellipse cx="24" cy="${y}" rx="21" ry="3.4" fill="#4a86a8" opacity="0.45"/>`);
  d.add(`<path d="M5 ${y} q3 -2 6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t4 0" stroke="#e8f6ff" stroke-width="0.9" fill="none" opacity="0.85"/>`);
}

function hull(d: Doc, x0: number, x1: number, top: number, col: string): void {
  d.shape("path", `d="M${n(x0)} ${top} L${n(x1 + 3)} ${top - 2.4} Q${n(x1 - 1)} ${top + 7} ${n(x1 - 6)} ${top + 8} L${n(x0 + 6)} ${top + 8} Q${n(x0 - 1)} ${top + 6} ${n(x0)} ${top} Z"`, col, { dir: [0, 0, 0.3, 1] });
  d.add(`<path d="M${n(x0 + 1)} ${top + 3} L${n(x1)} ${top + 2}" stroke="${mix(col, INK, 0.5)}" stroke-width="0.5"/>`);
  d.add(`<path d="M${n(x0)} ${top} L${n(x1 + 3)} ${top - 2.4}" stroke="${MET.gold}" stroke-width="0.9"/>`);
}

function sail(d: Doc, mx: number, top: number, bot: number, w: number, col: string): void {
  d.add(`<path d="M${mx} ${top - 2} L${mx} ${bot}" stroke="#4a3018" stroke-width="1.1"/>`);
  d.shape("path", `d="M${mx + 0.6} ${top} Q${mx + w * 1.1} ${(top + bot) / 2} ${mx + 0.6} ${bot - 2} Z"`, col, { dir: [0, 0, 1, 0.4] });
}

export function catapult(d: Doc): void {
  shadow(d, 24, 42.4, 17, 2);
  d.shape("path", `d="M6 38 L42 38 L40 34 L8 34 Z"`, MET.wood, { sw: 0.7 });
  for (const x of [13, 33]) {
    d.shape("circle", `cx="${x}" cy="38.4" r="4.6"`, MET.wood, { sw: 0.7 });
    d.add(`<circle cx="${x}" cy="38.4" r="3" fill="none" stroke="${MET.dark}" stroke-width="0.6"/><circle cx="${x}" cy="38.4" r="1" fill="${MET.dark}"/>`);
  }
  d.shape("path", `d="M10 34 L20 18 L24 18 L20 34 Z"`, "#a0703a", { sw: 0.6 });
  d.shape("path", `d="M24 34 L28 18 L32 18 L34 34 Z"`, "#a0703a", { sw: 0.6 });
  d.add(`<path d="M20 20 L32 20" stroke="${MET.dark}" stroke-width="1.6"/>`);
  d.add(`<path d="M26 20 L10 8" stroke="#6e4a2a" stroke-width="2.2" stroke-linecap="round"/>`);
  d.add(`<path d="M10 8 L8 12 L14 11" stroke="#4a3018" stroke-width="0.9" fill="none"/>`);
  d.shape("circle", `cx="7.4" cy="13.4" r="3"`, "#7a7a82", { sw: 0.6 });
  d.add(`<path d="M26 20 L38 14" stroke="#5a3a1c" stroke-width="1.6" stroke-linecap="round"/>`);
  d.shape("rect", `x="36" y="10.4" width="6" height="5" rx="1"`, MET.leather, { sw: 0.6 });
  d.add(`<path d="M30 20 L40 32" stroke="#d8c898" stroke-width="0.5"/>`);
}

export function trireme(d: Doc): void {
  shadow(d, 24, 42, 20, 1.6, 0.18);
  foam(d, 41);
  hull(d, 4, 40, 28, "#9a5e32");
  d.shape("path", `d="M42 25 Q47 24 46.6 20 Q43 22 41.4 24 Z"`, MET.gold, { sw: 0.5 });
  for (let i = 0; i < 5; i++) {
    const x = 11 + i * 6;
    d.add(`<path d="M${x} 31 L${x - 4} 40" stroke="#5a3a1c" stroke-width="0.9" stroke-linecap="round"/>`);
    d.shape("circle", `cx="${x}" cy="31" r="1.1"`, MET.red, { sw: 0.4 });
  }
  sail(d, 22, 8, 26, 12, "#f0e4c0");
  d.add(`<path d="M22 14 L32 14.6" stroke="${MET.red}" stroke-width="1.4"/>`);
  d.add(`<path d="M22 4 L28 6 L22 8 Z" fill="${MET.red}"/>`);
}

export function galley(d: Doc): void {
  shadow(d, 24, 42, 20, 1.6, 0.18);
  foam(d, 41);
  hull(d, 3, 41, 27, "#7a4a2a");
  d.shape("rect", `x="30" y="20" width="9" height="7" rx="1"`, "#a8703a", { sw: 0.6 });
  d.add(`<path d="M30 22.4 L39 22.4" stroke="#4a3018" stroke-width="0.5"/>`);
  d.shape("rect", `x="6" y="22" width="6" height="5" rx="1"`, "#a8703a", { sw: 0.6 });
  sail(d, 21, 7, 25, 13, "#c8483a");
  d.add(`<path d="M21 5 L21 2 L27 3.4 L21 5" fill="#f2c24a"/>`);
  for (const x of [14, 20, 26]) d.shape("circle", `cx="${x}" cy="32.4" r="1.2"`, "#2a2a30", { sw: 0.4 });
}

export function warship(d: Doc): void {
  shadow(d, 24, 42, 21, 1.6, 0.2);
  foam(d, 41.4);
  hull(d, 2, 42, 26, "#4a3a34");
  d.add(`<path d="M3 28 L41 26.6" stroke="${MET.gold}" stroke-width="0.7"/>`);
  d.shape("rect", `x="3" y="19" width="7" height="7" rx="1"`, "#6a5046", { sw: 0.6 });
  sail(d, 17, 6, 22, 10, "#e8dcc0");
  sail(d, 30, 8, 24, 10, "#e8dcc0");
  d.add(`<path d="M17 4 L24 5.6 L17 7.4 Z" fill="${MET.red}"/><path d="M30 6 L36 7.4 L30 9 Z" fill="${MET.red}"/>`);
  for (const x of [11, 18, 25, 32]) d.shape("circle", `cx="${x}" cy="31.6" r="1.3"`, "#1c1c22", { sw: 0.4 });
  d.add(`<path d="M42 24 L47 21" stroke="#5a3a1c" stroke-width="1.2" stroke-linecap="round"/>`);
}

export const VEHICLES: Record<string, (d: Doc) => void> = { catapult, trireme, galley, warship };

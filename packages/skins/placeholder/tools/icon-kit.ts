// Icon kit for buildings, wizardTraits, race emblems, resources and level badges (batch B).
// Same 48 x 48 canvas, top-left light and soft shadow pass as the spell icons; extra motif shapes live on `Pen2`.
import { Doc, INK, mix, n } from "./figure-kit.ts";
import { C, Pen } from "./spell-kit.ts";

export { C, Pen, mix, INK, n, Doc };

export interface Look {
  shape: "square" | "round" | "shield" | "disc";
  rim: string;
  inner: string;
  edge: string;
  glow: string;
}

/** Extra shapes on top of the spell kit's. Local coordinates are +-10 like the spell motifs. */
export class Pen2 extends Pen {
  anvil(x: number, y: number, s = 1): void {
    this.at(x, y, s, 0, () => {
      this.path("M-10 -6 H8 C10 -6 11 -4 8.5 -2 C6 -1 4 0 4 2 V5 H7 V9 H-7 V5 H-4 V2 C-4 0 -8 -1 -10 -6Z", C.steelD);
      this.ln("M-8.5 -5 H7", "#ffffff", 0.5, false);
    });
  }
  hammer(x: number, y: number, s = 1, rot = 0, head = C.steel): void {
    this.at(x, y, s, rot, () => {
      this.rect(-1.2, -4, 2.4, 14, C.brown, { rx: 0.8 });
      this.rect(-6.5, -9, 13, 6.5, head, { rx: 1.2 });
      this.ln("M-5 -7.5 H5", "#ffffff", 0.5, false);
    });
  }
  pick(x: number, y: number, s = 1, rot = 0): void {
    this.at(x, y, s, rot, () => {
      this.rect(-1.2, -5, 2.4, 16, C.brown, { rx: 0.8 });
      this.path("M-10 -3 C-8 -9 8 -9 10 -3 C6 -6 3 -6 0 -6.5 C-3 -6 -6 -6 -10 -3Z", C.steel);
    });
  }
  axe(x: number, y: number, s = 1, rot = 0, c = C.steel): void {
    this.at(x, y, s, rot, () => {
      this.rect(-1.1, -9, 2.2, 20, C.brown, { rx: 0.8 });
      this.path("M1 -9 C8 -10 11 -6 10 0 C11 5 8 8 1 7 C4 3 4 -4 1 -9Z", c);
      this.ln("M5 -5 C7 -2 7 2 5 4", "#ffffff", 0.5, false);
    });
  }
  gear(x: number, y: number, s = 1, c = C.steel): void {
    this.at(x, y, s, 0, () => {
      for (let i = 0; i < 8; i++) this.at(0, 0, 1, i * 45, () => this.rect(-2, -10, 4, 5, c, { rx: 0.5, sw: 0.5 }));
      this.circ(0, 0, 7.6, c);
      this.circ(0, 0, 3, "#2a2438", { flat: true, sw: 0 });
    });
  }
  boat(x: number, y: number, s = 1, sail = C.white, hull = C.brown): void {
    this.at(x, y, s, 0, () => {
      this.rect(-0.8, -10, 1.6, 15, "#5a3a22", { rx: 0.5, sw: 0.4 });
      this.path("M1.8 -9 C8 -6 9 -1 9 2.5 H1.8Z", sail);
      this.path("M-2 -7 C-5 -4 -6.5 -1 -7 2.5 H-2Z", mix(sail, "#c8b890", 0.4));
      this.path("M-10 4 H10 C9 8 6 10 3 10 H-3 C-6 10 -9 8 -10 4Z", hull);
    });
  }
  waves(x: number, y: number, s = 1, c = C.blue): void {
    this.at(x, y, s, 0, () => this.ln("M-11 0 Q-8.5 -3 -6 0 T-1 0 T4 0 T9 0", c, 1.5));
  }
  anchor(x: number, y: number, s = 1, c = C.steel): void {
    this.at(x, y, s, 0, () => {
      this.ln("M0 -6 V9 M-4.5 -2.5 H4.5 M-9 3 C-8 8 -3 10 0 9 C3 10 8 8 9 3", c, 1.8);
      this.ring(0, -8, 2.2, c, 1.3);
    });
  }
  horse(x: number, y: number, s = 1, c = C.brown): void {
    this.at(x, y, s, 0, () => {
      this.path("M-6 10 L-4 2 C-6 -1 -6 -6 -2 -9 L-3 -11.5 L0.5 -9.5 C5 -9.5 9 -5 9.5 -1 L10 3 C9 4 7.5 3.5 7 2 C6 3 4.5 3 3.5 2.5 C2 4.5 1 7 1.5 10Z", c);
      this.path("M-2 -9 C-5 -6 -7 -2 -7 2 C-4 -1 -2 -4 -1 -6Z", mix(c, "#2a1810", 0.55), { sw: 0.4 });
      this.circ(4.5, -3.5, 0.9, "#10101c", { flat: true, sw: 0 });
      this.ell(8.6, 1, 0.5, 0.8, "#10101c", { flat: true, sw: 0 });
    });
  }
  scales(x: number, y: number, s = 1, c = C.gold): void {
    this.at(x, y, s, 0, () => {
      this.ln("M0 -9 V8 M-8 -6 H8 M-4 8 H4", c, 1.6);
      for (const m of [-1, 1]) {
        this.ln(`M${8 * m} -6 L${4.8 * m} 1 M${8 * m} -6 L${11.2 * m} 1`, "#d8d0b8", 0.6, false);
        this.path(`M${4 * m} 1 H${12 * m} C${12 * m} 6 ${4 * m} 6 ${4 * m} 1Z`, c, { sw: 0.5 });
      }
    });
  }
  coin(x: number, y: number, r = 5, c = C.gold): void {
    this.circ(x, y, r, c);
    this.circ(x, y, r * 0.66, mix(c, "#ffffff", 0.18), { sw: 0.4, line: mix(c, INK, 0.45) });
    this.ln(`M${n(x - r * 0.18)} ${n(y - r * 0.38)} H${n(x + r * 0.18)} M${n(x)} ${n(y - r * 0.38)} V${n(y + r * 0.38)}`, mix(c, INK, 0.45), r * 0.18, false);
  }
  flask(x: number, y: number, s = 1, liquid = C.green, rot = 0): void {
    this.at(x, y, s, rot, () => {
      this.path("M-2.5 -10 H2.5 V-4 L8 7 C9 9.5 7.5 10.5 6 10.5 H-6 C-7.5 10.5 -9 9.5 -8 7 L-2.5 -4Z", "#d6ecf6", { op: 0.92 });
      this.path("M-5.6 2 H5.6 L8 7 C9 9.5 7.5 10.5 6 10.5 H-6 C-7.5 10.5 -9 9.5 -8 7Z", liquid, { sw: 0.4 });
      this.circ(-1.5, 5.5, 1, "#ffffff", { flat: true, sw: 0, op: 0.7 });
      this.rect(-3.4, -11.5, 6.8, 2.2, C.brown, { rx: 0.8, sw: 0.4 });
    });
  }
  hat(x: number, y: number, s = 1, rot = 0, c = C.blueD, band = C.gold): void {
    this.at(x, y, s, rot, () => {
      this.path("M-11 7 C-6 5 6 5 11 7 C6 10 -6 10 -11 7Z", c);
      this.path("M-6 6 C-5 -2 -2 -7 5 -11 C3 -6 4 0 6 6Z", c);
      this.path("M-5.8 4.2 C-2 5.2 3 5.2 5.8 4.2 L6 6 C3 6.8 -3 6.8 -6 6Z", band, { sw: 0.3 });
    });
  }
  cap(x: number, y: number, s = 1, c = "#2c2a48"): void {
    this.at(x, y, s, 0, () => {
      this.path("M-6 1 V6 C-3 8.5 3 8.5 6 6 V1Z", mix(c, "#000000", 0.2));
      this.path("M0 -7 L11 -2 L0 3 L-11 -2Z", c);
      this.ln("M8.5 -1 V7", C.gold, 0.8, false);
      this.circ(8.5, 8, 1.3, C.gold, { sw: 0.3 });
    });
  }
  tree(x: number, y: number, s = 1, c = C.green): void {
    this.at(x, y, s, 0, () => {
      this.path("M-1.8 10 L-1.2 2 H1.2 L1.8 10Z", C.brown, { sw: 0.4 });
      this.circ(0, -3, 7.5, c);
      this.circ(-4.5, 1, 4.6, mix(c, "#000000", 0.12));
      this.circ(4.5, 1, 4.6, mix(c, "#000000", 0.12));
      this.circ(-2, -5, 2.4, mix(c, "#ffffff", 0.3), { flat: true, sw: 0, op: 0.8 });
    });
  }
  wheat(x: number, y: number, s = 1, rot = 0, c = C.gold): void {
    this.at(x, y, s, rot, () => {
      this.ln("M0 10 V-6", "#9a8a3a", 0.9, false);
      for (let i = 0; i < 4; i++) {
        this.at(-2.2, -6 + i * 3, 1, -28, () => this.path("M0 -2.4 C1.4 -1 1.4 1 0 2.4 C-1.4 1 -1.4 -1 0 -2.4Z", c, { sw: 0.3 }));
        this.at(2.2, -6 + i * 3, 1, 28, () => this.path("M0 -2.4 C1.4 -1 1.4 1 0 2.4 C-1.4 1 -1.4 -1 0 -2.4Z", c, { sw: 0.3 }));
      }
      this.at(0, -9, 1, 0, () => this.path("M0 -2.4 C1.4 -1 1.4 1 0 2.4 C-1.4 1 -1.4 -1 0 -2.4Z", c, { sw: 0.3 }));
    });
  }
  /** A pitched-roof building: wall, roof, door. `w` is the half width. */
  house(x: number, y: number, s = 1, wall = "#d8c49a", roof = C.red, w = 8.5, door: string | null = C.brown): void {
    this.at(x, y, s, 0, () => {
      this.rect(-w, -1, w * 2, 11, wall, { rx: 0.4 });
      this.path(`M${n(-w - 1.8)} -0.5 L0 -9.5 L${n(w + 1.8)} -0.5Z`, roof);
      if (door !== null) this.path("M-2 10 V5 C-2 2.5 2 2.5 2 5 V10Z", door, { sw: 0.4 });
    });
  }
  /** Greek columns with a pediment; `cols` columns. */
  columns(x: number, y: number, s = 1, cols = 4, c = "#efe6d0", roof = "#d8cdb0"): void {
    this.at(x, y, s, 0, () => {
      this.path("M-11 -3 L0 -10 L11 -3Z", roof);
      this.rect(-10, -3, 20, 2, roof, { sw: 0.4 });
      for (let i = 0; i < cols; i++) this.rect(-8.6 + (i * 17.2) / (cols - 1) - 1.1, -1, 2.2, 10, c, { sw: 0.4 });
      this.rect(-11, 9, 22, 2, roof, { sw: 0.4 });
    });
  }
  ball(x: number, y: number, s = 1, c = C.violet): void {
    this.at(x, y, s, 0, () => {
      this.path("M-5 10 L-3 5 H3 L5 10Z", C.goldD, { sw: 0.5 });
      this.orb(0, -1.5, 6.5, c);
    });
  }
  spider(x: number, y: number, s = 1, c = "#3a2a4a"): void {
    this.at(x, y, s, 0, () => {
      for (const m of [-1, 1]) for (const [a, b] of [[-7, -7], [-9, -2], [-9, 3], [-7, 8]] as const) this.ln(`M0 1 L${m * 5} ${b - 3} L${m * -a * 1.2} ${b}`, "#6a5a8a", 0.9, false);
      this.ell(0, 3.5, 4.6, 5.6, c);
      this.circ(0, -3.5, 3.2, c);
      this.circ(-1.2, -4, 0.8, "#ff4a5a", { flat: true, sw: 0 });
      this.circ(1.2, -4, 0.8, "#ff4a5a", { flat: true, sw: 0 });
      this.path("M-1.5 2 L0 6.5 L1.5 2Z", "#c82a3a", { flat: true, sw: 0 });
    });
  }
  insect(x: number, y: number, s = 1, c = "#7a3a2a"): void {
    this.at(x, y, s, 0, () => {
      for (const m of [-1, 1]) {
        this.ln(`M${m * 3} -1 L${m * 8} -5 M${m * 3} 2 L${m * 9} 3 M${m * 3} 5 L${m * 8} 9 M${m * 1.5} -7 Q${m * 3} -10.5 ${m * 7} -10`, "#4a2a1c", 0.9, false);
      }
      this.ell(0, 4, 4.8, 6, c);
      this.ell(0, -3.5, 3.2, 3, mix(c, "#ffffff", 0.1));
      this.ln("M0 -1 V10", mix(c, "#000000", 0.4), 0.5, false);
      this.circ(-1.3, -4, 0.8, "#ffe05a", { flat: true, sw: 0 });
      this.circ(1.3, -4, 0.8, "#ffe05a", { flat: true, sw: 0 });
    });
  }
  pawprint(x: number, y: number, s = 1, c = "#7a4a2a"): void {
    this.at(x, y, s, 0, () => {
      this.path("M-5 6.5 C-6.5 2 -3 0 0 0 C3 0 6.5 2 5 6.5 C4 9 -4 9 -5 6.5Z", c);
      for (const [cx, cy, r] of [[-7, -2, 2.2], [-2.6, -6, 2.4], [2.6, -6, 2.4], [7, -2, 2.2]] as const) this.ell(cx, cy, r * 0.9, r * 1.2, c, { sw: 0.5 });
    });
  }
  tusks(x: number, y: number, s = 1): void {
    this.at(x, y, s, 0, () => {
      this.face(0, -1, 1, "#6ea04a", "#ffe9a0", false);
      this.path("M-5 2 C-8 3 -8.5 -2 -7.5 -6 C-5.5 -3 -5 0 -5 2Z", C.bone, { sw: 0.4 });
      this.path("M5 2 C8 3 8.5 -2 7.5 -6 C5.5 -3 5 0 5 2Z", C.bone, { sw: 0.4 });
      this.ln("M-2.6 5 H2.6", "#10101c", 0.9, false);
    });
  }
  club(x: number, y: number, s = 1, rot = 0): void {
    this.at(x, y, s, rot, () => {
      this.path("M-1.8 10 L-1.5 0 C-6 -2 -7 -10 0 -11 C7 -10 6 -2 1.5 0 L1.8 10Z", C.brown);
      for (const [cx, cy] of [[-3.5, -6], [3.5, -6], [0, -9.5], [0, -3]] as const) this.circ(cx, cy, 0.9, C.steel, { sw: 0.3 });
    });
  }
  eyeSlit(x: number, y: number, s = 1, c = "#c8e04a"): void {
    this.at(x, y, s, 0, () => {
      this.path("M-10 0 C-5 -7 5 -7 10 0 C5 7 -5 7 -10 0Z", c);
      this.ell(0, 0, 2, 5.4, "#10101c", { flat: true, sw: 0 });
      this.circ(-2.4, -2.2, 0.9, "#ffffff", { flat: true, sw: 0, op: 0.8 });
    });
  }
  tent(x: number, y: number, s = 1, c = "#e0b060"): void {
    this.at(x, y, s, 0, () => {
      this.path("M-11 10 L0 -9 L11 10Z", c);
      this.path("M0 -9 L-3.5 10 H3.5Z", "#5a3a22", { sw: 0.4 });
      this.path("M0 -9 L11 10 H4 Z", mix(c, "#000000", 0.2), { flat: true, sw: 0, op: 0.4 });
      this.ln("M0 -9 V-12", C.brown, 0.8, false);
    });
  }
  fist(x: number, y: number, s = 1, rot = 0, c = "#e8b890"): void {
    this.at(x, y, s, rot, () => {
      this.path("M-7 -6 C-7 -9 7 -9 7 -6 L8 3 C8 8 3 10 0 10 C-5 10 -8 8 -8 3Z", c);
      this.ln("M-3.5 -8 V-1 M0 -8.5 V-1 M3.5 -8 V-1", mix(c, "#6a3a1a", 0.5), 0.6, false);
      this.path("M-8 1 C-11 -1 -11 4 -7 5Z", c, { sw: 0.5 });
    });
  }
  lizHead(x: number, y: number, s = 1, c = "#5aa04a"): void {
    this.at(x, y, s, 0, () => {
      this.path("M-8 -2 C-8 -9 -2 -10 2 -9 C8 -8 11 -3 10 1 C9 4 4 5 0 4 C-3 6 -7 6 -8 2Z", c);
      this.path("M-4 -9 L-5 -13 L-1 -10Z M0 -10 L0.5 -14 L3 -9.5Z", mix(c, "#e8c04a", 0.4), { sw: 0.4 });
      this.eyeSlit(3, -3, 0.32, "#f0d84a");
      this.ln("M2 3 H9", "#2a3a1a", 0.7, false);
    });
  }
  moonStar(x: number, y: number, s = 1): void {
    this.at(x, y, s, 0, () => {
      this.moon(0, 0, 1, 0, C.bone);
      this.star(4, 0, 3.2, 5, C.gold);
    });
  }
  /** Chevron stripes for rank badges. */
  chevron(x: number, y: number, w: number, c: string): void {
    this.path(`M${n(x - w)} ${n(y + 2.2)} L${n(x)} ${n(y - 2.2)} L${n(x + w)} ${n(y + 2.2)} L${n(x + w)} ${n(y + 5)} L${n(x)} ${n(y + 0.6)} L${n(x - w)} ${n(y + 5)}Z`, c, { sw: 0.5 });
  }
}

/** Frame path for a look (full 48 box). */
function outline(shape: Look["shape"], inset: number): string {
  const a = 1 + inset;
  const b = 47 - inset;
  if (shape === "square") return `M${a + 8} ${a}H${b - 8}Q${b} ${a} ${b} ${a + 8}V${b - 8}Q${b} ${b} ${b - 8} ${b}H${a + 8}Q${a} ${b} ${a} ${b - 8}V${a + 8}Q${a} ${a} ${a + 8} ${a}Z`;
  if (shape === "shield") return `M${a + 1} ${a + 1}H${b - 1}V${24 - inset * 0.3}C${b - 1} ${36 - inset * 0.6} ${30} ${43 - inset * 0.4} 24 ${b}C18 ${43 - inset * 0.4} ${a + 1} ${36 - inset * 0.6} ${a + 1} ${24 - inset * 0.3}Z`;
  const r = 23 - inset;
  return `M${24 - r} 24A${r} ${r} 0 1 0 ${24 + r} 24A${r} ${r} 0 1 0 ${24 - r} 24Z`;
}

/** One framed icon: frame, glow, soft shadow of the motif, motif. */
export function framed(id: string, look: Look, motif: (p: Pen2) => void, prefix = "i"): string {
  const d = new Doc(`${prefix}${id.replace(/[^a-z0-9]/g, "").slice(0, 10)}${(id.length * 17) % 97}-`, true);
  const p = new Pen2(d);
  const rimD = mix(look.rim, "#14101c", 0.55);
  const big = look.shape === "disc";
  d.add(`<path d="${outline(look.shape, 0)}" transform="translate(0.6 1.6)" fill="#000" opacity="0.28"/>`);
  d.add(`<path d="${outline(look.shape, 0)}" fill="${d.tone(look.rim, [0, 0, 1, 1])}" stroke="${rimD}" stroke-width="0.8"/>`);
  d.add(`<path d="${outline(look.shape, big ? 2 : 3.2)}" fill="${d.rad([[0, look.inner], [1, look.edge]], 0.42, 0.38, 0.8)}" stroke="${mix(look.rim, "#14101c", 0.35)}" stroke-width="0.7"/>`);
  d.add(`<path d="M7 11 C8 7 11 5 16 5 H30 C22 7 14 9 7 11Z" fill="#ffffff" opacity="0.2"/>`);
  p.halo(24, 24, 17, look.glow, 0.5);
  const before = d.body;
  d.body = "";
  motif(p);
  const motifSvg = d.body;
  d.body = before;
  const shade = motifSvg.replace(/<[^>]*data-g="1"[^>]*\/>/g, "").replace(/(fill|stroke)="(?!none)[^"]*"/g, `$1="#0c0618"`);
  d.add(`<g transform="translate(1.1 1.5)" opacity="0.3">${shade}</g>`);
  d.add(motifSvg);
  return d.svg(id);
}

// Spell icon kit (batch S1): realm frames, a soft shadow pass and the shared motif shapes.
// Icons are authored in a 48 x 48 viewBox, light from the top left. Motif shapes are drawn around (0,0), about +-10 wide.
import { Doc, INK, mix, n } from "./figure-kit.ts";

export type RealmId = "arcane" | "life" | "death" | "chaos" | "nature" | "sorcery";

interface Frame {
  rim: string; // frame metal
  rimDark: string;
  inner: string; // interior centre colour
  edge: string; // interior edge colour
  glow: string; // halo colour behind the motif
}
export const FRAMES: Record<RealmId, Frame> = {
  arcane: { rim: "#c6ccd8", rimDark: "#5c6478", inner: "#7d85a0", edge: "#363c56", glow: "#e0a0ff" },
  life: { rim: "#f2cf6a", rimDark: "#a8802a", inner: "#fff4cf", edge: "#e2c37a", glow: "#fff2b0" },
  death: { rim: "#7a5aa8", rimDark: "#2a1844", inner: "#4a3070", edge: "#160c26", glow: "#b080f0" },
  chaos: { rim: "#ff8a38", rimDark: "#7a2410", inner: "#9a3418", edge: "#3a120c", glow: "#ff9a40" },
  nature: { rim: "#7ccf5a", rimDark: "#245a22", inner: "#4f9a3c", edge: "#143c1a", glow: "#d6ff9a" },
  sorcery: { rim: "#5aa8f0", rimDark: "#1c3f80", inner: "#3a74c8", edge: "#0f2352", glow: "#9fd8ff" },
};

export const C = {
  bone: "#ece4cc",
  steel: "#aab6cc",
  steelD: "#6d7a92",
  gold: "#f0be30",
  goldD: "#b07a14",
  fire: "#ff7a1a",
  fireY: "#ffd24a",
  fireR: "#e03a1a",
  purple: "#8a50c8",
  violet: "#c08cff",
  dark: "#2c1a44",
  green: "#6cc04e",
  greenD: "#3c8030",
  blue: "#5aa8f0",
  blueD: "#2f6cb8",
  red: "#d83a2a",
  white: "#fff8e8",
  brown: "#8a5a34",
  stone: "#9a96a0",
  ice: "#bfe8ff",
  skin: "#e8b890",
};

/** Draws motif shapes into a Doc. */
export class Pen {
  d: Doc;
  constructor(d: Doc) {
    this.d = d;
  }
  /** Place a shape: translate, rotate (deg), scale (negative sx mirrors). */
  at(x: number, y: number, s: number, rot: number, fn: () => void): void {
    this.d.add(`<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(s)})">`);
    fn();
    this.d.add("</g>");
  }
  path(dp: string, c: string, o: { sw?: number; op?: number; flat?: boolean; line?: string } = {}): void {
    this.d.shape("path", `d="${dp}"`, c, { sw: o.sw ?? 0.6, ...o });
  }
  circ(cx: number, cy: number, r: number, c: string, o: { sw?: number; op?: number; flat?: boolean; line?: string } = {}): void {
    this.d.shape("circle", `cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"`, c, { sw: o.sw ?? 0.6, ...o });
  }
  ell(cx: number, cy: number, rx: number, ry: number, c: string, o: { sw?: number; op?: number; flat?: boolean; line?: string } = {}): void {
    this.d.shape("ellipse", `cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}"`, c, { sw: o.sw ?? 0.6, ...o });
  }
  rect(x: number, y: number, w: number, h: number, c: string, o: { sw?: number; op?: number; flat?: boolean; rx?: number } = {}): void {
    this.d.shape("rect", `x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(o.rx ?? 0.4)}"`, c, { sw: o.sw ?? 0.6, ...o });
  }
  ln(dp: string, c: string, w: number, outline = true): void {
    this.d.line(dp, c, w, { outline });
  }
  /** Soft glow, removed from the shadow pass. */
  halo(cx: number, cy: number, r: number, c: string, a = 0.7): void {
    this.d.add(`<circle data-g="1" cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${this.d.rad([[0, c, a], [0.55, c, a * 0.45], [1, c, 0]])}"/>`);
  }
  orb(cx: number, cy: number, r: number, c: string): void {
    this.halo(cx, cy, r * 2.2, c, 0.55);
    this.d.add(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${this.d.rad([[0, "#ffffff"], [0.45, mix(c, "#ffffff", 0.55)], [1, c]], 0.38, 0.33, 0.66)}" stroke="${mix(c, INK, 0.6)}" stroke-width="0.5"/>`);
  }
  spark(cx: number, cy: number, r: number, c = "#ffffff"): void {
    this.d.add(`<path data-g="1" d="M${n(cx)} ${n(cy - r)} Q${n(cx)} ${n(cy)} ${n(cx + r)} ${n(cy)} Q${n(cx)} ${n(cy)} ${n(cx)} ${n(cy + r)} Q${n(cx)} ${n(cy)} ${n(cx - r)} ${n(cy)} Q${n(cx)} ${n(cy)} ${n(cx)} ${n(cy - r)}Z" fill="${c}"/>`);
  }

  // ---- shared motif shapes, local coordinates (+-10) ----
  skull(x: number, y: number, s = 1, rot = 0, eye = "#1a0c28", c = C.bone): void {
    this.at(x, y, s, rot, () => {
      this.path("M-7.5 -1 C-7.5 -8 -4 -10 0 -10 C4 -10 7.5 -8 7.5 -1 C7.5 2 6 3.5 4.5 4.5 L4.5 8 L-4.5 8 L-4.5 4.5 C-6 3.5 -7.5 2 -7.5 -1Z", c);
      this.ell(-3, -1.5, 2.2, 2.6, eye, { flat: true, sw: 0 });
      this.ell(3, -1.5, 2.2, 2.6, eye, { flat: true, sw: 0 });
      this.path("M0 2 L-1.3 4.2 L1.3 4.2Z", eye, { flat: true, sw: 0 });
      this.ln("M-2.2 5.5 V8 M0 5.5 V8 M2.2 5.5 V8", eye, 0.6, false);
    });
  }
  flame(x: number, y: number, s = 1, rot = 0, a = C.fire, b = C.fireY): void {
    this.at(x, y, s, rot, () => {
      this.path("M1 -10.5 C2 -6 7.5 -4 7.5 2.5 C7.5 7.5 4 10.5 0 10.5 C-4 10.5 -7.5 7.5 -7.5 2.5 C-7.5 -1 -5 -3 -4 -6.5 C-2.5 -4.5 -1.5 -4 -0.5 -7.5 C0 -9 0.5 -9.5 1 -10.5Z", a);
      this.path("M0.5 -3 C1.5 0 4 1.5 4 5 C4 8 2 9.5 0 9.5 C-2 9.5 -4 8 -4 5 C-4 2.5 -1.5 1 0.5 -3Z", b, { sw: 0 });
    });
  }
  bolt(x: number, y: number, s = 1, rot = 0, c = C.fireY): void {
    this.at(x, y, s, rot, () => this.path("M3.5 -10.5 L-5.5 1 L-1 1.2 L-3.5 10.5 L6 -2.5 L1.3 -2.3Z", c, { sw: 0.7 }));
  }
  sword(x: number, y: number, s = 1, rot = 0, c = C.steel, hilt = C.goldD): void {
    this.at(x, y, s, rot, () => {
      this.path("M0 -11 L2.3 -8 L2 3.5 L-2 3.5 L-2.3 -8Z", c);
      this.ln("M0 -9 V3", "#ffffff", 0.5, false);
      this.rect(-5.5, 3.5, 11, 2, hilt, { rx: 0.9 });
      this.rect(-1, 5.5, 2, 4, C.brown, { sw: 0.4 });
      this.circ(0, 10, 1.5, hilt, { sw: 0.4 });
    });
  }
  shield(x: number, y: number, s = 1, rot = 0, c = C.blueD, trim = C.gold): void {
    this.at(x, y, s, rot, () => {
      this.path("M-8 -8 H8 V0 C8 6 3.5 9.5 0 11 C-3.5 9.5 -8 6 -8 0Z", c);
      this.path("M-5 -5.5 H5 V0 C5 4 2.5 6.6 0 8 C-2.5 6.6 -5 4 -5 0Z", trim, { sw: 0.4 });
    });
  }
  /** A pair of spread wings, a fan of long feathers each; the roots meet in the middle. */
  wings(x: number, y: number, s = 1, rot = 0, c = C.white, spread = 1): void {
    this.at(x, y, s, rot, () => {
      for (const m of [1, -1]) {
        this.d.add(`<g transform="scale(${n(m * spread)} 1)">`);
        // From the lowest feather to the highest, each on top of the one before.
        for (const [i, a, l] of [[0, 158, 6.5], [1, 132, 8.5], [2, 108, 10.2], [3, 86, 11.2], [4, 64, 11.6]] as const) {
          this.at(1.6 + i * 0.5, 1.5 - i * 1.5, 1, a, () => this.path(`M-1.5 0 C-2.2 ${n(-l * 0.5)} -1.8 ${n(-l * 0.85)} 0 ${n(-l)} C1.8 ${n(-l * 0.85)} 2.2 ${n(-l * 0.5)} 1.5 0Z`, i % 2 ? mix(c, "#8ea0c4", 0.3) : c, { sw: 0.5 }));
        }
        this.path("M0 3.5 C0.4 -1.5 2.6 -5.8 7.2 -7.6 C7.4 -5 5.6 -1.2 2.4 2.6Z", c, { sw: 0.5 });
        this.d.add("</g>");
      }
    });
  }
  star(x: number, y: number, r: number, pts = 5, c = C.gold, rot = 0, k = 0.45): void {
    let dp = "";
    for (let i = 0; i < pts * 2; i++) {
      const a = (Math.PI * i) / pts - Math.PI / 2 + (rot * Math.PI) / 180;
      const rr = i % 2 === 0 ? r : r * k;
      dp += `${i === 0 ? "M" : "L"}${n(x + Math.cos(a) * rr)} ${n(y + Math.sin(a) * rr)}`;
    }
    this.path(dp + "Z", c, { sw: 0.5 });
  }
  ring(x: number, y: number, r: number, c: string, w = 1.3, op = 1): void {
    this.d.add(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${mix(c, INK, 0.6)}" stroke-width="${n(w + 1)}" opacity="${op}"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${c}" stroke-width="${n(w)}" opacity="${op}"/>`);
  }
  cross(x: number, y: number, s = 1, rot = 0, c = C.gold): void {
    this.at(x, y, s, rot, () => this.path("M-2.2 -10 H2.2 V-2.2 H10 V2.2 H2.2 V10 H-2.2 V2.2 H-10 V-2.2 H-2.2Z", c));
  }
  eye(x: number, y: number, s = 1, rot = 0, iris = C.blue): void {
    this.at(x, y, s, rot, () => {
      this.path("M-10 0 C-5 -8 5 -8 10 0 C5 8 -5 8 -10 0Z", C.white);
      this.circ(0, 0, 4.2, iris, { sw: 0.5 });
      this.circ(0, 0, 1.9, "#10101c", { flat: true, sw: 0 });
      this.circ(-1.2, -1.3, 0.8, "#ffffff", { flat: true, sw: 0 });
    });
  }
  /** An open hand, seen from the palm, in a sleeve. */
  hand(x: number, y: number, s = 1, rot = 0, c = C.bone, sleeve = mix(c, "#5a3a7a", 0.65)): void {
    this.at(x, y, s, rot, () => {
      this.path("M-2.6 4 H2.6 L2.9 9 H-2.9Z", c);
      this.ln("M-3.6 -0.5 L-4.9 -6.6 M-1.3 -1.5 L-1.7 -9.2 M1.2 -1.5 L1.5 -8.8 M3.5 -0.5 L4.6 -6 M-3.4 4 L-7.8 -0.4", c, 2.3);
      this.path("M-4.8 -1.6 C-2 -3 2 -3 4.7 -1.6 C5.2 1.5 4.6 4.5 2.6 6.4 H-2.6 C-4.8 4.5 -5.4 1.5 -4.8 -1.6Z", c);
      this.path("M-4.4 7.4 H4.4 L5.4 11 H-5.4Z", sleeve, { sw: 0.5 });
    });
  }
  /** Two hands laid together in prayer. */
  praying(x: number, y: number, s = 1, c = C.skin, sleeve = C.white): void {
    this.at(x, y, s, 0, () => {
      for (const m of [1, -1]) {
        this.d.add(`<g transform="scale(${m} 1)">`);
        this.path("M0.25 -10 C1.8 -10.4 2.7 -8.6 3 -6 L4 0.5 C4.9 3 4.8 4.8 6.2 7.4 L2 10.2 C0.9 8 0.25 6 0.25 4Z", c);
        this.path("M2.6 -1 C4.6 -0.6 4.6 2.4 1.6 3.4 L1 1.6 C2 1 2.2 0.2 2.6 -1Z", mix(c, "#ffffff", 0.2), { sw: 0.4 });
        this.path("M1.2 9.6 L6.4 5.8 L10.2 10.8 L4.4 14Z", sleeve, { sw: 0.5 });
        this.d.add("</g>");
      }
    });
  }
  tower(x: number, y: number, s = 1, rot = 0, c = C.stone): void {
    this.at(x, y, s, rot, () => {
      this.path("M-6 10 V-3 H-7.5 V-9 H-4.5 V-7 H-2 V-9 H2 V-7 H4.5 V-9 H7.5 V-3 H6 V10Z", c);
      this.path("M-2 10 V5 C-2 2.5 2 2.5 2 5 V10Z", C.dark, { flat: true, sw: 0 });
    });
  }
  moon(x: number, y: number, s = 1, rot = 0, c = C.bone): void {
    this.at(x, y, s, rot, () => this.path("M4 -9.2 A10 10 0 1 0 9.2 4 A7.6 7.6 0 1 1 4 -9.2Z", c));
  }
  sun(x: number, y: number, s = 1, c = C.gold): void {
    this.at(x, y, s, 0, () => {
      for (let i = 0; i < 8; i++) this.at(0, 0, 1, i * 45, () => this.path("M0 -10 L1.7 -6 L-1.7 -6Z", c, { sw: 0.4 }));
      this.circ(0, 0, 5.2, C.fireY);
    });
  }
  drop(x: number, y: number, s = 1, c = C.blue): void {
    this.at(x, y, s, 0, () => this.path("M0 -10 C3 -5 7 -2 7 3 C7 7.5 4 10 0 10 C-4 10 -7 7.5 -7 3 C-7 -2 -3 -5 0 -10Z", c));
  }
  cloud(x: number, y: number, s = 1, c = "#8a86a8"): void {
    this.at(x, y, s, 0, () => this.path("M-8 6 C-12 6 -12 0 -7.5 0 C-7.5 -5 -2 -7 1 -4 C3 -8 10 -6 9 0 C13 0 13 6 8.5 6Z", c));
  }
  heart(x: number, y: number, s = 1, c = C.red): void {
    this.at(x, y, s, 0, () => this.path("M0 9.5 C-9 3 -10 -2 -8 -5.5 C-5.5 -9 -1.5 -7.5 0 -4 C1.5 -7.5 5.5 -9 8 -5.5 C10 -2 9 3 0 9.5Z", c));
  }
  gem(x: number, y: number, s = 1, c = C.blue): void {
    this.at(x, y, s, 0, () => {
      this.path("M-6 -3 L-3 -8 H3 L6 -3 L0 9Z", c);
      this.ln("M-6 -3 H6 M-3 -8 L-1.5 -3 L0 9 M3 -8 L1.5 -3 L0 9", mix(c, "#ffffff", 0.5), 0.4, false);
    });
  }
  crown(x: number, y: number, s = 1, c = C.gold): void {
    this.at(x, y, s, 0, () => {
      this.path("M-8 6 L-9 -5 L-4 0 L0 -8 L4 0 L9 -5 L8 6Z", c);
      this.circ(0, -8, 1.3, C.red, { sw: 0.3 });
      this.circ(-9, -5.5, 1.1, C.blue, { sw: 0.3 });
      this.circ(9, -5.5, 1.1, C.blue, { sw: 0.3 });
    });
  }
  book(x: number, y: number, s = 1, rot = 0, c = C.violet): void {
    this.at(x, y, s, rot, () => {
      this.path("M-8 -8 H6 C7.5 -8 8 -7 8 -6 V8 H-6 C-7.5 8 -8 7 -8 6Z", mix(c, "#2a1850", 0.3));
      this.path("M-5.5 -6.5 H5.5 V6 H-5.5Z", C.white, { sw: 0.3 });
      this.ln("M-3.5 -3 H3 M-3.5 0 H3 M-3.5 3 H1", "#8a7a60", 0.5, false);
    });
  }
  bat(x: number, y: number, s = 1, rot = 0, c = "#4a3060"): void {
    this.at(x, y, s, rot, () => {
      this.path("M0 -3 C-2 -8 -9 -9 -11 -4 C-9 -5 -8 -4 -7 -2 C-6 -3 -4 -2 -3.5 0 C-2.5 2 -1.5 4 0 5 C1.5 4 2.5 2 3.5 0 C4 -2 6 -3 7 -2 C8 -4 9 -5 11 -4 C9 -9 2 -8 0 -3Z", c);
      this.path("M-2.5 -4 L-3 -8 L-0.7 -5.5 M2.5 -4 L3 -8 L0.7 -5.5", c, { sw: 0.4 });
      this.circ(-1.3, -2, 0.7, "#ff5a5a", { flat: true, sw: 0 });
      this.circ(1.3, -2, 0.7, "#ff5a5a", { flat: true, sw: 0 });
    });
  }
  horns(x: number, y: number, s = 1, c = C.bone): void {
    this.at(x, y, s, 0, () => {
      this.path("M-4 3 C-9 3 -11 -3 -9 -9 C-8 -5 -6 -3 -3 -2Z", c);
      this.path("M4 3 C9 3 11 -3 9 -9 C8 -5 6 -3 3 -2Z", c);
    });
  }
  leaf(x: number, y: number, s = 1, rot = 0, c = C.green): void {
    this.at(x, y, s, rot, () => {
      this.path("M0 -10 C8 -6 8 4 0 10 C-8 4 -8 -6 0 -10Z", c);
      this.ln("M0 -8 V9", mix(c, "#ffffff", 0.45), 0.5, false);
    });
  }
  arrow(x: number, y: number, s = 1, rot = 0, c = C.steel): void {
    this.at(x, y, s, rot, () => {
      this.ln("M0 10 V-6", C.brown, 1.4);
      this.path("M0 -11 L4 -5 H-4Z", c, { sw: 0.5 });
      this.path("M-3.5 10 L0 6 L3.5 10 L0 8Z", C.red, { sw: 0.3 });
    });
  }
  hourglass(x: number, y: number, s = 1, c = C.gold): void {
    this.at(x, y, s, 0, () => {
      this.path("M-5.5 -9 H5.5 C5.5 -3 1 -1 1 0 C1 1 5.5 3 5.5 9 H-5.5 C-5.5 3 -1 1 -1 0 C-1 -1 -5.5 -3 -5.5 -9Z", "#cfe8f4");
      this.path("M-3.5 -7.5 H3.5 C3 -4 0.5 -2.5 0 -2 C-0.5 -2.5 -3 -4 -3.5 -7.5Z", C.fireY, { sw: 0, flat: true });
      this.path("M-4 8 C-3.5 5 -1 3.5 0 3 C1 3.5 3.5 5 4 8Z", C.fireY, { sw: 0, flat: true });
      this.rect(-7, -10.5, 14, 2, c, { rx: 0.8 });
      this.rect(-7, 8.5, 14, 2, c, { rx: 0.8 });
    });
  }
  chain(x: number, y: number, s = 1, rot = 0, c = C.steel): void {
    this.at(x, y, s, rot, () => {
      for (const [cx, cy, r] of [[0, -6.5, 0], [0, 0, 90], [0, 6.5, 0]] as const) this.at(cx, cy, 1, r, () => this.d.add(`<rect x="-3.4" y="-4.4" width="6.8" height="8.8" rx="3.2" fill="none" stroke="${mix(c, INK, 0.6)}" stroke-width="2.6"/><rect x="-3.4" y="-4.4" width="6.8" height="8.8" rx="3.2" fill="none" stroke="${c}" stroke-width="1.5"/>`));
    });
  }
  gate(x: number, y: number, s = 1, c = C.violet): void {
    this.at(x, y, s, 0, () => {
      this.path("M-9 10 V-2 C-9 -12 9 -12 9 -2 V10Z", C.stone);
      this.path("M-5.5 10 V-1 C-5.5 -7.5 5.5 -7.5 5.5 -1 V10Z", c, { sw: 0.4 });
      this.halo(0, 2, 7, "#ffffff", 0.6);
    });
  }
  spiral(x: number, y: number, s = 1, c = C.violet, w = 1.8): void {
    this.at(x, y, s, 0, () => this.ln("M0 0 C2 -1.5 3.2 0.5 1.5 2.5 C-1 5 -5.5 3 -5.5 -1 C-5.5 -6 0 -8.5 4.5 -6.5 C9 -4 10 2 7 6.5 C4 10 -3 10.5 -7 7", c, w));
  }
  wall(x: number, y: number, s = 1, c = C.stone): void {
    this.at(x, y, s, 0, () => {
      this.rect(-10, -6, 20, 14, c, { rx: 0.6 });
      this.ln("M-10 -1.3 H10 M-10 3.4 H10 M-3 -6 V-1.3 M4 -1.3 V3.4 M-5 3.4 V8", mix(c, INK, 0.5), 0.6, false);
    });
  }
  tomb(x: number, y: number, s = 1, c = C.stone): void {
    this.at(x, y, s, 0, () => {
      this.path("M-6 10 V-3 C-6 -11 6 -11 6 -3 V10Z", c);
      this.ln("M0 -6 V3 M-3 -2.5 H3", mix(c, INK, 0.55), 0.9, false);
    });
  }
  scroll(x: number, y: number, s = 1, rot = 0): void {
    this.at(x, y, s, rot, () => {
      this.path("M-7 -8 H7 V8 H-7Z", "#f0e2b4");
      this.ellipseCap(-7, -8);
      this.ellipseCap(-7, 8);
      this.ln("M-3.5 -4 H3.5 M-3.5 0 H3.5 M-3.5 4 H1", "#8a6a3a", 0.6, false);
    });
  }
  private ellipseCap(x: number, y: number): void {
    this.ell(x, y, 1.6, 1.6, "#c8a050", { sw: 0.4 });
    this.ell(x + 14, y, 1.6, 1.6, "#c8a050", { sw: 0.4 });
  }
  volcano(x: number, y: number, s = 1): void {
    this.at(x, y, s, 0, () => {
      this.path("M-11 10 L-3.5 -3 H3.5 L11 10Z", "#6a4a3c");
      this.path("M-3.5 -3 C-2 -5 2 -5 3.5 -3 C2 -2 -2 -2 -3.5 -3Z", C.fire, { sw: 0.3 });
      this.path("M-1 -3 L-3 5 L0 3 L1 8 L2 0Z", C.fire, { sw: 0.3 });
    });
  }
  meteor(x: number, y: number, s = 1, rot = 0): void {
    this.at(x, y, s, rot, () => {
      this.path("M-3 -10 C0 -5 2 -2 0 3 C3 -2 4 -6 5 -10 C6 -4 4 3 -1 6Z", C.fire, { sw: 0.3, op: 0.85 });
      this.circ(0, 6, 4.5, "#7a5a4a");
      this.circ(-1.5, 5, 1.2, "#5a3a2c", { flat: true, sw: 0 });
      this.circ(1.5, 7.3, 0.9, "#5a3a2c", { flat: true, sw: 0 });
    });
  }
  /** A simple round face: used for elementals and spirits. */
  face(x: number, y: number, s: number, c: string, eye = "#ffffff", mouth = true): void {
    this.at(x, y, s, 0, () => {
      this.circ(0, 0, 8, c);
      this.ell(-3, -1.5, 1.8, 2.3, "#10101c", { flat: true, sw: 0 });
      this.ell(3, -1.5, 1.8, 2.3, "#10101c", { flat: true, sw: 0 });
      this.circ(-3, -1.8, 0.8, eye, { flat: true, sw: 0 });
      this.circ(3, -1.8, 0.8, eye, { flat: true, sw: 0 });
      if (mouth) this.path("M-3 3.5 Q0 6 3 3.5", "none", { flat: true, sw: 0.7, line: "#10101c" });
    });
  }
  helm(x: number, y: number, s = 1, rot = 0, c = C.steel, plume: string | null = null): void {
    this.at(x, y, s, rot, () => {
      if (plume !== null) this.path("M-1 -8 C-4 -13 4 -14 9 -9 C5 -9 4 -6 3 -4Z", plume, { sw: 0.5 });
      this.path("M-8 4 V-2 C-8 -9 -4 -10 0 -10 C4 -10 8 -9 8 -2 V4 L4 10 H-4Z", c);
      this.path("M-5.5 -1.5 H5.5 V1.5 H1 V6 H-1 V1.5 H-5.5Z", C.dark, { flat: true, sw: 0 });
      this.ln("M0 -9.5 V-2", mix(c, "#ffffff", 0.5), 0.6, false);
    });
  }
  /** A circular arrow (return, cycle); `gap` rotates the opening. */
  carrow(x: number, y: number, r: number, c: string, rot = 0): void {
    this.at(x, y, 1, rot, () => {
      this.ln(`M${n(r * 0.87)} ${n(-r * 0.5)} A${n(r)} ${n(r)} 0 1 0 ${n(r * 0.87)} ${n(r * 0.5)}`, c, 2);
      this.path(`M${n(r * 0.87 + 3.4)} ${n(r * 0.5 + 2)} L${n(r * 0.87 - 3.6)} ${n(r * 0.5 + 1.2)} L${n(r * 0.87 + 0.6)} ${n(r * 0.5 - 4)}Z`, c, { sw: 0.5 });
    });
  }
  laurel(x: number, y: number, s = 1, c = C.green): void {
    this.at(x, y, s, 0, () => {
      for (const m of [1, -1]) {
        this.d.add(`<g transform="scale(${m} 1)">`);
        for (let i = 0; i < 5; i++) this.at(-7 + i * 0.6, 7 - i * 3.6, 1, -50 + i * 18, () => this.path("M0 -3.4 C2.2 -1.5 2.2 1.5 0 3.4 C-2.2 1.5 -2.2 -1.5 0 -3.4Z", c, { sw: 0.4 }));
        this.d.add("</g>");
      }
    });
  }
  globe(x: number, y: number, s = 1, c = C.blue): void {
    this.at(x, y, s, 0, () => {
      this.circ(0, 0, 9, c);
      this.ln("M-9 0 H9 M0 -9 V9", mix(c, "#ffffff", 0.55), 0.5, false);
      this.d.add(`<ellipse cx="0" cy="0" rx="4.2" ry="9" fill="none" stroke="${mix(c, "#ffffff", 0.55)}" stroke-width="0.5"/>`);
    });
  }
  magnifier(x: number, y: number, s = 1, rot = 0): void {
    this.at(x, y, s, rot, () => {
      this.ln("M4 4 L10 10", C.brown, 2.4);
      this.circ(-2, -2, 7, "#cfe8f4", { op: 0.55 });
      this.ring(-2, -2, 7, C.gold, 1.6);
    });
  }
  amulet(x: number, y: number, s = 1, c = C.violet): void {
    this.at(x, y, s, 0, () => {
      this.ln("M-9 -10 L-1.5 3 M9 -10 L1.5 3", C.gold, 1.2);
      this.circ(0, 5, 6, C.gold);
      this.circ(0, 5, 3.4, c, { sw: 0.4 });
    });
  }
  /** Arrow-like slash lines (speed marks). */
  streaks(dp: string, c: string, w = 1): void {
    this.d.add(`<path data-g="1" d="${dp}" fill="none" stroke="${c}" stroke-width="${n(w)}" stroke-linecap="round" opacity="0.8"/>`);
  }
  rune(x: number, y: number, r: number, c: string, op = 0.95): void {
    this.ring(x, y, r, c, 1.1, op);
    this.ring(x, y, r * 0.62, c, 0.8, op);
    this.d.add(`<path d="M${n(x)} ${n(y - r)} L${n(x + r * 0.87)} ${n(y + r * 0.5)} L${n(x - r * 0.87)} ${n(y + r * 0.5)}Z" fill="none" stroke="${c}" stroke-width="0.7" opacity="${op}"/>`);
  }
}

/** One icon: frame, halo, soft shadow of the motif, then the motif itself. */
export function icon(id: string, realm: RealmId, motif: (p: Pen) => void): string {
  const d = new Doc(`s${id.replace(/[^a-z0-9]/g, "").slice(0, 10)}${(id.length * 13) % 89}-`, true);
  const f = FRAMES[realm];
  const p = new Pen(d);
  // frame
  d.add(`<rect x="1.5" y="2.5" width="45" height="45" rx="9" fill="#000" opacity="0.28"/>`);
  d.add(`<rect x="1" y="1" width="46" height="46" rx="9" fill="${d.tone(f.rim, [0, 0, 1, 1])}" stroke="${mix(f.rimDark, "#000000", 0.4)}" stroke-width="0.8"/>`);
  d.add(`<rect x="4" y="4" width="40" height="40" rx="6.5" fill="${d.rad([[0, f.inner], [1, f.edge]], 0.42, 0.38, 0.8)}" stroke="${f.rimDark}" stroke-width="0.8"/>`);
  d.add(`<path d="M5 12 C5 7.5 8 5 12 5 H30 C22 7 12 9 5 12Z" fill="#ffffff" opacity="${realm === "life" ? 0.5 : 0.16}"/>`);
  p.halo(24, 24, 17, f.glow, realm === "life" ? 0.5 : 0.55);
  // motif (into a scratch buffer, so the shadow pass can copy it)
  const before = d.body;
  d.body = "";
  motif(p);
  const motifSvg = d.body;
  d.body = before;
  const shade = motifSvg
    .replace(/<[^>]*data-g="1"[^>]*\/>/g, "")
    .replace(/(fill|stroke)="(?!none)[^"]*"/g, `$1="#0c0618"`);
  d.add(`<g transform="translate(1.1 1.5)" opacity="0.32">${shade}</g>`);
  d.add(motifSvg);
  return d.svg(id);
}

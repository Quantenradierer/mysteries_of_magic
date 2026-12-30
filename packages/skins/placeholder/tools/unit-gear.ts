// Head gear, weapons, shields and torsos for the unit figures (same local frame as unit-parts.ts).
import { Doc, INK, glow, mix, n } from "./figure-kit.ts";
import { MET, type Race } from "./unit-parts.ts";

export type HatKind = "cap" | "helm" | "kettle" | "morion" | "hood" | "mitre" | "feathers" | "wizard" | "hardhat" | "straw" | "turban" | "plume" | "none";

export function hat(d: Doc, r: Race, kind: HatKind, hx: number, hy: number, accent: string = r.cloth2): void {
  const cap = r.cloth;
  switch (kind) {
    case "cap":
      d.shape("path", `d="M${n(hx - 4.7)} ${n(hy - 0.8)} Q${n(hx - 4.8)} ${n(hy - 6.2)} ${n(hx)} ${n(hy - 5.8)} Q${n(hx + 4.8)} ${n(hy - 6.2)} ${n(hx + 4.6)} ${n(hy - 1.6)} Q${n(hx + 1)} ${n(hy - 3.2)} ${n(hx - 4.7)} ${n(hy - 0.8)} Z"`, MET.leather);
      break;
    case "helm":
    case "kettle":
    case "morion": {
      const brim = kind === "kettle";
      d.shape("path", `d="M${n(hx - 4.9)} ${n(hy + 0.4)} Q${n(hx - 5.2)} ${n(hy - 6.8)} ${n(hx)} ${n(hy - 6.6)} Q${n(hx + 5.2)} ${n(hy - 6.8)} ${n(hx + 4.9)} ${n(hy - 0.2)} L${n(hx + 3.6)} ${n(hy - 1.8)} L${n(hx - 4.9)} ${n(hy - 1.6)} Z"`, MET.steel);
      if (brim) d.shape("ellipse", `cx="${n(hx)}" cy="${n(hy - 2.2)}" rx="6.6" ry="1.5"`, MET.steel);
      if (kind === "helm") {
        d.shape("path", `d="M${n(hx + 2.2)} ${n(hy - 3)} L${n(hx + 3.2)} ${n(hy - 3)} L${n(hx + 3.4)} ${n(hy + 1.8)} L${n(hx + 2.4)} ${n(hy + 1.8)} Z"`, MET.dark, { sw: 0.4 });
      }
      if (kind === "morion") {
        d.shape("path", `d="M${n(hx - 4)} ${n(hy - 6)} Q${n(hx)} ${n(hy - 9.6)} ${n(hx + 4)} ${n(hy - 6)} Z"`, MET.steel);
        d.line(`M${n(hx - 5.6)} ${n(hy - 1.8)} L${n(hx + 5.4)} ${n(hy - 1.8)}`, MET.steel, 1.1);
      }
      d.add(`<path d="M${n(hx - 3.6)} ${n(hy - 5.4)} Q${n(hx - 1)} ${n(hy - 6.8)} ${n(hx + 1.4)} ${n(hy - 6)}" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="0.7" stroke-linecap="round"/>`);
      break;
    }
    case "plume": {
      hat(d, r, "helm", hx, hy);
      d.shape("path", `d="M${n(hx - 1)} ${n(hy - 6.4)} Q${n(hx - 6)} ${n(hy - 10)} ${n(hx - 8)} ${n(hy - 5.4)} Q${n(hx - 4)} ${n(hy - 7)} ${n(hx + 1.4)} ${n(hy - 6.2)} Z"`, accent, { sw: 0.5 });
      break;
    }
    case "hood":
      d.shape("path", `d="M${n(hx - 5.2)} ${n(hy + 3.6)} Q${n(hx - 6.2)} ${n(hy - 6.4)} ${n(hx)} ${n(hy - 6.8)} Q${n(hx + 5.8)} ${n(hy - 6.2)} ${n(hx + 4.6)} ${n(hy - 1.8)} Q${n(hx + 1)} ${n(hy - 3.4)} ${n(hx - 2.2)} ${n(hy - 0.6)} Q${n(hx - 2.8)} ${n(hy + 2)} ${n(hx - 2)} ${n(hy + 4.4)} Z"`, cap);
      break;
    case "mitre":
      d.shape("path", `d="M${n(hx - 4.6)} ${n(hy - 2.4)} L${n(hx - 3.4)} ${n(hy - 9.8)} L${n(hx)} ${n(hy - 7)} L${n(hx + 3.4)} ${n(hy - 9.8)} L${n(hx + 4.6)} ${n(hy - 2.4)} Z"`, "#f1e8c8");
      d.line(`M${n(hx)} ${n(hy - 7)} L${n(hx)} ${n(hy - 2.6)}`, accent, 0.9, { outline: false });
      break;
    case "feathers": {
      d.shape("path", `d="M${n(hx - 4.6)} ${n(hy - 2.4)} Q${n(hx)} ${n(hy - 4.6)} ${n(hx + 4.6)} ${n(hy - 2.4)} L${n(hx + 4.4)} ${n(hy - 3.8)} Q${n(hx)} ${n(hy - 6.2)} ${n(hx - 4.6)} ${n(hy - 3.8)} Z"`, accent);
      const cols = ["#c0392b", "#e8e0c8", "#2f7fb0", "#e2b53e", "#c0392b"];
      cols.forEach((c, i) => {
        const a = -2.6 + i * 1.3;
        d.shape("path", `d="M${n(hx + a)} ${n(hy - 4.2)} Q${n(hx + a * 1.5 - 1)} ${n(hy - 8.6)} ${n(hx + a * 1.9)} ${n(hy - 11.4 + Math.abs(a) * 0.8)} Q${n(hx + a * 1.3 + 1)} ${n(hy - 7.4)} ${n(hx + a + 0.8)} ${n(hy - 4)} Z"`, c, { sw: 0.4, flat: true });
      });
      break;
    }
    case "wizard":
      d.shape("ellipse", `cx="${n(hx)}" cy="${n(hy - 2.4)}" rx="6.6" ry="1.7"`, cap);
      d.shape("path", `d="M${n(hx - 4)} ${n(hy - 2.8)} Q${n(hx - 2)} ${n(hy - 8)} ${n(hx - 0.4)} ${n(hy - 13.6)} Q${n(hx + 2.6)} ${n(hy - 12.4)} ${n(hx + 4.6)} ${n(hy - 11.4)} Q${n(hx + 2.6)} ${n(hy - 7)} ${n(hx + 4)} ${n(hy - 2.8)} Z"`, cap);
      d.line(`M${n(hx - 3.8)} ${n(hy - 3.6)} Q${n(hx)} ${n(hy - 2.4)} ${n(hx + 3.8)} ${n(hy - 3.4)}`, accent, 1.1, { outline: false });
      d.add(`<path d="M${n(hx - 0.4)} ${n(hy - 8.4)} l0.5 1.1 l1.2 0.2 l-0.9 0.8 l0.3 1.2 l-1.1 -0.6 l-1.1 0.6 l0.3 -1.2 l-0.9 -0.8 l1.2 -0.2 Z" fill="#ffe680"/>`);
      break;
    case "hardhat":
      d.shape("path", `d="M${n(hx - 4.8)} ${n(hy - 1.2)} Q${n(hx - 5)} ${n(hy - 6.8)} ${n(hx)} ${n(hy - 6.6)} Q${n(hx + 5)} ${n(hy - 6.8)} ${n(hx + 4.8)} ${n(hy - 1.2)} Z"`, "#8a6a44");
      d.shape("path", `d="M${n(hx - 6)} ${n(hy - 1.2)} L${n(hx + 6.4)} ${n(hy - 1.2)} L${n(hx + 6)} ${n(hy - 0.2)} L${n(hx - 5.6)} ${n(hy - 0.2)} Z"`, "#6e5030", { sw: 0.4 });
      d.shape("rect", `x="${n(hx + 0.4)}" y="${n(hy - 1.7)}" width="4.6" height="2.2" rx="1"`, "#7ac0d8", { sw: 0.5 });
      d.add(`<circle cx="${n(hx + 1.8)}" cy="${n(hy - 0.6)}" r="0.9" fill="#d8f4ff" opacity="0.9"/><circle cx="${n(hx + 3.8)}" cy="${n(hy - 0.6)}" r="0.9" fill="#d8f4ff" opacity="0.9"/>`);
      break;
    case "straw":
      d.shape("ellipse", `cx="${n(hx)}" cy="${n(hy - 2)}" rx="7" ry="1.9"`, "#c9ab68");
      d.shape("path", `d="M${n(hx - 3.6)} ${n(hy - 2.4)} Q${n(hx - 3.4)} ${n(hy - 7)} ${n(hx)} ${n(hy - 7)} Q${n(hx + 3.4)} ${n(hy - 7)} ${n(hx + 3.6)} ${n(hy - 2.4)} Z"`, "#d4b874");
      d.line(`M${n(hx - 3.6)} ${n(hy - 3.2)} L${n(hx + 3.6)} ${n(hy - 3.2)}`, r.cloth2, 1, { outline: false });
      break;
    case "turban":
      d.shape("ellipse", `cx="${n(hx)}" cy="${n(hy - 3.2)}" rx="5.4" ry="3.8"`, "#f0e2b8");
      d.line(`M${n(hx - 4.6)} ${n(hy - 2.4)} Q${n(hx)} ${n(hy - 5.2)} ${n(hx + 4.6)} ${n(hy - 3)}`, mix("#f0e2b8", INK, 0.2), 0.5, { outline: false });
      d.shape("circle", `cx="${n(hx + 3)}" cy="${n(hy - 3.8)}" r="1"`, "#c0392b", { sw: 0.4 });
      break;
    default:
  }
}

// ---- weapons ----
export function spear(d: Doc, x: number, top: number, bottom: number, tip = MET.steel, flag?: string): void {
  d.line(`M${n(x)} ${n(bottom)} L${n(x)} ${n(top + 3)}`, MET.wood, 1.2);
  d.shape("path", `d="M${n(x)} ${n(top - 1.4)} Q${n(x + 2)} ${n(top + 1.6)} ${n(x + 0.7)} ${n(top + 4.4)} L${n(x - 0.7)} ${n(top + 4.4)} Q${n(x - 2)} ${n(top + 1.6)} ${n(x)} ${n(top - 1.4)} Z"`, tip, { sw: 0.5 });
  if (flag !== undefined) d.shape("path", `d="M${n(x)} ${n(top + 4)} Q${n(x - 2.4)} ${n(top + 4.6)} ${n(x - 5)} ${n(top + 6.4)} Q${n(x - 2.4)} ${n(top + 7)} ${n(x)} ${n(top + 8)} Z"`, flag, { sw: 0.4 });
}
export function sword(d: Doc, x: number, y: number, len: number, tilt = 0.25, blade = "#d8dee8", hilt = MET.gold): void {
  d.group(`translate(${n(x)} ${n(y)}) rotate(${n((tilt * 180) / Math.PI)})`, () => {
    const l = len;
    d.shape("path", `d="M-1.15 -1 L-1 ${n(-l + 2.4)} L0 ${n(-l - 0.4)} L1 ${n(-l + 2.4)} L1.15 -1 Z"`, mix(blade, INK, 0.14), { sw: 0.6 });
    d.add(`<path d="M-1.05 -1 L-0.9 ${n(-l + 2.4)} L0 ${n(-l)} L0 -1 Z" fill="${mix(blade, "#ffffff", 0.35)}"/>`);
    d.line("M-2.5 -0.9 L2.5 -0.9", mix(hilt, INK, 0.12), 1.1);
    d.line("M0 -0.4 L0 1.8", MET.leather, 1);
    d.add(`<circle cx="0" cy="2.4" r="0.8" fill="${mix(hilt, INK, 0.12)}"/>`);
  });
}
export function axe(d: Doc, x: number, y: number, len: number, double = false, head = MET.steel): void {
  d.line(`M${n(x)} ${n(y)} L${n(x + 1.4)} ${n(y - len)}`, MET.wood, 1.2);
  const cx = x + 1.3;
  const cy = y - len + 1.6;
  d.shape("path", `d="M${n(cx)} ${n(cy - 2.4)} Q${n(cx + 5)} ${n(cy - 3.8)} ${n(cx + 4.4)} ${n(cy + 1.8)} Q${n(cx + 2)} ${n(cy + 0.6)} ${n(cx)} ${n(cy + 2.4)} Z"`, head, { sw: 0.5 });
  if (double) d.shape("path", `d="M${n(cx)} ${n(cy - 2.4)} Q${n(cx - 5)} ${n(cy - 3.8)} ${n(cx - 4.4)} ${n(cy + 1.8)} Q${n(cx - 2)} ${n(cy + 0.6)} ${n(cx)} ${n(cy + 2.4)} Z"`, head, { sw: 0.5 });
}
export function halberd(d: Doc, x: number, top: number, bottom: number): void {
  d.line(`M${n(x)} ${n(bottom)} L${n(x)} ${n(top + 2)}`, MET.wood, 1.2);
  d.shape("path", `d="M${n(x)} ${n(top - 1.4)} L${n(x + 1.2)} ${n(top + 2.4)} L${n(x - 1.2)} ${n(top + 2.4)} Z"`, MET.steel, { sw: 0.5 });
  d.shape("path", `d="M${n(x)} ${n(top + 2)} Q${n(x + 5.6)} ${n(top + 1)} ${n(x + 5)} ${n(top + 6.4)} Q${n(x + 2.4)} ${n(top + 4.4)} ${n(x)} ${n(top + 5.6)} Z"`, MET.steel, { sw: 0.5 });
  d.shape("path", `d="M${n(x)} ${n(top + 3.4)} L${n(x - 3)} ${n(top + 4.4)} L${n(x)} ${n(top + 5)} Z"`, MET.steel, { sw: 0.4 });
}
export function bow(d: Doc, x: number, y: number, size: number, colour = MET.wood, string = true): void {
  d.line(`M${n(x)} ${n(y - size)} Q${n(x + size * 0.9)} ${n(y)} ${n(x)} ${n(y + size)}`, colour, 1.3);
  if (string) d.add(`<path d="M${n(x)} ${n(y - size)} L${n(x - 0.8)} ${n(y)} L${n(x)} ${n(y + size)}" fill="none" stroke="#f4eed8" stroke-width="0.4"/>`);
}
export function shield(d: Doc, cx: number, cy: number, size: number, colour: string, trim: string, kind: "round" | "kite" | "tower" = "round"): void {
  const s = size / 6.6;
  if (kind === "round") {
    d.shape("circle", `cx="${n(cx)}" cy="${n(cy)}" r="${n(4.4 * s)}"`, colour, { dir: [0, 0, 1, 1] });
    d.add(`<path d="M${n(cx - 1.4 * s)} ${n(cy - 4 * s)} V${n(cy + 4 * s)} M${n(cx + 1.4 * s)} ${n(cy - 4 * s)} V${n(cy + 4 * s)}" stroke="${mix(colour, INK, 0.5)}" stroke-width="0.4" opacity="0.6"/>`);
    d.add(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(3.3 * s)}" fill="none" stroke="${trim}" stroke-width="0.7"/>`);
    d.shape("circle", `cx="${n(cx)}" cy="${n(cy)}" r="${n(1.3 * s)}"`, MET.steel, { sw: 0.4 });
  } else {
    const w = (kind === "tower" ? 4.2 : 4.6) * s;
    const h = (kind === "tower" ? 8 : 6.6) * s;
    d.shape("path", `d="M${n(cx - w)} ${n(cy - h)} L${n(cx + w)} ${n(cy - h)} L${n(cx + w)} ${n(cy + h * 0.2)} Q${n(cx + w)} ${n(cy + h * 0.7)} ${n(cx)} ${n(cy + h)} Q${n(cx - w)} ${n(cy + h * 0.7)} ${n(cx - w)} ${n(cy + h * 0.2)} Z"`, colour);
    d.add(`<path d="M${n(cx - w + 0.9)} ${n(cy - h + 0.9)} L${n(cx + w - 0.9)} ${n(cy - h + 0.9)} L${n(cx + w - 0.9)} ${n(cy + h * 0.2)} Q${n(cx + w - 0.9)} ${n(cy + h * 0.6)} ${n(cx)} ${n(cy + h - 1)} Q${n(cx - w + 0.9)} ${n(cy + h * 0.6)} ${n(cx - w + 0.9)} ${n(cy + h * 0.2)} Z" fill="none" stroke="${trim}" stroke-width="0.6"/>`);
    d.line(`M${n(cx)} ${n(cy - h + 1.4)} L${n(cx)} ${n(cy + h - 1.6)}`, trim, 0.9, { outline: false });
    d.line(`M${n(cx - w + 1.4)} ${n(cy - 1)} L${n(cx + w - 1.4)} ${n(cy - 1)}`, trim, 0.9, { outline: false });
  }
}
export function staff(d: Doc, x: number, top: number, bottom: number, topper: "orb" | "cross" | "skull" | "crook" | "none", colour = "#7ad0ff"): void {
  d.line(`M${n(x)} ${n(bottom)} L${n(x)} ${n(top + 2)}`, MET.wood, 1.2);
  if (topper === "orb") glow(d, x, top + 0.4, 1.7, colour);
  if (topper === "cross") {
    d.line(`M${n(x)} ${n(top - 2.6)} L${n(x)} ${n(top + 3)}`, MET.gold, 1.2);
    d.line(`M${n(x - 2.4)} ${n(top)} L${n(x + 2.4)} ${n(top)}`, MET.gold, 1.2);
    glow(d, x, top, 1, "#fff2a0");
  }
  if (topper === "skull") {
    d.shape("ellipse", `cx="${n(x)}" cy="${n(top + 0.4)}" rx="2.3" ry="2.1"`, MET.bone, { sw: 0.5 });
    d.add(`<circle cx="${n(x - 0.8)}" cy="${n(top + 0.2)}" r="0.55" fill="${INK}"/><circle cx="${n(x + 0.9)}" cy="${n(top + 0.2)}" r="0.55" fill="${INK}"/>`);
    d.line(`M${n(x - 2.3)} ${n(top + 2)} L${n(x - 3.6)} ${n(top + 5)}`, "#c0392b", 0.8, { outline: false });
    d.line(`M${n(x + 2.3)} ${n(top + 2)} L${n(x + 3.6)} ${n(top + 5)}`, "#2f7fb0", 0.8, { outline: false });
  }
  if (topper === "crook") d.line(`M${n(x)} ${n(top + 2)} Q${n(x)} ${n(top - 2)} ${n(x + 3)} ${n(top)}`, MET.wood, 1.2);
}
export function hammer(d: Doc, x: number, y: number, len: number, headCol = MET.steel, big = false): void {
  d.line(`M${n(x)} ${n(y)} L${n(x + 1)} ${n(y - len)}`, MET.wood, 1.2);
  const s = big ? 1.3 : 1;
  d.shape("rect", `x="${n(x + 1 - 3 * s)}" y="${n(y - len - 1.8 * s)}" width="${n(6 * s)}" height="${n(3.4 * s)}" rx="0.7"`, headCol, { sw: 0.5 });
}

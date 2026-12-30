// The badge of a stack in battle: the owner's shield with the number of figures, and where it goes on the screen so that it
// covers no stack. The placing is pure: points and sizes in pixels go in, the best place comes out.
import { CanvasTexture, SRGBColorSpace } from "three";
import { crestInk } from "../sprites";

/** The size of a badge for a cell of `cell` pixels: small enough to leave the stacks free, large enough to read. */
export const badgeSize = (cell: number): number => Math.min(30, Math.max(20, cell * 0.29));

export interface Seat {
  x: number;
  y: number;
}

/**
 * The places around a stack for its badge, best first: on the front edge of its ring, then along the ring, then over its
 * head. `cell` is the width of a cell in pixels, `flat` how much the ground is foreshortened, `head` how far the stack's
 * highest point is over its middle.
 */
export function seats(cell: number, flat: number, head: number, size: number): Seat[] {
  const r = cell * 0.47 + size * 0.2;
  const on = (degrees: number): Seat => ({ x: Math.sin((degrees * Math.PI) / 180) * r, y: Math.cos((degrees * Math.PI) / 180) * r * flat + size * 0.16 });
  return [on(0), on(-38), on(38), on(-72), on(72), on(-105), on(105), { x: 0, y: -head - size * 0.62 }];
}

/** Which of `places` (seen from `at`) covers least of the figures; earlier places win unless a later one is clearly better. */
export function pickSeat(at: Seat, places: readonly Seat[], size: number, figures: readonly Seat[], badges: readonly Seat[]): number {
  let best = 0;
  let least = Infinity;
  const half = size * 0.5;
  places.forEach((p, i) => {
    const [x, y] = [at.x + p.x, at.y + p.y];
    let cost = i * 1.2;
    for (const f of figures) if (Math.abs(f.x - x) < half && Math.abs(f.y - y) < half) cost += 1;
    // Two badges on one another cannot be read at all.
    for (const b of badges) if (Math.abs(b.x - x) < size && Math.abs(b.y - y) < size) cost += 40;
    if (cost < least) [best, least] = [i, cost];
  });
  return best;
}

const SIZE = 128;
export const BADGE_WIDTH = 276;
export const BADGE_HEIGHT = SIZE;

/**
 * The unit's battlefield plate: left side is the owner's heraldic shield with figure count;
 * right-bottom is an always-visible obsidian-and-gold health bar; right-top shows crisp
 * circular medallions only when the unit can still move or attack.
 */
export function battleBadge(side: number, colour: number, figures: number, health = 1, canMove = false, canAttack = false): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = BADGE_WIDTH;
  canvas.height = BADGE_HEIGHT;
  const g = canvas.getContext("2d")!;
  const css = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;
  const shade = (c: number, delta: number): string => {
    const ch = (shift: number) => Math.max(0, Math.min(255, ((c >> shift) & 0xff) + delta));
    return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
  };

  // 1. Always-visible health bar capsule (drawn first so the shield overlaps its left edge).
  const capX = 100;
  const capY = 78;
  const capW = 168;
  const capH = 34;
  g.save();
  g.shadowColor = "rgba(0, 0, 0, 0.55)";
  g.shadowBlur = 6;
  g.shadowOffsetY = 2;
  g.beginPath();
  g.roundRect(capX, capY, capW, capH, 10);
  const capBg = g.createLinearGradient(0, capY, 0, capY + capH);
  capBg.addColorStop(0, "#241e2c");
  capBg.addColorStop(1, "#120f17");
  g.fillStyle = capBg;
  g.fill();
  g.restore();

  g.beginPath();
  g.roundRect(capX, capY, capW, capH, 10);
  g.lineWidth = 2.5;
  g.strokeStyle = "#9c793b";
  g.stroke();

  const bx = 114;
  const by = 86;
  const bw = capX + capW - bx - 8;
  const bh = 18;
  g.beginPath();
  g.roundRect(bx, by, bw, bh, 5);
  g.fillStyle = "#0b0910";
  g.fill();

  const clamped = Math.max(0, Math.min(1, health));
  if (clamped > 0) {
    g.save();
    g.beginPath();
    g.roundRect(bx, by, bw, bh, 5);
    g.clip();
    const fillW = Math.max(6, bw * clamped);
    const hpGrad = g.createLinearGradient(0, by, 0, by + bh);
    if (clamped > 0.6) {
      hpGrad.addColorStop(0, "#8ff0a4");
      hpGrad.addColorStop(0.55, "#43b06a");
      hpGrad.addColorStop(1, "#2a7544");
    } else if (clamped > 0.3) {
      hpGrad.addColorStop(0, "#ffe07d");
      hpGrad.addColorStop(0.55, "#e5a93b");
      hpGrad.addColorStop(1, "#a67018");
    } else {
      hpGrad.addColorStop(0, "#ff8578");
      hpGrad.addColorStop(0.55, "#e0483a");
      hpGrad.addColorStop(1, "#9c241b");
    }
    g.fillStyle = hpGrad;
    g.fillRect(bx, by, fillW, bh);
    // Subtle top specular highlight on the bar.
    g.fillStyle = "rgba(255, 255, 255, 0.28)";
    g.fillRect(bx, by, fillW, 3);
    // Subtle tactical segment ticks.
    g.fillStyle = "rgba(11, 9, 16, 0.35)";
    for (const frac of [0.25, 0.5, 0.75]) {
      const tx = Math.round(bx + bw * frac);
      if (tx < bx + fillW - 2) g.fillRect(tx, by, 1.5, bh);
    }
    g.restore();
  }

  // 2. Active readiness medallions (only drawn when the unit can still move or attack).
  const actions: Array<"move" | "attack"> = [];
  if (canMove) actions.push("move");
  if (canAttack) actions.push("attack");
  actions.forEach((kind, idx) => {
    const cx = 148 + idx * 56;
    const cy = 44;
    const r = 24;

    g.save();
    g.shadowColor = "rgba(0, 0, 0, 0.65)";
    g.shadowBlur = 6;
    g.shadowOffsetY = 2;
    g.beginPath();
    g.arc(cx, cy, r + 2, 0, Math.PI * 2);
    g.fillStyle = "#100d15";
    g.fill();
    g.restore();

    const discGrad = g.createLinearGradient(0, cy - r, 0, cy + r);
    discGrad.addColorStop(0, "#2f2739");
    discGrad.addColorStop(1, "#16121d");
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = discGrad;
    g.fill();
    g.lineWidth = 3.5;
    g.strokeStyle = kind === "move" ? "#7df09a" : "#f3d692";
    g.stroke();

    if (kind === "move") {
      // Crisp filled forward arrow matching the HUD move glyph.
      g.save();
      g.translate(cx, cy);
      g.shadowColor = "rgba(0, 0, 0, 0.65)";
      g.shadowBlur = 2;
      g.shadowOffsetY = 1.5;
      g.beginPath();
      g.moveTo(-13, -3.5);
      g.lineTo(1, -3.5);
      g.lineTo(1, -10.5);
      g.lineTo(14, 0);
      g.lineTo(1, 10.5);
      g.lineTo(1, 3.5);
      g.lineTo(-13, 3.5);
      g.closePath();
      const arrowGrad = g.createLinearGradient(0, -10, 0, 10);
      arrowGrad.addColorStop(0, "#b8ffd0");
      arrowGrad.addColorStop(1, "#55d682");
      g.fillStyle = arrowGrad;
      g.fill();
      g.restore();
    } else {
      // Sculpted 45-degree broadsword silhouette.
      g.save();
      g.translate(cx, cy);
      g.rotate(-Math.PI / 4);
      g.shadowColor = "rgba(0, 0, 0, 0.65)";
      g.shadowBlur = 2;
      g.shadowOffsetY = 1.5;
      // Blade.
      g.beginPath();
      g.moveTo(15, 0);
      g.lineTo(8, -4);
      g.lineTo(-6, -4);
      g.lineTo(-6, 4);
      g.lineTo(8, 4);
      g.closePath();
      const bladeGrad = g.createLinearGradient(0, -4, 0, 4);
      bladeGrad.addColorStop(0, "#fff6d6");
      bladeGrad.addColorStop(0.5, "#f3d692");
      bladeGrad.addColorStop(1, "#c49438");
      g.fillStyle = bladeGrad;
      g.fill();
      // Fuller ridge.
      g.strokeStyle = "rgba(92, 62, 16, 0.55)";
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-4, 0);
      g.lineTo(10, 0);
      g.stroke();
      // Crossguard.
      g.fillStyle = "#d6ab52";
      g.beginPath();
      g.roundRect(-8.5, -8.5, 3.5, 17, 1.5);
      g.fill();
      // Grip & pommel.
      g.fillStyle = "#7a5228";
      g.fillRect(-14, -2, 5.5, 4);
      g.fillStyle = "#f3d692";
      g.beginPath();
      g.arc(-15, 0, 2.8, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  });

  // 3. Left-side heraldic shield with crest and figure count.
  const shieldCenter = 62;
  const shieldPath = (inset: number): void => {
    const [l, rEdge, t, b] = [10 + inset, SIZE - 14 - inset, 8 + inset, SIZE - 8 - inset];
    g.beginPath();
    g.moveTo(l, t);
    g.lineTo(rEdge, t);
    g.lineTo(rEdge, t + (b - t) * 0.58);
    g.quadraticCurveTo(rEdge, b - 14, shieldCenter, b);
    g.quadraticCurveTo(l, b - 14, l, t + (b - t) * 0.58);
    g.closePath();
  };

  g.save();
  g.shadowColor = "rgba(0, 0, 0, 0.65)";
  g.shadowBlur = 6;
  g.shadowOffsetY = 2;
  shieldPath(-3);
  g.fillStyle = "#120e16";
  g.fill();
  g.restore();

  const bezelGrad = g.createLinearGradient(0, 8, 0, SIZE - 8);
  bezelGrad.addColorStop(0, "#f7e5b2");
  bezelGrad.addColorStop(0.5, "#d6ab52");
  bezelGrad.addColorStop(1, "#8c6c34");
  shieldPath(1);
  g.fillStyle = bezelGrad;
  g.fill();

  shieldPath(5);
  g.fillStyle = "#1a1410";
  g.fill();

  const fieldGrad = g.createLinearGradient(0, 14, 0, SIZE - 14);
  fieldGrad.addColorStop(0, shade(colour, 24));
  fieldGrad.addColorStop(0.55, css(colour));
  fieldGrad.addColorStop(1, shade(colour, -28));
  shieldPath(7);
  g.fillStyle = fieldGrad;
  g.fill();

  const ink = css(crestInk(colour));
  g.fillStyle = ink;
  if (side === 0) g.fillRect(shieldCenter - 10, 20, 20, 15);
  else {
    g.beginPath();
    g.moveTo(shieldCenter, 18);
    g.lineTo(shieldCenter + 12, 36);
    g.lineTo(shieldCenter - 12, 36);
    g.closePath();
    g.fill();
  }

  g.save();
  g.font = "bold 66px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.shadowColor = "rgba(0, 0, 0, 0.5)";
  g.shadowBlur = 2;
  g.shadowOffsetY = 2;
  g.fillStyle = ink;
  g.fillText(String(figures), shieldCenter, 96);
  g.restore();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// The owner mark at the foot of a unit or city on the 3D map: a shield in the banner colour with the colour-blind crest (LP-08) and,
// on a tab beside it, the size of the stack. It always faces the player.
import { CanvasTexture, SRGBColorSpace } from "three";
import { crestInk, crestShape, hexColour, type CrestShape } from "../sprites";

const SIZE = 96;
/** The width of the tab with the count, left of the shield. */
const TAB = 48;
/** How wide a badge is against its height. */
export const badgeAspect = (count: string | undefined): number => (count === undefined ? 1 : (SIZE + TAB) / SIZE);

function crest(g: CanvasRenderingContext2D, shape: CrestShape, x: number, y: number, r: number): void {
  const poly = (...p: number[]): void => {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
    g.closePath();
    g.fill();
  };
  g.lineWidth = r * 0.45;
  switch (shape) {
    case "circle":
    case "ring":
      g.beginPath();
      g.arc(x, y, shape === "ring" ? r * 0.8 : r, 0, Math.PI * 2);
      if (shape === "ring") g.stroke();
      else g.fill();
      break;
    case "square":
      g.fillRect(x - r, y - r, r * 2, r * 2);
      break;
    case "triangle":
      poly(x, y - r, x + r, y + r, x - r, y + r);
      break;
    case "diamond":
      poly(x, y - r, x + r, y, x, y + r, x - r, y);
      break;
    case "cross":
      g.fillRect(x - r * 0.3, y - r, r * 0.6, r * 2);
      g.fillRect(x - r, y - r * 0.3, r * 2, r * 0.6);
      break;
    case "bar":
      g.fillRect(x - r, y - r * 0.4, r * 2, r * 0.8);
      break;
    case "chevron":
      poly(x - r, y + r, x, y - r, x + r, y + r, x, y + r * 0.2);
      break;
  }
}

/** The badge texture; without a banner the shield is dark and has no crest. */
export function badgeTexture(banner: string | undefined, order: number, count: string | undefined): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.height = SIZE;
  canvas.width = SIZE * badgeAspect(count);
  const g = canvas.getContext("2d")!;
  if (count !== undefined) {
    for (const [colour, inset] of [["#1a1410", 0], ["#f3e6c0", 4], ["#1d2230", 8]] as const) {
      g.fillStyle = colour;
      g.beginPath();
      g.roundRect(inset, 10 + inset, TAB + 40, 70 - inset * 2, 14 - inset);
      g.fill();
    }
    g.fillStyle = "#ffffff";
    g.font = "bold 58px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(count, 34, 48);
    g.translate(TAB, 0);
  }
  const colour = hexColour(banner, 0x1d2740);
  const ink = `#${crestInk(colour).toString(16).padStart(6, "0")}`;
  const outline = (inset: number): void => {
    const [l, r, t, b] = [14 + inset, SIZE - 14 - inset, 6 + inset, SIZE - 6 - inset];
    g.beginPath();
    g.moveTo(l, t);
    g.lineTo(r, t);
    g.lineTo(r, t + (b - t) * 0.55);
    g.quadraticCurveTo(r, b - 12, SIZE / 2, b);
    g.quadraticCurveTo(l, b - 12, l, t + (b - t) * 0.55);
    g.closePath();
    g.fill();
  };
  g.fillStyle = "#1a1410";
  outline(-4);
  g.fillStyle = "#f3e6c0";
  outline(0);
  g.fillStyle = `#${colour.toString(16).padStart(6, "0")}`;
  outline(5);
  g.fillStyle = g.strokeStyle = ink;
  if (banner !== undefined) crest(g, crestShape(order), SIZE / 2, 44, 17);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The number of turns until a stack stands on a tile of its path: a disc in the path's colour. */
export function turnTexture(turns: number, colour: number): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  for (const [fill, r] of [["#1a1410", 31], [`#${colour.toString(16).padStart(6, "0")}`, 27]] as const) {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(32, 32, r, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#1a1410";
  g.font = `bold ${turns > 9 ? 32 : 42}px system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(turns), 32, 35);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const LABEL_FONT = "600 44px system-ui, sans-serif";
const LABEL_HEIGHT = 64;

/** A city's name on a dark plate, and how wide it is against its height (UX-10). */
export function labelTexture(text: string): { texture: CanvasTexture; aspect: number } {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  g.font = LABEL_FONT;
  const width = Math.ceil(g.measureText(text).width) + 36;
  canvas.width = width;
  canvas.height = LABEL_HEIGHT;
  // Resizing the canvas resets its state.
  g.font = LABEL_FONT;
  g.fillStyle = "rgba(19, 16, 23, 0.78)";
  g.beginPath();
  g.roundRect(0, 0, canvas.width, LABEL_HEIGHT, 16);
  g.fill();
  g.fillStyle = "#f7ecd0";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, canvas.width / 2, LABEL_HEIGHT / 2 + 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: canvas.width / LABEL_HEIGHT };
}

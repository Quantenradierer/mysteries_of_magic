// Cartographic "terra incognita" textures for unexplored 3D map regions:
// 1. A repeating aged-parchment & cross-hatch base (`charts`) so the background is mostly calm, empty fields.
// 2. A world-spanning overlay (`stamps`) placing the sea creatures and compass rose in the same positions as the minimap.
import { CanvasTexture, ClampToEdgeWrapping, DataTexture, RepeatWrapping, RGBAFormat, SRGBColorSpace, type Texture } from "three";
import type { PlaneName } from "../terrain-art";

export const PARCHMENT_BG: Readonly<Record<PlaneName, number>> = {
  solarius: 0x9c8354,
  lunarius: 0x796a83,
};

interface Stamp {
  src: string;
  xFrac: number;
  yFrac: number;
  wFrac: number;
  img: HTMLImageElement | null;
}

const SOLARIUS_STAMPS: readonly Omit<Stamp, "img">[] = [
  { src: "/sea-serpent.png", xFrac: 0.25, yFrac: 0.26, wFrac: 0.14 },
  { src: "/sea-leviathan.png", xFrac: 0.72, yFrac: 0.24, wFrac: 0.14 },
  { src: "/sea-kraken.png", xFrac: 0.76, yFrac: 0.62, wFrac: 0.13 },
  { src: "/sea-galleon.png", xFrac: 0.34, yFrac: 0.7, wFrac: 0.12 },
];

const LUNARIUS_STAMPS: readonly Omit<Stamp, "img">[] = [
  { src: "/lunarius-hydra.png", xFrac: 0.44, yFrac: 0.26, wFrac: 0.15 },
  { src: "/lunarius-wyvern.png", xFrac: 0.8, yFrac: 0.38, wFrac: 0.14 },
  { src: "/lunarius-galley.png", xFrac: 0.22, yFrac: 0.56, wFrac: 0.14 },
  { src: "/lunarius-ammonite.png", xFrac: 0.62, yFrac: 0.7, wFrac: 0.13 },
];

const BASE_SIZE = 1024;
const WORLD_W = 1536;
const WORLD_H = 1024;

function fallbackTexture(r: number, g: number, b: number, a: number): DataTexture {
  const tex = new DataTexture(new Uint8Array([r, g, b, a]), 1, 1, RGBAFormat);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function drawCompassRose(ctx: CanvasRenderingContext2D, rx: number, ry: number, r: number, lunarius: boolean): void {
  const maxSpan = Math.hypot(WORLD_W, WORLD_H);
  ctx.save();
  ctx.strokeStyle = lunarius ? "rgba(54, 28, 62, 0.12)" : "rgba(78, 50, 22, 0.1)";
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(rx + Math.cos(a) * (r * 0.35), ry + Math.sin(a) * (r * 0.35));
    ctx.lineTo(rx + Math.cos(a) * maxSpan, ry + Math.sin(a) * maxSpan);
    ctx.stroke();
  }
  ctx.strokeStyle = lunarius ? "rgba(50, 24, 58, 0.3)" : "rgba(74, 46, 20, 0.28)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(rx, ry, r * 0.84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rx, ry, r * 0.3, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const isCardinal = i % 2 === 0;
    const isNorth = i === 6;
    const a = (i * Math.PI) / 4;
    const tip = isNorth ? r * 1.15 : isCardinal ? r * 0.96 : r * 0.64;
    const wing = isCardinal ? r * 0.2 : r * 0.13;
    const perp = a + Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(rx + Math.cos(a) * tip, ry + Math.sin(a) * tip);
    ctx.lineTo(rx + Math.cos(perp) * wing, ry + Math.sin(perp) * wing);
    ctx.lineTo(rx, ry);
    ctx.lineTo(rx - Math.cos(perp) * wing, ry - Math.sin(perp) * wing);
    ctx.closePath();
    ctx.fillStyle = isNorth ? "rgba(126, 44, 24, 0.36)" : "rgba(74, 46, 20, 0.24)";
    ctx.fill();
  }
  ctx.restore();
}

function paintBaseChart(ctx: CanvasRenderingContext2D, lunarius: boolean): void {
  ctx.fillStyle = lunarius ? "#7e6f88" : "#a48b5a";
  ctx.fillRect(0, 0, BASE_SIZE, BASE_SIZE);

  // Soft aged-vellum mottling (toroidally wrapped so edges tile cleanly)
  const blotches: [number, number, number, number][] = [
    [0.18, 0.22, 0.34, 0.1],
    [0.78, 0.18, 0.3, 0.08],
    [0.52, 0.52, 0.4, 0.09],
    [0.24, 0.82, 0.32, 0.08],
    [0.84, 0.78, 0.28, 0.1],
  ];
  for (const [fx, fy, fr, alpha] of blotches) {
    const r = BASE_SIZE * fr;
    for (const ox of [-BASE_SIZE, 0, BASE_SIZE]) {
      for (const oy of [-BASE_SIZE, 0, BASE_SIZE]) {
        const cx = fx * BASE_SIZE + ox;
        const cy = fy * BASE_SIZE + oy;
        if (cx + r < 0 || cx - r > BASE_SIZE || cy + r < 0 || cy - r > BASE_SIZE) continue;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, lunarius ? `rgba(52, 30, 62, ${alpha})` : `rgba(82, 54, 20, ${alpha})`);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, BASE_SIZE, BASE_SIZE);
      }
    }
  }

  // Diagonal sepia cross-hatching (step divides BASE_SIZE evenly for seamless tiling)
  const step = 16;
  ctx.save();
  ctx.strokeStyle = lunarius ? "rgba(48, 26, 56, 0.11)" : "rgba(74, 48, 20, 0.1)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let d = -BASE_SIZE; d < BASE_SIZE * 2; d += step) {
    ctx.moveTo(d, 0);
    ctx.lineTo(d + BASE_SIZE, BASE_SIZE);
  }
  ctx.stroke();

  // Subtle cartographic grid lines (4x4 per 20-tile repeat = every 5 tiles)
  ctx.strokeStyle = lunarius ? "rgba(48, 26, 56, 0.09)" : "rgba(74, 48, 20, 0.09)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let g = 0; g < BASE_SIZE; g += BASE_SIZE / 4) {
    ctx.moveTo(g + 0.5, 0);
    ctx.lineTo(g + 0.5, BASE_SIZE);
    ctx.moveTo(0, g + 0.5);
    ctx.lineTo(BASE_SIZE, g + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

function paintWorldStamps(ctx: CanvasRenderingContext2D, stamps: readonly Stamp[], lunarius: boolean): void {
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);
  drawCompassRose(ctx, WORLD_W - 72, WORLD_H - 72, 48, lunarius);

  ctx.save();
  ctx.globalAlpha = lunarius ? 0.44 : 0.42;
  for (const stamp of stamps) {
    const img = stamp.img;
    if (!img || !img.complete || img.naturalWidth <= 0) continue;
    const drawW = WORLD_W * stamp.wFrac;
    const drawH = drawW * (img.naturalHeight / img.naturalWidth);
    ctx.drawImage(img, WORLD_W * stamp.xFrac - drawW * 0.5, WORLD_H * stamp.yFrac - drawH * 0.5, drawW, drawH);
  }
  ctx.restore();
}

export interface ChartTextureSet {
  charts: Record<PlaneName, Texture>;
  stamps: Record<PlaneName, Texture>;
}

/** Builds the Solarius and Lunarius parchment base textures and world-aligned sea-creature overlays. */
export function createChartTextures(onUpdate?: () => void): ChartTextureSet {
  if (typeof document === "undefined") {
    return {
      charts: {
        solarius: fallbackTexture(0xa4, 0x8b, 0x5a, 255),
        lunarius: fallbackTexture(0x7e, 0x6f, 0x88, 255),
      },
      stamps: {
        solarius: fallbackTexture(0, 0, 0, 0),
        lunarius: fallbackTexture(0, 0, 0, 0),
      },
    };
  }

  const makeBase = (plane: PlaneName): Texture => {
    const canvas = document.createElement("canvas");
    canvas.width = BASE_SIZE;
    canvas.height = BASE_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fallbackTexture(0xa4, 0x8b, 0x5a, 255);
    paintBaseChart(ctx, plane === "lunarius");
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  const makeStamps = (plane: PlaneName, defs: readonly Omit<Stamp, "img">[]): Texture => {
    const canvas = document.createElement("canvas");
    canvas.width = WORLD_W;
    canvas.height = WORLD_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fallbackTexture(0, 0, 0, 0);
    const lunarius = plane === "lunarius";
    const stamps: Stamp[] = defs.map((d) => ({ ...d, img: null }));
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.wrapS = RepeatWrapping;
    tex.wrapT = ClampToEdgeWrapping;
    tex.anisotropy = 4;

    const repaint = () => {
      paintWorldStamps(ctx, stamps, lunarius);
      tex.needsUpdate = true;
      onUpdate?.();
    };
    repaint();

    if (typeof Image !== "undefined") {
      for (const stamp of stamps) {
        const img = new Image();
        img.onload = repaint;
        img.src = stamp.src;
        stamp.img = img;
      }
    }
    return tex;
  };

  return {
    charts: { solarius: makeBase("solarius"), lunarius: makeBase("lunarius") },
    stamps: {
      solarius: makeStamps("solarius", SOLARIUS_STAMPS),
      lunarius: makeStamps("lunarius", LUNARIUS_STAMPS),
    },
  };
}

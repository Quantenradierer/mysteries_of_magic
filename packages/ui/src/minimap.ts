// The minimap of explored territory (WLD-05, T-106). The page builds the model from the seat's
// terrain (one colour per tile, `null` for unexplored); `drawMinimap` paints it on a canvas. Pure
// data in, pixels out: no rule logic here.

/** One colour per tile, row-major (0xRRGGBB); `null` marks an unexplored tile. */
export interface Minimap {
  width: number;
  height: number;
  tiles: (number | null)[];
  /** The map window in tiles (T-828): drawn as a gold rectangle; the click centres the map. */
  viewport?: { x: number; y: number; width: number; height: number };
  /** Camera heading (azimuth) in radians; 0 looks north. */
  heading?: number;
}

const ROTATED_SCALE = 4;
const WATER_COLOURS = new Set([0x24507e, 0x17124a, 0x3f82b0, 0x3a38a0]);
const FOREST_COLOURS = new Set([0x2f6330, 0x1f6a5c]);
const HILLS_COLOURS = new Set([0x9a8648, 0x9a8450, 0x8a5f56]);
const MOUNTAIN_COLOURS = new Set([0x807a76, 0x81818c, 0x6d6788]);
const LUNARIUS_COLOURS = new Set([0x17124a, 0x3a38a0, 0x8f9af0, 0x85599a, 0x1f6a5c, 0xd49c86, 0x8a5f56, 0x6d6788, 0x27474a, 0xd0c8e8, 0xe83c74]);

function isLunariusChart(model: Minimap): boolean {
  return model.tiles.some((t) => t !== null && LUNARIUS_COLOURS.has(t));
}

function tileHash(x: number, y: number): number {
  return ((x * 73856093) ^ (y * 19349663)) & 0xff;
}

function tileAt(model: Minimap, x: number, y: number): number | null {
  if (x < 0 || x >= model.width || y < 0 || y >= model.height) return null;
  return model.tiles[y * model.width + x] ?? null;
}

/** Maps raw terrain RGBs to warm historic cartography tones (yellow-brownish Solarius; smoked dusk-plum & tarnished copper Lunarius). */
function antiqueColour(c: number): [number, number, number] {
  switch (c) {
    case 0x24507e: // Solarius ocean (pale aged vellum)
      return [0xdd, 0xcc, 0xa2];
    case 0x17124a: // Lunarius ocean (pale dusty-violet/slate parchment)
      return [0xc8, 0xbd, 0xcd];
    case 0x3f82b0: // Solarius shore (warm sandy shallows)
      return [0xd0, 0xbc, 0x8c];
    case 0x3a38a0: // Lunarius shore (muted lavender-taupe shallows)
      return [0xbc, 0xaf, 0xc0];
    case 0x58a0c0: // Solarius river
      return [0x7c, 0x8c, 0x72];
    case 0x8f9af0: // Lunarius river (muted dusk-amethyst ink)
      return [0x6f, 0x6b, 0x8c];
    case 0x6fa044: // Solarius grassland (rich golden-olive ochre)
      return [0x9c, 0x84, 0x48];
    case 0x85599a: // Lunarius grassland (warm bronze-plum)
      return [0x90, 0x72, 0x7d];
    case 0x2f6330: // Solarius forest
      return [0x70, 0x60, 0x30];
    case 0x1f6a5c: // Lunarius forest (deep smoked-plum)
      return [0x5f, 0x4b, 0x5c];
    case 0xd8bc74: // Solarius desert
      return [0xbc, 0x9c, 0x58];
    case 0xd49c86: // Lunarius desert (warm mauve-ochre)
      return [0xb4, 0x8e, 0x79];
    case 0x9a8648:
    case 0x9a8450: // Solarius hills
      return [0x8c, 0x70, 0x3d];
    case 0x8a5f56: // Lunarius hills (tarnished copper)
      return [0x8a, 0x63, 0x54];
    case 0x807a76:
    case 0x81818c: // Solarius mountains
      return [0x7d, 0x64, 0x3c];
    case 0x6d6788: // Lunarius mountains (dusk-plum ridge)
      return [0x72, 0x5a, 0x68];
    case 0x4e5a3c: // Solarius swamp
      return [0x6e, 0x62, 0x3a];
    case 0x27474a: // Lunarius swamp (smoked slate-plum)
      return [0x5a, 0x52, 0x62];
    case 0xdde6ec: // Solarius tundra
      return [0xc8, 0xb8, 0x8e];
    case 0xd0c8e8: // Lunarius tundra (pale lilac-vellum)
      return [0xce, 0xc4, 0xd4];
    case 0xa03a24: // Solarius volcano
      return [0x96, 0x46, 0x26];
    case 0xe83c74: // Lunarius volcano (ember-plum)
      return [0x9c, 0x44, 0x52];
    default:
      return [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff];
  }
}

function drawPeak(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, lunarius: boolean): void {
  const leftX = cx - w;
  const rightX = cx + w;
  const baseY = cy + h * 0.45;
  const tipY = cy - h * 0.6;

  // Sunlit western slope
  ctx.beginPath();
  ctx.moveTo(leftX, baseY);
  ctx.lineTo(cx, tipY);
  ctx.lineTo(cx + w * 0.06, baseY);
  ctx.closePath();
  ctx.fillStyle = lunarius ? "#b0826a" : "#b59763";
  ctx.fill();

  // Shaded eastern slope
  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.lineTo(rightX, baseY);
  ctx.lineTo(cx + w * 0.06, baseY);
  ctx.closePath();
  ctx.fillStyle = lunarius ? "#5a424e" : "#6e5130";
  ctx.fill();

  // Soft ivory / pale-lilac snow cap
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.38, cy - h * 0.14);
  ctx.lineTo(cx, tipY);
  ctx.lineTo(cx + w * 0.38, cy - h * 0.14);
  ctx.lineTo(cx + w * 0.12, cy - h * 0.04);
  ctx.lineTo(cx - w * 0.12, cy - h * 0.1);
  ctx.closePath();
  ctx.fillStyle = lunarius ? "#efe4ec" : "#efe2c4";
  ctx.fill();

  // Fine sepia silhouette & central ridge ink
  ctx.strokeStyle = "rgba(54, 34, 14, 0.68)";
  ctx.lineWidth = Math.max(0.55, w * 0.18);
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(leftX, baseY);
  ctx.lineTo(cx, tipY);
  ctx.lineTo(rightX, baseY);
  ctx.moveTo(cx, tipY);
  ctx.lineTo(cx + w * 0.05, baseY * 0.99);
  ctx.stroke();
}

function drawHill(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, lunarius: boolean): void {
  const baseY = cy + r * 0.42;
  ctx.beginPath();
  ctx.arc(cx, baseY, r, Math.PI * 1.06, Math.PI * 1.94);
  ctx.fillStyle = lunarius ? "#9c715c" : "#a88448";
  ctx.fill();

  // Subtle eastern shadow crescent
  ctx.beginPath();
  ctx.arc(cx, baseY, r * 0.92, Math.PI * 1.55, Math.PI * 1.94);
  ctx.lineTo(cx + r * 0.1, baseY);
  ctx.closePath();
  ctx.fillStyle = "rgba(72, 46, 18, 0.22)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, baseY, r, Math.PI * 1.06, Math.PI * 1.94);
  ctx.strokeStyle = "rgba(58, 36, 16, 0.62)";
  ctx.lineWidth = Math.max(0.55, r * 0.2);
  ctx.stroke();
}

/** Draws faint portolan rhumb lines radiating from a delicate corner compass rose. */
function drawPortolanOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, lunarius = false): void {
  if (typeof ctx.beginPath !== "function") return;
  const r = Math.max(7, Math.min(11, Math.min(width, height) * 0.065));
  const rx = width - r - 6;
  const ry = height - r - 6;
  const maxSpan = Math.hypot(width, height);

  ctx.save();
  // 16 faint rhumb lines radiating across the chart
  ctx.strokeStyle = lunarius ? "rgba(54, 28, 62, 0.14)" : "rgba(78, 50, 22, 0.11)";
  ctx.lineWidth = 0.65;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(rx + Math.cos(a) * (r * 0.35), ry + Math.sin(a) * (r * 0.35));
    ctx.lineTo(rx + Math.cos(a) * maxSpan, ry + Math.sin(a) * maxSpan);
    ctx.stroke();
  }

  // Subtle compass rose rings
  ctx.strokeStyle = lunarius ? "rgba(50, 24, 58, 0.34)" : "rgba(74, 46, 20, 0.32)";
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.arc(rx, ry, r * 0.84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rx, ry, r * 0.3, 0, Math.PI * 2);
  ctx.stroke();

  // 8-point compass star (4 intercardinal, 4 cardinal with accented North needle)
  for (let i = 0; i < 8; i++) {
    const isCardinal = i % 2 === 0;
    const isNorth = i === 6; // -PI/2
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
    ctx.fillStyle = isNorth ? "rgba(126, 44, 24, 0.42)" : "rgba(74, 46, 20, 0.28)";
    ctx.fill();
  }
  ctx.restore();
}

function vertexPoint(vx: number, vy: number, scale: number): [number, number] {
  const h = tileHash(vx, vy);
  return [
    vx * scale + ((h & 0xf) / 15 - 0.5) * scale * 0.32,
    vy * scale + (((h >> 4) & 0xf) / 15 - 0.5) * scale * 0.32,
  ];
}

/** Draws continuous hand-inked sepia coastline contours and faint outer water-lining where land meets sea. */
function drawCoastlines(ctx: CanvasRenderingContext2D, model: Minimap, scale: number): void {
  if (typeof ctx.beginPath !== "function") return;
  const isWater = (c: number | null) => c !== null && WATER_COLOURS.has(c);
  const isLand = (c: number | null) => c !== null && !WATER_COLOURS.has(c);

  const traceEdges = (insetWater: number) => {
    ctx.beginPath();
    for (let y = 0; y < model.height; y++) {
      for (let x = 0; x < model.width; x++) {
        if (!isLand(tileAt(model, x, y))) continue;
        const edges: [number, number, number, number, number, number][] = [
          [x, y, x + 1, y, 0, -1], // top
          [x + 1, y, x + 1, y + 1, 1, 0], // right
          [x + 1, y + 1, x, y + 1, 0, 1], // bottom
          [x, y + 1, x, y, -1, 0], // left
        ];
        for (const [ax, ay, bx, by, nx, ny] of edges) {
          if (!isWater(tileAt(model, x + nx, y + ny))) continue;
          const [px0, py0] = vertexPoint(ax, ay, scale);
          const [px1, py1] = vertexPoint(bx, by, scale);
          const ox = nx * insetWater;
          const oy = ny * insetWater;
          const mx = (px0 + px1) * 0.5 + ox + nx * scale * 0.1;
          const my = (py0 + py1) * 0.5 + oy + ny * scale * 0.1;
          ctx.moveTo(px0 + ox, py0 + oy);
          ctx.quadraticCurveTo(mx, my, px1 + ox, py1 + oy);
        }
      }
    }
    ctx.stroke();
  };

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(88, 62, 28, 0.08)";
  ctx.lineWidth = Math.max(0.45, scale * 0.11);
  traceEdges(scale * 0.78);

  ctx.strokeStyle = "rgba(88, 62, 28, 0.18)";
  ctx.lineWidth = Math.max(0.55, scale * 0.13);
  traceEdges(scale * 0.42);

  ctx.strokeStyle = "rgba(56, 36, 14, 0.44)";
  ctx.lineWidth = Math.max(0.75, scale * 0.19);
  traceEdges(0);
  ctx.restore();
}

function drawTreeDome(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.92, Math.PI * 2.08);
  ctx.closePath();
  ctx.fillStyle = "#675b2c";
  ctx.fill();
  ctx.strokeStyle = "rgba(48, 32, 12, 0.55)";
  ctx.lineWidth = Math.max(0.45, r * 0.24);
  ctx.stroke();
}

/** Draws miniature sepia tree-canopy clusters on forest tiles. */
function drawForests(ctx: CanvasRenderingContext2D, model: Minimap, scale: number): void {
  if (typeof ctx.beginPath !== "function") return;
  for (let y = 0; y < model.height; y++) {
    for (let x = 0; x < model.width; x++) {
      const c = tileAt(model, x, y);
      if (c === null || !FOREST_COLOURS.has(c)) continue;
      const hash = tileHash(x, y);
      const jx = ((hash & 0xf) / 15 - 0.5) * scale * 0.26;
      const jy = (((hash >> 4) & 0xf) / 15 - 0.5) * scale * 0.24;
      const cx = (x + 0.5) * scale + jx;
      const cy = (y + 0.56) * scale + jy;
      const r = scale * (0.3 + (hash % 3) * 0.03);
      drawTreeDome(ctx, cx - scale * 0.22, cy + scale * 0.06, r * 0.92);
      drawTreeDome(ctx, cx + scale * 0.2, cy - scale * 0.06, r);
    }
  }
}

function drawRelief(ctx: CanvasRenderingContext2D, model: Minimap, scale: number): void {
  if (typeof ctx.beginPath !== "function") return;
  const lunarius = isLunariusChart(model);

  for (let y = 0; y < model.height; y++) {
    for (let x = 0; x < model.width; x++) {
      const c = tileAt(model, x, y);
      if (c === null) continue;
      const hash = tileHash(x, y);
      const jx = ((hash & 0xf) / 15 - 0.5) * scale * 0.28;
      const jy = (((hash >> 4) & 0xf) / 15 - 0.5) * scale * 0.22;
      const cx = (x + 0.5) * scale + jx;
      const cy = (y + 0.5) * scale + jy;

      if (HILLS_COLOURS.has(c)) {
        drawHill(ctx, cx, cy, scale * 0.56, lunarius);
        const right = tileAt(model, x + 1, y);
        if (right !== null && HILLS_COLOURS.has(right) && (hash & 1) === 0) {
          drawHill(ctx, cx + scale * 0.5, cy + scale * 0.08, scale * 0.5, lunarius);
        }
      } else if (MOUNTAIN_COLOURS.has(c)) {
        const w = scale * (0.68 + (hash % 4) * 0.04);
        const h = scale * (0.98 + ((hash >> 3) % 4) * 0.07);
        drawPeak(ctx, cx, cy, w, h, lunarius);
        // Connect adjacent mountain tiles into legible ridges without overcrowding
        const right = tileAt(model, x + 1, y);
        if (right !== null && MOUNTAIN_COLOURS.has(right) && (hash & 1) === 0) {
          drawPeak(ctx, cx + scale * 0.5, cy + scale * 0.1, w * 0.8, h * 0.8, lunarius);
        }
      }
    }
  }
}

/**
 * The point of the world, in tiles with fractions, under normalized canvas coordinates; `undefined` outside the map.
 */
export function minimapPointAt(
  model: Pick<Minimap, "width" | "height">,
  nx: number,
  ny: number,
): { x: number; y: number } | undefined {
  const at = { x: nx * model.width, y: ny * model.height };
  return minimapTileAt(model, nx, ny) && at;
}

/**
 * Maps normalized canvas coordinates `(nx, ny)` in `[0, 1] x [0, 1]` to the world tile under that
 * point on the north-up minimap. Returns `undefined` outside the map.
 */
export function minimapTileAt(
  model: Pick<Minimap, "width" | "height">,
  nx: number,
  ny: number,
): { x: number; y: number } | undefined {
  if (model.width <= 0 || model.height <= 0) return undefined;
  const wx = nx * model.width;
  const wy = ny * model.height;
  if (wx < 0 || wx >= model.width || wy < 0 || wy >= model.height) return undefined;
  return { x: Math.floor(wx), y: Math.floor(wy) };
}

function drawViewport(ctx: CanvasRenderingContext2D, model: Minimap): void {
  if (!model.viewport) return;
  ctx.strokeStyle = VIEWPORT_COLOUR;
  ctx.lineWidth = 1;
  const v = model.viewport;
  const vx = ((v.x % model.width) + model.width) % model.width;
  const vw = Math.min(v.width, model.width);
  const vy = Math.max(0, Math.min(model.height - 1, v.y));
  const vh = Math.max(1, Math.min(v.height, model.height - vy));
  const heading = model.heading ?? 0;
  if (heading !== 0) {
    const rw = Math.max(1, vw - 1);
    const rh = Math.max(1, vh - 1);
    const cx = vx + vw / 2;
    const cy = vy + vh / 2;
    const halfDiag = Math.hypot(vw, vh) / 2;
    const drawRotatedAt = (ox: number) => {
      ctx.save();
      ctx.translate(cx + ox, cy);
      ctx.rotate(-heading);
      ctx.translate(-(cx + ox), -cy);
      ctx.strokeRect(vx + ox + 0.5, vy + 0.5, rw, rh);
      ctx.restore();
    };
    drawRotatedAt(0);
    if (cx + halfDiag > model.width) drawRotatedAt(-model.width);
    if (cx - halfDiag < 0) drawRotatedAt(model.width);
    return;
  }
  if (vx + vw <= model.width) {
    ctx.strokeRect(vx + 0.5, vy + 0.5, Math.max(1, vw - 1), Math.max(1, vh - 1));
  } else {
    const leftW = vx + vw - model.width;
    const yTop = vy + 0.5;
    const yBot = vy + Math.max(1, vh - 1) + 0.5;
    ctx.beginPath();
    // Right slice from vx to the east wrap edge.
    ctx.moveTo(vx + 0.5, yBot);
    ctx.lineTo(vx + 0.5, yTop);
    ctx.lineTo(model.width, yTop);
    ctx.moveTo(vx + 0.5, yBot);
    ctx.lineTo(model.width, yBot);
    // Wrapped left slice from west wrap edge 0 to leftW.
    ctx.moveTo(0, yTop);
    ctx.lineTo(Math.max(1, leftW) - 0.5, yTop);
    ctx.lineTo(Math.max(1, leftW) - 0.5, yBot);
    ctx.lineTo(0, yBot);
    ctx.stroke();
  }
}

function fillImage(ctx: CanvasRenderingContext2D, model: Minimap, antique = false, lunarius = false): ImageData {
  const image = ctx.createImageData(model.width, model.height);
  model.tiles.forEach((colour, i) => {
    const o = i * 4;
    if (colour === null) {
      image.data[o] = lunarius ? 0x8c : 0xae;
      image.data[o + 1] = lunarius ? 0x7d : 0x95;
      image.data[o + 2] = lunarius ? 0x96 : 0x64;
      image.data[o + 3] = antique ? 0 : 255;
    } else if (antique) {
      const [r, g, b] = antiqueColour(colour);
      image.data[o] = r;
      image.data[o + 1] = g;
      image.data[o + 2] = b;
      image.data[o + 3] = 255;
    } else {
      image.data[o] = (colour >> 16) & 0xff;
      image.data[o + 1] = (colour >> 8) & 0xff;
      image.data[o + 2] = colour & 0xff;
      image.data[o + 3] = 255;
    }
  });
  return image;
}

/** Subtle diagonal sepia cross-hatching and frontier ink over unexplored (terra incognita) tiles. */
function drawTerraIncognita(ctx: CanvasRenderingContext2D, model: Minimap, scale: number, lunarius = false): void {
  if (typeof ctx.beginPath !== "function" || typeof ctx.clip !== "function" || typeof ctx.rect !== "function") return;
  let hasUnexplored = false;
  ctx.save();
  ctx.beginPath();
  for (let y = 0; y < model.height; y++) {
    for (let x = 0; x < model.width; x++) {
      if (tileAt(model, x, y) !== null) continue;
      hasUnexplored = true;
      ctx.rect(x * scale, y * scale, scale, scale);
    }
  }
  if (!hasUnexplored) {
    ctx.restore();
    return;
  }
  ctx.clip();
  const w = model.width * scale;
  const h = model.height * scale;
  const step = 5;
  ctx.strokeStyle = lunarius ? "rgba(48, 26, 56, 0.13)" : "rgba(74, 48, 20, 0.11)";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let d = -h; d < w + h; d += step) {
    ctx.moveTo(d, 0);
    ctx.lineTo(d + h, h);
  }
  ctx.stroke();
  ctx.restore();

  // Faint broken sepia frontier where explored territory meets terra incognita
  ctx.save();
  ctx.strokeStyle = "rgba(78, 52, 24, 0.22)";
  ctx.lineWidth = 0.7;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let y = 0; y < model.height; y++) {
    for (let x = 0; x < model.width; x++) {
      if (tileAt(model, x, y) === null) continue;
      const dirs: [number, number, number, number, number, number][] = [
        [x, y, x + 1, y, 0, -1],
        [x + 1, y, x + 1, y + 1, 1, 0],
        [x + 1, y + 1, x, y + 1, 0, 1],
        [x, y + 1, x, y, -1, 0],
      ];
      for (const [ax, ay, bx, by, nx, ny] of dirs) {
        const ex = x + nx;
        const ey = y + ny;
        if (ex < 0 || ex >= model.width || ey < 0 || ey >= model.height) continue;
        if (tileAt(model, ex, ey) !== null) continue;
        const [px0, py0] = vertexPoint(ax, ay, scale);
        const [px1, py1] = vertexPoint(bx, by, scale);
        ctx.moveTo(px0, py0);
        ctx.lineTo(px1, py1);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}

interface NauticalStamp {
  src: string;
  xFrac: number;
  yFrac: number;
  wFrac: number;
  img: HTMLImageElement | null;
}

const SOLARIUS_STAMPS: NauticalStamp[] = [
  { src: "/sea-serpent.png", xFrac: 0.25, yFrac: 0.26, wFrac: 0.22, img: null },
  { src: "/sea-leviathan.png", xFrac: 0.72, yFrac: 0.24, wFrac: 0.22, img: null },
  { src: "/sea-kraken.png", xFrac: 0.76, yFrac: 0.62, wFrac: 0.21, img: null },
  { src: "/sea-galleon.png", xFrac: 0.34, yFrac: 0.7, wFrac: 0.2, img: null },
];

const LUNARIUS_STAMPS: NauticalStamp[] = [
  { src: "/lunarius-hydra.png", xFrac: 0.44, yFrac: 0.26, wFrac: 0.24, img: null },
  { src: "/lunarius-wyvern.png", xFrac: 0.8, yFrac: 0.38, wFrac: 0.22, img: null },
  { src: "/lunarius-galley.png", xFrac: 0.22, yFrac: 0.56, wFrac: 0.23, img: null },
  { src: "/lunarius-ammonite.png", xFrac: 0.62, yFrac: 0.7, wFrac: 0.21, img: null },
];

let pendingMinimap: { canvas: HTMLCanvasElement; model: Minimap; plane?: number } | null = null;

function ensureNauticalStamps(stamps: NauticalStamp[]): void {
  if (typeof Image === "undefined") return;
  for (const stamp of stamps) {
    if (stamp.img) continue;
    const img = new Image();
    img.onload = () => {
      if (pendingMinimap) drawMinimap(pendingMinimap.canvas, pendingMinimap.model, pendingMinimap.plane);
    };
    img.src = stamp.src;
    stamp.img = img;
  }
}

function drawNauticalFlourishes(ctx: CanvasRenderingContext2D, width: number, height: number, lunarius = false): void {
  ctx.save();
  const fine = lunarius ? "rgba(46, 24, 52, 0.24)" : "rgba(64, 40, 16, 0.22)";
  const stamps = lunarius ? LUNARIUS_STAMPS : SOLARIUS_STAMPS;
  ensureNauticalStamps(stamps);

  ctx.globalAlpha = lunarius ? 0.52 : 0.48;
  for (const stamp of stamps) {
    const img = stamp.img;
    if (!img || !img.complete || img.naturalWidth <= 0 || typeof ctx.drawImage !== "function") continue;
    const drawW = Math.max(24, width * stamp.wFrac);
    const drawH = drawW * (img.naturalHeight / img.naturalWidth);
    ctx.drawImage(img, width * stamp.xFrac - drawW * 0.5, height * stamp.yFrac - drawH * 0.5, drawW, drawH);
  }
  ctx.globalAlpha = 1;

  // Cartographic scale bar near bottom-center-right
  const scx = width * 0.56;
  const scy = height - 8;
  ctx.strokeStyle = fine;
  ctx.beginPath();
  ctx.moveTo(scx - 12, scy);
  ctx.lineTo(scx + 12, scy);
  ctx.moveTo(scx - 12, scy - 2);
  ctx.lineTo(scx - 12, scy + 1);
  ctx.moveTo(scx, scy - 1.5);
  ctx.lineTo(scx, scy + 1);
  ctx.moveTo(scx + 12, scy - 2);
  ctx.lineTo(scx + 12, scy + 1);
  ctx.stroke();

  ctx.restore();
}

/** Soft aged-parchment edge vignette and delicate double-ruled cartographic neatline. */
function drawParchmentVignetteAndNeatline(ctx: CanvasRenderingContext2D, width: number, height: number, lunarius = false): void {
  if (typeof ctx.createRadialGradient === "function") {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const outerR = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, outerR * 0.52, cx, cy, outerR);
    grad.addColorStop(0, lunarius ? "rgba(44, 22, 52, 0)" : "rgba(72, 46, 18, 0)");
    grad.addColorStop(1, lunarius ? "rgba(38, 18, 46, 0.24)" : "rgba(62, 38, 14, 0.2)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
  if (typeof ctx.strokeRect === "function") {
    ctx.save();
    ctx.strokeStyle = lunarius ? "rgba(46, 24, 52, 0.38)" : "rgba(64, 40, 16, 0.34)";
    ctx.lineWidth = 0.75;
    ctx.strokeRect(2.5, 2.5, Math.max(1, width - 5), Math.max(1, height - 5));
    ctx.strokeStyle = lunarius ? "rgba(46, 24, 52, 0.18)" : "rgba(64, 40, 16, 0.16)";
    ctx.lineWidth = 0.6;
    ctx.strokeRect(4.5, 4.5, Math.max(1, width - 9), Math.max(1, height - 9));
    // Faint cartographic degree ticks along the neatline
    ctx.strokeStyle = lunarius ? "rgba(52, 28, 58, 0.26)" : "rgba(74, 48, 20, 0.24)";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let x = 20; x < width - 12; x += 24) {
      ctx.moveTo(x, 2);
      ctx.lineTo(x, 5);
      ctx.moveTo(x, height - 2);
      ctx.lineTo(x, height - 5);
    }
    for (let y = 18; y < height - 10; y += 22) {
      ctx.moveTo(2, y);
      ctx.lineTo(5, y);
      ctx.moveTo(width - 2, y);
      ctx.lineTo(width - 5, y);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/** The painted chart of each minimap canvas without the view's frame: scrolling moves only the frame. */
const charts = new WeakMap<HTMLCanvasElement, { chart: HTMLCanvasElement; tiles: Minimap["tiles"]; lunarius: boolean; stamps: number }>();

function drawAntiqueChart(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  off: HTMLCanvasElement,
  offCtx: CanvasRenderingContext2D,
  model: Minimap,
  lunarius: boolean,
): void {
  // The chart is painted again once another sea creature has loaded.
  const stamps = (lunarius ? LUNARIUS_STAMPS : SOLARIUS_STAMPS).filter((s) => s.img?.complete).length;
  let kept = charts.get(canvas);
  if (!kept || kept.tiles !== model.tiles || kept.lunarius !== lunarius || kept.stamps !== stamps) {
    const chart = kept?.chart ?? document.createElement("canvas");
    const chartCtx = chart.getContext("2d");
    if (!chartCtx) return;
    paintChart(chartCtx, chart, off, offCtx, model, lunarius);
    kept = { chart, tiles: model.tiles, lunarius, stamps };
    charts.set(canvas, kept);
  }
  const [width, height] = [model.width * ROTATED_SCALE, model.height * ROTATED_SCALE];
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  ctx.drawImage(kept.chart, 0, 0);
  ctx.save();
  ctx.scale(ROTATED_SCALE, ROTATED_SCALE);
  drawViewport(ctx, model);
  ctx.restore();
}

function paintChart(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  off: HTMLCanvasElement,
  offCtx: CanvasRenderingContext2D,
  model: Minimap,
  lunarius: boolean,
): void {
  canvas.width = model.width * ROTATED_SCALE;
  canvas.height = model.height * ROTATED_SCALE;
  off.width = model.width;
  off.height = model.height;
  offCtx.putImageData(fillImage(offCtx, model, true, lunarius), 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  // Background: aged parchment (Solarius warm vellum; Lunarius dusk-plum), terra incognita hatching, compass rose, rhumb lines, and sea creatures
  ctx.fillStyle = lunarius ? "#8c7d96" : "#ae9564";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawTerraIncognita(ctx, model, ROTATED_SCALE, lunarius);
  drawPortolanOverlay(ctx, canvas.width, canvas.height, lunarius);
  drawNauticalFlourishes(ctx, canvas.width, canvas.height, lunarius);
  // Foreground: explored map terrain drawn on top of the background
  if ("filter" in ctx) ctx.filter = "blur(2.2px)";
  ctx.drawImage(off, -ROTATED_SCALE, -ROTATED_SCALE, canvas.width + ROTATED_SCALE * 2, canvas.height + ROTATED_SCALE * 2);
  if ("filter" in ctx) ctx.filter = "none";
  drawCoastlines(ctx, model, ROTATED_SCALE);
  drawForests(ctx, model, ROTATED_SCALE);
  drawRelief(ctx, model, ROTATED_SCALE);
  drawParchmentVignetteAndNeatline(ctx, canvas.width, canvas.height, lunarius);
  ctx.restore();
}

/** Paints the north-up model smoothly at 4x scale with cartographic hills & snow-capped peaks (or 1px per tile on minimal mock contexts). */
export function drawMinimap(canvas: HTMLCanvasElement, model: Minimap, plane?: number): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const heading = model.heading ?? 0;
  const off = typeof document !== "undefined" ? document.createElement("canvas") : null;
  const offCtx = off?.getContext("2d") ?? null;

  if (off && offCtx && typeof ctx.drawImage === "function") {
    pendingMinimap = { canvas, model, plane };
    const lunarius = plane === 1 || isLunariusChart(model);
    drawAntiqueChart(ctx, canvas, off, offCtx, model, lunarius);
    return;
  }

  if (heading === 0) {
    canvas.width = model.width;
    canvas.height = model.height;
    ctx.putImageData(fillImage(ctx, model), 0, 0);
    drawViewport(ctx, model);
    return;
  }

  canvas.width = model.width * ROTATED_SCALE;
  canvas.height = model.height * ROTATED_SCALE;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(ROTATED_SCALE, ROTATED_SCALE);
  ctx.fillStyle = "#4d3c24";
  ctx.fillRect(0, 0, model.width, model.height);
  model.tiles.forEach((colour, i) => {
    if (colour === null) return;
    ctx.fillStyle = `#${colour.toString(16).padStart(6, "0")}`;
    ctx.fillRect(i % model.width, Math.floor(i / model.width), 1, 1);
  });

  drawViewport(ctx, model);
  ctx.restore();
}

/** The viewport rectangle's colour (cartographer's vermilion ink on the aged map). */
const VIEWPORT_COLOUR = "#9e2a1c";

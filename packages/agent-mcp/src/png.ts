// Zero-dependency RGBA -> PNG encoder plus headless map and tactical battlefield visualizers
// so agents and QA tools can capture PNG snapshots without a browser.
import { deflateSync } from "node:zlib";
import type { BattleInfoView, BattleView, MapPieces } from "client-sdk";

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.allocUnsafe(4 + data.length);
  body.write(type, 0, 4, "ascii");
  Buffer.from(data).copy(body, 4);
  const out = Buffer.allocUnsafe(4 + body.length + 4);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 4 + body.length);
  return out;
}

/** Encodes a raw RGBA8888 buffer into a valid PNG byte buffer. */
export function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  if (width <= 0 || height <= 0) throw new Error("PNG dimensions must be positive");
  if (rgba.length !== width * height * 4) throw new Error("RGBA buffer size mismatch");

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA

  const stride = 1 + width * 4;
  const raw = Buffer.allocUnsafe(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * stride;
    raw[rowOff] = 0; // filter None
    Buffer.from(rgba.subarray(y * width * 4, (y + 1) * width * 4)).copy(raw, rowOff + 1);
  }

  return Buffer.concat([
    PNG_SIG,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

type Rgb = readonly [number, number, number];

const TERRAIN_COLORS: readonly Rgb[] = [
  [84, 152, 66],  // 0 grassland / plain
  [36, 98, 44],   // 1 forest
  [124, 114, 102], // 2 mountain
  [34, 84, 158],  // 3 ocean
  [158, 134, 72], // 4 hill
  [92, 110, 62],  // 5 swamp
  [196, 174, 102], // 6 desert
  [178, 198, 206], // 7 tundra
  [58, 128, 172], // 8 shore
];

function fillRect(
  rgba: Uint8Array,
  imgW: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  color: Rgb,
): void {
  const [r, g, b] = color;
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const i = (y * imgW + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
}

export interface RenderMapInput {
  width: number;
  height: number;
  wrapX: boolean;
  plane: number;
  cx: number;
  cy: number;
  radius: number;
  terrain: ReadonlyMap<number, number>;
  visible: ReadonlySet<number>;
  pieces: MapPieces;
}

/** Renders a tiled overland map viewport centered on `(cx, cy)` to PNG bytes. */
export function renderMapPng(input: RenderMapInput): Uint8Array {
  const cell = 14;
  const side = input.radius * 2 + 1;
  const w = side * cell;
  const h = side * cell;
  const rgba = new Uint8Array(w * h * 4);
  const planeOffset = input.plane * input.width * input.height;

  const wrapCoord = (x: number): number =>
    input.wrapX ? ((x % input.width) + input.width) % input.width : x;

  const unitAt = new Map<string, { mine: boolean }>();
  for (const u of input.pieces.units) {
    if (u.plane === input.plane) unitAt.set(`${u.x},${u.y}`, { mine: u.mine });
  }
  const cityAt = new Map<string, { mine: boolean }>();
  for (const c of input.pieces.cities) {
    if (c.plane === input.plane) cityAt.set(`${c.x},${c.y}`, { mine: c.mine });
  }
  const siteAt = new Map<string, string>();
  for (const s of input.pieces.sites) {
    if (s.plane === input.plane && !(s.kind === "lair" && s.cleared)) siteAt.set(`${s.x},${s.y}`, s.kind);
  }

  for (let row = 0; row < side; row += 1) {
    const wy = input.cy - input.radius + row;
    for (let col = 0; col < side; col += 1) {
      const wx = wrapCoord(input.cx - input.radius + col);
      const px = col * cell;
      const py = row * cell;
      if (wx < 0 || wx >= input.width || wy < 0 || wy >= input.height) {
        fillRect(rgba, w, px, py, cell, cell, [12, 12, 16]);
        continue;
      }
      const idx = planeOffset + wy * input.width + wx;
      const terr = input.terrain.get(idx);
      const vis = input.visible.has(idx);
      if (terr === undefined) {
        fillRect(rgba, w, px, py, cell, cell, [16, 18, 24]);
        continue;
      }
      const base = TERRAIN_COLORS[terr % TERRAIN_COLORS.length];
      const shaded: Rgb = vis
        ? base
        : [Math.floor(base[0] * 0.55), Math.floor(base[1] * 0.55), Math.floor(base[2] * 0.55)];
      fillRect(rgba, w, px, py, cell, cell, shaded);

      const key = `${wx},${wy}`;
      if (siteAt.has(key)) fillRect(rgba, w, px + 2, py + 2, cell - 4, cell - 4, [168, 92, 224]);
      const city = cityAt.get(key);
      if (city) {
        fillRect(
          rgba,
          w,
          px + 2,
          py + 2,
          cell - 4,
          cell - 4,
          city.mine ? [72, 206, 255] : [235, 92, 92],
        );
      }
      const unit = unitAt.get(key);
      if (unit) {
        fillRect(
          rgba,
          w,
          px + 4,
          py + 4,
          cell - 8,
          cell - 8,
          unit.mine ? [255, 232, 74] : [255, 118, 48],
        );
      }
      if (wx === wrapCoord(input.cx) && wy === input.cy) {
        fillRect(rgba, w, px, py, cell, 1, [255, 255, 255]);
        fillRect(rgba, w, px, py + cell - 1, cell, 1, [255, 255, 255]);
      }
    }
  }
  return encodePng(w, h, rgba);
}

/** Renders the active tactical battle grid (terrain, walls, gates, and combatants) to PNG bytes. */
export function renderBattlePng(battle: BattleView, _info?: BattleInfoView | null): Uint8Array {
  const cell = 16;
  const gw = Math.max(1, battle.field.width);
  const gh = Math.max(1, battle.field.height);
  const w = gw * cell;
  const h = gh * cell;
  const rgba = new Uint8Array(w * h * 4);

  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      const idx = y * gw + x;
      const px = x * cell;
      const py = y * cell;
      const wall = battle.field.walls[idx] === 1;
      const gate = battle.field.gates[idx] === 1;
      const t = battle.field.terrain[idx] ?? 0;
      const base = TERRAIN_COLORS[t % TERRAIN_COLORS.length];
      fillRect(rgba, w, px, py, cell, cell, base);
      if (wall) fillRect(rgba, w, px + 1, py + 1, cell - 2, cell - 2, [130, 126, 120]);
      if (gate) fillRect(rgba, w, px + 2, py + 2, cell - 4, cell - 4, [186, 146, 86]);
    }
  }

  for (const c of battle.combatants) {
    const px = c.at.x * cell;
    const py = c.at.y * cell;
    if (c.at.x >= gw || c.at.y >= gh) continue;
    const isDefender = c.side === 0;
    const color: Rgb = isDefender ? [64, 198, 255] : [255, 92, 92];
    fillRect(rgba, w, px + 3, py + 3, cell - 6, cell - 6, color);
    if (c.done) fillRect(rgba, w, px + 6, py + 6, 4, 4, [40, 40, 40]);
  }
  return encodePng(w, h, rgba);
}

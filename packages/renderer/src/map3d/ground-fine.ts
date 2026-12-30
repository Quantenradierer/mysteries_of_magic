// High-detail 3D terrain mesh builder (32 cells/tile sampled, RTIN-simplified to <= 512 triangles/tile).
// Pure TypeScript, free of DOM and three.js scene objects so it can run inside a Web Worker.
import { CHUNK, wrapX } from "../geometry";
import { TERRAIN_IDS, terrainId, type PlaneName } from "../terrain-art";
import { fogLevel, terrainOf, UNEXPLORED } from "../tile-state";
import { SOLARIUS, LUNARIUS, type ChunkGround, type Pad, type ReliefMap } from "./relief";
import { detailCore, shadeGroundColour, shadeRiverBank, slopeShadeRock, type Detail, type GroundColourOut } from "./relief-fine";
import { wayLines, type WayCap } from "./ways3d";

/** Grid cells per tile side for high-detail sampling (4x today's 8, 16x finer area). */
export const FINE_CELLS = 32;

/** Maximum triangles per tile for high-detail terrain (4x today's 128). */
export const FINE_TRIS_PER_TILE = 512;

/** Maximum triangles per tile for very-high-detail terrain (full 32x32 resolution, 4x high). */
export const VERY_FINE_TRIS_PER_TILE = 2048;

const PAD_EDGE = 0.17;
const UNSEEN = 0.02;
const BLIGHT_R = 58 / 255;
const BLIGHT_G = 40 / 255;
const BLIGHT_B = 62 / 255;

const RIVER_CARVE_INNER = 0.09;
const RIVER_CARVE_OUTER = 0.30;
const RIVER_CARVE_DEPTH = 0.075;
const RIVER_SOURCE_TAPER = 0.28;

const LAVA: Record<PlaneName, readonly [number, number, number]> = {
  solarius: [1, 0.46, 0.12],
  lunarius: [1, 0.24, 0.46],
};

/** Base ground height per terrain id index (matching `TERRAIN_IDS` order). */
const BASE_BY_ID = new Float32Array([
  0.15, // 0: desert
  0.18, // 1: forest
  0.16, // 2: grassland
  0.30, // 3: hills
  0.36, // 4: mountains
  -0.60, // 5: ocean
  0.15, // 6: river
  -0.24, // 7: shore
  0.14, // 8: swamp
  0.18, // 9: tundra
  0.36, // 10: volcano
]);

const IDX_DESERT = 0;
const IDX_FOREST = 1;
const IDX_GRASSLAND = 2;
const IDX_HILLS = 3;
const IDX_MOUNTAINS = 4;
const IDX_OCEAN = 5;
const IDX_RIVER = 6;
const IDX_SHORE = 7;
const IDX_SWAMP = 8;
const IDX_TUNDRA = 9;
const IDX_VOLCANO = 10;

const TERRAIN_INDEX = new Map<string, number>(TERRAIN_IDS.map((id, i) => [id, i]));

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

// Precomputed lookup table for exp(-u * 3.2) over u = d^2 in [0, 4.5] (1024 steps).
const EXP_LUT_MAX = 4.5;
const EXP_LUT_N = 1024;
const EXP_LUT_SCALE = EXP_LUT_N / EXP_LUT_MAX;
const EXP32_LUT = new Float64Array(EXP_LUT_N + 2);
for (let i = 0; i <= EXP_LUT_N + 1; i++) {
  EXP32_LUT[i] = Math.exp(-(i / EXP_LUT_SCALE) * 3.2);
}
function exp32(dx: number): number {
  const f = dx * dx * EXP_LUT_SCALE;
  if (f >= EXP_LUT_N) return 0;
  const idx = f | 0;
  const t = f - idx;
  return EXP32_LUT[idx]! + (EXP32_LUT[idx + 1]! - EXP32_LUT[idx]!) * t;
}

/** Fast inline Solarius lattice hash in [0, 1), identical to `tileHash("solarius", x, y) / 4294967296`. */
function lattice(x: number, y: number): number {
  let h = (Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Value noise in [0, 1), wrapping east-west at `period`. */
function noise(x: number, y: number, period: number, salt: number): number {
  const i = x >= 0 ? x | 0 : Math.floor(x);
  const j = y >= 0 ? y | 0 : Math.floor(y);
  let u = x - i;
  let v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const i0 = i >= 0 && i < period ? i : ((i % period) + period) % period;
  const i1 = i0 + 1 >= period ? i0 + 1 - period : i0 + 1;
  const row = j + 64 + salt * 977;
  const a = lattice(i0, row);
  const b = lattice(i1, row);
  const c = lattice(i0, row + 1);
  const d = lattice(i1, row + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

interface Peak {
  x: number;
  y: number;
  h: number;
  r: number;
  /** 0 = peak, 1 = hill, 2 = volcano */
  kind: 0 | 1 | 2;
  /** Precomputed wrapX(floor(x), width) * 5 + tileY * 3 for ridge noise. */
  ridgeSeed: number;
  cosT: number;
  sinT: number;
  stretch: number;
  phase: number;
}

interface RiverSpan {
  points: readonly [number, number][];
  startCap?: WayCap;
  endCap?: WayCap;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface LocalPad {
  cx: number;
  cy: number;
  r: number;
  level: number;
}

interface LocalBlight {
  cx: number;
  cy: number;
}

/** Smooth 3x3-filtered world-space noise in [0, 1) that wraps east-west for any integer `width`. */
function macroNoise(wx: number, y: number, width: number, salt: number): number {
  let acc = 0;
  for (let dy = -1; dy <= 1; dy++) {
    const wy = dy === 0 ? 2 : 1;
    for (let dx = -1; dx <= 1; dx++) {
      const w = wy * (dx === 0 ? 2 : 1);
      acc += lattice(wrapX(wx + dx, width), y + dy + salt) * w;
    }
  }
  return acc / 16;
}

function peaksOf(map: ReliefMap, x: number, y: number): Peak[] {
  if (y < 0 || y >= map.height) return [];
  const wx = wrapX(x, map.width);
  const index = y * map.width + wx;
  const state = map.states[index]!;
  if (state === UNEXPLORED) return [];
  const id = terrainId(terrainOf(state));
  const roll = (n: number): number => lattice(wx * 17 + n, y * 31 + n * 7 + 5000);
  const flat = map.flat.has(index);
  if (id === "mountains") {
    const macro = clamp01((macroNoise(wx, y, map.width, 7100) - 0.25) * 2);
    const sx = x + (flat ? 0.12 + roll(4) * 0.2 : 0.08 + roll(4) * 0.36);
    const small: Peak = {
      x: sx,
      y: y + (flat ? 0.12 + roll(5) * 0.2 : 0.08 + roll(5) * 0.36),
      h: (0.38 + roll(6) * 0.36) * (flat ? 1 : 0.75 + macro * 0.5),
      r: flat ? 0.36 : 0.46 + roll(11) * 0.14,
      kind: 0,
      ridgeSeed: wrapX(Math.floor(sx), map.width) * 5 + y * 3,
      cosT: flat ? 1 : Math.cos(roll(12) * Math.PI),
      sinT: flat ? 0 : Math.sin(roll(12) * Math.PI),
      stretch: flat ? 1 : 0.85 + roll(13) * 0.3,
      phase: flat ? 0 : roll(14),
    };
    if (flat) return [small];
    const bx = x + 0.28 + roll(1) * 0.44;
    const theta = roll(8) * Math.PI;
    return [
      {
        x: bx,
        y: y + 0.28 + roll(2) * 0.44,
        h: (0.95 + roll(3) * 0.6) * (0.7 + macro * 0.6),
        r: 0.72 + roll(7) * 0.1,
        kind: 0,
        ridgeSeed: wrapX(Math.floor(bx), map.width) * 5 + y * 3,
        cosT: Math.cos(theta),
        sinT: Math.sin(theta),
        stretch: 0.84 + roll(9) * 0.35,
        phase: roll(10),
      },
      small,
    ];
  }
  if (id === "volcano") {
    return [{ x: x + 0.5, y: y + 0.5, h: 1.1, r: 0.95, kind: 2, ridgeSeed: 0, cosT: 1, sinT: 0, stretch: 1, phase: 0 }];
  }
  if (id === "hills") {
    const macro = clamp01((macroNoise(wx, y, map.width, 7200) - 0.25) * 2);
    const hScale = (0.7 + macro * 0.6) * (flat ? 0.35 : 1);
    const out: Peak[] = [];
    for (let n = 0; n < 3; n++) {
      const theta = roll(n + 17) * Math.PI;
      out.push({
        x: x + 0.15 + roll(n) * 0.7,
        y: y + 0.15 + roll(n + 5) * 0.7,
        h: (0.17 + roll(n + 9) * 0.16) * hScale,
        r: 0.44 + roll(n + 13) * 0.16,
        kind: 1,
        ridgeSeed: 0,
        cosT: Math.cos(theta),
        sinT: Math.sin(theta),
        stretch: 0.82 + roll(n + 21) * 0.36,
        phase: 0,
      });
    }
    return out;
  }
  return [];
}

function riverSample(px: number, py: number, span: RiverSpan): { dist: number; tipT: number } {
  const pts = span.points;
  let minSq = Infinity;
  let bestS = 0;
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[i + 1]!;
    const vx = bx - ax;
    const vy = by - ay;
    const lenSq = vx * vx + vy * vy;
    const segLen = Math.sqrt(lenSq);
    const t = lenSq > 0 ? clamp01(((px - ax) * vx + (py - ay) * vy) / lenSq) : 0;
    const dx = px - (ax + vx * t);
    const dy = py - (ay + vy * t);
    const dSq = dx * dx + dy * dy;
    if (dSq < minSq) {
      minSq = dSq;
      bestS = acc + segLen * t;
    }
    acc += segLen;
  }
  let tipT = 1;
  if (span.startCap === "source" || span.endCap === "source") {
    const taper = span.startCap === "source" && span.endCap === "source" ? Math.min(RIVER_SOURCE_TAPER, acc * 0.45) : RIVER_SOURCE_TAPER;
    if (taper > 0) {
      if (span.startCap === "source") tipT = Math.min(tipT, smooth(clamp01(bestS / taper)));
      if (span.endCap === "source") tipT = Math.min(tipT, smooth(clamp01((acc - bestS) / taper)));
    }
  }
  return { dist: Math.sqrt(minSq), tipT };
}

/**
 * Samples high-detail ground data (32 cells/tile) for a chunk of `w` x `h` tiles at `(x0, y0)`.
 * Includes a 1-cell border ring internally so normals match across neighbouring chunks and the east-west seam.
 */
export function sampleFineGround(map: ReliefMap, x0: number, y0: number, w = CHUNK, h = CHUNK): ChunkGround {
  const cells = FINE_CELLS;
  const cols = w * cells + 1;
  const rows = h * cells + 1;
  const n = cols * rows;
  const wide = cols + 2;
  const ring = new Float32Array(wide * (rows + 2));
  const heights = new Float32Array(n);
  const colours = new Float32Array(n * 3);
  const fogArr = new Float32Array(n);
  const normals = new Float32Array(n * 3);
  const rockMask = new Uint8Array(n);
  let low = Infinity;

  const { width, height, states, pads, blight, ways, plane } = map;
  const isLunarius = plane === "lunarius";
  const palette = plane === "lunarius" ? LUNARIUS : SOLARIUS;
  const palR = new Float32Array(11);
  const palG = new Float32Array(11);
  const palB = new Float32Array(11);
  for (let k = 0; k < 11; k++) {
    const rgb = palette[TERRAIN_IDS[k]!]!;
    palR[k] = rgb[0] / 255;
    palG[k] = rgb[1] / 255;
    palB[k] = rgb[2] / 255;
  }
  const [lavaR, lavaG, lavaB] = LAVA[plane];

  // Tile neighbourhood covering unwrapped columns [x0 - 2 .. x0 + w + 1] and rows [y0 - 2 .. y0 + h + 1].
  const gx0 = x0 - 2;
  const gy0 = y0 - 2;
  const gw = w + 4;
  const gh = h + 4;
  const gTotal = gw * gh;
  const tIdx = new Int8Array(gTotal).fill(-1);
  const tFog = new Float32Array(gTotal);
  const rawPeaks: Peak[][] = new Array(gTotal);

  for (let ly = 0; ly < gh; ly++) {
    const ty = gy0 + ly;
    const row = Math.min(height - 1, Math.max(0, ty));
    for (let lx = 0; lx < gw; lx++) {
      const tx = gx0 + lx;
      const wx = wrapX(tx, width);
      const st = states[row * width + wx]!;
      const cell = ly * gw + lx;
      tFog[cell] = fogLevel(st) / 2;
      if (st !== UNEXPLORED) {
        const id = terrainId(terrainOf(st)) ?? "grassland";
        tIdx[cell] = TERRAIN_INDEX.get(id) ?? IDX_GRASSLAND;
      }
      rawPeaks[cell] = peaksOf(map, tx, ty);
    }
  }

  // Per-tile homogeneity flags for fast 3x3 skipping when all 9 tiles match, and 5x5 homogeneous flag.
  const tHomog = new Int8Array(gTotal).fill(-1);
  const tFogHomog = new Float32Array(gTotal).fill(-1);
  const tHomog5x5 = new Int8Array(gTotal).fill(-1);
  const tDeepOcean = new Uint8Array(gTotal);
  for (let ly = 1; ly < gh - 1; ly++) {
    for (let lx = 1; lx < gw - 1; lx++) {
      const cell = ly * gw + lx;
      const t0 = tIdx[cell]!;
      const f0 = tFog[cell]!;
      let sameT = t0 >= 0;
      let sameF = true;
      for (let dy = -1; dy <= 1; dy++) {
        const rOff = (ly + dy) * gw + lx;
        for (let dx = -1; dx <= 1; dx++) {
          if (tIdx[rOff + dx] !== t0) sameT = false;
          if (tFog[rOff + dx] !== f0) sameF = false;
        }
      }
      if (sameT) tHomog[cell] = t0;
      if (sameF) tFogHomog[cell] = f0;
    }
  }

  // Per-tile spatial bins covering tiles [x0 - 1 .. x0 + w] x [y0 - 1 .. y0 + h] (indices 1..w+2 in local tile grid).
  const binPeaks: Peak[][] = new Array(gTotal);
  const binRivers: RiverSpan[][] = new Array(gTotal);
  const binPads: LocalPad[][] = new Array(gTotal);
  const binBlights: LocalBlight[][] = new Array(gTotal);

  const hasWays = Boolean(ways?.size);
  const rawRivers: RiverSpan[][] | undefined = hasWays ? new Array(gTotal) : undefined;
  if (hasWays && ways) {
    const isSea = (sx: number, sy: number): boolean => {
      const id = terrainId(terrainOf(states[sy * width + wrapX(sx, width)]!));
      return id === "ocean" || id === "shore";
    };
    for (let ly = 0; ly < gh; ly++) {
      const ty = gy0 + ly;
      if (ty < 0 || ty >= height) continue;
      for (let lx = 0; lx < gw; lx++) {
        const tx = gx0 + lx;
        const wx = wrapX(tx, width);
        if (states[ty * width + wx] === UNEXPLORED) continue;
        const shift = tx - wx;
        const spans: RiverSpan[] = [];
        for (const l of wayLines(ways, width, height, wx, ty, isSea)) {
          if (l.kind !== "river") continue;
          const pts = shift === 0 ? l.points : l.points.map(([px, py]): [number, number] => [px + shift, py]);
          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          for (const [px, py] of pts) {
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
          spans.push({ points: pts, startCap: l.startCap, endCap: l.endCap, minX, maxX, minY, maxY });
        }
        if (spans.length > 0) rawRivers![ly * gw + lx] = spans;
      }
    }
  }

  const hasPads = Boolean(pads?.size);
  const hasBlight = Boolean(blight?.size);

  for (let ly = 1; ly < gh - 1; ly++) {
    const ty = gy0 + ly;
    for (let lx = 1; lx < gw - 1; lx++) {
      const tx = gx0 + lx;
      const cell = ly * gw + lx;
      const minPx = tx - 0.05;
      const maxPx = tx + 1.05;
      const minPy = ty - 0.05;
      const maxPy = ty + 1.05;

      const peaksList: Peak[] = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          for (const p of rawPeaks[(ly + dy) * gw + lx + dx]!) {
            if (p.x + p.r >= minPx && p.x - p.r <= maxPx && p.y + p.r >= minPy && p.y - p.r <= maxPy) {
              peaksList.push(p);
            }
          }
        }
      }
      if (peaksList.length > 0) binPeaks[cell] = peaksList;

      if (rawRivers) {
        const riversList: RiverSpan[] = [];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const list = rawRivers[(ly + dy) * gw + lx + dx];
            if (!list) continue;
            for (const sp of list) {
              if (
                sp.maxX + RIVER_CARVE_OUTER >= minPx &&
                sp.minX - RIVER_CARVE_OUTER <= maxPx &&
                sp.maxY + RIVER_CARVE_OUTER >= minPy &&
                sp.minY - RIVER_CARVE_OUTER <= maxPy
              ) {
                riversList.push(sp);
              }
            }
          }
        }
        if (riversList.length > 0) binRivers[cell] = riversList;
      }

      if (hasPads && pads) {
        const padsList: LocalPad[] = [];
        for (let dy = -1; dy <= 1; dy++) {
          const nty = ty + dy;
          if (nty < 0 || nty >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const ntx = tx + dx;
            const index = nty * width + wrapX(ntx, width);
            const pad: Pad | undefined = pads.get(index);
            if (!pad) continue;
            const st = states[index]!;
            const id = terrainId(terrainOf(st)) ?? "grassland";
            if (st === UNEXPLORED || id === "volcano") continue;
            const level = Math.max(0.12, BASE_BY_ID[TERRAIN_INDEX.get(id) ?? IDX_GRASSLAND]!);
            padsList.push({ cx: ntx + pad.x, cy: nty + pad.y, r: pad.r, level });
          }
        }
        if (padsList.length > 0) binPads[cell] = padsList;
      }

      if (hasBlight && blight) {
        const blightList: LocalBlight[] = [];
        for (let dy = -1; dy <= 1; dy++) {
          const nty = ty + dy;
          if (nty < 0 || nty >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const ntx = tx + dx;
            const index = nty * width + wrapX(ntx, width);
            if (blight.has(index)) blightList.push({ cx: ntx + 0.5, cy: nty + 0.5 });
          }
        }
        if (blightList.length > 0) binBlights[cell] = blightList;
      }
    }
  }

  for (let ly = 2; ly < gh - 2; ly++) {
    for (let lx = 2; lx < gw - 2; lx++) {
      const cell = ly * gw + lx;
      const t0 = tHomog[cell]!;
      if (t0 < 0) continue;
      let allSame = true;
      for (let dy = -1; dy <= 1 && allSame; dy++) {
        const rOff = (ly + dy) * gw + lx;
        for (let dx = -1; dx <= 1; dx++) {
          if (tHomog[rOff + dx] !== t0) {
            allSame = false;
            break;
          }
        }
      }
      if (allSame) {
        if (!binBlights[cell]) tHomog5x5[cell] = t0;
        if (t0 === IDX_OCEAN && !binPads[cell] && !binBlights[cell] && !binRivers[cell]) tDeepOcean[cell] = 1;
      }
    }
  }

  // Precompute 1D fog Gaussian weights for each sample index i (-1..cols) and j (-1..rows).
  const numI = cols + 2;
  const numJ = rows + 2;
  const fogWx = new Float64Array(numI * 3);
  const fogWy = new Float64Array(numJ * 3);
  for (let ii = 0; ii < numI; ii++) {
    const px = x0 + (ii - 1) / cells;
    const fx = Math.floor(px);
    const dx0 = fx - 0.5 - px;
    const dx1 = fx + 0.5 - px;
    const dx2 = fx + 1.5 - px;
    fogWx[ii * 3] = Math.exp(-dx0 * dx0 * 4.5);
    fogWx[ii * 3 + 1] = Math.exp(-dx1 * dx1 * 4.5);
    fogWx[ii * 3 + 2] = Math.exp(-dx2 * dx2 * 4.5);
  }
  for (let jj = 0; jj < numJ; jj++) {
    const py = y0 + (jj - 1) / cells;
    const fy = Math.floor(py);
    const dy0 = fy - 0.5 - py;
    const dy1 = fy + 0.5 - py;
    const dy2 = fy + 1.5 - py;
    fogWy[jj * 3] = Math.exp(-dy0 * dy0 * 4.5);
    fogWy[jj * 3 + 1] = Math.exp(-dy1 * dy1 * 4.5);
    fogWy[jj * 3 + 2] = Math.exp(-dy2 * dy2 * 4.5);
  }

  // Precompute column-wise f=2 and f=5 lattice coordinates and smooth factors once per chunk.
  const colI2_0 = new Int32Array(numI);
  const colI2_1 = new Int32Array(numI);
  const colU2 = new Float64Array(numI);
  const colI5_0 = new Int32Array(numI);
  const colI5_1 = new Int32Array(numI);
  const colU5 = new Float64Array(numI);
  const colWpx = new Float64Array(numI);
  const colFx = new Int32Array(numI);
  const period2 = width * 2;
  const period5 = width * 5;
  for (let ii = 0; ii < numI; ii++) {
    const px = x0 + (ii - 1) / cells;
    const wpx = ((px % width) + width) % width;
    colWpx[ii] = wpx;
    colFx[ii] = Math.floor(px);
    const x2 = wpx * 2;
    const i2 = x2 | 0;
    const u2 = x2 - i2;
    colU2[ii] = u2 * u2 * (3 - 2 * u2);
    const i20 = i2 >= period2 ? i2 % period2 : i2;
    colI2_0[ii] = i20;
    colI2_1[ii] = i20 + 1 >= period2 ? 0 : i20 + 1;
    const x5 = wpx * 5;
    const i5 = x5 | 0;
    const u5 = x5 - i5;
    colU5[ii] = u5 * u5 * (3 - 2 * u5);
    const i50 = i5 >= period5 ? i5 % period5 : i5;
    colI5_0[ii] = i50;
    colI5_1[ii] = i50 + 1 >= period5 ? 0 : i50 + 1;
  }

  const detailOut: Detail = { rise: 0, tone: 1 };
  const colourOut: GroundColourOut = { r: 0, g: 0, b: 0, rock: 0 };

  for (let j = -1; j <= rows; j++) {
    const jj = j + 1;
    const py = y0 + j / cells;
    const fy = Math.floor(py);
    const lfy = fy - gy0;
    const fwy0 = fogWy[jj * 3]!;
    const fwy1 = fogWy[jj * 3 + 1]!;
    const fwy2 = fogWy[jj * 3 + 2]!;

    // Precompute Y lattice indices for f=2 and f=5 shared across this row.
    const y2 = py * 2;
    const j2 = Math.floor(y2);
    const v2 = smooth(y2 - j2);
    const row2_1 = j2 + 64 + 977;
    const row2_3 = j2 + 64 + 3 * 977;
    const row2_5 = j2 + 64 + 5 * 977;

    const y5 = py * 5;
    const j5 = Math.floor(y5);
    const v5 = smooth(y5 - j5);
    const row5_2 = j5 + 64 + 2 * 977;
    const row5_4 = j5 + 64 + 4 * 977;

    for (let i = -1; i <= cols; i++) {
      const ii = i + 1;
      const px = x0 + i / cells;
      const wpx = colWpx[ii]!;
      const fx = colFx[ii]!;
      const lfx = fx - gx0;

      // Fog of war (fast path when 3x3 tile neighbourhood has uniform fog).
      const fCell = lfy * gw + lfx;
      const fh = tFogHomog[fCell]!;
      let fogVal: number;
      if (fh >= 0) {
        fogVal = fh;
      } else {
        const fwx0 = fogWx[ii * 3]!;
        const fwx1 = fogWx[ii * 3 + 1]!;
        const fwx2 = fogWx[ii * 3 + 2]!;
        const fRow0 = (lfy - 1) * gw + lfx;
        const fRow1 = fCell;
        const fRow2 = (lfy + 1) * gw + lfx;
        const fSum = (fwx0 + fwx1 + fwx2) * (fwy0 + fwy1 + fwy2);
        fogVal =
          (fwy0 * (fwx0 * tFog[fRow0 - 1]! + fwx1 * tFog[fRow0]! + fwx2 * tFog[fRow0 + 1]!) +
            fwy1 * (fwx0 * tFog[fRow1 - 1]! + fwx1 * tFog[fRow1]! + fwx2 * tFog[fRow1 + 1]!) +
            fwy2 * (fwx0 * tFog[fRow2 - 1]! + fwx1 * tFog[fRow2]! + fwx2 * tFog[fRow2 + 1]!)) /
          fSum;
      }

      // Fast path: deep ocean surrounded by 5x5 ocean tiles has constant -0.6 height and ocean colour.
      if (tDeepOcean[fCell]) {
        const hOcean = -0.6;
        ring[jj * wide + ii] = hOcean;
        if (i >= 0 && j >= 0 && i < cols && j < rows) {
          const k = j * cols + i;
          heights[k] = hOcean;
          colours[k * 3] = palR[IDX_OCEAN]!;
          colours[k * 3 + 1] = palG[IDX_OCEAN]!;
          colours[k * 3 + 2] = palB[IDX_OCEAN]!;
          fogArr[k] = fogVal;
          if (hOcean < low) low = hOcean;
        }
        continue;
      }

      // Shared f=2 and f=5 noise: skip warp noise on 5x5 homogeneous land tiles where bx,by are unused.
      const u2 = colU2[ii]!;
      const i2_0 = colI2_0[ii]!;
      const i2_1 = colI2_1[ii]!;

      const a2_5 = lattice(i2_0, row2_5);
      const b2_5 = lattice(i2_1, row2_5);
      const c2_5 = lattice(i2_0, row2_5 + 1);
      const d2_5 = lattice(i2_1, row2_5 + 1);
      const n2_5 = a2_5 + (b2_5 - a2_5) * u2 + (c2_5 - a2_5) * v2 + (a2_5 - b2_5 - c2_5 + d2_5) * u2 * v2;

      const homog5Tid = tHomog5x5[fCell]!;
      let dxWarp = 0;
      let dyWarp = 0;
      let bx = px;
      let by = py;
      let homogTid = homog5Tid;
      let tx = fx;
      let ty = fy;
      let ltx = lfx;
      let lty = lfy;

      if (homog5Tid < 0) {
        const a2_1 = lattice(i2_0, row2_1);
        const b2_1 = lattice(i2_1, row2_1);
        const c2_1 = lattice(i2_0, row2_1 + 1);
        const d2_1 = lattice(i2_1, row2_1 + 1);
        const n2_1 = a2_1 + (b2_1 - a2_1) * u2 + (c2_1 - a2_1) * v2 + (a2_1 - b2_1 - c2_1 + d2_1) * u2 * v2;

        const a2_3 = lattice(i2_0, row2_3);
        const b2_3 = lattice(i2_1, row2_3);
        const c2_3 = lattice(i2_0, row2_3 + 1);
        const d2_3 = lattice(i2_1, row2_3 + 1);
        const n2_3 = a2_3 + (b2_3 - a2_3) * u2 + (c2_3 - a2_3) * v2 + (a2_3 - b2_3 - c2_3 + d2_3) * u2 * v2;

        const u5 = colU5[ii]!;
        const i5_0 = colI5_0[ii]!;
        const i5_1 = colI5_1[ii]!;

        const a5_2 = lattice(i5_0, row5_2);
        const b5_2 = lattice(i5_1, row5_2);
        const c5_2 = lattice(i5_0, row5_2 + 1);
        const d5_2 = lattice(i5_1, row5_2 + 1);
        const n5_2 = a5_2 + (b5_2 - a5_2) * u5 + (c5_2 - a5_2) * v5 + (a5_2 - b5_2 - c5_2 + d5_2) * u5 * v5;

        const a5_4 = lattice(i5_0, row5_4);
        const b5_4 = lattice(i5_1, row5_4);
        const c5_4 = lattice(i5_0, row5_4 + 1);
        const d5_4 = lattice(i5_1, row5_4 + 1);
        const n5_4 = a5_4 + (b5_4 - a5_4) * u5 + (c5_4 - a5_4) * v5 + (a5_4 - b5_4 - c5_4 + d5_4) * u5 * v5;

        dxWarp = (n2_1 - 0.5) * 0.62 + (n5_2 - 0.5) * 0.22;
        dyWarp = (n2_3 - 0.5) * 0.62 + (n5_4 - 0.5) * 0.22;
        bx = px + dxWarp;
        by = py + dyWarp;
        tx = Math.floor(bx);
        ty = Math.floor(by);
        ltx = tx - gx0;
        lty = ty - gy0;
        homogTid = tHomog[lty * gw + ltx]!;
      }

      let h = 0;
      let outR = 0;
      let outG = 0;
      let outB = 0;
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, s5 = 0, s6 = 0, s7 = 0, s8 = 0, s9 = 0, s10 = 0;

      if (homogTid >= 0) {
        h = BASE_BY_ID[homogTid]!;
        outR = palR[homogTid]!;
        outG = palG[homogTid]!;
        outB = palB[homogTid]!;
        if (homogTid === IDX_DESERT) s0 = 1;
        else if (homogTid === IDX_FOREST) s1 = 1;
        else if (homogTid === IDX_GRASSLAND) s2 = 1;
        else if (homogTid === IDX_HILLS) s3 = 1;
        else if (homogTid === IDX_MOUNTAINS) s4 = 1;
        else if (homogTid === IDX_OCEAN) s5 = 1;
        else if (homogTid === IDX_RIVER) s6 = 1;
        else if (homogTid === IDX_SHORE) s7 = 1;
        else if (homogTid === IDX_SWAMP) s8 = 1;
        else if (homogTid === IDX_TUNDRA) s9 = 1;
        else if (homogTid === IDX_VOLCANO) s10 = 1;
      } else {
        // Separable Gaussian weights for 3x3 base height (3.2) and colour/shares (8.0 = 3.2 * 2.5).
        const ex0 = exp32(tx - 0.5 - bx);
        const ex1 = exp32(tx + 0.5 - bx);
        const ex2 = exp32(tx + 1.5 - bx);
        const ey0 = exp32(ty - 0.5 - by);
        const ey1 = exp32(ty + 0.5 - by);
        const ey2 = exp32(ty + 1.5 - by);

        const cx0 = ex0 * ex0 * Math.sqrt(ex0);
        const cx1 = ex1 * ex1 * Math.sqrt(ex1);
        const cx2 = ex2 * ex2 * Math.sqrt(ex2);
        const cy0 = ey0 * ey0 * Math.sqrt(ey0);
        const cy1 = ey1 * ey1 * Math.sqrt(ey1);
        const cy2 = ey2 * ey2 * Math.sqrt(ey2);

        let sum = 0;
        let r = 0;
        let g = 0;
        let b = 0;
        let csum = 0;

        for (let oy = 0; oy < 3; oy++) {
          const ey = oy === 0 ? ey0 : oy === 1 ? ey1 : ey2;
          const cy = oy === 0 ? cy0 : oy === 1 ? cy1 : cy2;
          const baseCell = (lty + oy - 1) * gw + ltx - 1;
          for (let ox = 0; ox < 3; ox++) {
            const tid = tIdx[baseCell + ox]!;
            if (tid < 0) continue;
            const ex = ox === 0 ? ex0 : ox === 1 ? ex1 : ex2;
            const cx = ox === 0 ? cx0 : ox === 1 ? cx1 : cx2;
            const wgt = ex * ey + 1e-9;
            const cw = cx * cy + 1e-12;
            h += BASE_BY_ID[tid]! * wgt;
            sum += wgt;
            r += palR[tid]! * cw;
            g += palG[tid]! * cw;
            b += palB[tid]! * cw;
            csum += cw;
            if (tid === IDX_DESERT) s0 += cw;
            else if (tid === IDX_FOREST) s1 += cw;
            else if (tid === IDX_GRASSLAND) s2 += cw;
            else if (tid === IDX_HILLS) s3 += cw;
            else if (tid === IDX_MOUNTAINS) s4 += cw;
            else if (tid === IDX_OCEAN) s5 += cw;
            else if (tid === IDX_RIVER) s6 += cw;
            else if (tid === IDX_SHORE) s7 += cw;
            else if (tid === IDX_SWAMP) s8 += cw;
            else if (tid === IDX_TUNDRA) s9 += cw;
            else if (tid === IDX_VOLCANO) s10 += cw;
          }
        }

        if (sum === 0) {
          ring[jj * wide + ii] = UNSEEN;
          if (i >= 0 && j >= 0 && i < cols && j < rows) {
            const k = j * cols + i;
            heights[k] = UNSEEN;
            colours[k * 3] = 0;
            colours[k * 3 + 1] = 0;
            colours[k * 3 + 2] = 0;
            fogArr[k] = fogVal;
            if (UNSEEN < low) low = UNSEEN;
          }
          continue;
        }

        h /= sum;
        const invC = 1 / csum;
        outR = r * invC;
        outG = g * invC;
        outB = b * invC;
        s0 *= invC;
        s1 *= invC;
        s2 *= invC;
        s3 *= invC;
        s4 *= invC;
        s5 *= invC;
        s6 *= invC;
        s7 *= invC;
        s8 *= invC;
        s9 *= invC;
        s10 *= invC;
      }

      let lavaMix = 0;
      let ash = 0;
      let scree = 0;

      if (h > 0) {
        h += (n2_5 - 0.5) * 0.06;
        const gShare = s2 + s1;
        const rFade = 1 - clamp01(s6 * 2.5);
        if (gShare > 0.01 && rFade > 0.01) h += (noise(wpx, py, width, 15) - 0.5) * 0.05 * gShare * rFade;
        if (s3 > 0.01) h += (noise(wpx, py, width, 16) - 0.5) * 0.08 * s3;
        if (s0 > 0.01) h += (noise(wpx, py, width, 17) - 0.5) * 0.035 * s0;
        if (s9 > 0.01) h += (noise(wpx, py, width, 18) - 0.5) * 0.03 * s9;
        if (s8 > 0.01) h += (noise(wpx, py, width, 19) - 0.5) * 0.02 * s8;
        const peaks = binPeaks[fCell];
        if (peaks) {
          for (let pi = 0; pi < peaks.length; pi++) {
            const p = peaks[pi]!;
            const dx = px - p.x;
            const dy = py - p.y;
            const rx = dx * p.cosT + dy * p.sinT;
            const ry = -dx * p.sinT + dy * p.cosT;
            const d = Math.hypot(rx * p.stretch, ry / p.stretch) / p.r;
            if (d >= 1) continue;
            if (p.kind === 1) {
              const t = 1 - d * d;
              h += p.h * t * t;
            } else if (p.kind === 2) {
              const cone = 0.3 + p.h * (d < 0.2 ? 0.62 : Math.pow(1 - d, 1.1));
              if (cone > h) h = cone;
              const a = Math.min(1, (1 - d) * 3);
              if (a > ash) ash = a;
              const pool = d < 0.22 ? 1 - smooth(clamp01((d - 0.18) / 0.04)) : 0;
              let stream = 0;
              if (d < 0.78) {
                const band = Math.abs(Math.sin(Math.atan2(dy, dx) * 1.5 + d * 4));
                if (band < 0.12) {
                  stream = (1 - smooth(clamp01((band - 0.075) / 0.045))) * (1 - smooth(clamp01((d - 0.68) / 0.1)));
                }
              }
              const lm = pool > stream ? pool : stream;
              if (lm > lavaMix) lavaMix = lm;
            } else {
              const angle = Math.atan2(ry, rx) / (2 * Math.PI) + 0.5 + p.phase;
              const ridge = 0.72 + 0.54 * noise(angle * 8, d * 3 + p.ridgeSeed, 8, 6);
              const mtn = 0.22 + p.h * Math.pow(1 - d, 1.15) * ridge + (noise(wpx * 6, py * 6, width * 6, 7) - 0.5) * 0.16 * (1 - d);
              if (mtn > h) h = mtn;
              if (d > 0.40 && h > 0.12 && h < 0.55) {
                const radial = smooth(clamp01((d - 0.40) / 0.18)) * (1 - smooth(clamp01((d - 0.74) / 0.26)));
                const chute = smooth(clamp01((0.98 - ridge) / 0.35));
                const fan = radial * chute * (0.35 + 0.65 * (1 - s4));
                if (fan > scree) scree = fan;
              }
            }
          }
        }
      }

      if (ash > 0) {
        outR += (palR[IDX_VOLCANO]! - outR) * ash;
        outG += (palG[IDX_VOLCANO]! - outG) * ash;
        outB += (palB[IDX_VOLCANO]! - outB) * ash;
      }

      let bestCarve = 0;
      let bestBank = 0;
      let trailFade = 1;
      if (hasWays && h > 0) {
        const rivers = binRivers[fCell];
        if (rivers) {
          for (let ri = 0; ri < rivers.length; ri++) {
            const { dist, tipT } = riverSample(px, py, rivers[ri]!);
            const outer = RIVER_CARVE_OUTER * (0.45 + 0.55 * tipT);
            if (dist < outer) {
              const inner = RIVER_CARVE_INNER * tipT;
              const carve = (1 - smooth(clamp01((dist - inner) / (outer - inner)))) * tipT;
              if (carve > bestCarve) bestCarve = carve;
            }
            const bankOuter = 0.21 * (0.5 + 0.5 * tipT);
            const bankInner = 0.08 * tipT;
            if (dist < bankOuter) {
              const bank = (1 - smooth(clamp01((dist - bankInner) / (bankOuter - bankInner)))) * tipT;
              if (bank > bestBank) bestBank = bank;
            }
          }
          if (bestBank > 0) trailFade *= 1 - bestBank;
        }
      }
      if (hasPads && s2 + s3 > 0.02) {
        const localPads = binPads[fCell];
        if (localPads) {
          for (let pi = 0; pi < localPads.length; pi++) {
            const pad = localPads[pi]!;
            const far = Math.hypot(px - pad.cx, py - pad.cy) - pad.r;
            if (far < PAD_EDGE + 0.12) {
              trailFade *= smooth(clamp01(far / (PAD_EDGE + 0.12)));
            }
          }
        }
      }
      if (bestCarve > 0) scree *= 1 - bestCarve;

      detailCore(
        wpx,
        py,
        h,
        s0,
        s1,
        s2,
        s3,
        s4,
        s6,
        s8,
        s9,
        s10,
        width,
        undefined,
        detailOut,
        trailFade,
        scree,
      );

      h = h > 0.05 ? Math.max(0.035, h + detailOut.rise) : h + detailOut.rise;
      outR = clamp01(outR * detailOut.tone);
      outG = clamp01(outG * detailOut.tone);
      outB = clamp01(outB * detailOut.tone);

      colourOut.r = outR;
      colourOut.g = outG;
      colourOut.b = outB;
      shadeGroundColour(wpx, py, h, s2, s1, s3, s4, s7, s5, ash, isLunarius, width, undefined, colourOut, s0, s9, s8, trailFade, scree, s3, s6);
      outR = colourOut.r;
      outG = colourOut.g;
      outB = colourOut.b;
      let rock = colourOut.rock;

      if (lavaMix > 0) {
        outR += (lavaR - outR) * lavaMix;
        outG += (lavaG - outG) * lavaMix;
        outB += (lavaB - outB) * lavaMix;
        rock *= 1 - lavaMix;
      }

      if ((bestCarve > 0 || bestBank > 0) && h > 0) {
        const coastFade = smooth(clamp01(h / 0.08));
        h -= RIVER_CARVE_DEPTH * bestCarve * coastFade;
        colourOut.r = outR;
        colourOut.g = outG;
        colourOut.b = outB;
        shadeRiverBank(wpx, py, bestCarve, bestBank, coastFade, isLunarius, width, undefined, colourOut);
        outR = colourOut.r;
        outG = colourOut.g;
        outB = colourOut.b;
      }

      if (hasPads) {
        const localPads = binPads[fCell];
        if (localPads) {
          for (let pi = 0; pi < localPads.length; pi++) {
            const pad = localPads[pi]!;
            const far = Math.hypot(px - pad.cx, py - pad.cy) - pad.r;
            if (far < PAD_EDGE) {
              h += (pad.level - h) * (1 - smooth(clamp01(far / PAD_EDGE)));
            }
          }
        }
      }

      if (hasBlight) {
        const blights = binBlights[fCell];
        if (blights) {
          for (let bi = 0; bi < blights.length; bi++) {
            const bl = blights[bi]!;
            const dx = bx - bl.cx;
            const dy = by - bl.cy;
            const k = clamp01((0.66 - Math.max(Math.abs(dx), Math.abs(dy)) * 0.6 - Math.hypot(dx, dy) * 0.45) * 5) * 0.86;
            if (k > 0) {
              outR += (BLIGHT_R - outR) * k;
              outG += (BLIGHT_G - outG) * k;
              outB += (BLIGHT_B - outB) * k;
              rock *= 1 - k;
            }
          }
        }
      }

      ring[jj * wide + ii] = h;
      if (i >= 0 && j >= 0 && i < cols && j < rows) {
        const k = j * cols + i;
        heights[k] = h;
        colours[k * 3] = outR;
        colours[k * 3 + 1] = outG;
        colours[k * 3 + 2] = outB;
        rockMask[k] = Math.round(rock * 255);
        fogArr[k] = fogVal;
        if (h < low) low = h;
      }
    }
  }

  for (let j = 0; j < rows; j++) {
    const py = y0 + j / cells;
    for (let i = 0; i < cols; i++) {
      const k = (j + 1) * wide + i + 1;
      const nx = ((ring[k - 1]! - ring[k + 1]!) * cells) / 2;
      const nz = ((ring[k - wide]! - ring[k + wide]!) * cells) / 2;
      const len = Math.sqrt(nx * nx + nz * nz + 1);
      const idx = j * cols + i;
      const o = idx * 3;
      normals[o] = nx / len;
      normals[o + 1] = 1 / len;
      normals[o + 2] = nz / len;
      const rm = rockMask[idx]!;
      if (rm > 0) {
        slopeShadeRock(colWpx[i + 1]!, py, heights[idx]!, nx, nz, len, rm / 255, isLunarius, width, undefined, colours, o);
      }
    }
  }

  return { cols, rows, heights, colours, fog: fogArr, normals, low };
}

/** Output mesh buffers for a simplified high-detail terrain chunk (Worker-transferable typed arrays). */
export interface FineChunkMesh {
  position: Float32Array;
  normal: Float32Array;
  colour: Float32Array;
  fog: Float32Array;
  index: Uint32Array;
  triangleCount: number;
  vertexCount: number;
  low: number;
}

/** Linear-interpolation error at grid point `m` between endpoints `a` and `b`. */
function pointError(
  heights: Float32Array,
  colours: Float32Array,
  fog: Float32Array,
  a: number,
  b: number,
  m: number,
): number {
  const hm = heights[m]!;
  const wet = hm < -0.08 ? 0.35 : 1;
  const eh = Math.abs((heights[a]! + heights[b]!) * 0.5 - hm) * wet;
  const a3 = a * 3;
  const b3 = b * 3;
  const m3 = m * 3;
  const dr = Math.abs((colours[a3]! + colours[b3]!) * 0.5 - colours[m3]!);
  const dg = Math.abs((colours[a3 + 1]! + colours[b3 + 1]!) * 0.5 - colours[m3 + 1]!);
  const db = Math.abs((colours[a3 + 2]! + colours[b3 + 2]!) * 0.5 - colours[m3 + 2]!);
  const ec = Math.max(dr, dg, db) * 0.035 * wet;
  const ef = Math.abs((fog[a]! + fog[b]!) * 0.5 - fog[m]!) * 0.03;
  return eh + ec + ef;
}

/** Marks which vertices on a power-of-2 grid line (`start + step * k`, `k = 0..len`) must be kept on borders. */
function markBorderLine(
  heights: Float32Array,
  colours: Float32Array,
  fog: Float32Array,
  startIdx: number,
  stride: number,
  len: number,
  threshold: number,
  forceTileCorners: boolean,
  borderKeep: Uint8Array,
): void {
  const err1D = new Float32Array(len + 1);
  for (let s = 1; s < len; s <<= 1) {
    const step = s << 1;
    for (let m = s; m < len; m += step) {
      let e = pointError(heights, colours, fog, startIdx + (m - s) * stride, startIdx + (m + s) * stride, startIdx + m * stride);
      if (s > 1) {
        const hs = s >> 1;
        const el = err1D[m - hs]!;
        const er = err1D[m + hs]!;
        if (el > e) e = el;
        if (er > e) e = er;
      }
      err1D[m] = e;
    }
  }
  for (let m = 1; m < len; m++) {
    if ((forceTileCorners && m % FINE_CELLS === 0) || err1D[m]! > threshold) {
      borderKeep[startIdx + m * stride] = 1;
    }
  }
}

/** Recursively collects used vertices along a subdivided leg from `(ax, ay)` (exclusive) to `(cx, cy)` (inclusive). */
function collectSplitEdge(
  ax: number,
  ay: number,
  cx: number,
  cy: number,
  used: Uint8Array,
  cols: number,
  out: number[],
): void {
  if (Math.abs(ax - cx) > 1 || Math.abs(ay - cy) > 1) {
    const mx = (ax + cx) >> 1;
    const my = (ay + cy) >> 1;
    if (used[my * cols + mx]) {
      collectSplitEdge(ax, ay, mx, my, used, cols, out);
      collectSplitEdge(mx, my, cx, cy, used, cols, out);
      return;
    }
  }
  out.push(cy * cols + cx);
}

interface SquareBlock {
  sx: number;
  sy: number;
  size: number;
}

/** Tiles a rectangle of `w` x `h` tile units into maximal aligned power-of-2 squares in cell coordinates. */
function decomposeBlocks(w: number, h: number): SquareBlock[] {
  const blocks: SquareBlock[] = [];
  let ty = 0;
  while (ty < h) {
    let tx = 0;
    let maxRowStep = h - ty;
    for (let p = 16; p >= 1; p >>= 1) {
      if (p <= h - ty && ty % p === 0) {
        maxRowStep = p;
        break;
      }
    }
    while (tx < w) {
      let side = 1;
      for (let p = maxRowStep; p >= 1; p >>= 1) {
        if (p <= w - tx && tx % p === 0) {
          side = p;
          break;
        }
      }
      for (let by = 0; by < maxRowStep; by += side) {
        blocks.push({ sx: tx * FINE_CELLS, sy: (ty + by) * FINE_CELLS, size: side * FINE_CELLS });
      }
      tx += side;
    }
    ty += maxRowStep;
  }
  return blocks;
}

/**
 * Scales down a fine `ChunkGround` (sampled at `FINE_CELLS = 32`) via Right-Triangulated Irregular Network (RTIN)
 * to at most `maxTrisPerTile` triangles per tile, keeping border vertices identical between neighbouring chunks.
 */
export function simplifyChunkGround(
  ground: ChunkGround,
  x0: number,
  y0: number,
  w = CHUNK,
  h = CHUNK,
  maxTrisPerTile = FINE_TRIS_PER_TILE,
): FineChunkMesh {
  const { cols, rows, heights, colours, fog, normals, low } = ground;
  const maxTris = Math.max(2 * w * h, Math.floor(maxTrisPerTile * w * h));
  const err = new Float32Array(cols * rows);
  const borderKeep = new Uint8Array(cols * rows);
  const isEdgeVertex = new Uint8Array(cols * rows);
  const blocks = decomposeBlocks(w, h);

  // Scale border threshold inversely with triangle budget so shared edges remain identical across chunks.
  const borderThreshold = 0.0015 * (FINE_TRIS_PER_TILE / Math.max(16, maxTrisPerTile));
  const forceTileCorners = maxTrisPerTile >= 64;

  for (const { sx, sy, size } of blocks) {
    // Mark block boundary lines deterministically from 1D edge values only.
    markBorderLine(heights, colours, fog, sy * cols + sx, 1, size, borderThreshold, forceTileCorners, borderKeep);
    markBorderLine(heights, colours, fog, (sy + size) * cols + sx, 1, size, borderThreshold, forceTileCorners, borderKeep);
    markBorderLine(heights, colours, fog, sy * cols + sx, cols, size, borderThreshold, forceTileCorners, borderKeep);
    markBorderLine(heights, colours, fog, sy * cols + sx + size, cols, size, borderThreshold, forceTileCorners, borderKeep);
    for (let k = 0; k <= size; k++) {
      isEdgeVertex[sy * cols + sx + k] = 1;
      isEdgeVertex[(sy + size) * cols + sx + k] = 1;
      isEdgeVertex[(sy + k) * cols + sx] = 1;
      isEdgeVertex[(sy + k) * cols + sx + size] = 1;
    }

    // Bottom-up RTIN error propagation across scales step = 1, 2, ..., size / 2.
    // Inline pointError to avoid 500k+ function calls per chunk.
    for (let step = 1; step < size; step <<= 1) {
      const span = step << 1;
      const count = size / span;
      const stepCols = step * cols;

      // Horizontal edges of half-length `step`.
      for (let j = 0; j <= count; j++) {
        const my = sy + j * span;
        const rowOff = my * cols;
        for (let i = 0; i < count; i++) {
          const mx = sx + i * span + step;
          const m = rowOff + mx;
          let e: number;
          if (borderKeep[m]) {
            e = Infinity;
          } else {
            const a = rowOff + mx - step;
            const b = rowOff + mx + step;
            const hm = heights[m]!;
            const wet = hm < -0.08 ? 0.35 : 1;
            const a3 = a * 3;
            const b3 = b * 3;
            const m3 = m * 3;
            const dr = Math.abs((colours[a3]! + colours[b3]!) * 0.5 - colours[m3]!);
            const dg = Math.abs((colours[a3 + 1]! + colours[b3 + 1]!) * 0.5 - colours[m3 + 1]!);
            const db = Math.abs((colours[a3 + 2]! + colours[b3 + 2]!) * 0.5 - colours[m3 + 2]!);
            const dc = dr > dg ? (dr > db ? dr : db) : dg > db ? dg : db;
            e =
              (Math.abs((heights[a]! + heights[b]!) * 0.5 - hm) + dc * 0.035) * wet +
              Math.abs((fog[a]! + fog[b]!) * 0.5 - fog[m]!) * 0.03;
            if (step > 1) {
              const hs = step >> 1;
              if (j > 0) {
                const rAbove = (my - hs) * cols + mx;
                const el = err[rAbove - hs]!;
                const er = err[rAbove + hs]!;
                if (el > e) e = el;
                if (er > e) e = er;
              }
              if (j < count) {
                const rBelow = (my + hs) * cols + mx;
                const el = err[rBelow - hs]!;
                const er = err[rBelow + hs]!;
                if (el > e) e = el;
                if (er > e) e = er;
              }
            }
          }
          err[m] = e;
        }
      }

      // Vertical edges of half-length `step`.
      for (let j = 0; j < count; j++) {
        const my = sy + j * span + step;
        const rowOff = my * cols;
        for (let i = 0; i <= count; i++) {
          const mx = sx + i * span;
          const m = rowOff + mx;
          let e: number;
          if (borderKeep[m]) {
            e = Infinity;
          } else {
            const a = m - stepCols;
            const b = m + stepCols;
            const hm = heights[m]!;
            const wet = hm < -0.08 ? 0.35 : 1;
            const a3 = a * 3;
            const b3 = b * 3;
            const m3 = m * 3;
            const dr = Math.abs((colours[a3]! + colours[b3]!) * 0.5 - colours[m3]!);
            const dg = Math.abs((colours[a3 + 1]! + colours[b3 + 1]!) * 0.5 - colours[m3 + 1]!);
            const db = Math.abs((colours[a3 + 2]! + colours[b3 + 2]!) * 0.5 - colours[m3 + 2]!);
            const dc = dr > dg ? (dr > db ? dr : db) : dg > db ? dg : db;
            e =
              (Math.abs((heights[a]! + heights[b]!) * 0.5 - hm) + dc * 0.035) * wet +
              Math.abs((fog[a]! + fog[b]!) * 0.5 - fog[m]!) * 0.03;
            if (step > 1) {
              const hs = step >> 1;
              if (i > 0) {
                const cLeft = mx - hs;
                const el = err[(my - hs) * cols + cLeft]!;
                const er = err[(my + hs) * cols + cLeft]!;
                if (el > e) e = el;
                if (er > e) e = er;
              }
              if (i < count) {
                const cRight = mx + hs;
                const el = err[(my - hs) * cols + cRight]!;
                const er = err[(my + hs) * cols + cRight]!;
                if (el > e) e = el;
                if (er > e) e = er;
              }
            }
          }
          err[m] = e;
        }
      }

      // Diagonal edges of `span x span` squares.
      for (let j = 0; j < count; j++) {
        const my = sy + j * span + step;
        const rowOff = my * cols;
        for (let i = 0; i < count; i++) {
          const mx = sx + i * span + step;
          const m = rowOff + mx;
          const topOff = m - stepCols;
          const botOff = m + stepCols;
          const a = ((i + j) & 1) === 0 ? topOff - step : topOff + step;
          const b = ((i + j) & 1) === 0 ? botOff + step : botOff - step;
          const hm = heights[m]!;
          const wet = hm < -0.08 ? 0.35 : 1;
          const a3 = a * 3;
          const b3 = b * 3;
          const m3 = m * 3;
          const dr = Math.abs((colours[a3]! + colours[b3]!) * 0.5 - colours[m3]!);
          const dg = Math.abs((colours[a3 + 1]! + colours[b3 + 1]!) * 0.5 - colours[m3 + 1]!);
          const db = Math.abs((colours[a3 + 2]! + colours[b3 + 2]!) * 0.5 - colours[m3 + 2]!);
          const dc = dr > dg ? (dr > db ? dr : db) : dg > db ? dg : db;
          let e =
            (Math.abs((heights[a]! + heights[b]!) * 0.5 - hm) + dc * 0.035) * wet +
            Math.abs((fog[a]! + fog[b]!) * 0.5 - fog[m]!) * 0.03;
          const en = err[topOff]!;
          const es = err[botOff]!;
          const ew = err[m - step]!;
          const ee = err[m + step]!;
          if (en > e) e = en;
          if (es > e) e = es;
          if (ew > e) e = ew;
          if (ee > e) e = ee;
          err[m] = e;
        }
      }
    }
  }

  // After bottom-up propagation, mark unkept square-edge midpoints with -1 so hot loops only test `err[m] > threshold`.
  for (let k = 0; k < err.length; k++) {
    if (isEdgeVertex[k] && !borderKeep[k]) err[k] = -1;
  }

  const used = new Uint8Array(cols * rows);
  const pList: number[] = [];
  const qList: number[] = [];
  const maxEmitTris = maxTris + 65536;
  const trisBuf = new Uint32Array(maxEmitTris * 3);
  const borderLeaves = new Int32Array(16384 * 6);

  const emitForThreshold = (threshold: number): number => {
    let triPtr = 0;
    let blPtr = 0;
    used.fill(0);

    const visit = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void => {
      const span = Math.abs(ax - cx) + Math.abs(ay - cy);
      if (span > 1) {
        const mx = (ax + bx) >> 1;
        const my = (ay + by) >> 1;
        const m = my * cols + mx;
        const em = err[m]!;
        if (span > FINE_CELLS || em > threshold) {
          visit(cx, cy, ax, ay, mx, my);
          visit(bx, by, cx, cy, mx, my);
          return;
        }
        if (em < 0) {
          const ia = ay * cols + ax;
          const ib = by * cols + bx;
          const ic = cy * cols + cx;
          used[ia] = 1;
          used[ib] = 1;
          used[ic] = 1;
          borderLeaves[blPtr++] = ax;
          borderLeaves[blPtr++] = ay;
          borderLeaves[blPtr++] = bx;
          borderLeaves[blPtr++] = by;
          borderLeaves[blPtr++] = cx;
          borderLeaves[blPtr++] = cy;
          return;
        }
      }
      const ia = ay * cols + ax;
      const ib = by * cols + bx;
      const ic = cy * cols + cx;
      used[ia] = 1;
      used[ib] = 1;
      used[ic] = 1;
      trisBuf[triPtr++] = ia;
      trisBuf[triPtr++] = ib;
      trisBuf[triPtr++] = ic;
    };

    for (const { sx, sy, size } of blocks) {
      const ex = sx + size;
      const ey = sy + size;
      visit(sx, sy, ex, ey, ex, sy);
      visit(ex, ey, sx, sy, sx, ey);
    }

    for (let i = 0; i < blPtr; i += 6) {
      const ax = borderLeaves[i]!;
      const ay = borderLeaves[i + 1]!;
      const bx = borderLeaves[i + 2]!;
      const by = borderLeaves[i + 3]!;
      const cx = borderLeaves[i + 4]!;
      const cy = borderLeaves[i + 5]!;
      pList.length = 0;
      pList.push(ay * cols + ax);
      collectSplitEdge(ax, ay, cx, cy, used, cols, pList);
      qList.length = 0;
      qList.push(cy * cols + cx);
      collectSplitEdge(cx, cy, bx, by, used, cols, qList);

      const ib = by * cols + bx;
      const pkMinus1 = pList[pList.length - 2]!;
      for (let k = 0; k < pList.length - 2; k++) {
        trisBuf[triPtr++] = pList[k]!;
        trisBuf[triPtr++] = ib;
        trisBuf[triPtr++] = pList[k + 1]!;
      }
      for (let k = 0; k < qList.length - 1; k++) {
        trisBuf[triPtr++] = pkMinus1;
        trisBuf[triPtr++] = qList[k + 1]!;
        trisBuf[triPtr++] = qList[k]!;
      }
    }

    return triPtr / 3;
  };

  // Fast count-only traversal with span <= 2 shortcut for binary search.
  const countForThreshold = (threshold: number): number => {
    let count = 0;
    const visitCount = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void => {
      const span = Math.abs(ax - cx) + Math.abs(ay - cy);
      if (span <= 2) {
        if (span === 2) {
          const mx = (ax + bx) >> 1;
          const my = (ay + by) >> 1;
          count += err[my * cols + mx]! > threshold ? 2 : 1;
        } else {
          count++;
        }
        return;
      }
      const mx = (ax + bx) >> 1;
      const my = (ay + by) >> 1;
      if (span > FINE_CELLS || err[my * cols + mx]! > threshold) {
        visitCount(cx, cy, ax, ay, mx, my);
        visitCount(bx, by, cx, cy, mx, my);
      } else {
        count++;
      }
    };
    for (const { sx, sy, size } of blocks) {
      const ex = sx + size;
      const ey = sy + size;
      visitCount(sx, sy, ex, ey, ex, sy);
      visitCount(ex, ey, sx, sy, sx, ey);
    }
    return count;
  };

  // Binary search over [0, maxErr] using `countForThreshold` so we consistently utilize ~98-100% of maxTris.
  let maxErr = 0;
  for (let k = 0; k < err.length; k++) {
    const e = err[k]!;
    if (e < 1e9 && e > maxErr) maxErr = e;
  }

  // Reserve small headroom for border-fan triangles so first emit rarely exceeds maxTris.
  const searchTarget = maxTris > 8192 ? maxTris - 1500 : maxTris;
  let bestThreshold = maxErr + 0.001;
  if (countForThreshold(0) <= searchTarget) {
    bestThreshold = 0;
  } else {
    let lo = 0;
    let hi = Math.max(1e-4, maxErr);
    while (hi > 1e-5 && countForThreshold(hi * 0.25) <= searchTarget) hi *= 0.25;
    lo = countForThreshold(hi * 0.25) > searchTarget ? hi * 0.25 : 0;
    bestThreshold = hi;
    for (let iter = 0; iter < 14; iter++) {
      const mid = (lo + hi) * 0.5;
      const c = countForThreshold(mid);
      if (c > searchTarget) {
        lo = mid;
      } else {
        hi = mid;
        bestThreshold = mid;
        if (c >= searchTarget * 0.995) break;
      }
    }
  }

  let triCount = emitForThreshold(bestThreshold);
  // If border-fan re-triangulation still pushed total triangles over maxTris, bisect tightly upward.
  if (triCount > maxTris) {
    let lo = bestThreshold;
    let hi = bestThreshold * 1.15 + 1e-4;
    while (emitForThreshold(hi) > maxTris) {
      lo = hi;
      hi = hi * 1.5 + 1e-3;
    }
    let validThresh = hi;
    for (let iter = 0; iter < 8; iter++) {
      const mid = (lo + hi) * 0.5;
      const c = emitForThreshold(mid);
      if (c > maxTris) {
        lo = mid;
      } else {
        hi = mid;
        validThresh = mid;
        if (c >= maxTris * 0.992) break;
      }
    }
    triCount = emitForThreshold(validThresh);
  }

  // Compact used vertices into dense attribute arrays.
  const remap = new Int32Array(cols * rows).fill(-1);
  const indexLen = triCount * 3;
  const index = new Uint32Array(indexLen);
  const src: number[] = [];
  for (let i = 0; i < indexLen; i++) {
    const v = trisBuf[i]!;
    let u = remap[v]!;
    if (u < 0) {
      u = src.length;
      remap[v] = u;
      src.push(v);
    }
    index[i] = u;
  }

  const vertexCount = src.length;
  const position = new Float32Array(vertexCount * 3);
  const normal = new Float32Array(vertexCount * 3);
  const colour = new Float32Array(vertexCount * 3);
  const fogOut = new Float32Array(vertexCount);

  for (let k = 0; k < vertexCount; k++) {
    const v = src[k]!;
    const i = v % cols;
    const j = (v - i) / cols;
    const k3 = k * 3;
    const v3 = v * 3;
    position[k3] = x0 + i / FINE_CELLS;
    position[k3 + 1] = heights[v]!;
    position[k3 + 2] = y0 + j / FINE_CELLS;
    normal[k3] = normals[v3]!;
    normal[k3 + 1] = normals[v3 + 1]!;
    normal[k3 + 2] = normals[v3 + 2]!;
    colour[k3] = colours[v3]!;
    colour[k3 + 1] = colours[v3 + 1]!;
    colour[k3 + 2] = colours[v3 + 2]!;
    fogOut[k] = fog[v]!;
  }

  return {
    position,
    normal,
    colour,
    fog: fogOut,
    index,
    triangleCount: triCount,
    vertexCount,
    low,
  };
}

/**
 * Samples high-detail terrain (32 cells/tile) and simplifies it into mesh buffers within `maxTrisPerTile` (default 512).
 * Pure, self-contained, and safe to run inside a Web Worker.
 */
export function buildFineChunk(
  map: ReliefMap,
  x0: number,
  y0: number,
  w = CHUNK,
  h = CHUNK,
  maxTrisPerTile = FINE_TRIS_PER_TILE,
): FineChunkMesh {
  const ground = sampleFineGround(map, x0, y0, w, h);
  return simplifyChunkGround(ground, x0, y0, w, h, maxTrisPerTile);
}

/** Bilinear ground height at (`u`, `v`) tiles from the chunk's corner on a `ChunkGround` sampled at `cells` per tile. */
export function fineGroundHeight(g: ChunkGround, u: number, v: number, cells = FINE_CELLS): number {
  const a = Math.min(g.cols - 1.001, Math.max(0, u * cells));
  const b = Math.min(g.rows - 1.001, Math.max(0, v * cells));
  const i = Math.floor(a);
  const j = Math.floor(b);
  const s = a - i;
  const t = b - j;
  const k = j * g.cols + i;
  const top = g.heights[k]! + (g.heights[k + 1]! - g.heights[k]!) * s;
  const low = g.heights[k + g.cols]! + (g.heights[k + g.cols + 1]! - g.heights[k + g.cols]!) * s;
  return top + (low - top) * t;
}

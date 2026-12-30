// The shape of the 3D ground: tile states in, heights, colours and fog out. Pure, no three.js, so the tests
// need no canvas. One tile is one world unit; east-west everything wraps, also the noise. Rendering only: floats are
// fine here, nothing of this goes back to the core.
import { wrapX } from "../geometry";
import { TERRAIN_IDS, terrainId, tileHash, type PlaneName } from "../terrain-art";
import { fogLevel, terrainOf, UNEXPLORED } from "../tile-state";
import type { PropKind } from "./places/props";
import type { TreeKind } from "./places/trees";
import { detailAt, shadeGroundColour, shadeRiverBank, slopeShadeRock, type GroundColourOut } from "./relief-fine";
import { wayLines, type WayCap } from "./ways3d";

/** How far from the middle of its tile a find stands, east and south: clear of a unit there. */
export const LODE_AT = 0.27;

/** Grid cells per tile side. */
export const CELLS = 8;

export interface ReliefMap {
  width: number;
  height: number;
  states: Float64Array;
  plane: PlaneName;
  /** Tiles kept free of high peaks: a site, a city, a road or a river is on them. */
  flat: ReadonlySet<number>;
  /** Tiles with something to stand on level ground: a city or a site in the middle, or a find in its corner. */
  pads?: ReadonlyMap<number, Pad>;
  /** Corrupted tiles: dark earth, thorns and dead trees. */
  blight?: ReadonlySet<number>;
  /** Road and river bits per tile; used to carve riverbeds into the terrain. */
  ways?: ReadonlyMap<number, number>;
}

/** A level piece of a tile: its middle, from the tile's north-west corner, and its radius. */
export interface Pad {
  x: number;
  y: number;
  r: number;
}
/** Under a city or a site in the middle of its tile. The ground has a point every eighth of a tile, so a pad is a little wider than what stands on it. */
export const SITE_PAD: Pad = { x: 0.5, y: 0.5, r: 0.5 };
/** Under a find, `LODE_AT` from the middle. */
export const LODE_PAD: Pad = { x: 0.5 + LODE_AT, y: 0.5 + LODE_AT, r: 0.25 };
/** Over this distance the ground comes back from the level of a pad to its own. */
const PAD_EDGE = 0.17;
/** The colour of corrupted earth, sRGB. */
const BLIGHT = [58, 40, 62] as const;

/** What the ground is at one point. `fog` is 0 (never seen) to 1 (seen now). Colour is sRGB, 0 to 1. */
export interface GroundPoint {
  height: number;
  r: number;
  g: number;
  b: number;
  fog: number;
}

/** The ground height of each terrain, before hills and peaks; water is below 0. */
const BASE: Record<string, number> = {
  ocean: -0.6, shore: -0.24, swamp: 0.14, desert: 0.15, grassland: 0.16, river: 0.15, tundra: 0.18, forest: 0.18, hills: 0.3, mountains: 0.36, volcano: 0.36,
};
const BASE_BY_ID = Float64Array.from(TERRAIN_IDS, (id) => BASE[id]!);
const GRASSLAND_ID = TERRAIN_IDS.indexOf("grassland");
/** The height of ground nobody has seen; it is drawn dark, so only its flatness matters. */
const UNSEEN = 0.02;

type Rgb = readonly [number, number, number];
/** Glowing lava, sRGB 0 to 1. The ground shader knows it by its red being far above its blue. */
const LAVA: Record<PlaneName, Rgb> = { solarius: [1, 0.46, 0.12], lunarius: [1, 0.24, 0.46] };
/** Ground colours of Solarius, sRGB 0 to 255; the battlefield uses them too. */
export const SOLARIUS: Record<string, Rgb> = {
  ocean: [196, 178, 130], shore: [214, 196, 146], swamp: [80, 98, 62], desert: [220, 190, 122], grassland: [112, 156, 68], river: [106, 152, 68], tundra: [226, 233, 239], forest: [66, 110, 54], hills: [134, 146, 76], mountains: [130, 124, 118], volcano: [78, 62, 58],
};
/** Lunarius: violet meadows, rose deserts and dark violet rock; each terrain darker than on Solarius. Mountains stay above the brightness (0.36) from which the ground shader puts snow on rock. */
export const LUNARIUS: Record<string, Rgb> = {
  ocean: [79, 69, 115], shore: [107, 95, 148], swamp: [42, 74, 72], desert: [198, 150, 126], grassland: [116, 87, 126], river: [112, 84, 123], tundra: [197, 192, 216], forest: [57, 48, 85], hills: [124, 90, 82], mountains: [89, 82, 117], volcano: [59, 38, 57],
};

const lattice = (x: number, y: number): number => tileHash("solarius", x, y) / 4294967296;
const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const RIVER_CARVE_INNER = 0.09;
const RIVER_CARVE_OUTER = 0.30;
const RIVER_CARVE_DEPTH = 0.075;
const RIVER_SOURCE_TAPER = 0.28;

interface RiverSpan {
  points: readonly [number, number][];
  startCap?: WayCap;
  endCap?: WayCap;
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

/** Value noise, 0 to 1. `period` is the lattice width, so the noise joins up at the map seam. */
function noise(x: number, y: number, period: number, salt: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = smooth(x - i);
  const v = smooth(y - j);
  const i0 = wrapX(i, period);
  const i1 = wrapX(i + 1, period);
  const row = j + 64 + salt * 977;
  const a = lattice(i0, row);
  const b = lattice(i1, row);
  const c = lattice(i0, row + 1);
  const d = lattice(i1, row + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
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

interface Peak {
  x: number;
  y: number;
  h: number;
  r: number;
  kind: "peak" | "hill" | "volcano";
  cosT: number;
  sinT: number;
  stretch: number;
  phase: number;
}

/** The rises of a tile, in unwrapped tile units around column `x`. */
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
    const small: Peak = {
      x: x + (flat ? 0.12 + roll(4) * 0.2 : 0.08 + roll(4) * 0.36),
      y: y + (flat ? 0.12 + roll(5) * 0.2 : 0.08 + roll(5) * 0.36),
      h: (0.38 + roll(6) * 0.36) * (flat ? 1 : 0.75 + macro * 0.5),
      r: flat ? 0.36 : 0.46 + roll(11) * 0.14,
      kind: "peak",
      cosT: flat ? 1 : Math.cos(roll(12) * Math.PI),
      sinT: flat ? 0 : Math.sin(roll(12) * Math.PI),
      stretch: flat ? 1 : 0.85 + roll(13) * 0.3,
      phase: flat ? 0 : roll(14),
    };
    if (flat) return [small];
    const theta = roll(8) * Math.PI;
    return [
      {
        x: x + 0.28 + roll(1) * 0.44,
        y: y + 0.28 + roll(2) * 0.44,
        h: (0.95 + roll(3) * 0.6) * (0.7 + macro * 0.6),
        r: 0.72 + roll(7) * 0.1,
        kind: "peak",
        cosT: Math.cos(theta),
        sinT: Math.sin(theta),
        stretch: 0.84 + roll(9) * 0.35,
        phase: roll(10),
      },
      small,
    ];
  }
  if (id === "volcano") return [{ x: x + 0.5, y: y + 0.5, h: 1.1, r: 0.95, kind: "volcano", cosT: 1, sinT: 0, stretch: 1, phase: 0 }];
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
        kind: "hill",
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

/** Samples the ground of one map state. Peaks are kept per tile, so make a new one when the map changes. */
export class Relief {
  private readonly peaks = new Map<number, Peak[]>();
  private readonly rivers = new Map<number, ReadonlyArray<RiverSpan>>();
  private readonly palette: Record<string, Rgb>;
  private readonly palR: Float64Array;
  private readonly palG: Float64Array;
  private readonly palB: Float64Array;
  private readonly shares = new Float64Array(TERRAIN_IDS.length);
  private readonly colourScratch: GroundColourOut = { r: 0, g: 0, b: 0, rock: 0 };
  /** @internal Rock weight (0..1) from the most recent `at()` call for slope-driven shading. */
  lastRock = 0;

  /** With `fine` the ground has relief between the points of the ordinary grid (a trial); sample it with more `cells`. */
  constructor(readonly map: ReliefMap, private readonly fine = false) {
    this.palette = map.plane === "lunarius" ? LUNARIUS : SOLARIUS;
    this.palR = Float64Array.from(TERRAIN_IDS, (id) => this.palette[id]![0]);
    this.palG = Float64Array.from(TERRAIN_IDS, (id) => this.palette[id]![1]);
    this.palB = Float64Array.from(TERRAIN_IDS, (id) => this.palette[id]![2]);
  }

  private riverLinesAt(x: number, y: number): ReadonlyArray<RiverSpan> {
    if (!this.map.ways?.size || y < 0 || y >= this.map.height) return [];
    const key = (y + 1) * 65536 + x + 32768;
    let found = this.rivers.get(key);
    if (!found) {
      const wx = wrapX(x, this.map.width);
      const state = this.map.states[y * this.map.width + wx]!;
      if (state === UNEXPLORED) found = [];
      else {
        const shift = x - wx;
        const isSea = (sx: number, sy: number): boolean => {
          const id = terrainId(terrainOf(this.map.states[sy * this.map.width + wrapX(sx, this.map.width)]!));
          return id === "ocean" || id === "shore";
        };
        found = wayLines(this.map.ways, this.map.width, this.map.height, wx, y, isSea)
          .filter((l) => l.kind === "river")
          .map((l) => ({
            points: shift === 0 ? l.points : l.points.map(([px, py]): [number, number] => [px + shift, py]),
            startCap: l.startCap,
            endCap: l.endCap,
          }));
      }
      this.rivers.set(key, found);
    }
    return found;
  }

  private peaksAt(x: number, y: number): Peak[] {
    // Kept by unwrapped column, so a peak across the seam stands at the right side of it.
    const key = (y + 1) * 65536 + x + 32768;
    let found = this.peaks.get(key);
    if (!found) this.peaks.set(key, (found = peaksOf(this.map, x, y)));
    return found;
  }

  /** The height a pad is levelled to: that of its terrain, and always above the sea. */
  private level(index: number): number | undefined {
    const state = this.map.states[index]!;
    const id = terrainId(terrainOf(state)) ?? "grassland";
    // A volcano keeps its cone: nothing but a find in its corner can be there.
    return state === UNEXPLORED || id === "volcano" ? undefined : Math.max(0.12, BASE[id]!);
  }

  /** The ground at a point in tile units ((0, 0) is the north-west corner of tile (0, 0)); `out` is reused when given. */
  at(px: number, py: number, out: GroundPoint = { height: 0, r: 0, g: 0, b: 0, fog: 0 }): GroundPoint {
    const { width, height, states } = this.map;
    // Bent tile borders: the point is moved a little by noise before its tiles are looked up.
    const bx = px + (noise(px * 2, py * 2, width * 2, 1) - 0.5) * 0.62 + (noise(px * 5, py * 5, width * 5, 2) - 0.5) * 0.22;
    const by = py + (noise(px * 2, py * 2, width * 2, 3) - 0.5) * 0.62 + (noise(px * 5, py * 5, width * 5, 4) - 0.5) * 0.22;
    const tx = Math.floor(bx);
    const ty = Math.floor(by);
    let h = 0;
    let sum = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    let csum = 0;
    let lava = false;
    let ash = 0;
    const shares = this.shares;
    shares.fill(0);
    const share: Record<string, number> | undefined = this.fine ? {} : undefined;
    for (let y = ty - 1; y <= ty + 1; y++) {
      const rowOff = (y < 0 ? 0 : y >= height ? height - 1 : y) * width;
      const dy2 = (y + 0.5 - by) ** 2;
      for (let x = tx - 1; x <= tx + 1; x++) {
        const wx = x >= 0 && x < width ? x : wrapX(x, width);
        const state = states[rowOff + wx]!;
        if (state === UNEXPLORED) continue;
        const rawTid = Math.floor(state / 4);
        const tid = rawTid >= 0 && rawTid < TERRAIN_IDS.length ? rawTid : GRASSLAND_ID;
        const d = (x + 0.5 - bx) ** 2 + dy2;
        const w = Math.exp(-d * 3.2) + 1e-9;
        h += BASE_BY_ID[tid]! * w;
        sum += w;
        const cw = Math.exp(-d * 8) + 1e-12;
        r += this.palR[tid]! * cw;
        g += this.palG[tid]! * cw;
        b += this.palB[tid]! * cw;
        csum += cw;
        shares[tid]! += cw;
        if (share) {
          const id = TERRAIN_IDS[tid]!;
          share[id] = (share[id] ?? 0) + cw;
        }
      }
    }
    const sDesert = shares[0]!;
    const sForest = shares[1]!;
    const sGrass = shares[2]!;
    const sHills = shares[3]!;
    const sMtn = shares[4]!;
    const sOcean = shares[5]!;
    const sRiver = shares[6]!;
    const sShore = shares[7]!;
    const sSwamp = shares[8]!;
    const sTundra = shares[9]!;
    // The fog keeps close to the true tile borders: what is explored must be readable.
    let fog = 0;
    let fsum = 0;
    const fx = Math.floor(px);
    const fy = Math.floor(py);
    for (let y = fy - 1; y <= fy + 1; y++) {
      const rowOff = (y < 0 ? 0 : y >= height ? height - 1 : y) * width;
      const dy2 = (y + 0.5 - py) ** 2;
      for (let x = fx - 1; x <= fx + 1; x++) {
        const wx = x >= 0 && x < width ? x : wrapX(x, width);
        const st = states[rowOff + wx]!;
        const w = Math.exp(-((x + 0.5 - px) ** 2 + dy2) * 4.5);
        fog += ((st === UNEXPLORED ? 0 : st % 4) / 2) * w;
        fsum += w;
      }
    }
    out.fog = fog / fsum;
    if (sum === 0) {
      out.height = UNSEEN;
      out.r = out.g = out.b = 0;
      this.lastRock = 0;
      return out;
    }
    h /= sum;
    const invC = 1 / csum;
    if (h > 0) {
      h += (noise(px * 2, py * 2, width * 2, 5) - 0.5) * 0.06;
      const gShare = (sGrass + sForest) * invC;
      const rFade = 1 - clamp01((sRiver * invC) * 2.5);
      if (gShare > 0.01 && rFade > 0.01) h += (noise(px, py, width, 15) - 0.5) * 0.05 * gShare * rFade;
      const hShare = sHills * invC;
      if (hShare > 0.01) h += (noise(px, py, width, 16) - 0.5) * 0.08 * hShare;
      const dShare = sDesert * invC;
      if (dShare > 0.01) h += (noise(px, py, width, 17) - 0.5) * 0.035 * dShare;
      const tShare = sTundra * invC;
      if (tShare > 0.01) h += (noise(px, py, width, 18) - 0.5) * 0.03 * tShare;
      const wShare = sSwamp * invC;
      if (wShare > 0.01) h += (noise(px, py, width, 19) - 0.5) * 0.02 * wShare;
      for (let y = fy - 1; y <= fy + 1; y++)
        for (let x = fx - 1; x <= fx + 1; x++)
          for (const p of this.peaksAt(x, y)) {
            const dx = px - p.x;
            const dy = py - p.y;
            const rx = dx * p.cosT + dy * p.sinT;
            const ry = -dx * p.sinT + dy * p.cosT;
            const d = Math.hypot(rx * p.stretch, ry / p.stretch) / p.r;
            if (d >= 1) continue;
            if (p.kind === "hill") h += p.h * (1 - d * d) ** 2;
            else if (p.kind === "volcano") {
              h = Math.max(h, 0.3 + p.h * (d < 0.2 ? 0.62 : (1 - d) ** 1.1));
              ash = Math.max(ash, Math.min(1, (1 - d) * 3));
              lava ||= d < 0.2 || (d < 0.75 && Math.abs(Math.sin(Math.atan2(dy, dx) * 1.5 + d * 4)) < 0.1);
            }
            else {
              const angle = Math.atan2(ry, rx) / (2 * Math.PI) + 0.5 + p.phase;
              const ridge = 0.72 + 0.54 * noise(angle * 8, d * 3 + wrapX(Math.floor(p.x), width) * 5 + y * 3, 8, 6);
              h = Math.max(h, 0.22 + p.h * (1 - d) ** 1.15 * ridge + (noise(px * 6, py * 6, width * 6, 7) - 0.5) * 0.16 * (1 - d));
            }
          }
    }
    out.height = h;
    out.r = (r * invC) / 255;
    out.g = (g * invC) / 255;
    out.b = (b * invC) / 255;
    if (ash > 0) {
      const c = this.palette.volcano!;
      out.r += (c[0] / 255 - out.r) * ash;
      out.g += (c[1] / 255 - out.g) * ash;
      out.b += (c[2] / 255 - out.b) * ash;
    }
    if (share) {
      for (const id of Object.keys(share)) share[id]! *= invC;
      const { rise, tone } = detailAt(px, py, h, share, width, noise);
      // Land stays land and sea stays sea, but for a narrow strip along the coast.
      h = h > 0.05 ? Math.max(0.035, h + rise) : h + rise;
      out.r = clamp01(out.r * tone);
      out.g = clamp01(out.g * tone);
      out.b = clamp01(out.b * tone);
    }
    const isLunarius = this.map.plane === "lunarius";
    const cs = this.colourScratch;
    cs.r = out.r;
    cs.g = out.g;
    cs.b = out.b;
    shadeGroundColour(
      px,
      py,
      h,
      sGrass * invC,
      sForest * invC,
      sHills * invC,
      sMtn * invC,
      sShore * invC,
      sOcean * invC,
      ash,
      isLunarius,
      width,
      noise,
      cs,
      sDesert * invC,
      sTundra * invC,
      sSwamp * invC,
    );
    out.r = cs.r;
    out.g = cs.g;
    out.b = cs.b;
    let rock = cs.rock;
    if (lava) {
      [out.r, out.g, out.b] = LAVA[this.map.plane];
      rock = 0;
    }
    if (this.map.ways?.size && h > 0) {
      let bestCarve = 0;
      let bestBank = 0;
      for (let y = fy - 1; y <= fy + 1; y++)
        for (let x = fx - 1; x <= fx + 1; x++)
          for (const span of this.riverLinesAt(x, y)) {
            const { dist, tipT } = riverSample(px, py, span);
            const outer = RIVER_CARVE_OUTER * (0.45 + 0.55 * tipT);
            if (dist >= outer) continue;
            const inner = RIVER_CARVE_INNER * tipT;
            const carve = (1 - smooth(clamp01((dist - inner) / (outer - inner)))) * tipT;
            if (carve > bestCarve) bestCarve = carve;
            const bankOuter = 0.21 * (0.5 + 0.5 * tipT);
            const bankInner = 0.08 * tipT;
            const bank = (1 - smooth(clamp01((dist - bankInner) / (bankOuter - bankInner)))) * tipT;
            if (bank > bestBank) bestBank = bank;
          }
      if (bestCarve > 0 || bestBank > 0) {
        const coastFade = smooth(clamp01(h / 0.08));
        h -= RIVER_CARVE_DEPTH * bestCarve * coastFade;
        cs.r = out.r;
        cs.g = out.g;
        cs.b = out.b;
        shadeRiverBank(px, py, bestCarve, bestBank, coastFade, isLunarius, width, noise, cs);
        out.r = cs.r;
        out.g = cs.g;
        out.b = cs.b;
      }
    }
    // Faint natural dirt/game trails winding across grassland and hills, away from water and high peaks.
    if (h > 0.08 && h < 0.55 && !lava) {
      const meadowTrail = (sGrass * 0.9 + sHills * 0.75) * invC;
      const awayWater = 1 - clamp01(((sRiver + sOcean + sShore + sSwamp) * invC) * 3);
      if (meadowTrail > 0.05 && awayWater > 0.05) {
        const tx = px + (noise(px, py, width, 201) - 0.5) * 0.65;
        const ty = py + (noise(px, py, width, 202) - 0.5) * 0.65;
        const ribbon = Math.abs(noise(tx, ty, width, 203) - 0.5);
        const patch = smooth(clamp01((noise(px, py, width, 204) - 0.35) * 2.8));
        if (ribbon < 0.036 && patch > 0.01) {
          const trail = smooth(1 - clamp01(ribbon / 0.036)) * meadowTrail * awayWater * patch;
          const tw = trail * 0.32;
          const tr = isLunarius ? 0.42 : 0.54;
          const tg = isLunarius ? 0.33 : 0.44;
          const tb = isLunarius ? 0.42 : 0.30;
          out.r += (tr - out.r) * tw;
          out.g += (tg - out.g) * tw;
          out.b += (tb - out.b) * tw;
        }
      }
    }
    // Rocky scree/talus colouring at mountain bases in low-detail mode (high/very-high uses relief-fine).
    if (!this.fine && h > 0.16 && h < 0.58 && !lava) {
      const mtnShare = sMtn * invC * (1 - ash);
      if (mtnShare > 0.02) {
        const talus = smooth(clamp01((h - 0.16) / 0.14)) * (1 - smooth(clamp01((h - 0.36) / 0.22))) * mtnShare;
        if (talus > 0.01) {
          const gravel = noise(px * 8, py * 8, width * 8, 205) * 0.6 + noise(px * 16, py * 16, width * 16, 206) * 0.4;
          const shade = 0.88 + gravel * 0.24;
          const tr = (isLunarius ? 0.33 : 0.47) * shade;
          const tg = (isLunarius ? 0.31 : 0.45) * shade;
          const tb = (isLunarius ? 0.42 : 0.42) * shade;
          const tw = talus * 0.42;
          out.r += (tr - out.r) * tw;
          out.g += (tg - out.g) * tw;
          out.b += (tb - out.b) * tw;
        }
      }
    }
    out.height = h;
    const { pads, blight } = this.map;
    if (pads?.size || blight?.size)
      for (let y = Math.max(0, fy - 1); y <= Math.min(height - 1, fy + 1); y++)
        for (let x = fx - 1; x <= fx + 1; x++) {
          const index = y * width + wrapX(x, width);
          const pad = pads?.get(index);
          const level = pad && this.level(index);
          if (pad && level !== undefined) {
            const far = Math.hypot(px - x - pad.x, py - y - pad.y) - pad.r;
            if (far < PAD_EDGE) out.height += (level - out.height) * (1 - smooth(clamp01(far / PAD_EDGE)));
          }
          if (blight?.has(index)) {
            // The border of the dark earth frays, and it runs together with that of the next tile.
            const [dx, dy] = [bx - x - 0.5, by - y - 0.5];
            const k = clamp01((0.66 - Math.max(Math.abs(dx), Math.abs(dy)) * 0.6 - Math.hypot(dx, dy) * 0.45) * 5) * 0.86;
            out.r += (BLIGHT[0] / 255 - out.r) * k;
            out.g += (BLIGHT[1] / 255 - out.g) * k;
            out.b += (BLIGHT[2] / 255 - out.b) * k;
            rock *= 1 - k;
          }
        }
    this.lastRock = rock;
    return out;
  }
}

/** The heights of a chunk's grid corners, one row and column more than its cells; what picking and placing read. */
export interface ChunkGround {
  /** Cells along a tile, `CELLS` if left out. */
  cells?: number;
  cols: number;
  rows: number;
  heights: Float32Array;
  /** sRGB, three per point. */
  colours: Float32Array;
  fog: Float32Array;
  /** Unit normals, three per point; they match across chunk borders. */
  normals: Float32Array;
  /** The lowest point: below 0 the chunk has water. */
  low: number;
}

/** Samples a chunk of `w` x `h` tiles whose north-west tile is (x0, y0), with `cells` cells along a tile. */
export function chunkGround(relief: Relief, x0: number, y0: number, w: number, h: number, cells = CELLS): ChunkGround {
  const cols = w * cells + 1;
  const rows = h * cells + 1;
  const n = cols * rows;
  const wide = cols + 2;
  // One ring more than the chunk, for the normals at its border.
  const ring = new Float32Array(wide * (rows + 2));
  const rockMask = new Uint8Array(n);
  const out: ChunkGround = { cols, rows, heights: new Float32Array(n), colours: new Float32Array(n * 3), fog: new Float32Array(n), normals: new Float32Array(n * 3), low: Infinity };
  const point: GroundPoint = { height: 0, r: 0, g: 0, b: 0, fog: 0 };
  for (let j = -1; j <= rows; j++)
    for (let i = -1; i <= cols; i++) {
      relief.at(x0 + i / cells, y0 + j / cells, point);
      ring[(j + 1) * wide + i + 1] = point.height;
      if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
      const k = j * cols + i;
      const k3 = k * 3;
      out.heights[k] = point.height;
      out.colours[k3] = point.r;
      out.colours[k3 + 1] = point.g;
      out.colours[k3 + 2] = point.b;
      out.fog[k] = point.fog;
      rockMask[k] = Math.round(relief.lastRock * 255);
      out.low = Math.min(out.low, point.height);
    }
  const isLunarius = relief.map.plane === "lunarius";
  const mapWidth = relief.map.width;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = (j + 1) * wide + i + 1;
      const nx = ((ring[k - 1]! - ring[k + 1]!) * cells) / 2;
      const nz = ((ring[k - wide]! - ring[k + wide]!) * cells) / 2;
      const len = Math.sqrt(nx * nx + nz * nz + 1);
      const idx = j * cols + i;
      const idx3 = idx * 3;
      out.normals[idx3] = nx / len;
      out.normals[idx3 + 1] = 1 / len;
      out.normals[idx3 + 2] = nz / len;
      const rm = rockMask[idx]!;
      if (rm > 0) {
        slopeShadeRock(x0 + i / cells, y0 + j / cells, out.heights[idx]!, nx, nz, len, rm / 255, isLunarius, mapWidth, noise, out.colours, idx * 3);
      }
    }
  return out;
}

/** The height at (`u`, `v`) tiles from the chunk's corner, between its grid points. */
export function groundHeight(g: ChunkGround, u: number, v: number): number {
  const cells = g.cells ?? CELLS;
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

/** How high the water of a river stands over its bed; past the coast it tapers to sea level and dips under the sea. */
export function riverWater(bed: number): number {
  if (bed < -0.05) return 0.002 + (bed + 0.05) * 2.5;
  if (bed < 0) return 0.002 + 0.006 * smooth(clamp01((bed + 0.05) / 0.05));
  return 0.008 + bed + 0.036 * smooth(clamp01(bed / 0.05));
}

/** A tree of a chunk: tile units from its corner. */
export interface Tree {
  x: number;
  y: number;
  size: number;
  kind: TreeKind;
  /** The tile is remembered, not seen now. */
  dim: boolean;
}

/** Whether a grassland or hills tile forms a small 2–3 tree copse (~10% of open meadow/hill tiles). */
function hasCopse(map: ReliefMap, x: number, y: number, id: string | undefined, flat: boolean): boolean {
  if (flat || (id !== "grassland" && id !== "hills")) return false;
  const wx = wrapX(x, map.width);
  const macro = macroNoise(wx, y, map.width, 9100);
  const local = lattice(wx * 13 + 1, y * 29 + 3 + 9000);
  return macro > 0.56 && local > 0.65;
}

/** The trees of a chunk: thick in forests, small copses on open land, none on a tile in `flat`. */
export function chunkTrees(map: ReliefMap, x0: number, y0: number, w: number, h: number): Tree[] {
  const out: Tree[] = [];
  const isForest = (nx: number, ny: number): boolean => {
    if (ny < 0 || ny >= map.height) return false;
    const st = map.states[ny * map.width + wrapX(nx, map.width)]!;
    return st !== UNEXPLORED && terrainId(terrainOf(st)) === "forest";
  };
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      const x = x0 + tx;
      const y = y0 + ty;
      const wx = wrapX(x, map.width);
      const index = y * map.width + wx;
      const state = map.states[index]!;
      if (state === UNEXPLORED) continue;
      const id = terrainId(terrainOf(state));
      const roll = (n: number): number => lattice(wx * 13 + n, y * 29 + n * 3 + 9000);
      const flat = map.flat.has(index);
      const blighted = map.blight?.has(index) === true;
      const copse = hasCopse(map, x, y, id, flat);
      // A forest with a road or a site keeps the trees at its edges.
      const count = id === "forest" ? 9 : flat ? 0 : copse ? (roll(2) > 0.55 ? 3 : 2) : id === "tundra" && roll(1) > 0.82 ? 1 : id === "swamp" ? Math.floor(roll(1) * 2) : 0;
      const cold = y < map.height * 0.2 || y > map.height * 0.8;
      const copseCx = copse ? 0.34 + roll(18) * 0.32 : 0.5;
      const copseCy = copse ? 0.34 + roll(19) * 0.32 : 0.5;
      for (let n = 0; n < count; n++) {
        const cx = (n % 3) - 1;
        const cy = Math.floor(n / 3) - 1;
        // The middle of a forest tile stays open, and the trees in front are lower: a unit there must be seen.
        if (count === 9 && n === 4) continue;
        if (flat && cy !== -1) continue;
        let edgeTaper = 1;
        if (count === 9) {
          const edgeX = cx !== 0 && !isForest(x + cx, y);
          const edgeY = cy !== 0 && !isForest(x, y + cy);
          if (edgeX && edgeY) edgeTaper = 0.74;
          else if (edgeX || edgeY) edgeTaper = 0.82;
        }
        let px: number;
        let py: number;
        if (copse) {
          const angle = roll(17) * Math.PI * 2 + (n * Math.PI * 2) / count + (roll(n * 4 + 2) - 0.5) * 0.5;
          const dist = 0.09 + roll(n * 4 + 3) * 0.09;
          px = tx + copseCx + Math.cos(angle) * dist;
          py = ty + copseCy + Math.sin(angle) * dist;
        } else {
          const spread = count === 1 ? 0.6 : 0.2;
          px = tx + 0.5 + (count === 1 ? 0 : cx * 0.32) + (roll(n * 4 + 2) - 0.5) * spread;
          py = ty + 0.5 + (count === 1 ? 0 : cy * 0.32) + (roll(n * 4 + 3) - 0.5) * spread;
        }
        out.push({
          x: px,
          y: py,
          size: (0.75 + roll(n * 4 + 4) * 0.45) * (count === 9 && cy === 1 ? 0.75 : 1) * edgeTaper,
          kind: id === "swamp" || (blighted && roll(n * 4 + 6) > 0.3) ? "dead" : id === "tundra" || id === "hills" || roll(n * 4 + 5) > (cold ? 0.25 : 0.75) ? "pine" : "broadleaf",
          dim: fogLevel(state) === 1,
        });
      }
    }
  return out;
}

/** A landscape prop of a chunk: tile units from its corner. */
export interface Prop {
  x: number;
  y: number;
  size: number;
  kind: PropKind;
  /** The tile is remembered, not seen now. */
  dim: boolean;
}

/**
 * Biome-specific landscape props of a chunk (boulders, crags, shrubs, reeds, cacti, basalt, tufts, sea-stacks).
 * Kept around tile perimeters and clear of `flat` / `pads` so units, cities, sites, and roads stay unobstructed.
 */
export function chunkProps(map: ReliefMap, x0: number, y0: number, w: number, h: number): Prop[] {
  const out: Prop[] = [];
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      const x = x0 + tx;
      const y = y0 + ty;
      const wx = wrapX(x, map.width);
      const index = y * map.width + wx;
      const state = map.states[index]!;
      if (state === UNEXPLORED) continue;
      const id = terrainId(terrainOf(state));
      if (id === "ocean") continue;
      const flat = map.flat.has(index);
      const pad = map.pads?.get(index);
      const blighted = map.blight?.has(index) === true;
      const dim = fogLevel(state) === 1;
      const roll = (n: number): number => lattice(wx * 17 + n, y * 31 + n * 7 + 15000);
      const patch = macroNoise(wx, y, map.width, 15100);
      const copse = hasCopse(map, x, y, id, flat);

      const picks: PropKind[] = [];
      if (flat && id !== "river") {
        // Rare weathered signpost at roaded/flat tiles without a city/site pad.
        if (!pad && (map.ways?.get(index) ?? 0) !== 0 && roll(40) > 0.96) picks.push("signpost");
      } else if (id === "grassland") {
        if (roll(40) > 0.985) picks.push(roll(41) > 0.5 ? "standing-stone" : "ruin");
        else if (copse) picks.push(!blighted && roll(42) > 0.35 ? "shrub" : "boulder");
        else if (roll(1) > 0.84) picks.push(!blighted && roll(2) > 0.3 ? "shrub" : "boulder");
        if (!blighted && patch > 0.48 && roll(3) > 0.42) {
          picks.push("grass-tuft" as PropKind);
          if (patch > 0.62 && roll(43) > 0.5) picks.push("grass-tuft" as PropKind);
          if (roll(44) > 0.78) picks.push("wildflower-tuft" as PropKind);
        }
      } else if (id === "forest") {
        if (roll(40) > 0.985) picks.push("ruin");
        else if (roll(1) > 0.82) picks.push(!blighted && roll(2) > 0.35 ? "shrub" : "boulder");
      } else if (id === "hills") {
        if (roll(40) > 0.982) picks.push(roll(41) > 0.45 ? "standing-stone" : "ruin");
        else if (copse) picks.push(!blighted && roll(42) > 0.45 ? "shrub" : "boulder");
        else if (roll(1) > 0.72) picks.push(roll(2) > 0.4 ? "boulder" : "crag");
        if (!blighted && patch > 0.52 && roll(3) > 0.52) {
          picks.push("grass-tuft" as PropKind);
          if (roll(44) > 0.84) picks.push("wildflower-tuft" as PropKind);
        }
      } else if (id === "mountains") {
        if (roll(1) > 0.72) picks.push(roll(2) > 0.5 ? "crag" : "boulder");
      } else if (id === "desert") {
        if (roll(40) > 0.985) picks.push("ruin");
        else if (roll(1) > 0.78) picks.push(!blighted && roll(2) > 0.35 ? "cactus" : "boulder");
        if (!blighted && patch > 0.58 && roll(3) > 0.72) picks.push("grass-tuft" as PropKind);
      } else if (id === "swamp") {
        if (roll(1) > 0.62) {
          picks.push("reeds");
          if (roll(45) > 0.55) picks.push("reeds");
        }
        if (!blighted && roll(46) > 0.84) picks.push("shrub");
        if (!blighted && patch > 0.52 && roll(3) > 0.62) picks.push("grass-tuft" as PropKind);
      } else if (id === "river") {
        if (roll(1) > 0.72) {
          picks.push("reeds");
          if (roll(45) > 0.5) picks.push("reeds");
        }
        if (!blighted && roll(46) > 0.85) picks.push("shrub");
      } else if (id === "tundra") {
        if (roll(40) > 0.985) picks.push("standing-stone");
        else if (roll(1) > 0.80) picks.push("boulder");
      } else if (id === "volcano") {
        if (roll(1) > 0.68) picks.push("basalt");
      } else if (id === "shore") {
        if (!pad && roll(47) > 0.97) picks.push("sea-stack" as PropKind);
        else if (roll(1) > 0.88) picks.push("boulder");
      }

      const count = picks.length;
      if (count === 0) continue;
      const baseAngle = roll(4) * Math.PI * 2;
      for (let n = 0; n < count; n++) {
        const kind = picks[n]!;
        const angle = id === "river"
          ? Math.PI / 4 + ((n + Math.floor(roll(5 + n) * 4)) % 4) * (Math.PI / 2)
          : baseAngle + (n * Math.PI * 2) / count + (roll(10 + n) - 0.5) * 0.65;
        const radius = (id === "river" ? 0.37 : 0.29) + roll(20 + n) * 0.13;
        const px = 0.5 + Math.cos(angle) * radius;
        const py = 0.5 + Math.sin(angle) * radius;
        if (pad && Math.hypot(px - pad.x, py - pad.y) < pad.r * 0.85) continue;
        out.push({
          x: tx + px,
          y: ty + py,
          size: 0.72 + roll(30 + n) * 0.44,
          kind,
          dim,
        });
      }
    }
  return out;
}

/** The clumps of thorns on the corrupted tiles of a chunk: round the edge, clear of a unit, a site or a find. */
export function chunkThorns(map: ReliefMap, x0: number, y0: number, w: number, h: number): Omit<Tree, "kind">[] {
  const out: Omit<Tree, "kind">[] = [];
  if (!map.blight?.size) return out;
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      const index = (y0 + ty) * map.width + x0 + tx;
      const state = map.states[index]!;
      if (!map.blight.has(index) || state === UNEXPLORED) continue;
      const roll = (n: number): number => lattice((x0 + tx) * 11 + n, (y0 + ty) * 23 + n * 5 + 12000);
      const pad = map.pads?.get(index);
      for (let n = 0; n < 5; n++) {
        const a = (n + roll(n) * 0.6) * ((Math.PI * 2) / 5);
        const [x, y] = [0.5 + Math.cos(a) * (0.35 + roll(n + 5) * 0.08), 0.5 + Math.sin(a) * (0.35 + roll(n + 5) * 0.08)];
        if (pad && Math.hypot(x - pad.x, y - pad.y) < pad.r * 0.75) continue;
        out.push({ x: tx + x, y: ty + y, size: 0.75 + roll(n + 10) * 0.5, dim: fogLevel(state) === 1 });
      }
    }
  return out;
}

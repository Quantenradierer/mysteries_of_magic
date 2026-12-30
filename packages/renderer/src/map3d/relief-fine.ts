// Finer land relief between the points of the ordinary grid: mountains with ridges and gullies, volcano ribs,
// sweeping sand dunes, hills with erosion runnels, rocky coasts, tundra snowdrifts, and swamp hummocks.
// Pure, like `relief.ts`; east-west everything wraps with integer map `width`.

/** Value noise, 0 to 1, on a lattice `period` wide: `noise` of `relief.ts`. */
export type Noise = (x: number, y: number, period: number, salt: number) => number;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** How much each terrain has to say at a point; together 1. */
export type Shares = Readonly<Record<string, number>>;
export interface Detail {
  /** Added to the height. */
  rise: number;
  /** Multiplies the colour: less than 1 in a gully or hollow, more on a crest. */
  tone: number;
}

/** Smooth asymmetric dune profile (0 to 1) with wind-sculpted crest and rounded trough to avoid grid aliasing. */
function duneWave(phase: number, sharp = false): number {
  const s = phase - Math.floor(phase);
  const split = sharp ? 0.74 : 0.72;
  if (s < split) {
    const u = s / split;
    const p = u * (sharp ? 0.56 + 0.44 * u : 0.65 + 0.35 * u);
    return p * p * (3 - 2 * p);
  }
  const u = (1 - s) / (1 - split);
  return u * u * (3 - 2 * u);
}

/** Smooth ridged multifractal octave: rounded crests (no needle cusps) and clear V-gullies. */
function ridgedOctave(v: number, soft: number): number {
  return Math.max(0, 1 - Math.sqrt(v * v + soft));
}

function fastLattice(x: number, y: number): number {
  let h = (Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Fast inline value noise identical to `relief.ts`'s `noise`, avoiding cross-module callback overhead. */
function fastNoise(x: number, y: number, period: number, salt: number): number {
  const i = x >= 0 ? x | 0 : Math.floor(x);
  const j = y >= 0 ? y | 0 : Math.floor(y);
  let u = x - i;
  let v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const i0 = i >= 0 && i < period ? i : ((i % period) + period) % period;
  const i1 = i0 + 1 >= period ? i0 + 1 - period : i0 + 1;
  const row = j + 64 + salt * 977;
  const a = fastLattice(i0, row);
  const b = fastLattice(i1, row);
  const c = fastLattice(i0, row + 1);
  const d = fastLattice(i1, row + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Faint winding natural dirt footpath / game trail mask (0..1) across grassland and hills, faded near rivers and pads. */
function trailMask(
  px: number,
  py: number,
  h: number,
  grassland: number,
  hills: number,
  river: number,
  width: number,
  nf: Noise,
  trailFade: number,
): number {
  const land = (grassland + hills) * (1 - clamp01(river * 2.5)) * trailFade;
  if (land <= 0.02 || h <= 0.12) return 0;
  const wx = px + (nf(px * 2, py * 2, width * 2, 141) - 0.5) * 0.45;
  const wy = py + (nf(px * 2, py * 2, width * 2, 142) - 0.5) * 0.45;
  const dist = Math.abs(nf(wx, wy, width, 143) - 0.5);
  if (dist >= 0.042) return 0;
  const seg = smooth(clamp01((nf(px, py, width, 144) - 0.5) * 2.6 + 0.15));
  if (seg <= 0.005) return 0;
  const edge = 1 - dist / 0.042;
  return edge * edge * (3 - 2 * edge) * seg * land * smooth(clamp01((h - 0.12) / 0.06));
}

/**
 * Core terrain detail evaluation taking explicit terrain shares (no object allocation).
 * Indices correspond to `TERRAIN_IDS`: desert, forest, grassland, hills, mountains, ocean, river, shore, swamp, tundra, volcano.
 */
export function detailCore(
  px: number,
  py: number,
  h: number,
  desert: number,
  forest: number,
  grassland: number,
  hills: number,
  mountains: number,
  river: number,
  swamp: number,
  tundra: number,
  volcano: number,
  width: number,
  noise: Noise | undefined,
  out: Detail,
  trailFade = 1,
  scree = 0,
): Detail {
  const nf = noise ?? fastNoise;
  const n = (f: number, salt: number, x = px, y = py): number => nf(x * f, y * f, width * f, salt) - 0.5;
  let rise = 0;
  let tone = 1;

  // Mountains: sculpted ridges, secondary spur ridges, crisp stepped rock strata, and sharp ridge-vs-gully contrast.
  const mtn = mountains + hills * 0.06;
  if (mtn > 0.02) {
    const high = clamp01((h - 0.22) / 0.55);
    const wx = px + n(3, 21) * 0.22;
    const wy = py + n(3, 22) * 0.22;
    const r0 = ridgedOctave(Math.abs(n(3, 23, wx, wy)) * 2, 0.032);
    const c1 = clamp01(r0 * 1.35);
    const r1 = ridgedOctave(Math.abs(n(6, 24, wx, wy)) * 2, 0.028) * c1;
    const spur = ridgedOctave(Math.abs(n(5, 27, wx, wy)) * 2, 0.028) * (0.38 + 0.62 * c1);
    const c2 = clamp01((r1 * 0.72 + spur * 0.28) * 1.35);
    const r2 = ridgedOctave(Math.abs(n(12, 25, wx, wy)) * 2, 0.024) * c2;
    const r3 = ridgedOctave(Math.abs(n(24, 26, wx, wy)) * 2, 0.028) * clamp01(r2 * 1.3);
    const sum = r0 * 0.46 + r1 * 0.24 + spur * 0.13 + r2 * 0.12 + r3 * 0.05;
    const k = mtn * (0.14 + 0.86 * high);
    rise += (sum - 0.44) * 0.29 * k;
    // Crisp stepped rock strata ledges along the slope.
    const layer = (h + rise) / 0.088 + n(2, 28) * 1.25;
    const step = layer - Math.floor(layer);
    const s1 = smooth(step);
    const crisp = s1 * 0.55 + smooth(s1) * 0.45;
    const bench = crisp - step;
    rise += bench * 0.088 * 0.44 * k;
    const ridgeContrast = (clamp01(sum * 1.3) - 0.46) * 0.74;
    const gullyShade = smooth(clamp01((0.44 - sum) / 0.30)) * 0.14;
    const riserShade = step > 0.78 ? smooth((step - 0.78) / 0.22) * 0.13 : 0;
    tone *= Math.max(0.35, 1 + ridgeContrast * Math.min(1, k * 1.5) - (gullyShade + riserShade) * k);
  }

  // Volcano: deep radial basalt ribs, lava-carved chutes, stepped caldera benches, and craggy scoria texture.
  if (volcano > 0.02) {
    const high = clamp01((h - 0.24) / 0.55);
    const wx = px + n(2, 71) * 0.26;
    const wy = py + n(2, 72) * 0.26;
    const r0 = ridgedOctave(Math.abs(n(3, 73, wx, wy)) * 2, 0.04);
    const r1 = ridgedOctave(Math.abs(n(6, 74, wx, wy)) * 2, 0.04) * clamp01(r0 * 1.4);
    const r2 = ridgedOctave(Math.abs(n(12, 75, wx, wy)) * 2, 0.045) * clamp01(r1 * 1.3);
    const sum = r0 * 0.54 + r1 * 0.31 + r2 * 0.15;
    const k = volcano * (0.20 + 0.80 * high);
    rise += (sum - 0.46) * 0.22 * k + n(16, 77) * 0.012 * volcano;
    const layer = (h + rise) / 0.092 + n(3, 76) * 0.85;
    const step = layer - Math.floor(layer);
    const s1 = smooth(step);
    rise += (s1 * 0.6 + smooth(s1) * 0.4 - step) * 0.092 * 0.54 * k;
    tone *= Math.max(
      0.3,
      1 + ((sum - 0.44) * 0.62 + n(9, 78) * 0.12) * Math.min(1, k * 1.4) - (step > 0.78 ? 0.11 * k : 0) - 0.07 * k,
    );
  }

  // Dunes: wind-sculpted asymmetric sand waves with sharpened crests and subtle secondary wind ripples.
  if (desert > 0.02) {
    // Integer coefficients on px (2, 11) guarantee exact east-west wrap across any map width.
    const t = px * 2 + py * 2.2 + n(1, 31) * 1.1 + n(2, 32) * 0.24;
    const s = t - Math.floor(t);
    const dune = duneWave(t, true);
    const crest = dune * dune * 0.022;
    const tall = 0.28 + 0.72 * clamp01(n(1, 33) * 2.1 + 0.55);
    const slipFade = s > 0.70 ? smooth(clamp01((s - 0.70) / 0.14)) : 0;
    const ripple = Math.sin((px * 11 + py * 12.5 + n(3, 34) * 0.55) * Math.PI * 2) * (1 - slipFade);
    rise += ((dune - 0.42) * 0.095 + crest) * tall * desert + ripple * 0.0055 * desert;
    // Sunlit windward crests, soft shaded slip faces, and fine ripple shimmer.
    const slip = s > 0.74 ? smooth(clamp01((s - 0.74) / 0.16)) * 0.11 : 0;
    tone *= 1 + ((dune - 0.45) * 0.19 - slip) * tall * desert + ripple * 0.026 * desert;
  }

  // Hills: rounded knolls, rolling terraces, stony outcrop bumps, and deeper winding erosion runnels.
  if (hills > 0.02) {
    const wx = px + (nf(px * 2, py * 2, width * 2, 42) - 0.5) * 0.28;
    const wy = py + (nf(px * 2, py * 2, width * 2, 43) - 0.5) * 0.28;
    const d1 = Math.abs(nf(wx * 4, wy * 4, width * 4, 41) - 0.5) * 2;
    const d2 = Math.abs(nf(wx * 8, wy * 8, width * 8, 44) - 0.5) * 2;
    const t1 = Math.max(0, 1 - d1 * d1 * 3.0);
    const t2 = Math.max(0, 1 - d2 * d2 * 2.8);
    const run1 = t1 * t1 * t1;
    const run2 = t2 * t2 * t2;
    const k3 = nf(px * 3, py * 3, width * 3, 45) - 0.5;
    const knoll = k3 * 0.052 + (nf(px * 7, py * 7, width * 7, 46) - 0.5) * 0.018;
    // Rolling contour terraces and localized stony outcrops on higher knolls.
    const hLayer = (h + knoll) / 0.085 + k3 * 0.85;
    const hStep = hLayer - Math.floor(hLayer);
    const terrace = (smooth(hStep) - hStep) * 0.085 * 0.28;
    const outcropMask = smooth(clamp01(k3 * 2.6 + 0.2));
    const outcrop = ridgedOctave(Math.abs(n(11, 47)) * 2, 0.09) * outcropMask;
    rise += (knoll + terrace + outcrop * 0.024 - run1 * 0.082 - run2 * 0.036) * hills;
    tone *= Math.max(0.45, 1 + (knoll * 2.7 + outcrop * 0.09 - run1 * 0.34 - run2 * 0.18) * hills);
  }

  // Tundra: wind-swept snowdrifts (sastrugi), frost ripples, and scoured dark permafrost patches.
  if (tundra > 0.02) {
    const driftPhase = px * 1 - py * 1.5 + n(2, 81) * 0.8 + n(4, 82) * 0.2;
    const drift = duneWave(driftPhase, true);
    const scour = clamp01(-n(3, 83) * 2.2 - 0.05);
    const frost = n(12, 85);
    rise += ((drift - 0.45) * 0.052 + drift * drift * 0.012 + n(6, 84) * 0.024 + frost * 0.012 - scour * 0.026) * tundra;
    tone *= 1 + ((drift - 0.45) * 0.10 + frost * 0.06 - scour * 0.27) * tundra;
  }

  // Swamp: mossy hummocks, tussock clumps, and dark peat hollows (kept high enough inland to avoid triggering beach sand).
  if (swamp > 0.02) {
    const bog = n(4, 54) * 0.68 + n(8, 55) * 0.32;
    const hollow = smooth(clamp01(-bog * 2.4));
    const mound = smooth(clamp01(bog * 2.3));
    const tussock = smooth(clamp01(n(14, 57) * 2.2 - 0.15)) * (1 - hollow);
    rise += (mound * 0.062 + tussock * 0.014 - hollow * 0.042 + n(11, 56) * 0.01) * swamp;
    tone *= 1 + (mound * 0.16 + tussock * 0.08 - hollow * 0.46 - n(5, 58) * 0.08) * swamp;
  }

  // Grassland, forest and river: clean rolling meadows with subtle tussocks and tonal mottling; rivers stay calm.
  const meadow = grassland + forest + river * 0.35;
  if (meadow > 0.02) {
    const n3 = nf(px * 3, py * 3, width * 3, 51) - 0.5;
    const swell = n3 * 0.048 + (nf(px * 7, py * 7, width * 7, 52) - 0.5) * 0.02;
    const landMeadow = grassland + forest;
    const tussock = landMeadow > 0.02 ? n(13, 57) * 0.011 : 0;
    const mottle = landMeadow > 0.02 ? (n(4, 59) * 0.08 + n(14, 58) * 0.06) * landMeadow : 0;
    rise += swell * meadow + tussock * landMeadow;
    tone *= 1 + (n3 * 0.16 + (nf(px * 8, py * 8, width * 8, 53) - 0.5) * 0.11) * meadow + mottle;
  }

  // Coast: sandy bay contours in flat/desert/swamp terrain, craggy rocky shelves and headlands near rock/hills/tundra.
  if (h > -0.35 && h < 0.35) {
    const coast = Math.exp(-((h / 0.14) ** 2));
    if (coast > 0.005) {
      const headland = clamp01(n(1, 64) * 2.1 + 0.15);
      const rocky =
        clamp01((mountains + volcano + tundra) * 1.4 + hills * 1.15 + (grassland + forest) * headland * 0.72) *
        (1 - clamp01((desert + swamp) * 1.4));
      const crag = n(5, 61) * 0.048 + n(11, 62) * 0.026;
      if (rocky > 0.05) {
        const shelfNoise = ridgedOctave(Math.abs(n(4, 65)) * 2, 0.055);
        const skerry = ridgedOctave(Math.abs(n(6, 67)) * 2, 0.075);
        // Push rocky shore ledges up out of the flat yellow beach band, with terraced sea-cliffs and jagged skerries.
        const cliffMask = smooth(clamp01((h + 0.04) / 0.14));
        const cliffLift = cliffMask * 0.092 * rocky;
        const ledge = Math.sin((h + 0.12) * 38) * 0.008 * rocky * cliffMask;
        const shelf = (shelfNoise - 0.32) * 0.082 * rocky + (skerry - 0.45) * 0.055 * rocky;
        rise += (crag * (0.85 + 0.75 * rocky) + cliffLift + ledge + shelf) * coast;
        const darkRock = clamp01(0.65 + n(6, 66) * 1.4);
        const crevice = (1 - shelfNoise) * 0.16 * rocky;
        tone *= Math.max(0.35, 1 - (0.42 * rocky * darkRock + crevice) * coast);
      } else {
        // Sandy bay contours: gentle curved berms and subtle wet-sand tide-line darkening.
        const berm = Math.sin((h + n(2, 68) * 0.06) * 26) * 0.007;
        const wetBand = Math.exp(-(((h - 0.03) / 0.045) ** 2));
        rise += (crag * 0.75 + berm) * coast;
        tone *= 1 - wetBand * 0.08 * coast;
      }
    }
  }

  // Shallow seafloor roughness fades out in deep ocean where water is opaque.
  if (h < 0) {
    const shallow = clamp01(-h * 6) * clamp01((0.55 + h) * 4);
    rise = rise * 0.55 + (shallow > 0 ? n(4, 63) * 0.055 * shallow : 0);
  }

  // Natural dirt footpaths / game trails across grassland and hills (tiny tread depression + subtle darkening).
  const trail = trailMask(px, py, h, grassland, hills, river, width, nf, trailFade);
  if (trail > 0.005) {
    rise -= 0.0085 * trail;
    tone *= 1 - 0.06 * trail;
  }

  // Rocky talus / scree fans spilling from steep mountain bases into adjacent hills and plains.
  if (scree > 0.01) {
    const gravel = n(14, 111) * 0.65 + n(23, 112) * 0.35;
    rise += (0.016 + gravel * 0.018) * scree;
    tone *= 1 + gravel * 0.1 * scree;
  }

  // Ash stays dark: the ground shader puts snow on whatever is bright.
  const ash = clamp01(volcano * 2);
  out.rise = rise;
  out.tone = tone + (Math.min(tone, 0.95) - tone) * ash;
  return out;
}

const SCRATCH: Detail = { rise: 0, tone: 1 };

export interface GroundColourOut {
  r: number;
  g: number;
  b: number;
  /** 0..1 rock weight (mountains + hills, excluding ash/lava) for slope-driven shading in the normal pass. */
  rock: number;
}

/**
 * Painterly biome colour enrichment shared by both ordinary (`low`) and fine (`high`/`very-high`) terrain:
 * - Multi-scale meadow mottling (sunlit golden-green patches, damp hollows, wildflower/clover flecks)
 * - Scree/talus skirts at mountain bases and ridge-vs-gully rock tinting
 * - Wet-sand/pebble darkening and shallow-turquoise water tinting along shorelines
 */
export function shadeGroundColour(
  px: number,
  py: number,
  h: number,
  grassland: number,
  forest: number,
  hills: number,
  mountains: number,
  shore: number,
  ocean: number,
  ash: number,
  isLunarius: boolean,
  width: number,
  noise: Noise | undefined,
  out: GroundColourOut,
  desert = 0,
  tundra = 0,
  swamp = 0,
  trailFade = 1,
  scree = 0,
  hillsTrail = hills,
  riverTrail = 0,
): void {
  const nf = noise ?? fastNoise;
  const n = (f: number, salt: number): number => nf(px * f, py * f, width * f, salt) - 0.5;
  let { r, g, b } = out;

  // Painterly multi-scale meadow, steppe, and heath mottling on grassland and forest.
  const meadow = grassland + forest;
  if (meadow > 0.02) {
    const patch = n(1, 106) * 0.35 + n(2, 101) * 0.40 + n(5, 102) * 0.25;
    const sun = smooth(clamp01(patch * 2.2 + 0.14)) * meadow;
    const hollow = smooth(clamp01(-patch * 2.3 - 0.06)) * meadow;
    r *= (1 + 0.17 * sun) * (1 - 0.15 * hollow);
    g *= (1 + 0.11 * sun) * (1 - 0.03 * hollow);
    b *= (1 - 0.09 * sun) * (1 + 0.13 * hollow);

    if (grassland > 0.02) {
      const heath = smooth(clamp01(n(1, 107) * 2.4 - 0.15)) * grassland;
      if (heath > 0.005) {
        r *= 1 + (isLunarius ? 0.07 : 0.08) * heath;
        g *= 1 - (isLunarius ? 0.04 : 0.02) * heath;
        b *= 1 + (isLunarius ? 0.04 : -0.09) * heath;
      }
    }

    const openMeadow = grassland + forest * 0.35;
    if (openMeadow > 0.02) {
      const fleck = smooth(clamp01((n(13, 103) * 0.58 + n(19, 104) * 0.42 - 0.23) * 5.2)) * openMeadow;
      if (fleck > 0.005) {
        const kind = clamp01(n(11, 105) * 2.6 + 0.5);
        const fr = isLunarius ? 0.68 + 0.24 * kind : 0.84 + 0.09 * kind;
        const fg = isLunarius ? 0.82 - 0.10 * kind : 0.64 + 0.20 * kind;
        const fb = isLunarius ? 0.92 - 0.08 * kind : 0.84 - 0.40 * kind;
        const w = 0.20 * fleck;
        r += (fr - r) * w;
        g += (fg - g) * w;
        b += (fb - b) * w;
      }
    }
  }

  // Organic colour variation for desert, tundra, and swamp plains.
  if (desert > 0.02) {
    const sand = n(1, 131) * 0.6 + n(3, 132) * 0.4;
    r *= 1 + sand * 0.09 * desert;
    g *= 1 + sand * 0.05 * desert;
    b *= 1 - sand * 0.07 * desert;
  }
  if (tundra > 0.02) {
    const frost = n(2, 133) * 0.6 + n(6, 134) * 0.4;
    r *= 1 + frost * 0.08 * tundra;
    g *= 1 + frost * 0.09 * tundra;
    b *= 1 + frost * 0.12 * tundra;
  }
  if (swamp > 0.02) {
    const bog = n(2, 135) * 0.6 + n(6, 136) * 0.4;
    r *= 1 + bog * 0.12 * swamp;
    g *= 1 + bog * 0.15 * swamp;
    b *= 1 - bog * 0.06 * swamp;
  }

  // Subtle warm-earth tint along natural dirt footpaths / game trails across grassland and hills.
  const trail = trailMask(px, py, h, grassland, hillsTrail, riverTrail, width, nf, trailFade);
  if (trail > 0.005) {
    const tr = isLunarius ? 0.42 : 0.50;
    const tg = isLunarius ? 0.34 : 0.41;
    const tb = isLunarius ? 0.36 : 0.30;
    const tw = 0.36 * trail;
    r += (tr - r) * tw;
    g += (tg - g) * tw;
    b += (tb - b) * tw;
  }

  // Elevation-driven rock shading: scree/talus skirts & mountain-pass fans, plus warm ridge vs cool slate tinting.
  const rock = clamp01((mountains + hills * 0.65) * (1 - ash * 1.5));
  const baseTalus =
    mountains > 0.02 && h > 0.20 && h < 0.60
      ? smooth(clamp01((h - 0.20) / 0.14)) * (1 - smooth(clamp01((h - 0.38) / 0.22))) * mountains * (1 - ash)
      : 0;
  const talus = Math.max(baseTalus, scree * (1 - ash));
  if (talus > 0.01) {
    const gravel = n(14, 111) * 0.6 + n(23, 112) * 0.4;
    const tr = (isLunarius ? 0.34 : 0.48) * (1 + gravel * 0.20);
    const tg = (isLunarius ? 0.32 : 0.46) * (1 + gravel * 0.20);
    const tb = (isLunarius ? 0.43 : 0.44) * (1 + gravel * 0.20);
    const tw = talus * 0.44;
    r += (tr - r) * tw;
    g += (tg - g) * tw;
    b += (tb - b) * tw;
  }
  if (rock > 0.02) {
    const ridgeNoise = n(4, 113) * 0.55 + n(9, 114) * 0.45;
    if (ridgeNoise > 0) {
      const rw = ridgeNoise * 2 * rock;
      r += 0.045 * rw;
      g += 0.032 * rw;
      b -= 0.018 * rw;
    } else {
      const gw = -ridgeNoise * 2 * rock;
      r -= 0.045 * gw;
      g -= 0.028 * gw;
      b += 0.038 * gw;
    }
  }

  // Shoreline wet-sand / pebble darkening and shallow-turquoise water tinting.
  const coastShare = clamp01((shore + ocean) * 1.8);
  if (h > -0.38 && h < 0.12 && coastShare > 0.02) {
    const wetBand = Math.exp(-(((h - 0.025) / 0.042) ** 2)) * coastShare;
    if (wetBand > 0.005) {
      const pebble = n(16, 121) * 0.6 + n(29, 122) * 0.4;
      const wetShade = 1 - (0.16 + pebble * 0.10) * wetBand;
      r *= wetShade;
      g *= wetShade * 0.98;
      b *= wetShade * 0.95;
    }
    if (h < 0) {
      const shallowT = smooth(clamp01(-h / 0.04)) * (1 - smooth(clamp01((-h - 0.18) / 0.18))) * coastShare;
      if (shallowT > 0.005) {
        const wr = isLunarius ? 0.24 : 0.28;
        const wg = isLunarius ? 0.48 : 0.72;
        const wb = isLunarius ? 0.64 : 0.68;
        const ww = 0.55 * shallowT;
        r += (wr - r) * ww;
        g += (wg - g) * ww;
        b += (wb - b) * ww;
      }
    }
  }

  out.r = clamp01(r);
  out.g = clamp01(g);
  out.b = clamp01(b);
  // Weight mountains stronger than hills so snowline is crisp on mountain peaks, not low hills.
  out.rock = clamp01((mountains + hills * 0.45) * (1 - ash * 1.5));
}

/**
 * Slope-driven rock shading and crisp snowline transitions computed in the normal pass
 * so surface steepness and sun-facing aspect match identically across chunk borders.
 */
export function slopeShadeRock(
  px: number,
  py: number,
  h: number,
  nx: number,
  nz: number,
  len: number,
  rock: number,
  isLunarius: boolean,
  width: number,
  noise: Noise | undefined,
  colours: Float32Array,
  cIdx: number,
): void {
  const nf = noise ?? fastNoise;
  const invLen = 1 / len;
  const steep = clamp01((1 - invLen) * 3.2);
  const sun = clamp01((nx * 0.65 - nz * 0.55) * invLen * 0.8 + 0.35);

  let r = colours[cIdx]!;
  let g = colours[cIdx + 1]!;
  let b = colours[cIdx + 2]!;

  // Warm sunlit ridges vs cool slate gullies/steep shadow faces.
  const warm = sun * rock * 0.12;
  const cool = (1 - sun) * steep * rock * 0.16;
  r = r * (1 + warm - cool * 1.1);
  g = g * (1 + warm * 0.75 - cool * 0.85);
  b = b * (1 - warm * 0.3 + cool * 0.35);

  // Crisp snowline on high mountain peaks; steep cliffs shed snow.
  if (h > 0.62) {
    const snowNoise = (nf(px * 5, py * 5, width * 5, 115) - 0.5) * 0.07 + (nf(px * 13, py * 13, width * 13, 116) - 0.5) * 0.03;
    const snowElev = smooth(clamp01((h + snowNoise - 0.72) / 0.11));
    const snow = snowElev * (1 - steep * 0.55) * clamp01(rock * 1.4);
    if (snow > 0.005) {
      const sr = isLunarius ? 0.85 : 0.93;
      const sg = isLunarius ? 0.84 : 0.95;
      const sb = isLunarius ? 0.94 : 0.98;
      r += (sr - r) * snow;
      g += (sg - g) * snow;
      b += (sb - b) * snow;
    }
  }

  colours[cIdx] = clamp01(r);
  colours[cIdx + 1] = clamp01(g);
  colours[cIdx + 2] = clamp01(b);
}

/**
 * Riverbank wet-sand / pebble darkening and shallow-turquoise riverbed tinting.
 */
export function shadeRiverBank(
  px: number,
  py: number,
  bestCarve: number,
  bestBank: number,
  coastFade: number,
  isLunarius: boolean,
  width: number,
  noise: Noise | undefined,
  out: { r: number; g: number; b: number },
): void {
  const nf = noise ?? fastNoise;
  let { r, g, b } = out;
  if (bestBank > 0) {
    const pebble = nf(px * 16, py * 16, width * 16, 123) - 0.5;
    const bankShade = 1 - (0.14 + pebble * 0.08) * bestBank * coastFade;
    r *= bankShade;
    g *= bankShade * 0.99;
    b *= bankShade * 0.97;
  }
  if (bestCarve > 0.28) {
    const bedWater = smooth(clamp01((bestCarve - 0.28) / 0.55)) * coastFade;
    if (bedWater > 0.005) {
      const wr = isLunarius ? 0.22 : 0.24;
      const wg = isLunarius ? 0.44 : 0.58;
      const wb = isLunarius ? 0.58 : 0.56;
      const ww = 0.48 * bedWater;
      r += (wr - r) * ww;
      g += (wg - g) * ww;
      b += (wb - b) * ww;
    }
  }
  out.r = clamp01(r);
  out.g = clamp01(g);
  out.b = clamp01(b);
}

export function detailAt(px: number, py: number, h: number, share: Shares, width: number, noise: Noise): Detail {
  const res = detailCore(
    px,
    py,
    h,
    share.desert ?? 0,
    share.forest ?? 0,
    share.grassland ?? 0,
    share.hills ?? 0,
    share.mountains ?? 0,
    share.river ?? 0,
    share.swamp ?? 0,
    share.tundra ?? 0,
    share.volcano ?? 0,
    width,
    noise,
    SCRATCH,
  );
  return { rise: res.rise, tone: res.tone };
}

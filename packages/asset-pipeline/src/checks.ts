// Automatic art checks from spec docs/art/terrain.md §8 (T-867).
import type { Image } from "./png.ts";
import { luma } from "./png.ts";
import { hexToRgb, PLANES, type PaletteFile } from "./palette.ts";
import { SCALES } from "./raster.ts";
import type { Sprite } from "./sprites.ts";

export type CheckName = "size" | "palette" | "seamless" | "join" | "distinct" | "lock";

export interface Problem {
  check: CheckName;
  /** `<plane>/<key>@<scale>` or a description for whole-skin problems. */
  where: string;
  message: string;
}

export const PALETTE_TOLERANCE = 6; // max Euclidean RGB distance to a palette colour or a blend segment
export const PALETTE_BLEND_RANGE = 160; // max RGB distance between two palette colours that may blend
export const PALETTE_BLEND_SLACK = 8; // extra distance allowed off a blend segment (three-layer blends, rounding)
export const SEAM_TOLERANCE = 20; // max mean RGB distance between opposite edge pixels
export const JOIN_RING = 4; // px (1x, 48 px tile; the same share of the tile as 2 px at 24) of the edge strip compared in the join check
export const JOIN_STRIP_MEAN = 3; // max RGB distance between mean colours of two edge strips, or of an edge ring and its whole tile
export const JOIN_LUMA_MEAN = 2; // max difference of mean luma between two variants of one terrain
export const JOIN_PIXEL = 14; // max mean RGB distance between facing edge pixels of any two variants placed side by side
export const DISTINCT_MIN = 12; // min difference of mean luma (0..255) between two terrain bases

const name = (s: Sprite): string => `${s.plane}/${s.key}@${s.scale}`;
const isTile = (s: Sprite): boolean => /^terrain\/[^/]+\/tile\/\d+$/.test(s.key);

export const RELIEF_MAX = 96; // px at 1x: the largest side of a relief sprite (two tiles)
/** A relief (hills, mountains, volcano): a feature sprite that may stand out over its neighbours. */
const isRelief = (s: Sprite): boolean => /^terrain\/[^/]+\/(feature|glow)\//.test(s.key);

/** Every sprite is square at 48 (1x) or 96 (2x), only a relief may be larger, up to two tiles; tiles are fully opaque. */
export function checkSize(sprites: Sprite[]): Problem[] {
  const out: Problem[] = [];
  for (const s of sprites) {
    const want = SCALES[s.scale];
    const { width, height, rgba } = s.image;
    const max = (RELIEF_MAX * want) / SCALES["1x"];
    if (isRelief(s) && width >= want && height >= want && width <= max && height <= max) continue;
    if (width !== want || height !== want) {
      out.push({ check: "size", where: name(s), message: `is ${width}x${height}, expected ${want}x${want}` });
      continue;
    }
    if (isTile(s)) {
      for (let i = 3; i < rgba.length; i += 4) {
        if (rgba[i] !== 255) {
          out.push({ check: "size", where: name(s), message: `tile is not opaque (alpha ${rgba[i]} at pixel ${(i - 3) / 4})` });
          break;
        }
      }
    }
  }
  return out;
}

type Rgb = readonly [number, number, number];

/** Distance from point p to the segment a-b. */
function segmentDistance(p: Rgb, a: Rgb, b: Rgb): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / len2));
  return Math.hypot(p[0] - (a[0] + t * ab[0]), p[1] - (a[1] + t * ab[1]), p[2] - (a[2] + t * ab[2]));
}

/**
 * Every visible pixel lies within a small tolerance of its plane's palette: a palette colour, or a blend
 * of two palette colours that are close in tone (the gradients, blurs and anti-aliased edges of the
 * smooth art). Blends between distant colours (say yellow and blue) do not count, so a stray hue still fails.
 */
export function checkPalette(sprites: Sprite[], palette: PaletteFile, tolerance = PALETTE_TOLERANCE): Problem[] {
  const out: Problem[] = [];
  const rgb = Object.fromEntries(PLANES.map((p) => [p, Object.values(palette[p]).map((h) => hexToRgb(h) as Rgb)])) as Record<string, Rgb[]>;
  const segments = Object.fromEntries(
    PLANES.map((p) => {
      const table = rgb[p]!;
      const pairs: Array<[Rgb, Rgb]> = [];
      for (let i = 0; i < table.length; i++)
        for (let j = i + 1; j < table.length; j++) {
          const a = table[i]!;
          const b = table[j]!;
          if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= PALETTE_BLEND_RANGE) pairs.push([a, b]);
        }
      return [p, pairs];
    }),
  ) as Record<string, Array<[Rgb, Rgb]>>;
  const known = new Map<string, Map<number, boolean>>();
  for (const s of sprites) {
    const table = rgb[s.plane]!;
    const pairs = segments[s.plane]!;
    let memo = known.get(s.plane);
    if (!memo) known.set(s.plane, (memo = new Map()));
    const { rgba, width } = s.image;
    let bad = 0;
    let first = "";
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 3] === 0) continue;
      const key = (rgba[i]! << 16) | (rgba[i + 1]! << 8) | rgba[i + 2]!;
      let ok = memo.get(key);
      if (ok === undefined) {
        const p: Rgb = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!];
        ok = table.some((c) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) <= tolerance) || pairs.some(([a, b]) => segmentDistance(p, a, b) <= tolerance + PALETTE_BLEND_SLACK);
        memo.set(key, ok);
      }
      if (!ok) {
        if (!bad) first = `first at (${(i / 4) % width}, ${Math.floor(i / 4 / width)}) is #${[0, 1, 2].map((k) => rgba[i + k]!.toString(16).padStart(2, "0")).join("")}`;
        bad++;
      }
    }
    if (bad) out.push({ check: "palette", where: name(s), message: `${bad} pixel(s) outside the palette (${first})` });
  }
  return out;
}

function edgeDistance(img: Image, a: (k: number) => number, b: (k: number) => number, n: number): number {
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const p = a(k) * 4;
    const q = b(k) * 4;
    sum += Math.hypot(img.rgba[p]! - img.rgba[q]!, img.rgba[p + 1]! - img.rgba[q + 1]!, img.rgba[p + 2]! - img.rgba[q + 2]!);
  }
  return sum / n;
}

/** Opposite edge pixel rows and columns of a base tile match closely enough to tile. */
export function checkSeamless(sprites: Sprite[], tolerance = SEAM_TOLERANCE): Problem[] {
  const out: Problem[] = [];
  for (const s of sprites) {
    if (!isTile(s)) continue;
    const w = s.image.width;
    const h = s.image.height;
    const horizontal = edgeDistance(s.image, (k) => k * w, (k) => k * w + w - 1, h); // left vs right column
    const vertical = edgeDistance(s.image, (k) => k, (k) => (h - 1) * w + k, w); // top vs bottom row
    if (horizontal > tolerance) out.push({ check: "seamless", where: name(s), message: `left and right edges differ (mean distance ${horizontal.toFixed(1)} > ${tolerance})` });
    if (vertical > tolerance) out.push({ check: "seamless", where: name(s), message: `top and bottom edges differ (mean distance ${vertical.toFixed(1)} > ${tolerance})` });
  }
  return out;
}

const meanOf = (img: Image, pick: (x: number, y: number) => boolean): [number, number, number] => {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      if (!pick(x, y)) continue;
      const i = (y * img.width + x) * 4;
      r += img.rgba[i]!;
      g += img.rgba[i + 1]!;
      b += img.rgba[i + 2]!;
      n++;
    }
  return [r / n, g / n, b / n];
};
const dist3 = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

/**
 * No tile grid: variants of one terrain must sit next to each other without a visible seam. Per terrain and plane (1x):
 * (1) the edge ring of each variant has the same mean colour as the whole tile (no vignette or per-tile gradient);
 * (2) the four edge strips of all variants have the same mean colour, and the variants the same mean luma;
 * (3) for any two variants A and B (also A = B), A's right column against B's left column and A's bottom row
 * against B's top row differ little per pixel.
 */
export function checkJoin(sprites: Sprite[]): Problem[] {
  const out: Problem[] = [];
  const groups = new Map<string, Sprite[]>();
  for (const s of sprites) {
    const m = /^terrain\/([^/]+)\/tile\/\d+$/.exec(s.key);
    if (!m || s.scale !== "1x") continue;
    const k = `${s.plane}/${m[1]}`;
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  for (const [k, tiles] of groups) {
    const n = tiles[0]!.image.width;
    const R = JOIN_RING;
    const strips = tiles.map((t) => ({
      all: meanOf(t.image, () => true),
      ring: meanOf(t.image, (x, y) => x < R || y < R || x >= n - R || y >= n - R),
      sides: [(x: number, y: number) => y < R, (x: number, y: number) => y >= n - R, (x: number) => x < R, (x: number) => x >= n - R].map((f) => meanOf(t.image, f as (x: number, y: number) => boolean)),
    }));
    strips.forEach((s, i) => {
      const d = dist3(s.ring, s.all);
      if (d > JOIN_STRIP_MEAN) out.push({ check: "join", where: `${k}/tile/${i}`, message: `edge ring differs from the tile mean by ${d.toFixed(1)} (> ${JOIN_STRIP_MEAN}): vignette or per-tile shading` });
    });
    const lum = strips.map((s) => luma(s.all[0], s.all[1], s.all[2]));
    const spread = Math.max(...lum) - Math.min(...lum);
    if (spread > JOIN_LUMA_MEAN) out.push({ check: "join", where: k, message: `variant mean luma spread ${spread.toFixed(1)} (> ${JOIN_LUMA_MEAN})` });
    for (let i = 0; i < tiles.length; i++)
      for (let j = i + 1; j < tiles.length; j++)
        for (let side = 0; side < 4; side++) {
          const d = dist3(strips[i]!.sides[side]!, strips[j]!.sides[side]!);
          if (d > JOIN_STRIP_MEAN) out.push({ check: "join", where: `${k}/tile/${i} vs ${j}`, message: `edge strip ${side} differs by ${d.toFixed(1)} (> ${JOIN_STRIP_MEAN})` });
        }
    let worst = 0;
    let at = "";
    for (let i = 0; i < tiles.length; i++)
      for (let j = 0; j < tiles.length; j++) {
        const a = tiles[i]!.image;
        const b = tiles[j]!.image;
        const cross = (p: (q: number) => number, q2: (q: number) => number): number => {
          let sum = 0;
          for (let q = 0; q < n; q++) sum += dist3([a.rgba[p(q) * 4]!, a.rgba[p(q) * 4 + 1]!, a.rgba[p(q) * 4 + 2]!], [b.rgba[q2(q) * 4]!, b.rgba[q2(q) * 4 + 1]!, b.rgba[q2(q) * 4 + 2]!]);
          return sum / n;
        };
        const dh = cross((q) => q * n + n - 1, (q) => q * n);
        const dv = cross((q) => (n - 1) * n + q, (q) => q);
        if (Math.max(dh, dv) > worst) {
          worst = Math.max(dh, dv);
          at = `${i}|${j}`;
        }
      }
    if (worst > JOIN_PIXEL) out.push({ check: "join", where: `${k}/tile/${at}`, message: `facing edge pixels differ by ${worst.toFixed(1)} (> ${JOIN_PIXEL})` });
  }
  return out;
}

/**
 * The base tiles (variant 0, 1x) of two terrains must differ in greyscale, so the map reads without colour. A terrain
 * whose relief is larger than its tile is left out: the relief hides the ground, and its shape tells the terrain apart.
 */
export function checkDistinct(sprites: Sprite[], min = DISTINCT_MIN): Problem[] {
  const out: Problem[] = [];
  const covered = new Set(sprites.filter((s) => s.scale === "1x" && isRelief(s) && s.image.width > SCALES["1x"]).map((s) => s.key.split("/")[1]!));
  for (const plane of PLANES) {
    const means: Array<[string, number]> = [];
    for (const s of sprites) {
      const m = /^terrain\/([^/]+)\/tile\/0$/.exec(s.key);
      if (!m || s.plane !== plane || s.scale !== "1x" || covered.has(m[1]!)) continue;
      let sum = 0;
      const n = s.image.rgba.length / 4;
      for (let i = 0; i < s.image.rgba.length; i += 4) sum += luma(s.image.rgba[i]!, s.image.rgba[i + 1]!, s.image.rgba[i + 2]!);
      means.push([m[1]!, sum / n]);
    }
    means.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    for (let i = 0; i < means.length; i++) {
      for (let j = i + 1; j < means.length; j++) {
        const d = Math.abs(means[i]![1] - means[j]![1]);
        if (d < min) out.push({ check: "distinct", where: `${plane}/${means[i]![0]} vs ${means[j]![0]}`, message: `greyscale means differ by only ${d.toFixed(1)} (< ${min})` });
      }
    }
  }
  return out;
}

export function runChecks(sprites: Sprite[], palette: PaletteFile): Problem[] {
  return [...checkSize(sprites), ...checkPalette(sprites, palette), ...checkSeamless(sprites), ...checkJoin(sprites), ...checkDistinct(sprites)];
}

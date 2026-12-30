// Corner masks: coverage bitmaps from the SVG shapes in src/masks/ (T-866).
import type { EdgeShape } from "../../renderer/src/edge-shape.ts";
import { REF_PX, renderSvg } from "./raster.ts";

export const NW = 1;
export const NE = 2;
export const SE = 4;
export const SW = 8;

/** Number of shape variants of a mask. */
export function maskVariants(masks: Map<number, string[]>, mask: number): number {
  return masks.get(mask)?.length ?? 0;
}

/** Anti-aliased coverage 0..1 of a mask shape variant. */
export function softCoverage(masks: Map<number, string[]>, mask: number, px: number, variant = 0): Float32Array {
  const out = new Float32Array(px * px);
  const svg = masks.get(mask)?.[variant];
  if (!svg) throw new Error(`masks/mask-${String(mask).padStart(2, "0")}${variant ? `-${variant}` : ""}.svg is missing`);
  const img = renderSvg(svg, px);
  for (let i = 0; i < px * px; i++) out[i] = img.rgba[i * 4 + 3]! / 255;
  return out;
}

/** Binary coverage (0/1, alpha >= half) of a mask shape variant. */
export function coverage(masks: Map<number, string[]>, mask: number, px: number, variant = 0): Uint8Array {
  const soft = softCoverage(masks, mask, px, variant);
  const out = new Uint8Array(px * px);
  for (let i = 0; i < out.length; i++) out[i] = soft[i]! >= 0.5 ? 1 : 0;
  return out;
}

/**
 * Signed distance in px to the mask boundary from soft coverage: negative inside, positive outside.
 * Euclidean distance transform of the half-coverage pixels, refined by the anti-aliased alpha at the boundary.
 */
export function signedDistance(soft: Float32Array, px: number): Float32Array {
  const inside = new Uint8Array(px * px);
  for (let i = 0; i < inside.length; i++) inside[i] = soft[i]! >= 0.5 ? 1 : 0;
  const edt = (want: number): Float64Array => {
    // brute-force over boundary pixels (px <= 48): distance to nearest pixel whose state is !want
    const pts: number[] = [];
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        if (inside[y * px + x] === want) continue;
        // keep only pixels adjacent to a `want` pixel
        const near = (dx: number, dy: number): boolean => {
          const xx = x + dx;
          const yy = y + dy;
          return xx >= 0 && yy >= 0 && xx < px && yy < px && inside[yy * px + xx] === want;
        };
        if (near(1, 0) || near(-1, 0) || near(0, 1) || near(0, -1)) pts.push(x, y);
      }
    }
    const d = new Float64Array(px * px).fill(1e9);
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        if (inside[y * px + x] !== want) {
          d[y * px + x] = 0;
          continue;
        }
        let best = 1e18;
        for (let k = 0; k < pts.length; k += 2) {
          const dx = x - pts[k]!;
          const dy = y - pts[k + 1]!;
          const q = dx * dx + dy * dy;
          if (q < best) best = q;
        }
        d[y * px + x] = Math.sqrt(best);
      }
    }
    return d;
  };
  const din = edt(1); // for inside pixels: distance to the nearest outside pixel
  const dout = edt(0); // for outside pixels: distance to the nearest inside pixel
  const out = new Float32Array(px * px);
  for (let i = 0; i < out.length; i++) {
    // pixel centres: an inside pixel at distance d from an outside pixel centre is d - 0.5 from the boundary
    out[i] = inside[i] ? -(din[i]! >= 1e8 ? 1e3 : din[i]! - 0.5) : dout[i]! >= 1e8 ? 1e3 : dout[i]! - 0.5;
  }
  return out;
}

/** Manhattan distance to the nearest pixel whose coverage differs from `want` (1 = on the boundary). Infinity if none. */
export function distanceTo(cov: Uint8Array, px: number, want: 0 | 1): Float64Array {
  const INF = 1e9;
  const d = new Float64Array(px * px);
  for (let i = 0; i < d.length; i++) d[i] = cov[i] === want ? INF : 0;
  // two-pass chamfer (Manhattan); sources are pixels with coverage !== want (distance 0)
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      const i = y * px + x;
      if (d[i] === 0) continue;
      if (x > 0) d[i] = Math.min(d[i]!, d[i - 1]! + 1);
      if (y > 0) d[i] = Math.min(d[i]!, d[i - px]! + 1);
    }
  }
  for (let y = px - 1; y >= 0; y--) {
    for (let x = px - 1; x >= 0; x--) {
      const i = y * px + x;
      if (d[i] === 0) continue;
      if (x < px - 1) d[i] = Math.min(d[i]!, d[i + 1]! + 1);
      if (y < px - 1) d[i] = Math.min(d[i]!, d[i + px]! + 1);
    }
  }
  return d;
}

/**
 * Pulls a mask's boundary towards its set corners. The mask shapes cross the tile edges at their midpoints, so an
 * edge piece drawn as is covers half of the lower tile and the terrain looks half a tile off the grid. After the
 * warp the boundary crosses a quarter tile from the set corner (docs/art/terrain.md section 4.2).
 *
 * Each tile edge is warped by its own two corners only, and the warps of opposite edges are blended across the tile,
 * so two neighbouring pieces still agree along the edge they share.
 */
export function pullBack(cov: Float32Array, mask: number, px: number): Float32Array {
  const on = (bit: number): boolean => (mask & bit) !== 0;
  const pull = (t: number): number => (3 * t) / (1 + 2 * t);
  // Source position for a target position along an edge from corner `a` to corner `b`: 1/4 from the set one maps to 1/2.
  const warp = (a: boolean, b: boolean): ((t: number) => number) | undefined =>
    a === b ? undefined : a ? pull : (t) => 1 - pull(1 - t);
  const blend = (p: ((t: number) => number) | undefined, q: ((t: number) => number) | undefined, t: number, across: number): number => {
    const first = p ?? q;
    const second = q ?? p;
    return first && second ? first(t) * (1 - across) + second(t) * across : t;
  };
  const top = warp(on(NW), on(NE));
  const bottom = warp(on(SW), on(SE));
  const left = warp(on(NW), on(SW));
  const right = warp(on(NE), on(SE));
  const at = (x: number, y: number): number => cov[y * px + x]!;
  const out = new Float32Array(px * px);
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++) {
      const u = (x + 0.5) / px;
      const v = (y + 0.5) / px;
      const sx = Math.min(px - 1, Math.max(0, blend(top, bottom, u, v) * px - 0.5));
      const sy = Math.min(px - 1, Math.max(0, blend(left, right, v, u) * px - 0.5));
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(px - 1, x0 + 1);
      const y1 = Math.min(px - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;
      out[y * px + x] = (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
    }
  return out;
}

const SUPER = 4;

/**
 * Smooth coverage and signed distance of a mask shape: the shape is rendered at 4x, pulled back to a quarter tile
 * (`pullBack`), blurred (to round off the
 * polyline corners that cause stair-steps), its distance field is computed at 4x and sampled at pixel centres.
 * The boundary is where the blurred coverage crosses one half; coverage is anti-aliased from the distance.
 */
export function smoothField(masks: Map<number, string[]>, mask: number, px: number, variant = 0): { soft: Float32Array; sd: Float32Array } {
  const hp = px * SUPER;
  const hi = pullBack(softCoverage(masks, mask, hp, variant), mask, hp);
  // separable box blur, three passes (approximates a gaussian), radius about one output pixel
  const radius = Math.max(1, Math.round(hp / 24));
  let cur = hi;
  for (let pass = 0; pass < 3; pass++) {
    for (const horizontal of [true, false]) {
      const nxt = new Float32Array(hp * hp);
      for (let y = 0; y < hp; y++)
        for (let x = 0; x < hp; x++) {
          let sum = 0;
          for (let d = -radius; d <= radius; d++) {
            const xx = Math.min(hp - 1, Math.max(0, horizontal ? x + d : x));
            const yy = Math.min(hp - 1, Math.max(0, horizontal ? y : y + d));
            sum += cur[yy * hp + xx]!;
          }
          nxt[y * hp + x] = sum / (2 * radius + 1);
        }
      cur = nxt;
    }
  }
  const sdHi = signedDistance(cur, hp);
  const sd = new Float32Array(px * px);
  const soft = new Float32Array(px * px);
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++) {
      let sum = 0;
      for (let dy = 0; dy < SUPER; dy++) for (let dx = 0; dx < SUPER; dx++) sum += sdHi[(y * SUPER + dy) * hp + x * SUPER + dx]!;
      const v = sum / (SUPER * SUPER) / SUPER;
      sd[y * px + x] = v;
      soft[y * px + x] = Math.min(1, Math.max(0, 0.5 - v));
    }
  return { soft, sd };
}

export interface Field {
  /** Anti-aliased coverage, 0 .. 1. */
  soft: Float32Array;
  /** Signed distance to the boundary in px: negative inside. */
  sd: Float32Array;
}

/** The mask of a strip along each side (N, E, S, W): its two corners. */
const SIDE_MASKS = [NW | NE, NE | SE, SE | SW, SW | NW];
/** How far (px at 24 px, like the fringe widths) two parts of a shape round off where they meet. */
const JOIN_ROUND = 4;

/** Shape variants drawn for an edge shape. Long coasts show straight sides most, so those have all the masks offer. */
export function shapeVariants(masks: Map<number, string[]>, s: EdgeShape): number {
  const count = (m: number): number => [1, 2, 4, 8].filter((b) => m & b).length;
  if (count(s.sides) === 1 && s.corners === 0) return maskVariants(masks, NW | NE);
  if (s.sides === 0 && count(s.corners) === 1) return 3;
  if (s.corners === 0 && (SIDE_MASKS as number[]).includes(s.sides)) return 3;
  return 1;
}

/**
 * The field of an edge shape: a strip along each set side and a rounded patch in each lone corner, merged with a
 * smooth minimum. The middle of the tile always stays open, so a tile never disappears under its neighbours. The
 * merge reaches only `JOIN_ROUND`, less than the gap between two boundaries on one tile edge, so pieces still join.
 */
export function shapeField(part: (mask: number) => Field, s: EdgeShape, px: number): Field {
  const parts = [
    ...SIDE_MASKS.filter((_, i) => s.sides & (1 << i)),
    ...[NW, NE, SE, SW].filter((_, i) => s.corners & (1 << i)),
  ].map((m) => part(m).sd);
  const k = (JOIN_ROUND * px) / REF_PX;
  const sd = new Float32Array(px * px);
  const soft = new Float32Array(px * px);
  for (let i = 0; i < sd.length; i++) {
    let d = parts[0]![i]!;
    for (const p of parts.slice(1)) {
      const h = Math.max(0, k - Math.abs(d - p[i]!)) / k;
      d = Math.min(d, p[i]!) - (h * h * k) / 4;
    }
    sd[i] = d;
    soft[i] = Math.min(1, Math.max(0, 0.5 - d));
  }
  return { soft, sd };
}

// High-detail battlefield paving (docs/art/high-detail.md): mortar bed with chamfered, weathered limestone
// flagstones, split-stone crack lines, smaller inset cobble setts, and tiny moss/pebble accents in the joints.
import { BufferGeometry } from "three";
import { type Kit, type ModelGeometry } from "../kit";
import { block, faces, shade } from "../places/parts";
import { type V3 } from "../shapes";
import { between, chance, scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { pavingModel } from "../../battle3d/town";

export const low = (_banner: number): ModelGeometry => pavingModel();

const MORTAR = 0x8b8475;
const STONE = 0xc0b7a4;
const MOSS = 0x6f8a4b;
const PEBBLE = 0x9b9384;

/**
 * An open-bottom chamfered flagstone centered at origin: flat worn top with 8-sided beveled rim
 * sloping down to the mortar bed. 22 triangles, zero unseen underside faces.
 */
function flagstone(w: number, d: number, h: number, seed: number): BufferGeometry {
  const hw = w / 2;
  const hd = d / 2;
  const ch = Math.min(hw, hd) * 0.16;
  const bev = Math.min(0.008, Math.min(hw, hd) * 0.16);
  const j = (k: number): number => (chance(seed, k) - 0.5) * 0.0035;

  // 8-corner polygon in XZ (counter-clockwise looking down from +Y).
  const ring = (inset: number, y: number): V3[] => {
    const x0 = hw - inset;
    const z0 = hd - inset;
    const c = ch * (1 - inset * 0.5);
    return [
      [-(x0 - c) + j(1), y, z0 + j(2)],
      [x0 - c + j(3), y, z0 + j(4)],
      [x0 + j(5), y, z0 - c + j(6)],
      [x0 + j(7), y, -(z0 - c) + j(8)],
      [x0 - c + j(9), y, -z0 + j(10)],
      [-(x0 - c) + j(11), y, -z0 + j(12)],
      [-x0 + j(13), y, -(z0 - c) + j(14)],
      [-x0 + j(15), y, z0 - c + j(16)],
    ];
  };

  const bot = ring(0, 0);
  const top = ring(bev, h);
  const list: V3[][] = [top];
  for (let i = 0; i < 8; i++) {
    const n = (i + 1) % 8;
    list.push([bot[i]!, bot[n]!, top[n]!, top[i]!]);
  }
  return faces(list);
}

/** A visible moss tuft or small cobble pebble tucked into a mortar junction. 10 triangles. */
function jointAccent(k: Kit, x: number, z: number, r: number, h: number, colour: number, seed: number): void {
  const pts: V3[] = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 + seed;
    const rad = r * (0.8 + chance(seed, i + 20) * 0.34);
    return [x + Math.cos(a) * rad, h, z + Math.sin(a) * rad];
  });
  const base: V3[] = pts.map(([px, , pz]) => [px * 1.18 - x * 0.18, 0, pz * 1.18 - z * 0.18]);
  const list: V3[][] = [pts];
  for (let i = 0; i < 5; i++) {
    const n = (i + 1) % 5;
    list.push([base[i]!, base[n]!, pts[n]!, pts[i]!]);
  }
  k.add(faces(list), colour, { y: 0.011 });
}

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Full-cell mortar bed standing cleanly from y = 0 to y = 0.012.
    k.add(block(1, 0.012, 1), (_x, y, _z) => tone(MORTAR, y > 0.008 ? 1.02 : 0.86));

    // Subdivided layout based on the ordinary 8x8 flagstone grid, breaking giant blocks into
    // fitted ashlar pavers, cracked slabs, and smaller cobble setts.
    const stones: readonly [x: number, z: number, w: number, d: number][] = [
      // Row 0..2
      [0, 0, 1.8, 2],
      [1.8, 0, 1.2, 1.1],
      [1.8, 1.1, 1.2, 0.9],
      [3, 0, 2, 1.7],
      [3, 1.7, 1, 1.3],
      [4, 1.7, 1, 1.3],
      [5, 0, 1.6, 2],
      [6.6, 0, 1.4, 1.1],
      [6.6, 1.1, 1.4, 0.9],
      // Row 2..5
      [0, 2, 2, 1.6],
      [0, 3.6, 1.1, 1.4],
      [1.1, 3.6, 0.9, 1.4],
      [2, 2, 1, 1],
      [2, 3, 1.7, 2],
      [3.7, 3, 1.3, 1.1],
      [3.7, 4.1, 1.3, 0.9],
      [5, 2, 2, 2],
      [7, 2, 1, 1.6],
      [7, 3.6, 1, 1.4],
      [5, 4, 1.1, 2],
      [6.1, 4, 0.9, 2],
      // Row 5..8
      [0, 5, 1.7, 1.6],
      [1.7, 5, 1.3, 1.6],
      [0, 6.6, 1.4, 1.4],
      [1.4, 6.6, 1.6, 1.4],
      [3, 5, 1.1, 1],
      [4.1, 5, 0.9, 1],
      [3, 6, 2, 1.1],
      [3, 7.1, 2, 0.9],
      [5, 6, 1.8, 2],
      [6.8, 6, 1.2, 2],
      [7, 5, 1, 1],
    ];

    stones.forEach(([x, z, w, d], i) => {
      const gap = 0.013;
      const sx = w / 8 - gap;
      const sz = d / 8 - gap;
      const cx = (x + w / 2) / 8 - 0.5;
      const cz = (z + d / 2) / 8 - 0.5;
      const h = 0.016 + chance(i, 4) * 0.005;
      const baseTint = 0.85 + chance(i, 12) * 0.24;
      const baseCol = tone(STONE, baseTint);

      k.add(
        flagstone(sx, sz, h, i + 1),
        (_px, py) => (py < h * 0.65 ? shade(baseCol, 0.86) : baseCol),
        {
          x: cx,
          y: 0.011,
          z: cz,
          rx: (chance(i, 21) - 0.5) * 0.022,
          rz: (chance(i, 22) - 0.5) * 0.022,
        },
      );
    });

    // Visible moss tufts and cobble wedges nestled in the diamond corner junctions.
    const accents: readonly [x: number, z: number, moss: boolean][] = [
      [3, 2, true],
      [5, 2, false],
      [2, 5, true],
      [5, 4, true],
      [7, 5, false],
      [3, 6, true],
      [1.8, 1.1, false],
      [6.6, 1.1, true],
      [1.4, 6.6, false],
      [3.7, 3, true],
      [6.8, 6, false],
      [1.1, 3.6, true],
      [3, 3, true],
      [5, 6, true],
      [2, 3, false],
      [7, 2, true],
    ];
    accents.forEach(([gx, gz, isMoss], i) => {
      const x = gx / 8 - 0.5;
      const z = gz / 8 - 0.5;
      const col = isMoss ? between(MOSS, shade(MOSS, 1.24), chance(i, 31)) : tone(PEBBLE, 0.9 + chance(i, 32) * 0.2);
      jointAccent(k, x, z, isMoss ? 0.024 : 0.018, isMoss ? 0.014 : 0.017, col, i + 40);
    });
  });

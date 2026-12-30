// High-detail battlefield boulder shot (docs/art/high-detail.md): sharply chiseled fractured granite
// catapult boulder with flat cleavage planes, recessed strata seams, quartz veins, and wedged rock plates.
import { type ModelGeometry } from "../kit";
import { boulder, cut, stony } from "../places/parts";
import { between, scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { shotModel } from "../../battle3d/shots";

export const low = (_banner: number): ModelGeometry => shotModel("boulder");

const LOW_STONE = 0x6a635c;
const HIGH_STONE = 0xc6bfb3;

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    const paint = stony(LOW_STONE, HIGH_STONE, 0.155);
    const chiseledPaint = (x: number, y: number, z: number, n: import("three").Vector3): number => {
      const base = typeof paint === "function" ? paint(x, y, z, n) : paint;
      const strata = Math.sin(y * 46 + x * 28 + z * 20);
      if (strata > 0.9) return tone(base, 0.72);
      if (strata < -0.9) return between(base, 0xe8e1d5, 0.5);
      return base;
    };

    // Sharp chiseled granite rock core (cut() forces crisp planar facets instead of blobby smoothing).
    k.add(cut(boulder(0.158, 15, 4, { sunk: 9, size: [1.02, 0.96, 1.04] })), chiseledPaint, { shine: 0.08 });

    // Interlocking chiseled rock cleavage plates aligned along fracture axes.
    const plates: readonly [x: number, y: number, z: number, r: number, seed: number, rx: number, ry: number][] = [
      [0.022, 0.018, 0.018, 0.122, 41, 0.3, 0.55],
      [-0.02, -0.014, 0.018, 0.118, 42, -0.35, 1.45],
    ];
    for (const [x, y, z, r, seed, rx, ry] of plates) {
      k.add(cut(boulder(r, seed, 2, { sunk: 9, size: [1.14, 0.88, 1.06] })), chiseledPaint, { x, y, z, rx, ry });
    }
  });

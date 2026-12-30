// High-detail Wall of Darkness (docs/art/high-detail.md): smooth billowing obsidian-indigo smoke pillars
// with curling volumetric side billows, creeping dark mist at the foot, tall twisting violet arcane wisps
// shining cleanly in every gap (including cell seams), and drifting lavender motes above the crests.
import { type Kit, type ModelGeometry, shape } from "../kit";
import { smooth, sweep } from "../shapes";
import { between, chance, scenic } from "../../battle3d/scenic";
import { darknessModel } from "../../battle3d/walls";

const { gem } = shape;

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => darknessModel();

/** A tall twisting violet arcane wisp curling up in the gaps between smoke heads. */
function wisp(k: Kit, x: number, z: number, h: number, s: number): void {
  const pts = smooth(
    [
      { at: [x, 0.015, z * 0.42], w: 0.02, h: 0.015 },
      { at: [x - s * 0.014, h * 0.3, z * 0.72], w: 0.018, h: 0.014 },
      { at: [x + s * 0.01, h * 0.62, z * 0.84], w: 0.013, h: 0.01 },
      { at: [x - s * 0.008, h * 0.88, z * 0.6], w: 0.006, h: 0.005 },
    ],
    5,
  );
  k.add(
    sweep(pts, { sides: 4, ends: ["open", h * 0.14] }),
    (_x, y) => between(0x7a3ae0, 0xe8c8ff, y / (h * 0.75)),
    { glow: true },
  );
}

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = -0.5 + (i + 0.5) / n;
      const h = 0.27 + (i % 2) * 0.11 + chance(i, 5) * 0.05;
      const s = i % 2 ? 1 : -1;

      // Primary billowing smoke pillar with smooth organic head and curling crest
      const mainPts = smooth(
        [
          { at: [x, 0, 0], w: 0.094, h: 0.054 },
          { at: [x + s * 0.016, h * 0.24, s * 0.008], w: 0.098, h: 0.064 },
          { at: [x - s * 0.018, h * 0.48, -s * 0.008], w: 0.06, h: 0.044 },
          { at: [x - s * 0.006, h * 0.72, s * 0.006], w: 0.07, h: 0.052 },
          { at: [x + s * 0.026, h * 0.94, 0], w: 0.034, h: 0.028 },
          { at: [x + s * 0.062, h * 1.03, s * 0.006], w: 0.013, h: 0.011 },
        ],
        10,
      );
      k.add(
        sweep(mainPts, { sides: 10, ends: ["open", 0.02] }),
        (_x, y) => between(0x281e3e, 0x765ba8, y / h),
      );

      // Volumetric secondary billowing smoke curl tucked on the pillar flank (in z, keeping x gaps open)
      const lobeX = x + s * 0.024;
      const lobeZ = -s * 0.026;
      const lobeH = h * (0.52 + chance(i, 11) * 0.12);
      const lobePts = smooth(
        [
          { at: [lobeX, 0, lobeZ * 0.5], w: 0.046, h: 0.034 },
          { at: [lobeX + s * 0.014, lobeH * 0.4, lobeZ * 1.12], w: 0.048, h: 0.038 },
          { at: [lobeX - s * 0.004, lobeH * 0.78, lobeZ * 0.85], w: 0.026, h: 0.022 },
          { at: [lobeX - s * 0.016, lobeH * 0.96, lobeZ * 0.5], w: 0.01, h: 0.009 },
        ],
        6,
      );
      k.add(
        sweep(lobePts, { sides: 7, ends: ["open", 0.015] }),
        (_x, y) => between(0x241a38, 0x674c98, y / lobeH),
      );

      // Low creeping mist bank pooling along the foot
      const mistPts = smooth(
        [
          { at: [x - 0.055, 0.006, s * 0.022], w: 0.038, h: 0.02 },
          { at: [x, 0.02, s * 0.04], w: 0.046, h: 0.026 },
          { at: [x + 0.055, 0.006, s * 0.018], w: 0.036, h: 0.018 },
        ],
        4,
      );
      k.add(sweep(mistPts, { sides: 5, ends: [0.01, 0.01], side: [0, 1, 0] }), 0x261c3a);

      // Tall twisting violet arcane wisps glowing in every gap between pillars (including cell seam)
      const gapX = x + 0.1;
      const gapH = h * 0.68;
      for (const z of [-0.034, 0.034]) {
        wisp(k, gapX, z, gapH, s);
      }

      // Drifting glowing violet motes rising above the smoke crests
      k.add(gem(0.013), 0xd8b0ff, { x: x + 0.088, y: h * 0.94 + 0.04, z: 0.02, glow: true });
      if (i % 2 === 1) {
        k.add(gem(0.01), 0xead4ff, { x: x - 0.03, y: h + 0.055, z: -0.022, glow: true });
      }
    }
  });

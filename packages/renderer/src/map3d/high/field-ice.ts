// High-detail battlefield glacial ice cluster (limit 2,000): wind-sculpted snowdrifts with tundra stones,
// six chiseled beveled ice spires with stepped growth facets and twin side crystals, basal frost shards, and ice chunks.
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, type Paint } from "../kit";
import { boulder, cut, leafage } from "../places/parts";
import { sweep, type V3 } from "../shapes";

const SNOW = 0xf3f8fc;

const icePaint = (h: number): Paint => (_x, y, _z, n) => {
  const facet = n.x * 0.42 + n.z * 0.25 + n.y * 0.35;
  const base = between(0x5eaee4, 0xf0fcff, Math.min(1, Math.max(0, y / h + facet * 0.38)));
  return tone(base, 0.94 + (n.x > 0.2 ? 0.08 : -0.04));
};

/** Adds a faceted glacial spire with a beveled mid-shoulder, stepped crown, and chisel tip. */
function spire(
  k: Kit,
  x: number,
  z: number,
  h: number,
  w: number,
  lean: number,
  way: number,
  sides = 8,
): void {
  const at = (t: number, dx = 0, dz = 0): V3 => [
    x + Math.cos(way) * lean * t + dx,
    h * t,
    z + Math.sin(way) * lean * t + dz,
  ];
  const g = sweep(
    [
      { at: at(-0.04), w: w * 0.78 },
      { at: at(0.42), w: w * 0.98 },
      { at: at(0.68), w: w * 0.9 },
      { at: at(0.82, Math.cos(way + 0.5) * w * 0.08, Math.sin(way + 0.5) * w * 0.08), w: w * 0.52 },
    ],
    { sides, ends: ["open", h * 0.18], turn: way },
  );
  k.add(cut(g), icePaint(h), { facet: true, shine: 0.85 });
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("ice");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Wind-carved snowdrift base matching low's exact mounds.
    for (const [x, z, r, sides, rows, i] of [
      [0, 0, 0.27, 16, 5, 0],
      [0.17, 0.1, 0.13, 12, 4, 1],
      [-0.17, 0.08, 0.11, 12, 4, 2],
    ] as const) {
      k.add(
        leafage(r, sides, rows, 60 + i, 0.08),
        (px, y, pz) => {
          if (y <= 0) return 0xc2d5e8;
          const wind = Math.sin((px - pz) * 28 + i) * 0.03;
          return y > 0.01 ? tone(SNOW, 0.98 + wind) : 0xd8e8f5;
        },
        { x, y: 0.004, z, s: [1, 0.24, 0.92] },
      );
    }

    // Small frosted blue-grey tundra stones peeking at the edge of the drift.
    for (const [x, z, r, seed] of [
      [-0.16, -0.14, 0.04, 11],
      [0.18, -0.09, 0.036, 22],
      [0.02, 0.2, 0.034, 33],
    ] as const) {
      k.add(
        boulder(r, seed, 1, { sunk: 0.45, size: [1.1, 0.72, 0.95] }),
        (_px, py, _pz, n) => (n.y > 0.65 ? SNOW : between(0x6e7b8a, 0x9aa8b8, py / r)),
        { x, y: 0.008, z, ry: seed },
      );
    }

    // Six hero glacial spires matching low's exact silhouette, plus parasitic twin crystals.
    const heroes: readonly (readonly [number, number, number, number, number, number])[] = [
      [0, 0, 0.42, 0.062, 0.04, 1.0],
      [0.1, 0.03, 0.3, 0.05, 0.1, 0.3],
      [-0.09, 0.05, 0.27, 0.047, 0.11, 2.7],
      [0.0, -0.1, 0.24, 0.044, 0.1, 4.7],
      [0.05, 0.12, 0.17, 0.036, 0.07, 1.2],
      [-0.15, -0.05, 0.14, 0.032, 0.06, 3.5],
    ];
    for (const [i, [x, z, h, w, lean, way]] of heroes.entries()) {
      spire(k, x, z, h, w, lean, way, 8);
      if (i < 4) {
        // Smaller twin crystal jutting cleanly from the lower flank.
        const sideWay = way + (i % 2 ? 0.9 : -0.9);
        spire(
          k,
          x + Math.cos(sideWay) * w * 0.45,
          z + Math.sin(sideWay) * w * 0.45,
          h * 0.56,
          w * 0.55,
          lean * 0.9 + 0.04,
          sideWay,
          6,
        );
      }
    }

    // Basal ring of fractured ice shards and frost chunks around the crystal cluster.
    for (let i = 0; i < 14; i++) {
      const a = i * 2.39996 + 0.4;
      const rad = 0.06 + (i % 4) * 0.032;
      const h = 0.075 + chance(i, 7) * 0.065;
      const w = 0.018 + (i % 3) * 0.005;
      spire(k, Math.cos(a) * rad, Math.sin(a) * rad, h, w, 0.045, a, 6);
    }

    // Sharp faceted glacial ice chunks nestled in the drift.
    for (const [x, z, r, seed] of [
      [0.09, -0.06, 0.038, 41],
      [-0.08, 0.12, 0.035, 52],
      [-0.04, -0.14, 0.032, 63],
    ] as const) {
      k.add(
        cut(boulder(r, seed, 1, { sunk: 0.35 })),
        icePaint(r * 1.4),
        { x, y: 0.018, z, ry: seed, facet: true, shine: 0.85 },
      );
    }
  });

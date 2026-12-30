// Low-poly instanced landscape props (boulders, crags, shrubs, reeds, cacti, basalt, and rare micro-landmarks) that enrich
// each biome while keeping tile centres clear for units, cities, sites, and roads.
import { bakeShade } from "../bake";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { sweep, type V3 } from "../shapes";
import { blend, block, boulder, faces, leafage, rnd, shade, stony } from "./parts";

export const PROPS = ["boulder", "crag", "shrub", "reeds", "cactus", "basalt", "standing-stone", "signpost", "ruin", "grass-tuft", "wildflower-tuft", "sea-stack"] as const;
export type PropKind = (typeof PROPS)[number];

function rockOutcrop(k: Kit): void {
  k.add(boulder(0.112, 11, 0, { sunk: 0.42, size: [1.18, 0.78, 1.02] }), stony(0x5c6066, 0xa8aeb6, 0.112, 0x6f874e));
  k.add(boulder(0.078, 23, 0, { sunk: 0.42, size: [1.05, 0.88, 1.1] }), stony(0x565a60, 0x9ea4ac, 0.078, 0x677e48), { x: 0.062, z: 0.036, ry: 1.1 });
  k.add(boulder(0.058, 37, 0, { sunk: 0.42, size: [1.12, 0.68, 0.95] }), stony(0x5c6066, 0xa2a8b0, 0.058), { x: -0.058, z: -0.038, ry: 2.3 });
  k.add(boulder(0.044, 53, 0, { sunk: 0.45, size: [1.22, 0.54, 1.0] }), stony(0x54585e, 0x989ea6, 0.044), { x: -0.036, z: 0.054, ry: 0.5 });
}

function cragLedge(k: Kit): void {
  // Low, broad, weathered rock ledge / scree outcrop (<= 0.13 high, no tall spikes).
  k.add(boulder(0.105, 41, 0, { sunk: 0.48, size: [1.32, 0.56, 1.04] }), stony(0x4a4e57, 0xa8afb9, 0.09));
  k.add(boulder(0.082, 43, 0, { sunk: 0.45, size: [1.14, 0.66, 0.92] }), stony(0x525761, 0xb2b9c3, 0.08), { x: -0.032, y: 0.022, z: -0.02, ry: 0.9 });
  k.add(boulder(0.068, 47, 0, { sunk: 0.46, size: [1.18, 0.52, 0.98] }), stony(0x484c55, 0x9ca3ad, 0.07), { x: 0.058, z: 0.032, ry: 2.1 });
  k.add(boulder(0.052, 51, 0, { sunk: 0.46, size: [1.22, 0.46, 0.94] }), stony(0x4e525b, 0xa0a7b1, 0.06), { x: -0.056, z: 0.046, ry: 1.4 });
}

function shrubClump(k: Kit): void {
  const foliage: Paint = (px, py) => shade(blend(0x366c2a, 0x8cc64a, (py + 0.06) / 0.15), 0.9 + rnd(Math.round(px * 90) + 20, Math.round(py * 90) + 20) * 0.18);
  const clumps = [
    [0, 0.054, 0, 0.086, 101],
    [0.058, 0.04, 0.032, 0.064, 102],
    [-0.054, 0.042, -0.03, 0.062, 103],
    [-0.022, 0.034, 0.054, 0.054, 104],
  ] as const;
  for (const [i, [x, y, z, r, seed]] of clumps.entries()) {
    k.add(leafage(r, 5, 2, seed, 0.24), foliage, { x, y, z, ry: i * 1.4, s: [1.1, 0.86, 1.06] });
  }
  const flowers = [
    [0.015, 0.118, 0.01, 0xf4d25a],
    [-0.046, 0.084, -0.02, 0xebe088],
    [0.056, 0.082, 0.028, 0xf29eb8],
    [-0.02, 0.072, 0.048, 0xf4d25a],
    [0.026, 0.088, -0.032, 0xebe088],
  ] as const;
  for (const [x, y, z, col] of flowers) {
    k.add(shape.gem(0.014), col, { x, y, z, ry: x * 25 });
  }
}

function marshReeds(k: Kit): void {
  k.add(boulder(0.082, 61, 0, { sunk: 0.45, size: [1.32, 0.42, 1.16] }), stony(0x3b522c, 0x627c3a, 0.082));
  const stalk: Paint = (_x, y) => blend(0x4b6e2c, 0x8ab04c, (y + 0.03) / 0.26);
  const stalks: readonly (readonly [number, number, number, number, number, boolean])[] = [
    [0.0, 0.0, 0.012, 0.24, -0.01, true],
    [-0.034, 0.018, -0.048, 0.22, 0.028, true],
    [0.036, -0.014, 0.048, 0.2, -0.02, true],
    [-0.014, 0.034, -0.026, 0.19, 0.044, true],
    [-0.02, -0.028, -0.032, 0.17, -0.038, false],
    [0.024, 0.028, 0.038, 0.16, 0.042, false],
    [0.042, 0.012, 0.056, 0.14, 0.016, false],
    [-0.046, -0.008, -0.058, 0.15, -0.012, false],
  ];
  for (const [x0, z0, dx, h, dz, head] of stalks) {
    k.add(sweep([{ at: [x0, -0.03, z0], w: 0.008 }, { at: [x0 + dx, h, z0 + dz], w: 0.003 }], { sides: 3, ends: ["open", "open"], side: [-dz || 0.01, 0, dx || 0.01] }), stalk);
    if (head) {
      k.add(sweep([{ at: [x0 + dx * 0.72, h * 0.72, z0 + dz * 0.72], w: 0.011 }, { at: [x0 + dx * 0.88, h * 0.88, z0 + dz * 0.88], w: 0.011 }], { sides: 3, ends: [0.006, 0.006], side: [-dz || 0.01, 0, dx || 0.01] }), 0x6b4226);
    }
  }
}

function desertCactus(k: Kit): void {
  const green: Paint = (_x, y, _z, n) => shade(blend(0x3d7236, 0x6ea34e, (y + 0.04) / 0.3), 0.9 + n.y * 0.15);
  k.add(sweep([{ at: [0, -0.05, 0], w: 0.026 }, { at: [0, 0.11, 0], w: 0.028 }, { at: [0, 0.25, 0], w: 0.021 }], { sides: 5, ends: ["open", 0.022] }), green);
  k.add(sweep([{ at: [-0.02, 0.1, 0], w: 0.015 }, { at: [-0.06, 0.115, 0.005], w: 0.015 }, { at: [-0.066, 0.195, 0.005], w: 0.012 }], { sides: 4, ends: ["open", 0.012] }), green);
  k.add(sweep([{ at: [0.018, 0.13, 0], w: 0.014 }, { at: [0.052, 0.145, -0.006], w: 0.014 }, { at: [0.056, 0.205, -0.006], w: 0.011 }], { sides: 4, ends: ["open", 0.011] }), green);
  const scrub: Paint = (_x, y) => blend(0x5a743b, 0x89a058, (y + 0.02) / 0.07);
  k.add(leafage(0.036, 5, 2, 74, 0.25), scrub, { x: -0.054, y: 0.024, z: 0.036, s: [1.1, 0.72, 1.1] });
  k.add(boulder(0.048, 73, 0, { sunk: 0.42, size: [1.22, 0.66, 1.04] }), stony(0x9a825c, 0xc9b086, 0.048), { x: 0.046, z: 0.04, ry: 0.7 });
  k.add(boulder(0.036, 79, 0, { sunk: 0.42, size: [1.15, 0.58, 0.95] }), stony(0x8e7652, 0xbea47a, 0.036), { x: -0.036, z: -0.044, ry: 1.9 });
}

function volcanicBasalt(k: Kit): void {
  const dark: Paint = (_x, y, _z, n) => blend(0x262228, 0x564e58, (y + 0.04) / 0.3 + n.y * 0.2);
  k.add(sweep([{ at: [0, -0.05, 0], w: 0.046 }, { at: [0.01, 0.24, -0.008], w: 0.034 }], { sides: 5, ends: ["open", 0.016] }), dark);
  k.add(sweep([{ at: [-0.052, -0.05, 0.026], w: 0.04 }, { at: [-0.06, 0.16, 0.03], w: 0.03 }], { sides: 5, ends: ["open", 0.012] }), dark);
  k.add(sweep([{ at: [0.05, -0.05, 0.034], w: 0.036 }, { at: [0.058, 0.1, 0.038], w: 0.026 }], { sides: 5, ends: ["open", 0.01] }), dark);
  k.add(shape.rock(0.036, 0), (_x, y) => (y > 0.01 ? 0xffa638 : 0xe84a12), { x: -0.015, y: 0.015, z: -0.044, s: [1.2, 0.75, 1.0], ry: 0.5, glow: true });
}

function standingStone(k: Kit): void {
  const monolith: Paint = (_x, y, _z, n) => (n.y > 0.84 ? 0x627c44 : blend(0x525760, 0xa8aeb6, 0.25 + (y + 0.05) * 1.9 + n.y * 0.2));
  k.add(
    sweep(
      [
        { at: [0, -0.05, 0], w: 0.044, h: 0.028 },
        { at: [0.004, 0.16, -0.002], w: 0.04, h: 0.024 },
        { at: [0.01, 0.28, -0.004], w: 0.022, h: 0.014 },
      ],
      { sides: 5, square: 3, ends: ["open", 0.024] },
    ),
    monolith,
  );
  k.add(boulder(0.054, 83, 0, { sunk: 0.45, size: [1.15, 0.72, 0.95] }), stony(0x52575e, 0x9aa0a8, 0.054, 0x627c44), { x: 0.056, z: 0.024, ry: 0.8 });
  k.add(boulder(0.042, 89, 0, { sunk: 0.45, size: [1.1, 0.58, 1.0] }), stony(0x565a62, 0xa0a6ae, 0.042, 0x5c7540), { x: -0.048, z: -0.026, ry: 2.1 });
  // Glowing arcane rune flecks embedded on the monolith face.
  k.add(shape.gem(0.013), 0x74e4ff, { x: 0.003, y: 0.135, z: 0.024, s: [0.9, 1.35, 0.65], glow: true });
  k.add(shape.gem(0.009), 0x9ef0ff, { x: 0.006, y: 0.182, z: 0.021, s: [0.85, 1.2, 0.65], glow: true });
}

function roadSignpost(k: Kit): void {
  const wood: Paint = (_x, y) => blend(0x5c3c22, 0x94683c, (y + 0.05) / 0.3);
  k.add(boulder(0.036, 97, 0, { sunk: 0.45, size: [1.15, 0.55, 1.1] }), stony(0x5b544c, 0x8a8278, 0.036, 0x5c743e));
  k.add(sweep([{ at: [0, -0.05, 0], w: 0.015 }, { at: [0.004, 0.24, 0.002], w: 0.012 }], { sides: 5, ends: ["open", 0.005] }), wood);
  k.add(block(0.11, 0.026, 0.012), 0xa27446, { x: 0.034, y: 0.188, z: 0.004, ry: 0.24, rz: 0.05 });
  k.add(shape.cone(0.016, 0.026, 4), 0xa27446, { x: 0.092, y: 0.204, z: -0.01, ry: 0.24, rz: -Math.PI / 2 + 0.05 });
  k.add(block(0.095, 0.024, 0.012), 0x8c6238, { x: -0.03, y: 0.142, z: -0.006, ry: -0.52, rz: -0.06 });
  k.add(shape.gem(0.011), 0x6a7078, { x: 0.004, y: 0.244, z: 0.002 });
}

function mossyRuin(k: Kit): void {
  const stone: Paint = (_x, y, _z, n) => (n.y > 0.82 ? 0x5c7c42 : blend(0x5a5d62, 0xb2b6bc, 0.22 + (y + 0.05) * 2.1 + n.y * 0.2));
  k.add(
    sweep(
      [
        { at: [-0.054, -0.05, 0], w: 0.026, h: 0.024 },
        { at: [-0.054, 0.185, 0.004], w: 0.023, h: 0.021 },
        { at: [-0.05, 0.24, 0.006], w: 0.017, h: 0.015 },
      ],
      { sides: 5, square: 3, ends: ["open", 0.005] },
    ),
    stone,
  );
  k.add(
    sweep(
      [
        { at: [0.056, -0.05, -0.01], w: 0.026, h: 0.024 },
        { at: [0.056, 0.11, -0.008], w: 0.023, h: 0.021 },
      ],
      { sides: 5, square: 3, ends: ["open", 0.007] },
    ),
    stone,
  );
  k.add(block(0.11, 0.026, 0.042), (_x, y, _z, n) => (n.y > 0.72 ? 0x5c7c42 : blend(0x666a70, 0xb6babf, (y + 0.01) / 0.04)), {
    x: -0.014,
    y: 0.2,
    z: 0.004,
    ry: 0.08,
    rz: -0.22,
  });
  k.add(boulder(0.05, 113, 0, { sunk: 0.45, size: [1.24, 0.6, 1.04] }), stony(0x585c62, 0xa2a6ac, 0.05, 0x5c7c42), { x: 0.008, z: 0.036, ry: 1.2 });
  k.add(leafage(0.04, 5, 2, 119, 0.24), (_x, y) => blend(0x3a6a2c, 0x76a844, (y + 0.03) / 0.08), { x: -0.042, y: 0.03, z: -0.024, s: [1.1, 0.78, 1.1] });
}

function grassBlade(x0: number, z0: number, dx: number, h: number, dz: number, w = 0.011): ReturnType<typeof faces> {
  const len = Math.hypot(dx, dz) || 1;
  const px = (-dz / len) * w;
  const pz = (dx / len) * w;
  const a: V3 = [x0 - px, -0.02, z0 - pz];
  const b: V3 = [x0 + px, -0.02, z0 + pz];
  const tip: V3 = [x0 + dx, h, z0 + dz];
  return faces([
    [a, b, tip],
    [b, a, tip],
  ]);
}

function petalFleck(cx: number, cy: number, cz: number, r = 0.011, h = 0.011): ReturnType<typeof faces> {
  const p0: V3 = [cx + r, cy, cz];
  const p1: V3 = [cx - r * 0.5, cy, cz + r * 0.866];
  const p2: V3 = [cx - r * 0.5, cy, cz - r * 0.866];
  const top: V3 = [cx, cy + h, cz];
  return faces([
    [p0, p1, top],
    [p1, p2, top],
    [p2, p0, top],
  ]);
}

function grassTuft(k: Kit): void {
  const grass: Paint = (_x, y) => blend(0x3a6c27, 0x7cb844, (y + 0.02) / 0.105);
  const blades: readonly (readonly [number, number, number, number, number, number])[] = [
    [-0.01, -0.008, -0.028, 0.082, -0.018, 0.011],
    [0.012, -0.006, 0.032, 0.076, -0.02, 0.01],
    [-0.006, 0.012, -0.018, 0.072, 0.032, 0.01],
    [0.008, 0.01, 0.022, 0.064, 0.026, 0.009],
  ];
  for (const [x0, z0, dx, h, dz, w] of blades) {
    k.add(grassBlade(x0, z0, dx, h, dz, w), grass, { thin: 0.7 });
  }
}

function wildflowerTuft(k: Kit): void {
  const grass: Paint = (_x, y) => blend(0x3b6e28, 0x7eb846, (y + 0.02) / 0.115);
  const blades: readonly (readonly [number, number, number, number, number, number])[] = [
    [-0.008, -0.006, -0.024, 0.088, -0.018, 0.011],
    [0.01, -0.004, 0.026, 0.082, -0.016, 0.01],
    [0.0, 0.01, -0.008, 0.074, 0.028, 0.01],
  ];
  for (const [x0, z0, dx, h, dz, w] of blades) {
    k.add(grassBlade(x0, z0, dx, h, dz, w), grass, { thin: 0.7 });
  }
  k.add(petalFleck(-0.026, 0.078, -0.02, 0.011, 0.011), 0xf4d25a);
  k.add(petalFleck(0.03, 0.072, -0.016, 0.01, 0.011), 0xc996ec);
}

function seaStack(k: Kit): void {
  const seaRock: Paint = (_x, y, _z, n) => {
    if (n.y > 0.72 && y > 0.08) return 0x56753f;
    if (y > -0.045 && y < 0.025) {
      const rim = 1 - Math.abs(y + 0.01) / 0.035;
      return blend(0x464d56, 0xc6cfd2, Math.max(0, rim) * 0.78);
    }
    return blend(0x3a4048, 0x727a84, 0.25 + (y + 0.18) * 1.4 + n.y * 0.22);
  };
  k.add(
    sweep(
      [
        { at: [0, -0.185, 0], w: 0.088, h: 0.074 },
        { at: [0.008, 0.04, -0.004], w: 0.072, h: 0.06 },
        { at: [0.014, 0.225, -0.008], w: 0.044, h: 0.036 },
      ],
      { sides: 6, square: 2.6, ends: ["open", 0.015] },
    ),
    seaRock,
    { facet: true },
  );
  k.add(
    sweep(
      [
        { at: [-0.074, -0.185, 0.024], w: 0.056, h: 0.048 },
        { at: [-0.068, 0.125, 0.02], w: 0.034, h: 0.03 },
      ],
      { sides: 5, square: 2.4, ends: ["open", 0.012] },
    ),
    seaRock,
    { facet: true },
  );
  k.add(boulder(0.105, 131, 0, { sunk: 1.65, size: [1.32, 0.76, 1.12] }), seaRock, { x: 0.036, z: 0.034, ry: 0.6, facet: true });
  k.add(boulder(0.082, 137, 0, { sunk: 1.85, size: [1.22, 0.68, 1.04] }), seaRock, { x: -0.044, z: -0.048, ry: 2.0, facet: true });
}

const BUILDERS: Record<PropKind, (k: Kit) => void> = {
  boulder: rockOutcrop,
  crag: cragLedge,
  shrub: shrubClump,
  reeds: marshReeds,
  cactus: desertCactus,
  basalt: volcanicBasalt,
  "standing-stone": standingStone,
  signpost: roadSignpost,
  ruin: mossyRuin,
  "grass-tuft": grassTuft,
  "wildflower-tuft": wildflowerTuft,
  "sea-stack": seaStack,
};

/** Low-poly instanced landscape prop model for the 3D world map. */
export function propModel(kind: PropKind): ModelGeometry {
  const k = new Kit();
  BUILDERS[kind](k);
  const m = k.build();
  bakeShade(m.lit);
  return m;
}

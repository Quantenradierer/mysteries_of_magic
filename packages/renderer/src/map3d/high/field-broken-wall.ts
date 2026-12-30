// High-detail breached wall (docs/art/high-detail.md): jagged stepped ashlar stubs matching adjacent walls
// at x = +-0.5, exposed rubble-core masonry, fractured parapet & flagstones, bent iron tie-bar, crushed
// mortar scree bed, and scattered bevelled stone blocks & tumbled coping caps low enough to walk over.
import { type BufferGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { block as open5, boulder, faces } from "../places/parts";
import { type V3 } from "../shapes";
import { between, chance, lumps, scenic, tone } from "../../battle3d/scenic";
import { brokenModel } from "../../battle3d/walls";

const { box } = shape;
const HALF = Math.PI / 2;

const STONE = 0xb5afa3;
const PALE = 0xd2ccbe;
const MORTAR = 0x8d877c;
const IRON = 0x6e757e;
const MOSS = 0x76825c;

const WIDE = 0.34;
const MASK = 10;

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => brokenModel(MASK);

const brick = (seed: number): number => tone(STONE, 0.87 + chance(seed, 3) * 0.25);

const weathered = (base: number, damp = false): Paint => (_x, y, _z, n) => {
  const lit = tone(base, 0.96 + n.y * 0.08);
  return damp && y < 0.03 ? between(lit, MOSS, (0.03 - y) * 6.5) : lit;
};

/** A bevelled stone slab projecting along +z from z = 0 to z = d, with no back face (10 triangles). */
function chamferedFace(w: number, h: number, d: number, bxL: number, bxR: number, byB: number, byT: number): BufferGeometry {
  const [x0, x1, y0, y1] = [-w / 2, w / 2, 0, h];
  const [ix0, ix1, iy0, iy1] = [x0 + bxL, x1 - bxR, y0 + byB, y1 - byT];
  return faces([
    [[ix0, iy0, d], [ix1, iy0, d], [ix1, iy1, d], [ix0, iy1, d]],
    [[ix0, iy1, d], [ix1, iy1, d], [x1, y1, 0], [x0, y1, 0]],
    [[ix1, iy0, d], [x1, y0, 0], [x1, y1, 0], [ix1, iy1, d]],
    [[x0, y0, 0], [ix0, iy0, d], [ix0, iy1, d], [x0, y1, 0]],
    [[x0, y0, 0], [x1, y0, 0], [ix1, iy0, d], [ix0, iy0, d]],
  ]);
}

/** A freestanding stone block with chamfered top edges and no underside (18 triangles). */
function capBlock(w: number, h: number, d: number, b: number): BufferGeometry {
  const [hx, hz, ihx, ihz] = [w / 2, d / 2, w / 2 - b, d / 2 - b];
  const yt = h - b;
  return faces([
    [[-ihx, h, ihz], [ihx, h, ihz], [ihx, h, -ihz], [-ihx, h, -ihz]],
    [[-hx, yt, hz], [hx, yt, hz], [ihx, h, ihz], [-ihx, h, ihz]],
    [[hx, yt, hz], [hx, yt, -hz], [ihx, h, -ihz], [ihx, h, ihz]],
    [[hx, yt, -hz], [-hx, yt, -hz], [-ihx, h, -ihz], [ihx, h, -ihz]],
    [[-hx, yt, -hz], [-hx, yt, hz], [-ihx, h, ihz], [-ihx, h, -ihz]],
    [[-hx, 0, hz], [hx, 0, hz], [hx, yt, hz], [-hx, yt, hz]],
    [[hx, 0, hz], [hx, 0, -hz], [hx, yt, -hz], [hx, yt, hz]],
    [[hx, 0, -hz], [-hx, 0, -hz], [-hx, yt, -hz], [hx, yt, -hz]],
    [[-hx, 0, -hz], [-hx, 0, hz], [-hx, yt, hz], [-hx, yt, -hz]],
  ]);
}

/** A tumbled gabled saddle coping fragment (10 triangles). */
function saddleCap(w: number, h: number, d: number): BufferGeometry {
  const [hx, hz] = [w / 2, d / 2];
  return faces([
    [[-hx, 0, hz], [hx, 0, hz], [hx, h, 0], [-hx, h, 0]],
    [[hx, 0, -hz], [-hx, 0, -hz], [-hx, h, 0], [hx, h, 0]],
    [[hx, 0, hz], [hx, 0, -hz], [hx, h, 0]],
    [[-hx, 0, -hz], [-hx, 0, hz], [-hx, h, 0]],
  ]);
}

function brokenStub(k: Kit, side: number): void {
  // End masonry cap at z = -0.5 matching the adjacent wall's exact cross-section.
  const endCap: [number, number, number[]][] = [
    [0, 0.115, [-0.34, -0.08, 0.18, 0.34]],
    [0.115, 0.23, [-0.34, -0.2, 0.06, 0.34]],
    [0.23, 0.335, [-0.34, -0.04, 0.34]],
  ];
  k.group({ z: -0.5006, ry: Math.PI }, () => {
    endCap.forEach(([y0, y1, joints], j) => {
      joints.slice(1).forEach((b, i) => {
        const a = joints[i]! + 0.005;
        k.add(faces([[[a, y0, 0], [b - 0.005, y0, 0], [b - 0.005, y1 - 0.009, 0], [a, y1 - 0.009, 0]]]), brick(side + 40 + j * 7 + i * 3));
      });
    });
  });

  // Stepped mortar rubble core + individual chamfered stone blocks stepping down toward the breach.
  const steps: readonly [from: number, to: number, high: number][] = [
    [0.42, 0.5, 0.335],
    [0.35, 0.42, 0.235],
    [0.29, 0.35, 0.145],
    [0.24, 0.29, 0.07],
  ];
  steps.forEach(([from, to, high], i) => {
    const zMid = -(from + to) / 2;
    const len = to - from;
    if (i < 2) {
      k.add(open5(WIDE * 2 - 0.03, high - 0.03, len - 0.012), MORTAR, { z: zMid - 0.004 });
    }
    for (const [x, w] of [[-0.21, 0.25], [0.03, 0.21], [0.24, 0.19]] as const) {
      const h = high * (i === 0 ? 1 : 0.78 + chance(side * 9 + i, x * 10) * 0.42);
      const d = len + (i === 0 ? 0 : (chance(i, x * 7 + side) - 0.3) * 0.045);
      const rot = i === 0 ? 0 : (chance(i + side, x) - 0.5) * 0.14;
      k.add(capBlock(w - 0.006, h, d, 0.006), weathered(brick(side * 5 + i * 3 + x * 10), i >= 2), {
        x,
        y: 0,
        z: zMid,
        ry: rot,
      });
    }
  });

  // Outer wall plinth stubs, string course fragments, bevelled outer ashlar stones, and fractured parapet/flagstones
  for (const s of [-1, 1]) {
    const ry = s > 0 ? HALF : -HALF;
    k.add(open5(0.05, 0.05, 0.15), tone(STONE, 0.85), { x: s * (WIDE + 0.008), z: -0.425 });
    k.add(chamferedFace(0.146, 0.054, 0.02, s > 0 ? 0.006 : 0, s < 0 ? 0.006 : 0, 0.002, 0.008), weathered(tone(STONE, 0.88), true), {
      x: s * (WIDE + 0.023),
      y: 0,
      z: -0.425,
      ry,
    });
    // Two courses of bevelled ashlar fragments on the broken flanks
    k.add(chamferedFace(0.15, 0.072, 0.024, 0.006, 0.004, 0.005, 0.005), weathered(brick(side * 11 + s)), {
      x: s * (WIDE - 0.002),
      y: 0.056,
      z: -0.422,
      ry,
    });
    k.add(chamferedFace(0.11, 0.072, 0.022, 0.006, 0.002, 0.005, 0.005), weathered(brick(side * 13 + s)), {
      x: s * (WIDE - 0.002),
      y: 0.138,
      z: -0.445,
      ry,
    });
    // Broken string course & parapet tooth at the cell edge
    const pLen = s < 0 ? 0.078 : 0.048;
    k.add(capBlock(0.072, 0.03, pLen + 0.014, 0.005), weathered(PALE), { x: s * (WIDE + 0.004), y: 0.305, z: -0.5 + (pLen + 0.014) / 2 });
    k.add(capBlock(0.066, 0.074, pLen, 0.006), weathered(STONE), { x: s * WIDE, y: 0.335, z: -0.5 + pLen / 2 });
    if (s < 0) {
      // Sheared merlon stump on one side of the breach
      k.add(capBlock(0.074, 0.042, 0.052, 0.006), weathered(PALE), { x: s * WIDE, y: 0.405, z: -0.47 });
    }
  }

  // Broken top flagstones cantilevered slightly over the stepped breach
  for (const [fx, fw, fd, rx] of [[-0.14, 0.2, 0.09, 0.08], [0.1, 0.22, 0.1, -0.04]] as const) {
    k.add(capBlock(fw, 0.022, fd, 0.005), weathered(tone(0xc6beae, 0.94 + fx * 0.2)), { x: fx, y: 0.334, z: -0.5 + fd / 2, rx });
  }

  // Exposed bent iron tie-bar and weathered splintered beam stub emerging from the shattered core
  k.add(box(0.011, 0.011, 0.085), IRON, { x: side === 1 ? -0.18 : 0.15, y: 0.225, z: -0.36, rx: 0.24, ry: 0.18, shine: 0.7 });
  k.add(box(0.024, 0.02, 0.085), 0x6b4b2e, { x: side === 1 ? 0.14 : -0.16, y: 0.14, z: -0.34, rx: -0.12, ry: -0.22 });
}

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    const TURNS = [0, -HALF, Math.PI, HALF];
    TURNS.forEach((ry, side) => {
      if (MASK & (1 << side)) k.group({ ry }, () => brokenStub(k, side));
    });

    // Crushed stone & mortar scree bed across the breach (including low trampled center path, all < 0.05 high)
    k.add(
      lumps(
        [
          { at: [0, 0.002, 0] as V3, r: 0.13, s: [1.5, 0.22, 1.4] as V3, detail: 0 },
          { at: [-0.1, 0.002, 0.05] as V3, r: 0.09, s: [1.4, 0.25, 1.3] as V3, detail: 0 },
          { at: [0.1, 0.002, -0.05] as V3, r: 0.09, s: [1.4, 0.25, 1.3] as V3, detail: 0 },
          ...Array.from({ length: 7 }, (_, i) => ({
            at: [Math.cos(i * 0.9 + 0.3) * 0.24, 0.004, Math.sin(i * 0.9 + 0.3) * 0.25] as V3,
            r: 0.072 + chance(i, 9) * 0.025,
            s: [1.25, 0.45, 1.15] as V3,
            detail: 1,
          })),
        ],
        0.22,
        4,
      ),
      (_x, y) => (y < 0.02 ? between(0xa19a8d, 0x8a8470, 0.4) : 0xa19a8d),
    );

    // Low flat broken flagstones across the central crossing (y < 0.06) + scattered rubble blocks
    for (let i = 0; i < 16; i++) {
      const a = i * 2.399 + MASK;
      const r = i < 3 ? 0.04 + i * 0.035 : 0.09 + 0.078 * Math.sqrt(i - 2);
      const [px, pz] = [Math.cos(a) * r, Math.sin(a) * r * 0.85];
      const inCenter = Math.hypot(px, pz) < 0.21;
      const s = inCenter ? 0.042 + chance(i, 6) * 0.022 : 0.048 + chance(i, 6) * 0.038;
      const h = inCenter ? 0.02 + chance(i, 12) * 0.014 : s * 0.88;
      k.add(capBlock(s * 1.45, h, s * 1.1, 0.006), weathered(i % 4 === 0 ? PALE : brick(i), true), {
        x: px,
        y: 0,
        z: pz,
        rx: inCenter ? (chance(i, 1) - 0.5) * 0.14 : (chance(i, 1) - 0.5) * 0.35,
        ry: i * 1.9,
        rz: inCenter ? (chance(i, 2) - 0.5) * 0.14 : (chance(i, 2) - 0.5) * 0.35,
      });
    }

    // Worn faceted rubble cobbles around the flanks and breach apron
    for (let i = 0; i < 8; i++) {
      const a = i * 1.9 + 0.7;
      const r = 0.14 + (i % 3) * 0.065;
      const [px, pz] = [Math.cos(a) * r, Math.sin(a) * r * 0.85];
      const rad = Math.hypot(px, pz) < 0.21 ? 0.04 : 0.052 + chance(i, 14) * 0.018;
      k.add(boulder(rad, i + 11, 0, { sunk: 0.25, size: [1.3, 0.6, 1.0] }), weathered(brick(i + 50), true), {
        x: px,
        y: 0.006,
        z: pz,
        ry: i * 1.4,
      });
    }

    // Two tumbled saddle-cap coping stones resting on the outer scree flanks
    for (const [cx, cz, ry, rz] of [[-0.22, 0.24, 0.6, 0.35], [0.21, -0.23, -1.1, -0.3]] as const) {
      k.add(saddleCap(0.11, 0.026, 0.08), weathered(PALE, true), { x: cx, y: 0.014, z: cz, ry, rz });
    }
  });

// High-detail Sky Isle (docs/art/high-detail.md): jagged strata-layered crag with angular boulder
// outcrops and gnarled hanging roots; overhanging mossy turf with grass tufts, ferns, wildflowers and
// footpath; ashlar-masonry watchtower with climbing ivy, voussoir arch door, mullioned windows, corbels,
// shingled conical roof and rippled banner; compass-rose flagstone landing with bollard lanterns and
// double rope rail; rocky spring grotto and frothy waterfall; and 3 multi-clustered leafy trees.
import type { BufferGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { boulder, leafage, shrub, stony } from "../../places/parts";
import type { PartName } from "../../rig";
import { lathe, plate, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { DARK_OAK, HALF, IRON, lashing, line, ROPE } from "../machines";
import { both, GOLD, shade } from "../soldier";
import { blend } from "../sorcery";

const base = finished("sky-isle")!;

const ROCK = 0x9a8d78;
const EARTH = 0x7b6750;
const GRASS = 0x74ad54;
const STONE = 0xd8d2c2;
const WOOD = 0x8f6540;
const WATER = 0x8fd8f2;
const TOP = 0.55;
const SIDES = 36;

const chance = (n: number): number => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

const rimAt = (a: number): number => {
  const u = (((a / TAU) % 1) + 1) % 1;
  const f = u * 16;
  const i0 = Math.floor(f) % 16;
  const i1 = (i0 + 1) % 16;
  const t = f - Math.floor(f);
  const st = t * t * (3 - 2 * t);
  const r0 = 0.5 + (chance(i0) - 0.5) * 0.09;
  const r1 = 0.5 + (chance(i1) - 0.5) * 0.09;
  return r0 * (1 - st) + r1 * st;
};

const STONES: readonly (readonly [PartName, number, number, number, number])[] = [
  ["x1", 0.36, 0.2, 0.18, 0.062],
  ["x2", -0.34, 0.13, 0.12, 0.05],
  ["x3", -0.12, 0.075, -0.3, 0.056],
  ["x4", 0.26, 0.09, -0.2, 0.042],
];

function underside(): BufferGeometry {
  const levels: readonly (readonly [number, number])[] = [
    [0.98, TOP - 0.025],
    [0.95, 0.48],
    [0.91, 0.43],
    [0.83, 0.37],
    [0.72, 0.31],
    [0.6, 0.25],
    [0.47, 0.19],
    [0.35, 0.14],
    [0.24, 0.09],
    [0.14, 0.05],
  ];
  const rows = levels.map(([r, y], j) =>
    Array.from({ length: SIDES + 1 }, (_, n): V3 => {
      const i = n % SIDES;
      const a = (i / SIDES) * TAU;
      const rib = Math.cos(a * 7 + j * 0.4) * 0.07 * (1 - j / levels.length);
      const rough = (chance(i * 7 + j * 31) - 0.5) * (j === 0 ? 0.02 : 0.2);
      const far = rimAt(a) * r * (1 + rough + rib);
      const dy = j > 1 ? (chance(i * 3 + j * 13) - 0.5) * 0.038 : 0;
      return [Math.sin(a) * far, y + dy, Math.cos(a) * far];
    }),
  );
  rows.push(rows[0]!.map((): V3 => [0.008, 0.015, 0.008]));
  return sheet(rows.reverse(), 0);
}

function buildTower(k: Kit, banner: number): void {
  k.group({ x: -0.17, y: TOP - 0.01, z: -0.2 }, () => {
    // Chamfered plinth, tapered ashlar shaft, corbelled parapet collar.
    k.add(lathe([
      [0.118, 0], [0.114, 0.022], [0.104, 0.038], [0.09, 0.054],
      [0.086, 0.14], [0.082, 0.238], [0.094, 0.254], [0.106, 0.268], [0.106, 0.305],
    ], 20, { ends: ["open", 0] }), (_x, y) => (y < 0.045 || y > 0.245 ? shade(STONE, 0.86) : STONE), { facet: true });

    // Individual protruding weathered stone masonry blocks in staggered courses.
    for (let course = 0; course < 6; course++) {
      const y = 0.064 + course * 0.032;
      const count = 9;
      for (let i = 0; i < count; i++) {
        const a = ((i + (course % 2) * 0.5) / count) * TAU;
        if (course < 3 && Math.abs(Math.sin(a - 0.55)) < 0.42 && Math.cos(a - 0.55) > 0) continue;
        const r = 0.086 - course * 0.0008;
        const w = 0.03 + chance(i + course * 11) * 0.014;
        k.add(shape.box(w, 0.02, 0.011), shade(STONE, 0.8 + chance(i * 3 + course) * 0.16), {
          x: Math.sin(a) * r,
          y,
          z: Math.cos(a) * r,
          ry: a,
        });
      }
    }

    // Climbing ivy vines creeping up the back-left stone wall.
    for (const [aStart, hTop, seed] of [[-1.1, 0.23, 1], [-1.55, 0.19, 2], [-0.75, 0.15, 3]] as const) {
      const steps = 6;
      const vinePts = Array.from({ length: steps }, (_, i) => {
        const t = i / (steps - 1);
        const a = aStart + Math.sin(t * 4.5 + seed) * 0.18;
        const y = 0.02 + t * hTop;
        const r = 0.091 - t * 0.006;
        return { at: [Math.sin(a) * r, y, Math.cos(a) * r] as V3, w: 0.0035 * (1 - t * 0.4) };
      });
      k.add(sweep(vinePts, { sides: 4 }), 0x3b6628);
      for (let i = 1; i < steps; i++) {
        const pt = vinePts[i]!.at;
        k.add(leafage(0.014, 6, 2, seed * 19 + i, 0.25), shade(0x4f8a36, 0.88 + chance(i + seed) * 0.22), {
          x: pt[0] * 1.04,
          y: pt[1],
          z: pt[2] * 1.04,
          s: [1, 0.7, 1],
        });
      }
    }

    // Corbel brackets around the parapet overhang.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      k.add(sweep([
        { at: [0, 0.236, 0.083], w: 0.008, h: 0.008 },
        { at: [0, 0.264, 0.102], w: 0.01, h: 0.01 },
      ], { sides: 4, turn: Math.PI / 4, ends: [0, "open"] }), shade(STONE, 0.78), { ry: a });
    }

    // Arched oak doorway facing the landing, with voussoir stones, iron strap hinges & step.
    k.group({ ry: 0.55 }, () => {
      k.add(shape.box(0.08, 0.014, 0.034), shade(STONE, 0.78), { y: 0.007, z: 0.104 });
      k.add(plate([[-0.03, 0], [0.03, 0], [0.03, 0.065], [0, 0.092], [-0.03, 0.065]], 0.018), (x) => (Math.floor(x * 75) % 2 ? 0x5c3b22 : 0x694528), { z: 0.096, y: 0.012, crisp: true });
      for (const hy of [0.03, 0.064]) {
        k.add(shape.box(0.044, 0.006, 0.004), IRON, { x: -0.006, y: hy, z: 0.107, shine: 0.5 });
      }
      k.add(shape.gem(0.0045), GOLD, { x: 0.018, y: 0.046, z: 0.108, shine: 0.7 });
      k.add(sweep([
        [-0.038, 0.01], [-0.038, 0.072], [-0.022, 0.092], [0, 0.106], [0.022, 0.092], [0.038, 0.072], [0.038, 0.01],
      ].map(([x, y]) => ({ at: [x!, y!, 0.1] as V3, w: 0.011 })), { sides: 5, ends: [0, 0], side: [0, 0, 1] }), shade(STONE, 0.76));

      // Front mullioned lancet window.
      k.group({ y: 0.18, z: 0.084 }, () => {
        k.add(shape.box(0.032, 0.052, 0.012), shade(STONE, 0.74), { z: -0.002 });
        k.add(shape.box(0.022, 0.042, 0.008), 0xffe08a, { z: 0.001, glow: true });
        k.add(shape.box(0.004, 0.042, 0.004), IRON, { z: 0.0055 });
        k.add(shape.box(0.022, 0.004, 0.004), IRON, { y: 0.004, z: 0.0055 });
      });
    });

    // Side mullioned windows (two sides so visible from game and side views).
    for (const [ryWin, yWin] of [[1.9, 0.16], [-1.2, 0.17]] as const) {
      k.group({ ry: ryWin }, () => {
        k.group({ y: yWin, z: 0.084 }, () => {
          k.add(shape.box(0.032, 0.052, 0.012), shade(STONE, 0.74), { z: -0.002 });
          k.add(shape.box(0.022, 0.042, 0.008), 0xffe08a, { z: 0.001, glow: true });
          k.add(shape.box(0.004, 0.042, 0.004), IRON, { z: 0.0055 });
          k.add(shape.box(0.022, 0.004, 0.004), IRON, { y: 0.004, z: 0.0055 });
        });
      });
    }

    // 8 crenellated merlons with beveled coping caps + inner stone parapet floor.
    k.add(lathe([[0.088, 0.298], [0.088, 0.306]], 16, { ends: ["open", 0] }), shade(STONE, 0.75));
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      k.group({ x: Math.sin(a) * 0.094, y: 0.316, z: Math.cos(a) * 0.094, ry: a }, () => {
        k.add(shape.box(0.03, 0.028, 0.022), STONE);
        k.add(shape.box(0.036, 0.007, 0.026), shade(STONE, 0.84), { y: 0.017 });
      });
    }

    // Shingled conical roof: 5 overlapping flush courses with scalloped shingle eaves and alternating slate joints.
    for (let c = 0; c < 5; c++) {
      const t0 = c / 5;
      const t1 = Math.min(1, (c + 1.12) / 5);
      const r0 = 0.114 - t0 * 0.104;
      const r1 = Math.max(0.005, 0.114 - t1 * 0.104);
      const y0 = 0.318 + t0 * 0.2;
      const y1 = 0.318 + t1 * 0.2;
      const segs = Math.max(12, 24 - c * 2);
      const pts = segs * 2;
      const ring = (r: number, y: number, drop: number, flare: number): V3[] =>
        Array.from({ length: pts + 1 }, (_, i) => {
          const idx = i % pts;
          const a = (idx / pts) * TAU + (c % 2) * (Math.PI / segs);
          const tooth = idx % 2 === 1 ? drop : 0;
          return [Math.sin(a) * (r + flare), y - tooth, Math.cos(a) * (r + flare)] as V3;
        });
      k.add(
        sheet([ring(r0, y0, 0.007, 0.004), ring(r0, y0 + 0.005, 0, 0.002), ring(r1, y1, 0, 0)].reverse(), 0),
        (x, y, z) => {
          if (y < y0 + 0.004) return 0x8a3626;
          const ang = (Math.atan2(x, z) + TAU) % TAU;
          const tileIdx = Math.floor((ang / TAU) * segs + (c % 2) * 0.5);
          return shade(c % 2 ? 0xb84a34 : 0xc9583e, 0.9 + chance(tileIdx + c * 13) * 0.2);
        },
        { crisp: true },
      );
    }
    k.add(lathe([[0.018, 0.505], [0.008, 0.525], [0.006, 0.66]], 8), WOOD).add(shape.rock(0.015), GOLD, { y: 0.665, shine: 0.75 });

    // Waving owner banner flag (`x5`).
    k.part("x5", [0, 0.58, 0], () => {
      const cols = 10;
      const rows = 4;
      const grid: V3[][] = Array.from({ length: rows + 1 }, (_, j) => {
        const v = j / rows;
        return Array.from({ length: cols + 1 }, (_, i) => {
          const u = i / cols;
          const x = 0.006 + u * 0.175;
          const yTop = 0.65 - u * 0.044;
          const yBot = 0.56 + u * 0.044;
          const y = yBot + (yTop - yBot) * v;
          const z = Math.sin(u * Math.PI * 2.2) * 0.022 * u;
          return [x, y, z] as V3;
        });
      });
      k.add(sheet(grid, 0.004), (x, y) => {
        if (x > 0.15) return GOLD;
        return y > 0.634 || y < 0.576 ? shade(banner, 0.88) : banner;
      }, { crisp: true });
    });
  });
}

function buildTree(k: Kit, x: number, z: number, s: number, tone: number, seed: number): void {
  k.group({ x, y: TOP - 0.01, z, s }, () => {
    // Gnarled trunk with root buttresses and 4 upper forked branches.
    k.add(sweep(smooth([
      { at: [0, -0.01, 0], w: 0.038 },
      { at: [0.002, 0.035, 0], w: 0.025 },
      { at: [0.007, 0.085, 0.002], w: 0.019 },
      { at: [0, 0.155, 0.004], w: 0.014 },
    ], 8), { sides: 10 }), WOOD);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + seed;
      k.add(sweep([
        { at: [Math.cos(a) * 0.018, 0.022, Math.sin(a) * 0.018], w: 0.012 },
        { at: [Math.cos(a) * 0.052, -0.006, Math.sin(a) * 0.052], w: 0.004 },
      ], { sides: 6, ends: ["open", 0.002] }), shade(WOOD, 0.86));
    }
    for (const [bx, by, bz] of [[0.045, 0.17, 0.03], [-0.04, 0.19, -0.018], [0.012, 0.215, -0.026], [-0.018, 0.18, 0.038]] as const) {
      line(k, [0.004, 0.12, 0.002], [bx, by, bz], 0.0085, WOOD, { sides: 6 });
    }

    // Rich layered canopy of 22 varied foliage clusters for lush leafy silhouette.
    const leaf = (_x: number, y: number, _z: number, n: { y: number }): number => shade(tone, 0.8 + n.y * 0.26 + y * 0.95);
    const clusters: readonly [number, number, number, number, number][] = [
      [0, 0.205, 0, 0.075, 1],
      [0.058, 0.165, 0.034, 0.052, 2],
      [-0.05, 0.178, 0.036, 0.05, 3],
      [-0.044, 0.248, -0.018, 0.052, 4],
      [0.038, 0.238, -0.028, 0.048, 5],
      [0.004, 0.268, 0.016, 0.046, 6],
      [-0.02, 0.158, -0.05, 0.044, 7],
      [0.048, 0.205, 0.006, 0.042, 8],
      [-0.048, 0.212, -0.012, 0.042, 9],
      [0.018, 0.258, -0.008, 0.04, 10],
      [-0.014, 0.252, 0.036, 0.038, 11],
      [0.036, 0.17, -0.042, 0.04, 12],
      [-0.018, 0.222, 0.048, 0.04, 13],
      [0.068, 0.188, 0.012, 0.034, 14],
      [-0.062, 0.195, 0.014, 0.034, 15],
      [0.026, 0.275, 0.022, 0.032, 16],
      [-0.028, 0.272, -0.004, 0.032, 17],
      [0.044, 0.226, 0.034, 0.034, 18],
      [-0.038, 0.16, 0.01, 0.035, 19],
      [0.012, 0.175, 0.056, 0.035, 20],
      [-0.008, 0.22, -0.052, 0.034, 21],
      [0.054, 0.145, -0.012, 0.032, 22],
    ];
    for (const [cx, cy, cz, r, cSeed] of clusters) {
      k.add(leafage(r, 11, 3, seed * 17 + cSeed, 0.28), leaf, { x: cx, y: cy, z: cz, ry: cSeed * 1.1 });
    }
  });
}

function buildLanding(k: Kit): void {
  k.group({ x: 0.06, y: TOP, z: 0.13 }, () => {
    // Raised bevelled circular platform plinth & segmented curb stones.
    k.add(lathe([
      [0.284, -0.01], [0.284, 0.01], [0.276, 0.016], [0.258, 0.016],
    ], 32, { ends: ["open", 0] }), shade(STONE, 0.72));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      k.add(shape.box(0.068, 0.008, 0.016), shade(STONE, 0.8 + chance(i * 7) * 0.14), {
        x: Math.sin(a) * 0.272,
        y: 0.017,
        z: Math.cos(a) * 0.272,
        ry: a,
      });
    }

    // Central carved stone compass-rose hub with recessed brass ring and 8-point stone star.
    k.add(lathe([[0.084, 0.012], [0.084, 0.022], [0.076, 0.024]], 20, { ends: ["open", 0] }), (_x, y) => (y > 0.022 ? shade(STONE, 1.04) : STONE));
    k.add(lathe([[0.056, 0.0245], [0.056, 0.0255], [0.048, 0.0255], [0.048, 0.0245]], 20, { ends: ["open", "open"] }), GOLD, { shine: 0.5 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.add(shape.box(0.011, 0.004, 0.044), shade(STONE, 0.78), { x: Math.sin(a) * 0.044, y: 0.0245, z: Math.cos(a) * 0.044, ry: a });
    }
    k.add(lathe([[0.022, 0.024], [0.016, 0.0265]], 8), shade(STONE, 0.86));

    // Concentric rings of individually raised bevelled flagstone slabs.
    for (const [r0, r1, n, off] of [[0.09, 0.172, 12, 0], [0.18, 0.266, 18, 0.2]] as const) {
      for (let i = 0; i < n; i++) {
        const [a, b] = [((i + 0.06) / n) * TAU + off, ((i + 0.94) / n) * TAU + off];
        const h = 0.02 + (chance(i * 5 + n) - 0.5) * 0.004;
        const at = (r: number, t: number, y: number): V3 => [Math.sin(t) * r, y, Math.cos(t) * r];
        const slabCol = shade(STONE, 0.86 + chance(i + n) * 0.18);
        k.add(sheet([
          [at(r0, b, 0.014), at(r0, (a + b) / 2, 0.014), at(r0, a, 0.014)],
          [at(r0 + 0.006, b, h), at(r0 + 0.006, (a + b) / 2, h), at(r0 + 0.006, a, h)],
          [at(r1 - 0.006, b, h), at(r1 - 0.006, (a + b) / 2, h), at(r1 - 0.006, a, h)],
          [at(r1, b, 0.014), at(r1, (a + b) / 2, 0.014), at(r1, a, 0.014)],
        ].reverse(), 0), slabCol);
      }
    }
  });

  // Turned timber bollard posts with brass rings, rope wraps & gangway lanterns.
  const post = (a: number): V3 => [0.06 + Math.sin(a) * 0.3, TOP, 0.13 + Math.cos(a) * 0.3];
  const posts = [-1.35, -0.8, -0.32, 0.32, 0.85, 1.4].map(post);
  posts.forEach(([x, y, z], idx) => {
    k.add(lathe([
      [0.018, -0.02], [0.015, 0.02], [0.013, 0.082],
      [0.02, 0.088], [0.018, 0.098], [0.01, 0.112],
    ], 12, { ends: ["open", 0.003] }), WOOD, { x, y, z });
    lashing(k, { x, y, z }, 0.0155, 0.065, 0.084, 3);
    // Caged iron & brass gangway lanterns on the two entrance posts (indices 2 and 3).
    if (idx === 2 || idx === 3) {
      k.group({ x, y: y + 0.12, z }, () => {
        k.add(lathe([[0.014, -0.01], [0.014, -0.005]], 8), IRON, { shine: 0.5 });
        k.add(lathe([[0.016, 0.014], [0.01, 0.022], [0.002, 0.028]], 8), IRON, { shine: 0.55 });
        k.add(shape.cylinder(0.007, 0.007, 0.015, 8), 0xffe494, { y: 0.004, glow: true });
        for (let c = 0; c < 4; c++) {
          const a = (c / 4) * TAU + 0.4;
          k.add(shape.box(0.0025, 0.02, 0.0025), IRON, { x: Math.cos(a) * 0.012, y: 0.004, z: Math.sin(a) * 0.012, shine: 0.5 });
        }
      });
    }
  });
  posts.slice(1).forEach((b, i) => {
    const a = posts[i]!;
    if (i === 2) return;
    for (const [yOff, sag] of [[0.078, 0.022], [0.044, 0.016]] as const) {
      k.add(sweep([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => ({
        at: [
          a[0] + (b[0] - a[0]) * t,
          TOP + yOff - Math.sin(t * Math.PI) * sag,
          a[2] + (b[2] - a[2]) * t,
        ] as V3,
        w: yOff > 0.06 ? 0.0068 : 0.0048,
      })), { sides: 7, ends: ["open", "open"], side: [0, 1, 0] }), ROPE);
    }
  });
}

function buildWaterfall(k: Kit): void {
  // Mossy rock grotto stones framing the spring channel.
  for (const [r, offset, sz] of [
    [0.32, -0.06, 0.028], [0.35, 0.06, 0.026],
    [0.42, -0.065, 0.03], [0.46, 0.065, 0.028],
    [0.51, -0.058, 0.022], [0.51, 0.058, 0.022],
  ] as const) {
    const a = 1.72;
    const x = Math.sin(a) * r - Math.cos(a) * offset;
    const z = Math.cos(a) * r + Math.sin(a) * offset;
    k.add(boulder(sz, Math.round(r * 100 + offset * 200), 1, { sunk: 0.35 }), stony(ROCK, 0x8cb864, sz, 0x5c9642), { x, y: TOP + 0.01, z });
  }

  // Smooth spring & waterfall clearing the turf lip cleanly without clipping.
  const profile: readonly [number, number, number][] = [
    [0.29, TOP + 0.016, 0.044],
    [0.37, TOP + 0.018, 0.048],
    [0.46, TOP + 0.016, 0.05],
    [0.545, TOP + 0.012, 0.048],
    [0.588, TOP - 0.018, 0.044],
    [0.594, 0.43, 0.04],
    [0.59, 0.35, 0.034],
    [0.582, 0.25, 0.023],
    [0.572, 0.14, 0.004],
  ];
  const fall = profile.map(([r, y, w], rowIdx) =>
    [-1, -0.5, 0, 0.5, 1].map((e): V3 => {
      const a = 1.72;
      const arch = (1 - e * e) * 0.007 + (rowIdx > 3 ? Math.sin(rowIdx * 1.9 + e * 2.2) * 0.003 : 0);
      return [
        Math.sin(a) * (r + arch) - Math.cos(a) * e * w,
        y + (rowIdx < 4 ? (1 - e * e) * 0.006 : 0),
        Math.cos(a) * (r + arch) + Math.sin(a) * e * w,
      ];
    }),
  );
  k.add(sheet(fall.map((r) => [...r].reverse()).reverse(), 0.008), (x, y, z) =>
    y < 0.38 || Math.abs(Math.sin((x + z) * 65 + y * 25)) > 0.68 ? 0xe8f8ff : WATER, { glow: true });
}

function build(k: Kit, banner: number): void {
  k.add(underside(), (_x, y, _z, n) => blend(blend(EARTH, ROCK, 0.5 + n.y * 0.6), y > 0.46 ? EARTH : ROCK, y > 0.46 ? 0.8 : 0.4), { facet: true });

  // Sculpted angular boulder crags & lower stalactite rock spurs around the crag.
  const crags: readonly [number, number, number, number, number][] = [
    [0.3, 0.33, 0.3, 0.105, 1],
    [1.5, 0.35, 0.33, 0.115, 2],
    [2.7, 0.3, 0.27, 0.115, 3],
    [3.9, 0.33, 0.32, 0.105, 4],
    [5.1, 0.32, 0.29, 0.12, 5],
    [0.9, 0.15, 0.14, 0.085, 6],
    [4.4, 0.13, 0.12, 0.08, 7],
    [2.1, 0.22, 0.22, 0.075, 8],
    [5.7, 0.24, 0.24, 0.07, 9],
    [0.05, 0.22, 0.21, 0.068, 10],
    [3.3, 0.23, 0.22, 0.072, 11],
    [2.4, 0.09, 0.09, 0.058, 12],
    [5.4, 0.08, 0.08, 0.055, 13],
    [0.7, 0.28, 0.27, 0.08, 14],
    [3.1, 0.16, 0.17, 0.07, 15],
    [4.7, 0.25, 0.26, 0.078, 16],
    [1.2, 0.25, 0.23, 0.074, 17],
  ];
  for (const [a, r, y, s, seed] of crags) {
    k.add(boulder(s, seed * 13, 2, { sunk: 0.75, size: [0.85, 1.38, 0.85] }), (_x, _y, _z, n) => blend(EARTH, ROCK, 0.58 + n.y * 0.58), {
      x: Math.sin(a) * r,
      y,
      z: Math.cos(a) * r,
      ry: a,
    });
  }

  // Overhanging turf cap with scalloped edge tongues & meadow texture.
  const lap = (r: number, y: number, hang = 0): V3[] =>
    Array.from({ length: SIDES * 2 + 1 }, (_, n) => {
      const i = n % (SIDES * 2);
      const a = (i / (SIDES * 2)) * TAU;
      const far = rimAt(a) * r;
      return [Math.sin(a) * far, y - hang * (i % 2 ? 0.25 + chance(i) * 0.4 : 0.6 + chance(i) * 0.7), Math.cos(a) * far];
    });
  k.add(sheet([
    lap(1.0, TOP - 0.048, 0.092),
    lap(1.055, TOP - 0.028),
    lap(0.99, TOP),
    lap(0.7, TOP + 0.004),
    lap(0.35, TOP + 0.006),
    lap(0.02, TOP + 0.007),
  ], 0), (x, y, z) => (y < TOP - 0.038 ? shade(GRASS, 0.78) : shade(GRASS, 0.94 + chance(Math.round(x * 24) + Math.round(z * 24) * 9) * 0.14)));

  // Lush meadow shrubs, fern tufts & small wildflower clumps around the trees, tower & rim.
  for (const [bx, bz, br, bCol, long, turn] of [
    [0.06, -0.34, 0.032, 0x508c3a, 1.3, 0.4],
    [0.27, -0.18, 0.028, 0x5a9640, 1.2, 1.1],
    [-0.33, -0.16, 0.03, 0x4d8738, 1.3, -0.5],
    [-0.27, 0.1, 0.026, 0x629e44, 1.1, 0.8],
    [0.37, 0.15, 0.024, 0x5a9440, 1.2, -0.3],
    [-0.08, -0.4, 0.026, 0x56913d, 1.1, 0.2],
  ] as const) {
    shrub(k, bx, bz, br, bCol, long, turn);
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.2;
    const r = 0.38 + chance(i * 9) * 0.07;
    const fx = Math.sin(a) * r;
    const fz = Math.cos(a) * r;
    // Skip the front landing & waterfall mouth.
    if (fz > 0.02 && Math.abs(fx) < 0.28) continue;
    if (Math.abs(a - 1.72) < 0.28) continue;
    k.add(shape.gem(0.008), i % 3 === 0 ? 0xffe474 : i % 3 === 1 ? 0xfff5d6 : 0x8cc8f5, { x: fx, y: TOP + 0.014, z: fz });
  }

  // Stepping stones leading from tower door onto the landing, plus mossy field rocks.
  for (const [sx, sz] of [[-0.08, -0.05], [-0.04, -0.01]] as const) {
    k.add(boulder(0.028, Math.round((sx + 1) * 90), 1, { sunk: 0.4, size: [1.1, 0.4, 1.1] }), STONE, { x: sx, y: TOP + 0.005, z: sz });
  }
  for (const [x, z, r, seed] of [[-0.33, 0.2, 0.036, 21], [0.02, -0.38, 0.042, 22], [0.33, -0.2, 0.028, 23], [-0.36, -0.22, 0.026, 24]] as const) {
    k.add(boulder(r, seed, 2, { sunk: 0.35 }), stony(ROCK, shade(STONE, 0.95), r, 0x629b48), { x, y: TOP + r * 0.38, z });
  }

  buildLanding(k);
  // Tower MUST come first among parts so `x5` precedes `x1..x4`.
  buildTower(k, banner);
  buildTree(k, 0.2, -0.26, 1.15, 0x4f9444, 11);
  buildTree(k, 0.37, -0.09, 0.8, 0x69a848, 23);
  buildTree(k, -0.37, -0.02, 0.72, 0x5b9c46, 37);
  buildWaterfall(k);

  // 4 floating loose rock chunks (`x1..x4`) with detailed facets, mossy tops & smaller companion splinters.
  for (const [part, x, y, z, r] of STONES) {
    k.part(part, [x, y, z], () => {
      k.add(boulder(r, Math.round(x * 100 + 50), 2, { sunk: 0.85, size: [1, 1.2, 0.9] }), (_px, _py, _pz, n) => (n.y > 0.52 ? GRASS : ROCK), {
        x,
        y,
        z,
        ry: x * 9,
        rz: 0.3,
      });
      k.add(boulder(r * 0.38, Math.round(z * 100 + 70), 1, { sunk: 0.9 }), ROCK, {
        x: x + Math.sign(x) * r * 0.82,
        y: y + r * 0.35,
        z: z - r * 0.4,
      });
    });
  }

  // Gnarled branching roots hanging down beneath the cliff rim.
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.3, 0.43, 0.24], w: 0.014 },
      { at: [s * 0.33, 0.34, 0.27], w: 0.01 },
      { at: [s * 0.29, 0.24, 0.25], w: 0.002 },
    ], 8), { sides: 7, ends: ["open", 0.001] }), WOOD);
    k.add(sweep(smooth([
      { at: [s * 0.31, 0.38, 0.25], w: 0.007 },
      { at: [s * 0.35, 0.31, 0.22], w: 0.004 },
      { at: [s * 0.34, 0.26, 0.2], w: 0.0015 },
    ], 6), { sides: 5, ends: ["open", 0.001] }), shade(WOOD, 0.85));
    k.add(sweep(smooth([
      { at: [s * 0.24, 0.41, -0.25], w: 0.012 },
      { at: [s * 0.26, 0.32, -0.27], w: 0.007 },
      { at: [s * 0.22, 0.24, -0.24], w: 0.002 },
    ], 7), { sides: 6, ends: ["open", 0.001] }), WOOD);
  });
}

export const skyIsle: Finished = { ...base, build };

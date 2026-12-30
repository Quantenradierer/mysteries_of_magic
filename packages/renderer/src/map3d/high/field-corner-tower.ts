// High-detail corner tower (docs/art/high-detail.md): chamfered ashlar courses on both wall stubs and the
// round tower shaft, battered plinth, stepped machicolation corbels under the eaves, splayed limestone
// arrow-slit windows, overlapping tiered slate roof with dark eaves, and a sculpted gold finial.
import { type BufferGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { block as open5, faces } from "../places/parts";
import { lathe } from "../shapes";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { wallModel } from "../../battle3d/walls";

const { box } = shape;
const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

const STONE = 0xb5afa3;
const PALE = 0xd2ccbe;
const MORTAR = 0x8d877c;
const SLATE = 0x5b6f96;
const DARK_GAP = 0x2e2925;
const IRON = 0x7b8590;
const GOLD = 0xf0c14e;
const MOSS = 0x76825c;

const WIDE = 0.34;
const WALK = 0.36;
const MASK = 3;

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => wallModel(MASK, false, false);

const brick = (seed: number): number => tone(STONE, 0.87 + chance(seed, 3) * 0.25);

const weathered = (base: number, damp = false): Paint => (_x, y, _z, n) => {
  const lit = tone(base, 0.96 + n.y * 0.08);
  return damp && y < 0.03 ? between(lit, MOSS, (0.03 - y) * 6.5) : lit;
};

/** The paint of the quads of a lathe with `sides` sides: one colour for each, by its row and its place in it. */
function quads(sides: number, colour: (row: number, side: number) => number): Paint {
  let corner = 0;
  return () => {
    const q = Math.floor(corner++ / 6);
    return colour(Math.floor(q / sides), q % sides);
  };
}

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

/** A bevelled slab rising along +y from y = 0 to y = h, with no underside (10 triangles). */
function chamferedTop(w: number, h: number, d: number, b: number): BufferGeometry {
  const [hx, hz, ihx, ihz] = [w / 2, d / 2, w / 2 - b, d / 2 - b];
  return faces([
    [[-ihx, h, ihz], [ihx, h, ihz], [ihx, h, -ihz], [-ihx, h, -ihz]],
    [[-hx, 0, hz], [hx, 0, hz], [ihx, h, ihz], [-ihx, h, ihz]],
    [[hx, 0, hz], [hx, 0, -hz], [ihx, h, -ihz], [ihx, h, ihz]],
    [[hx, 0, -hz], [-hx, 0, -hz], [-ihx, h, -ihz], [ihx, h, -ihz]],
    [[-hx, 0, -hz], [-hx, 0, hz], [-ihx, h, ihz], [-ihx, h, -ihz]],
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

/** A gabled saddle coping stone for the top of a merlon (10 triangles). */
function saddleCap(w: number, h: number, d: number): BufferGeometry {
  const [hx, hz] = [w / 2, d / 2];
  return faces([
    [[-hx, 0, hz], [hx, 0, hz], [hx, h, 0], [-hx, h, 0]],
    [[hx, 0, -hz], [-hx, 0, -hz], [-hx, h, 0], [hx, h, 0]],
    [[hx, 0, hz], [hx, 0, -hz], [hx, h, 0]],
    [[-hx, 0, -hz], [-hx, 0, hz], [-hx, h, 0]],
  ]);
}

function corbel(k: Kit, x: number, y: number, z: number, ry: number, c: number): void {
  k.group({ x, y, z, ry }, () => {
    k.add(chamferedFace(0.056, 0.028, 0.044, 0.006, 0.006, 0.005, 0.004), tone(c, 1.0), { y: 0.022 });
    k.add(chamferedFace(0.038, 0.022, 0.026, 0.005, 0.005, 0.004, 0.004), tone(c, 0.91));
  });
}

function merlon(k: Kit, w: number, seed: number): void {
  const col = tone(PALE, 0.95 + chance(seed, 5) * 0.08);
  k.add(capBlock(w, 0.07, 0.078, 0.007), weathered(col));
  k.add(saddleCap(w + 0.01, 0.025, 0.092), (_x, y, _z, n) => tone(PALE, 1.0 + n.y * 0.08 + (y > 0.01 ? 0.03 : -0.02)), { y: 0.068 });
  const [sw, sh, cw, ch, zf, zb] = [0.0065, 0.022, 0.013, 0.0045, 0.0398, -0.0398];
  k.add(
    faces([
      [[-sw, 0.035 - sh, zf], [sw, 0.035 - sh, zf], [sw, 0.035 + sh, zf], [-sw, 0.035 + sh, zf]],
      [[-cw, 0.042 - ch, zf], [cw, 0.042 - ch, zf], [cw, 0.042 + ch, zf], [-cw, 0.042 + ch, zf]],
      [[sw, 0.035 - sh, zb], [-sw, 0.035 - sh, zb], [-sw, 0.035 + sh, zb], [sw, 0.035 + sh, zb]],
    ]),
    DARK_GAP,
  );
}

/** A short wall stub running from z = -0.25 to z = -0.5, joining neighbours at z = -0.5. */
function stub(k: Kit, seed: number): void {
  const from = 0.25;
  const len = 0.5 - from; // 0.25
  const mid = -from - len / 2; // -0.375
  k.add(open5(WIDE * 2, WALK - 0.02, len - 0.004), MORTAR, { z: mid });
  const endCap: [number, number, number[]][] = [
    [0, 0.115, [-0.34, -0.08, 0.18, 0.34]],
    [0.115, 0.23, [-0.34, -0.2, 0.06, 0.34]],
    [0.23, 0.345, [-0.34, -0.04, 0.34]],
  ];
  k.group({ z: -0.5, ry: Math.PI }, () => {
    endCap.forEach(([y0, y1, joints], j) => {
      joints.slice(1).forEach((b, i) => {
        const a = joints[i]! + 0.005;
        k.add(faces([[[a, y0, 0], [b - 0.005, y0, 0], [b - 0.005, y1 - 0.009, 0], [a, y1 - 0.009, 0]]]), brick(seed + 40 + j * 7 + i * 3));
      });
    });
  });

  k.add(open5(WIDE * 2 - 0.06, 0.024, len), 0x827a6c, { y: WALK - 0.02, z: mid });
  for (const [i, x0, x1] of [[0, -0.3, 0.0], [1, 0.0, 0.3]] as const) {
    k.add(chamferedTop(x1 - x0 - 0.007, 0.013, len - 0.007, 0.006), weathered(tone(0xc6beae, 0.91 + i * 0.1)), {
      x: (x0 + x1) / 2,
      y: WALK - 0.003,
      z: mid,
    });
  }

  for (const s of [-1, 1]) {
    const ry = s > 0 ? HALF : -HALF;
    k.add(open5(0.05, 0.05, len), tone(STONE, 0.84), { x: s * (WIDE + 0.008), z: mid });
    k.add(chamferedFace(len - 0.006, 0.054, 0.02, s < 0 ? 0 : 0.006, s > 0 ? 0 : 0.006, 0.002, 0.008), weathered(tone(STONE, 0.88), true), {
      x: s * (WIDE + 0.023),
      y: 0,
      z: mid,
      ry,
    });
    for (let row = 0; row < 3; row++) {
      const yBase = 0.056 + row * 0.081;
      const w = len - (row === 1 ? 0.005 : 0.01);
      const zMid = row === 1 ? -0.3775 : -0.375;
      const depth = 0.022 + chance(row, s + seed) * 0.01;
      k.add(chamferedFace(w, 0.074, depth, 0.006, row === 1 ? 0 : 0.006, 0.006, 0.006), weathered(brick(seed + row * 7 + s)), {
        x: s * (WIDE - 0.002),
        y: yBase,
        z: zMid,
        ry,
      });
    }
    k.add(open5(0.06, 0.03, len), PALE, { x: s * (WIDE + 0.005), y: 0.305, z: mid });
    k.add(chamferedFace(len - 0.004, 0.032, 0.014, 0.004, 0.004, 0.005, 0.005), weathered(PALE), {
      x: s * (WIDE + 0.032),
      y: 0.304,
      z: mid,
      ry,
    });
    k.add(open5(0.066, 0.085, len), STONE, { x: s * WIDE, y: 0.335, z: mid });
    k.add(capBlock(0.076, 0.016, len - 0.006, 0.005), weathered(tone(PALE, 0.93)), { x: s * (WIDE + 0.002), y: 0.415, z: mid });
    k.group({ x: s * WIDE, y: 0.415, z: -0.375, ry }, () => merlon(k, 0.135, seed + s));
  }
}

const joined = (mask: number, a: number, wide: number): boolean =>
  [-HALF, 0, HALF, Math.PI].some((b, i) => (mask & (1 << i)) !== 0 && Math.cos(a - b) > Math.cos(wide));

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    const TURNS = [0, -HALF, Math.PI, HALF];
    TURNS.forEach((ry, i) => {
      if (MASK & (1 << i)) k.group({ ry }, () => stub(k, i * 17));
    });

    const sides = 16;
    // Recessed mortar tower core & chamfered battered stone plinth
    k.add(lathe([[0.352, 0], [0.328, 0.06], [0.314, 0.18], [0.306, 0.34], [0.3, 0.48], [0.3, 0.53]], sides, { ends: ["open", "open"] }), weathered(MORTAR, true), { facet: true });
    k.add(lathe([[0.365, 0], [0.355, 0.045], [0.334, 0.065]], sides, { ends: ["open", "open"] }), weathered(tone(STONE, 0.85), true), { facet: true });

    // Staggered bevelled ashlar courses up the tower shaft (5 courses)
    const ashlarN = 8;
    for (let row = 0; row < 5; row++) {
      const yBase = 0.068 + row * 0.084;
      const rCourse = 0.32 - row * 0.0055;
      const offset = (row % 2) * 0.5;
      for (let i = 0; i < ashlarN; i++) {
        const a = ((i + offset) / ashlarN) * TAU;
        if (joined(MASK, a, row < 4 ? 0.62 : 0.45)) continue;
        const depth = 0.015 + chance(i + row * 17, 9) * 0.008;
        k.add(chamferedFace(0.228, 0.074, depth, 0.007, 0.007, 0.006, 0.006), weathered(brick(400 + row * 23 + i * 5)), {
          x: Math.cos(a) * rCourse,
          y: yBase,
          z: Math.sin(a) * rCourse,
          ry: HALF - a,
        });
      }
    }

    // Iron wall tie-plates on the outer tower face
    for (const [a, y] of [[Math.PI * 0.75, 0.19], [Math.PI * 0.32, 0.27], [Math.PI * 1.18, 0.27]] as const) {
      k.group({ x: Math.cos(a) * 0.334, y, z: Math.sin(a) * 0.334, ry: HALF - a }, () => {
        k.add(box(0.012, 0.064, 0.009), IRON, { shine: 0.7 });
        k.add(box(0.032, 0.011, 0.009), IRON, { shine: 0.7 });
        k.add(box(0.016, 0.016, 0.013), tone(IRON, 1.15), { shine: 0.8 });
      });
    }

    // Stepped machicolation stone corbels under the overhanging cornice (8 around the tower)
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU;
      corbel(k, Math.cos(a) * 0.296, 0.474, Math.sin(a) * 0.296, HALF - a, tone(PALE, 0.92));
    }

    // Overhanging parapet cornice collar & top stone trim
    k.add(lathe([[0.302, 0.518], [0.354, 0.556], [0.354, 0.598], [0.31, 0.598]], sides, { ends: ["open", "open"] }), weathered(PALE), { facet: true });

    // Splayed pale-limestone arrow-slit embrasures standing proud of the ashlar courses
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU;
      if (i % 2 || joined(MASK, a, 0.5)) continue;
      k.group({ x: Math.cos(a) * 0.322, y: 0.34, z: Math.sin(a) * 0.322, ry: HALF - a }, () => {
        k.add(chamferedFace(0.092, 0.16, 0.022, 0.008, 0.008, 0.008, 0.008), weathered(PALE), { y: -0.075 });
        k.add(box(0.028, 0.114, 0.014), DARK_GAP, { y: 0.005, z: 0.019 });
      });
    }

    // Four overlapping tiered slate roof courses with pronounced overhang + sculpted gold spire finial
    const roofSides = 16;
    const tiers: readonly [r0: number, y0: number, r1: number, y1: number, endTop?: number][] = [
      [0.408, 0.576, 0.302, 0.658],
      [0.332, 0.642, 0.226, 0.736],
      [0.254, 0.72, 0.148, 0.822],
      [0.17, 0.806, 0.056, 0.922, 0.052],
    ];
    tiers.forEach(([r0, y0, r1, y1, endTop], tIdx) => {
      const profile: [number, number][] = [
        [r0 - 0.018, y0 - 0.009],
        [r0, y0],
        [r1, y1],
      ];
      k.add(
        lathe(profile, roofSides, { ends: ["open", endTop ?? "open"] }),
        quads(roofSides, (row, side) => {
          if (row === 0) return tone(SLATE, 0.65);
          return tone(SLATE, 0.88 + ((tIdx + side) % 2) * 0.08 + chance(side + tIdx * 13, 19) * 0.14);
        }),
        { facet: true },
      );
    });

    // Ornate gold roof finial (collar + orb + tapered spire)
    k.add(
      lathe([[0.032, 0.946], [0.02, 0.96], [0.028, 0.976], [0.015, 0.99], [0.004, 1.018]], 10, { ends: ["open", 0.005] }),
      (_x, y) => (y > 0.985 ? tone(GOLD, 1.1) : GOLD),
      { shine: 0.85 },
    );
  });

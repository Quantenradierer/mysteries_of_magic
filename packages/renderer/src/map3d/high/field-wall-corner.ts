// High-detail bastion corner wall (docs/art/high-detail.md): chamfered ashlar courses on both wall stubs
// and the curved bastion drum, battered plinth, stepped stone corbels, wrought-iron tie-plates, radial
// bevelled flagstones on the bastion deck, and sculpted merlons with gabled saddle caps and arrow slits.
import { type BufferGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { block as open5, faces } from "../places/parts";
import { lathe, type V3 } from "../shapes";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { wallModel } from "../../battle3d/walls";

const { box, cylinder } = shape;
const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

const STONE = 0xb5afa3;
const PALE = 0xd2ccbe;
const MORTAR = 0x8d877c;
const DARK_GAP = 0x2e2925;
const IRON = 0x7b8590;
const MOSS = 0x76825c;

const WIDE = 0.34;
const WALK = 0.36;
const MASK = 3;

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => wallModel(MASK, false);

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

/** A wedge flagstone between angles a0 and a1 and radii r0..r1, bevelled on top (10 triangles). */
function wedgeFlag(r0: number, r1: number, a0: number, a1: number, h: number, b: number): BufferGeometry {
  const p = (r: number, a: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
  const da = b / ((r0 + r1) * 0.5);
  const [ir0, ir1, ia0, ia1] = [r0 + b, r1 - b, a0 + da, a1 - da];
  const [o00, o10, o11, o01] = [p(r0, a0, 0), p(r1, a0, 0), p(r1, a1, 0), p(r0, a1, 0)];
  const [i00, i10, i11, i01] = [p(ir0, ia0, h), p(ir1, ia0, h), p(ir1, ia1, h), p(ir0, ia1, h)];
  return faces([
    [i00, i01, i11, i10],
    [o00, o10, i10, i00],
    [o10, o11, i11, i10],
    [o11, o01, i01, i11],
    [o01, o00, i00, i01],
  ]);
}

function corbel(k: Kit, x: number, y: number, z: number, ry: number, c: number): void {
  k.group({ x, y, z, ry }, () => {
    k.add(chamferedFace(0.064, 0.028, 0.04, 0.007, 0.007, 0.006, 0.004), tone(c, 1.0), { y: 0.022 });
    k.add(chamferedFace(0.044, 0.024, 0.024, 0.006, 0.006, 0.005, 0.004), tone(c, 0.91));
  });
}

function merlon(k: Kit, w: number, seed: number): void {
  const col = tone(PALE, 0.95 + chance(seed, 5) * 0.08);
  k.add(capBlock(w, 0.07, 0.078, 0.007), weathered(col));
  k.add(saddleCap(w + 0.01, 0.025, 0.092), (_x, y, _z, n) => tone(PALE, 1.0 + n.y * 0.08 + (y > 0.01 ? 0.03 : -0.02)), { y: 0.068 });
  // Arrow-slit crosslet on outer face (+z) and vertical slit on inner face (-z), using 6 triangles total.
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

/** A short wall stub running from z = -0.3 to z = -0.5, joining neighbours at z = -0.5. */
function stub(k: Kit, seed: number): void {
  const from = 0.3;
  const len = 0.5 - from; // 0.2
  const mid = -from - len / 2; // -0.4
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

  // Wall walk bed and bevelled flagstones on the stub (top at WALK + 0.011 to match bastion deck)
  k.add(open5(WIDE * 2 - 0.06, 0.024, len), 0x827a6c, { y: WALK - 0.02, z: mid });
  for (const [i, x0, x1] of [[0, -0.3, 0.0], [1, 0.0, 0.3]] as const) {
    k.add(chamferedTop(x1 - x0 - 0.007, 0.013, len - 0.007, 0.006), weathered(tone(0xc6beae, 0.91 + i * 0.1)), {
      x: (x0 + x1) / 2,
      y: WALK - 0.001,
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
      const zMid = row === 1 ? -0.4025 : -0.4;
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
    // Recessed mortar core drum and battered plinth ring
    k.add(lathe([[0.455, 0], [0.435, 0.055], [0.425, 0.18], [0.42, 0.305]], sides, { ends: ["open", "open"] }), weathered(MORTAR, true), { facet: true });
    k.add(lathe([[0.464, 0], [0.448, 0.052], [0.436, 0.056]], sides, { ends: ["open", "open"] }), weathered(tone(STONE, 0.85), true), { facet: true });

    // Staggered curved ashlar stones around the exposed arc of the bastion
    const ashlarN = 12;
    for (let row = 0; row < 3; row++) {
      const yBase = 0.058 + row * 0.081;
      const offset = (row % 2) * 0.5;
      for (let i = 0; i < ashlarN; i++) {
        const a = ((i + offset) / ashlarN) * TAU;
        if (joined(MASK, a, 0.62)) continue;
        const depth = 0.018 + chance(i + row * 13, 7) * 0.01;
        k.add(chamferedFace(0.21, 0.072, depth, 0.007, 0.007, 0.006, 0.006), weathered(brick(300 + row * 19 + i * 5)), {
          x: Math.cos(a) * 0.418,
          y: yBase,
          z: Math.sin(a) * 0.418,
          ry: HALF - a,
        });
      }
    }

    // Iron tie-plates on the outer bastion curve
    for (const a of [Math.PI * 0.75, Math.PI * 0.3, Math.PI * 1.18]) {
      k.group({ x: Math.cos(a) * 0.444, y: 0.174, z: Math.sin(a) * 0.444, ry: HALF - a }, () => {
        k.add(box(0.013, 0.072, 0.009), IRON, { shine: 0.7 });
        k.add(box(0.036, 0.012, 0.009), IRON, { shine: 0.7 });
        k.add(box(0.018, 0.018, 0.014), tone(IRON, 1.15), { shine: 0.8 });
      });
    }

    // Cornice ring + curb ring
    k.add(lathe([[0.422, 0.3], [0.454, 0.322], [0.412, 0.342]], sides, { ends: ["open", "open"] }), weathered(PALE), { facet: true });
    k.add(lathe([[0.41, 0.33], [0.41, WALK + 0.012]], sides, { ends: ["open", "open"] }), PALE);

    // Solid bastion mortar floor cylinder (no gaps) + octagonal bevelled central medallion + radial flagstones
    k.add(cylinder(0.41, 0.41, 0.03, sides), 0x827a6c, { y: WALK - 0.014 });
    k.add(lathe([[0.18, WALK + 0.001], [0.17, WALK + 0.013], [0, WALK + 0.0131]], 8, { ends: ["open", 0] }), weathered(0xb1a897), { facet: true });
    const wedges = 12;
    for (let i = 0; i < wedges; i++) {
      const a0 = (i / wedges) * TAU;
      const a1 = ((i + 1) / wedges) * TAU;
      k.add(wedgeFlag(0.178, 0.388, a0, a1, 0.011 + chance(i, 21) * 0.002, 0.005), weathered(tone(0xc6beae, 0.88 + chance(i, 31) * 0.2)), { y: WALK + 0.001 });
    }

    // Corbels, parapet segments, embrasure sills, and merlons around the bastion arc
    const arcCount = 14;
    for (let i = 0; i < arcCount; i++) {
      const a = ((i + 0.5) / arcCount) * TAU;
      if (joined(MASK, a, 0.72)) continue;
      k.group({ x: Math.cos(a) * 0.4, z: Math.sin(a) * 0.4, ry: HALF - a }, () => {
        k.add(open5(0.19, 0.085, 0.066), STONE, { y: 0.335 });
        k.add(chamferedFace(0.176, 0.072, 0.012, 0.006, 0.006, 0.005, 0.005), weathered(brick(500 + i * 7)), { y: 0.339, z: 0.029 });
        k.add(capBlock(0.184, 0.014, 0.074, 0.004), weathered(tone(PALE, 0.93)), { y: 0.415 });
        if (i % 2 === 0) {
          corbel(k, 0, 0.254, 0.022, 0, tone(PALE, 0.92));
          k.group({ y: 0.415 }, () => merlon(k, 0.135, 700 + i));
        }
      });
    }
  });

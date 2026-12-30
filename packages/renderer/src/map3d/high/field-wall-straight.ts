// High-detail straight city wall (docs/art/high-detail.md): bevelled ashlar courses, battered plinth,
// stepped stone corbels, wrought-iron tie-plates, chamfered flagstones on the wall walk, dressed parapet
// with bevelled coping sills, and merlons with gabled saddle caps and arrow slits. Joins neighbours at x = +-0.5.
import { type BufferGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { block as open5, faces } from "../places/parts";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { wallModel } from "../../battle3d/walls";

const { box } = shape;
const HALF = Math.PI / 2;

const STONE = 0xb5afa3;
const PALE = 0xd2ccbe;
const MORTAR = 0x8d877c;
const DARK_GAP = 0x2e2925;
const IRON = 0x7b8590;
const MOSS = 0x76825c;

const WIDE = 0.34;
const WALK = 0.36;

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => wallModel(10, false);

const brick = (seed: number): number => tone(STONE, 0.87 + chance(seed, 3) * 0.25);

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

/** A bevelled stone slab rising along +y from y = 0 to y = h, with no underside (10 triangles). */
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

/** Paint for dressed stone: warmer/brighter on upward-facing bevels and slightly mossy near the ground. */
const weathered = (base: number, damp = false): Paint => (_x, y, _z, n) => {
  const lit = tone(base, 0.96 + n.y * 0.08);
  return damp && y < 0.03 ? between(lit, MOSS, (0.03 - y) * 6.5) : lit;
};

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

/** A stepped stone corbel projecting toward +z to support the cornice. */
function corbel(k: Kit, x: number, y: number, z: number, ry: number, c: number): void {
  k.group({ x, y, z, ry }, () => {
    k.add(chamferedFace(0.068, 0.028, 0.044, 0.007, 0.007, 0.006, 0.004), tone(c, 1.0), { y: 0.022 });
    k.add(chamferedFace(0.048, 0.024, 0.026, 0.006, 0.006, 0.005, 0.004), tone(c, 0.91));
  });
}

/** A sculpted merlon (wide along local x, facing +z) with chamfered body, gabled coping, and arrow slit. */
function merlon(k: Kit, x: number, z: number, s: number, seed: number): void {
  const ry = s > 0 ? HALF : -HALF;
  const col = tone(PALE, 0.95 + chance(seed, 5) * 0.08);
  k.group({ x, y: 0.415, z, ry }, () => {
    // Chamfered merlon body (width 0.136 along wall, thickness 0.078 across wall)
    k.add(capBlock(0.136, 0.07, 0.078, 0.007), weathered(col));
    // Overhanging pitched saddle coping stone along the wall
    k.add(saddleCap(0.146, 0.025, 0.092), (_x, y, _z, n) => tone(PALE, 1.0 + n.y * 0.08 + (y > 0.01 ? 0.03 : -0.02)), { y: 0.068 });
    // Recessed arrow-slit crosslet visible on both outer and inner merlon faces
    k.add(box(0.013, 0.044, 0.081), DARK_GAP, { y: 0.035 });
    k.add(box(0.026, 0.009, 0.081), DARK_GAP, { y: 0.042 });
  });
}

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    const seed = 17;
    // Rotate so the wall runs along x from -0.5 to +0.5, matching wallModel(10, false).
    k.group({ ry: HALF }, () => {
      // Recessed mortar core matching the exact cross-section at the +-0.5 ends.
      k.add(open5(WIDE * 2, WALK - 0.02, 0.996), MORTAR, { y: 0 });
      const endCap: [number, number, number[]][] = [
        [0, 0.115, [-0.34, -0.08, 0.18, 0.34]],
        [0.115, 0.23, [-0.34, -0.2, 0.06, 0.34]],
        [0.23, 0.345, [-0.34, -0.04, 0.34]],
      ];
      for (const [z, ry] of [[-0.5, Math.PI], [0.5, 0]] as const) {
        k.group({ z, ry }, () => {
          endCap.forEach(([y0, y1, joints], j) => {
            joints.slice(1).forEach((b, i) => {
              const a = joints[i]! + 0.005;
              k.add(faces([[[a, y0, 0], [b - 0.005, y0, 0], [b - 0.005, y1 - 0.009, 0], [a, y1 - 0.009, 0]]]), brick(seed + 40 + j * 7 + i * 3));
            });
          });
        });
      }

      // Wall walk bed & bevelled flagstones (laid in 6 staggered rows across the walkway).
      k.add(open5(WIDE * 2 - 0.06, 0.024, 1.0), 0x827a6c, { y: WALK - 0.02 });
      const rows = 6;
      const slabRows: readonly (readonly number[])[] = [
        [-0.305, -0.1, 0.11, 0.305],
        [-0.305, -0.19, 0.02, 0.2, 0.305],
        [-0.305, -0.03, 0.17, 0.305],
      ];
      for (let r = 0; r < rows; r++) {
        const z0 = -0.5 + r / rows;
        const z1 = -0.5 + (r + 1) / rows;
        const d = z1 - z0 - 0.007;
        const joints = slabRows[r % 3]!;
        for (let i = 1; i < joints.length; i++) {
          const x0 = joints[i - 1]! + 0.0035;
          const x1 = joints[i]! - 0.0035;
          const w = x1 - x0;
          const h = 0.013 + chance(r * 5 + i, 8) * 0.005;
          k.add(chamferedTop(w, h, d, 0.006), weathered(tone(0xc6beae, 0.89 + chance(r * 7 + i * 3, 11) * 0.2)), {
            x: (x0 + x1) / 2,
            y: WALK - 0.003,
            z: -(z0 + z1) / 2,
          });
        }
      }

      // Both faces of the wall (s = -1, +1 along x in local coords -> z = +-0.34 after ry = HALF).
      for (const s of [-1, 1]) {
        const ry = s > 0 ? HALF : -HALF;

        // Continuous end-to-end plinth base so neighbouring walls always meet flush at +-0.5,
        // overlaid with chamfered battered plinth blocks (unbevelled at +-0.5 boundary).
        k.add(open5(0.05, 0.05, 1.0), tone(STONE, 0.84), { x: s * (WIDE + 0.008) });
        const plinthJoints = [-0.5, -0.375, -0.125, 0.125, 0.375, 0.5];
        for (let i = 1; i < plinthJoints.length; i++) {
          const [a, b] = [plinthJoints[i - 1]!, plinthJoints[i]!];
          const [ga, gb] = [a === -0.5 ? 0 : 0.005, b === 0.5 ? 0 : 0.005];
          const [bxL, bxR] = [a === -0.5 && s < 0 ? 0 : b === 0.5 && s > 0 ? 0 : 0.007, b === 0.5 && s < 0 ? 0 : a === -0.5 && s > 0 ? 0 : 0.007];
          k.add(chamferedFace(b - a - ga - gb, 0.054, 0.022, bxL, bxR, 0.002, 0.009), weathered(tone(STONE, 0.86 + chance(i, s + 9) * 0.1), true), {
            x: s * (WIDE + 0.023),
            y: 0,
            z: -(a + ga + b - gb) / 2,
            ry,
          });
        }

        // Three courses of individually bevelled ashlar stones (seamless across +-0.5 on row 1).
        for (let row = 0; row < 3; row++) {
          const joints = row === 1 ? [-0.5, -0.375, -0.125, 0.125, 0.375, 0.5] : [-0.5, -0.25, 0, 0.25, 0.5];
          const yBase = 0.056 + row * 0.081;
          for (let i = 1; i < joints.length; i++) {
            const [a, b] = [joints[i - 1]!, joints[i]!];
            const [ga, gb] = [row === 1 && a === -0.5 ? 0 : 0.005, row === 1 && b === 0.5 ? 0 : 0.005];
            const w = b - a - ga - gb;
            const depth = 0.022 + chance(i + row, s) * 0.011;
            const [bxL, bxR] = [ga === 0 ? 0 : 0.007, gb === 0 ? 0 : 0.007];
            k.add(chamferedFace(w, 0.074, depth, bxL, bxR, 0.006, 0.006), weathered(brick(seed + row * 7 + i * 3 + s)), {
              x: s * (WIDE - 0.002),
              y: yBase,
              z: -(a + ga + b - gb) / 2,
              ry,
            });
          }
        }

        // Wrought-iron wall tie-plates (cross-bars with central boss) anchored into the middle course.
        for (const zTie of [-0.25, 0.25]) {
          k.group({ x: s * (WIDE + 0.03), y: 0.174, z: zTie, ry }, () => {
            k.add(box(0.013, 0.072, 0.009), IRON, { shine: 0.7 });
            k.add(box(0.036, 0.012, 0.009), IRON, { shine: 0.7 });
            k.add(box(0.018, 0.018, 0.014), tone(IRON, 1.15), { shine: 0.8 });
          });
        }

        // Stepped stone corbels under the overhanging string course (aligned under merlons).
        for (const zc of [-0.375, -0.125, 0.125, 0.375]) {
          corbel(k, s * (WIDE - 0.002), 0.254, -zc, ry, tone(PALE, 0.92));
        }

        // Chamfered string course / cornice (exact edge profile at +-0.5).
        k.add(open5(0.06, 0.03, 1.0), PALE, { x: s * (WIDE + 0.005), y: 0.305 });
        const corniceJoints = [-0.5, -0.375, -0.125, 0.125, 0.375, 0.5];
        for (let i = 1; i < corniceJoints.length; i++) {
          const [a, b] = [corniceJoints[i - 1]!, corniceJoints[i]!];
          const [ga, gb] = [a === -0.5 ? 0 : 0.004, b === 0.5 ? 0 : 0.004];
          k.add(chamferedFace(b - a - ga - gb, 0.032, 0.015, ga === 0 ? 0 : 0.005, gb === 0 ? 0 : 0.005, 0.005, 0.005), weathered(tone(PALE, 0.96 + (i % 2) * 0.05)), {
            x: s * (WIDE + 0.032),
            y: 0.304,
            z: -(a + ga + b - gb) / 2,
            ry,
          });
        }
        // Two carved projecting stone drainage spouts between merlons.
        for (const zs of [-0.25, 0.25]) {
          k.add(capBlock(0.048, 0.022, 0.03, 0.004), weathered(tone(PALE, 0.93)), { x: s * (WIDE + 0.046), y: 0.312, z: zs });
        }

        // Parapet wall + dressed bevelled parapet ashlar stones (outer and inner faces) + sloped embrasure sills.
        k.add(open5(0.066, 0.085, 1.0), STONE, { x: s * WIDE, y: 0.335 });
        for (const zMid of [-0.375, -0.125, 0.125, 0.375]) {
          k.add(chamferedFace(0.24, 0.072, 0.014, 0.006, 0.006, 0.005, 0.005), weathered(brick(seed + 90 + zMid * 10 + s)), {
            x: s * (WIDE + 0.028),
            y: 0.339,
            z: zMid,
            ry,
          });
          k.add(chamferedFace(0.24, 0.046, 0.008, 0.005, 0.005, 0.004, 0.004), weathered(brick(seed + 130 + zMid * 10 + s)), {
            x: s * (WIDE - 0.032),
            y: 0.367,
            z: zMid,
            ry: -ry,
          });
        }
        for (const ze of [-0.5, -0.25, 0, 0.25, 0.5]) {
          const len = ze === -0.5 || ze === 0.5 ? 0.058 : 0.114;
          const zPos = ze === -0.5 ? -0.471 : ze === 0.5 ? 0.471 : ze;
          k.add(capBlock(0.076, 0.016, len, 0.005), weathered(tone(PALE, 0.93)), {
            x: s * (WIDE + 0.002),
            y: 0.415,
            z: zPos,
          });
        }

        // Four sculpted merlons with gabled saddle copings and arrow slits.
        for (const [i, z] of ([-0.375, -0.125, 0.125, 0.375] as const).entries()) {
          merlon(k, s * WIDE, -z, s, seed + i * 11 + s);
        }
      }
    });
  });

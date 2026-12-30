// High-detail city gatehouse (docs/art/high-detail.md): bevelled arch voussoirs with proud keystone,
// planked oak double doors with iron strap hinges and portcullis spikes, ashlar buttress piers,
// wrought-iron lanterns with glowing amber flame cores, stepped corbels, bevelled deck flagstones,
// and merlons with gabled saddle copings and arrow slits. Joins neighbouring walls at x = +-0.5.
import { type BufferGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { block as open5, faces } from "../places/parts";
import { plate } from "../shapes";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { wallModel } from "../../battle3d/walls";

const { box, cone, rock } = shape;
const HALF = Math.PI / 2;

const STONE = 0xb5afa3;
const PALE = 0xd2ccbe;
const MORTAR = 0x8d877c;
const WOOD = 0x94643a;
const IRON = 0x6e757e;
const DARK_GAP = 0x2e2925;
const MOSS = 0x76825c;

const DECK = 0.5;
const HALF_W = 0.19;
const SPRING = 0.19;
const DEEP = 0.39;

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => wallModel(10, true);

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

function corbel(k: Kit, x: number, y: number, z: number, ry: number, c: number): void {
  k.group({ x, y, z, ry }, () => {
    k.add(chamferedFace(0.056, 0.024, 0.036, 0.006, 0.006, 0.005, 0.004), tone(c, 1.0), { y: 0.018 });
    k.add(chamferedFace(0.038, 0.02, 0.02, 0.005, 0.005, 0.004, 0.004), tone(c, 0.91));
  });
}

function merlon(k: Kit, w: number, seed: number): void {
  const col = tone(PALE, 0.95 + chance(seed, 5) * 0.08);
  k.add(capBlock(w, 0.068, 0.078, 0.006), weathered(col));
  k.add(saddleCap(w + 0.01, 0.022, 0.09), (_x, y, _z, n) => tone(PALE, 1.0 + n.y * 0.08 + (y > 0.01 ? 0.03 : -0.02)), { y: 0.066 });
  const [sw, sh, cw, ch, zf, zb] = [0.006, 0.02, 0.012, 0.004, 0.0398, -0.0398];
  k.add(
    faces([
      [[-sw, 0.034 - sh, zf], [sw, 0.034 - sh, zf], [sw, 0.034 + sh, zf], [-sw, 0.034 + sh, zf]],
      [[-cw, 0.041 - ch, zf], [cw, 0.041 - ch, zf], [cw, 0.041 + ch, zf], [-cw, 0.041 + ch, zf]],
      [[sw, 0.034 - sh, zb], [-sw, 0.034 - sh, zb], [-sw, 0.034 + sh, zb], [sw, 0.034 + sh, zb]],
    ]),
    DARK_GAP,
  );
}

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Arched gatehouse body running along x (-0.5..0.5), passage along z (-DEEP..DEEP)
    const arch = Array.from({ length: 11 }, (_, i): [number, number] => {
      const a = (i / 10) * Math.PI;
      return [Math.cos(a) * HALF_W, SPRING + Math.sin(a) * HALF_W * 0.95];
    });
    k.add(plate([[-0.5, 0], [-HALF_W, 0], ...arch.reverse(), [HALF_W, 0], [0.5, 0], [0.5, DECK - 0.02], [-0.5, DECK - 0.02]], DEEP * 2), (_x, y) => tone(STONE, y > 0.3 ? 0.96 : 0.88), { s: [0.998, 1, 1] });

    // End masonry caps at x = +-0.5 matching adjacent wall seams
    const endCap: [number, number, number[]][] = [
      [0, 0.16, [-0.39, -0.1, 0.2, 0.39]],
      [0.16, 0.32, [-0.39, -0.22, 0.08, 0.39]],
      [0.32, 0.48, [-0.39, 0.0, 0.39]],
    ];
    for (const s of [-1, 1]) {
      k.group({ x: s * 0.5, ry: s * HALF }, () => {
        endCap.forEach(([y0, y1, joints], j) => {
          joints.slice(1).forEach((b, i) => {
            const a = joints[i]! + 0.005;
            k.add(faces([[[a, y0, 0], [b - 0.005, y0, 0], [b - 0.005, y1 - 0.009, 0], [a, y1 - 0.009, 0]]]), brick(70 + s + j * 7 + i * 3));
          });
        });
      });
    }

    // Gatehouse deck bed & bevelled flagstones (top at ~0.51, matching wallTop(true) = 0.512)
    k.add(open5(0.996, 0.024, DEEP * 2 - 0.08), 0x827a6c, { y: DECK - 0.02 });
    const xJoints = [-0.494, -0.24, 0, 0.24, 0.494];
    const zRows = [
      [-0.34, -0.11],
      [-0.11, 0.11],
      [0.11, 0.34],
    ];
    zRows.forEach(([z0, z1], r) => {
      const d = z1! - z0! - 0.008;
      for (let i = 1; i < xJoints.length; i++) {
        const [x0, x1] = [xJoints[i - 1]! + 0.004, xJoints[i]! - 0.004];
        const h = 0.014 + chance(r * 7 + i, 15) * 0.004;
        k.add(chamferedTop(x1 - x0, h, d, 0.006), weathered(tone(0xbfb8a9, 0.9 + chance(r * 5 + i, 19) * 0.18)), {
          x: (x0 + x1) / 2,
          y: DECK - 0.002,
          z: (z0! + z1!) / 2,
        });
      }
    });

    // Cobblestone threshold apron at the base of the archway
    k.add(chamferedTop(HALF_W * 2 - 0.01, 0.012, DEEP * 2 - 0.02, 0.006), weathered(0x9a9386), { y: 0 });

    // Both front (+z) and back (-z) faces of the gatehouse
    for (const zSign of [-1, 1]) {
      const ry = zSign > 0 ? 0 : Math.PI;
      k.group({ ry }, () => {
        // Recessed timber double doors with individual bevelled vertical planks, iron strap hinges, and door rings
        k.add(box(HALF_W * 2, 0.385, 0.024), tone(WOOD, 0.72), { y: 0.19, z: DEEP - 0.062 });
        const planks = 6;
        const pw = (HALF_W * 2) / planks;
        for (let i = 0; i < planks; i++) {
          const px = -HALF_W + (i + 0.5) * pw;
          k.add(chamferedFace(pw - 0.005, 0.37, 0.012, 0.004, 0.004, 0.004, 0.004), tone(WOOD, 0.9 + (i % 2) * 0.12 + chance(i, zSign + 3) * 0.08), {
            x: px,
            y: 0.006,
            z: DEEP - 0.052,
          });
        }
        // Dark center seam between door leaves
        k.add(box(0.012, 0.37, 0.014), tone(WOOD, 0.48), { y: 0.185, z: DEEP - 0.044 });
        // Two iron strap hinges with central studs
        for (const hy of [0.09, 0.22]) {
          k.add(box(HALF_W * 2 - 0.01, 0.026, 0.01), IRON, { y: hy, z: DEEP - 0.04, shine: 0.7 });
        }
        for (const s of [-1, 1]) {
          k.add(box(0.024, 0.024, 0.014), tone(IRON, 1.15), { x: s * 0.05, y: 0.155, z: DEEP - 0.038, shine: 0.75 });
        }

        // Raised iron portcullis spikes peeking under the arch crown
        for (const px of [-0.11, -0.055, 0, 0.055, 0.11]) {
          const archY = SPRING + Math.sqrt(Math.max(0, HALF_W * HALF_W - px * px)) * 0.95;
          k.add(cone(0.012, 0.055, 4), IRON, { x: px, y: archY - 0.022, z: DEEP - 0.025, rx: Math.PI, ry: Math.PI / 4, shine: 0.75 });
        }

        // Carved bevelled arch voussoirs (7 stones) centered radially on the arch + proud keystone
        const voussoirs = 7;
        for (let i = 0; i < voussoirs; i++) {
          const a = ((i + 0.5) / voussoirs) * Math.PI;
          const isKey = i === 3;
          const r = HALF_W + (isKey ? 0.044 : 0.036);
          const vh = isKey ? 0.106 : 0.088;
          k.group(
            {
              x: Math.cos(a) * r,
              y: SPRING + Math.sin(a) * (HALF_W * 0.95 + (isKey ? 0.042 : 0.034)),
              z: DEEP + (isKey ? 0.008 : 0.002),
              rz: a - HALF,
            },
            () => {
              k.add(
                capBlock(isKey ? 0.072 : 0.064, vh, 0.052, 0.006),
                weathered(isKey ? 0xe4ddcc : tone(PALE, 0.9 + (i % 2) * 0.09)),
                { y: -vh / 2 },
              );
            },
          );
        }

        // Flanking ashlar buttress piers with battered plinths and 3 bevelled stone courses
        for (const s of [-1, 1]) {
          const px = s * 0.385;
          k.add(open5(0.17, 0.445, 0.05), tone(STONE, 0.88), { x: px, z: DEEP + 0.015 });
          k.add(chamferedFace(0.174, 0.058, 0.022, 0.007, 0.007, 0.002, 0.008), weathered(tone(STONE, 0.85), true), { x: px, y: 0, z: DEEP + 0.038 });
          for (let row = 0; row < 3; row++) {
            const yBase = 0.06 + row * 0.115;
            const depth = 0.018 + chance(row + 5, s + zSign * 3) * 0.009;
            k.add(chamferedFace(0.168, 0.105, depth, 0.007, 0.007, 0.006, 0.006), weathered(brick(200 + row * 11 + s + zSign * 7)), {
              x: px,
              y: yBase,
              z: DEEP + 0.036,
            });
          }

          // Wrought-iron lantern bracket with glowing amber flame core and pyramid cap
          k.group({ x: s * 0.285, y: 0.33, z: DEEP + 0.055 }, () => {
            k.add(box(0.012, 0.034, 0.04), IRON, { y: -0.02, z: -0.018, shine: 0.7 });
            k.add(rock(0.024), 0xffd070, { glow: true });
            k.add(cone(0.028, 0.022, 4), IRON, { y: 0.028, ry: Math.PI / 4, shine: 0.75 });
          });
        }

        // Stepped stone corbels under the gatehouse cornice (4 across the face, flanking the keystone)
        for (const xc of [-0.4, -0.2, 0.2, 0.4]) {
          corbel(k, xc, 0.404, DEEP + 0.02, 0, tone(PALE, 0.92));
        }

        // Chamfered string course / cornice + bevelled parapet + embrasure sills + 5 sculpted merlons
        k.add(open5(1.0, 0.035, 0.08), PALE, { y: 0.445, z: DEEP });
        for (let i = 0; i < 4; i++) {
          const xMid = -0.375 + i * 0.25;
          k.add(chamferedFace(0.244, 0.034, 0.014, i === 0 ? 0 : 0.005, i === 3 ? 0 : 0.005, 0.005, 0.005), weathered(PALE), {
            x: xMid,
            y: 0.446,
            z: DEEP + 0.036,
          });
        }
        k.add(open5(1.0, 0.08, 0.066), STONE, { y: 0.48, z: DEEP });
        for (const xp of [-0.33, 0, 0.33]) {
          k.add(chamferedFace(0.32, 0.068, 0.012, 0.005, 0.005, 0.004, 0.004), weathered(brick(800 + xp * 10 + zSign)), {
            x: xp,
            y: 0.485,
            z: DEEP + 0.028,
          });
        }
        for (const xm of [-0.4, -0.2, 0, 0.2, 0.4]) {
          k.group({ x: xm, y: 0.555, z: DEEP }, () => merlon(k, 0.122, 900 + xm * 13 + zSign));
        }
        for (const xe of [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5]) {
          const w = xe === -0.5 || xe === 0.5 ? 0.038 : 0.072;
          const xPos = xe === -0.5 ? -0.481 : xe === 0.5 ? 0.481 : xe;
          k.add(chamferedTop(w, 0.013, 0.074, 0.004), weathered(tone(PALE, 0.93)), { x: xPos, y: 0.555, z: DEEP });
        }
      });
    }
  });

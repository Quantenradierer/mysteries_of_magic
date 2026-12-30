// High-detail battlefield berry bush (limit 2,000): woody interior stems, sculpted multi-lobed foliage,
// broad tangential leaf sprigs, arched skirt leaves, and visible multi-berry clusters on sunlit lobes.
import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { leafage } from "../places/parts";
import { smooth, sweep } from "../shapes";

const TAU = Math.PI * 2;
const WOOD = 0x78563a;

const foliagePaint = (y: number): Paint => (px, py, pz, n) => {
  const t = (y + py) / 0.27 + n.y * 0.14;
  const speck = chance(Math.round((px + 1) * 75), Math.round((py + pz + 1) * 75));
  return tone(between(0x3a7a32, 0xa6d668, t), 0.92 + speck * 0.14);
};

/** Adds broad rounded leaf sprigs over the sunlit outer surface of the shrub clumps. */
function addLeafSprigs(k: Kit, clumps: readonly (readonly [number, number, number, number])[], count: number): void {
  const pos: number[] = [];
  const norm: number[] = [];
  const [center, n, tang, bitan, p0, p1, p2, p3] = [
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ];
  const upVec = new Vector3(0, 1, 0);

  for (let i = 0; i < count; i++) {
    const ci = i % clumps.length;
    const [cx, cy, cz, r] = clumps[ci]!;
    const a = (i * 2.39996 + chance(i, 19) * 0.5) % TAU;
    const elev = 0.08 + chance(i, 31) * 1.2;
    n.set(Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev)).normalize();
    center.set(cx + n.x * r * 0.96, cy + n.y * r * 0.93, cz + n.z * r * 0.96);
    if (center.y < 0.025) continue;
    if (clumps.some(([ox, oy, oz, or], j) => j !== ci && center.distanceTo(p0.set(ox, oy, oz)) < or * 0.96)) continue;

    tang.crossVectors(upVec, n);
    if (tang.lengthSq() < 1e-4) tang.set(1, 0, 0);
    tang.normalize();
    bitan.crossVectors(n, tang).normalize();

    const w = 0.016 + chance(i, 43) * 0.008;
    const h = 0.02 + chance(i, 59) * 0.009;
    p0.copy(center).addScaledVector(bitan, h * 0.65);
    p1.copy(center).addScaledVector(tang, -w).addScaledVector(n, 0.003);
    p2.copy(center).addScaledVector(bitan, -h * 0.85).addScaledVector(n, 0.009);
    p3.copy(center).addScaledVector(tang, w).addScaledVector(n, 0.003);

    const sn = n.clone().lerp(upVec, 0.14).normalize();
    for (const tri of [
      [p0, p1, p2],
      [p0, p2, p3],
    ] as const) {
      for (const v of tri) {
        pos.push(v.x, v.y, v.z);
        norm.push(sn.x, sn.y, sn.z);
      }
    }
  }

  if (pos.length === 0) return;
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(norm), 3));
  k.add(
    g,
    (x, y, z, normal) => {
      const idx = Math.abs(Math.round((x + 1) * 90) * 31 + Math.round((z + 1) * 90) * 17);
      return tone(between(0x3a7a32, 0xa2d264, y / 0.27 + normal.y * 0.1), 0.91 + chance(idx, 11) * 0.14);
    },
    { thin: 0.15 },
  );
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("bush");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Woody stems anchored inside the bush core.
    for (const [tx, ty, tz] of [
      [0.01, 0.1, 0.01],
      [0.13, 0.07, 0.04],
      [-0.12, 0.07, 0.06],
      [-0.03, 0.07, -0.12],
    ] as const) {
      k.add(
        sweep(
          smooth([
            { at: [tx * 0.15, -0.015, tz * 0.15], w: 0.016 },
            { at: [tx * 0.65, ty * 0.6, tz * 0.65], w: 0.01 },
            { at: [tx * 0.95, ty * 0.95, tz * 0.95], w: 0.006 },
          ], 3),
          { sides: 4, ends: ["open", "open"], side: Math.abs(tx) > Math.abs(tz) ? [0, 0, 1] : [1, 0, 0] },
        ),
        WOOD,
      );
    }

    // Core clumps preserving the ordinary bush silhouette + smaller sculpted sub-lobes.
    const clumps = [
      [0, 0.115, 0, 0.155, 11, 4],
      [0.15, 0.075, 0.05, 0.11, 9, 3],
      [-0.135, 0.08, 0.075, 0.115, 9, 3],
      [-0.04, 0.075, -0.14, 0.11, 9, 3],
      [0.03, 0.065, 0.145, 0.09, 8, 3],
      // Secondary nested lobes:
      [0.09, 0.13, -0.08, 0.088, 8, 3],
      [-0.09, 0.125, -0.06, 0.086, 8, 3],
      [0.08, 0.125, 0.09, 0.082, 8, 3],
      [-0.07, 0.13, 0.09, 0.082, 8, 3],
      [0.17, 0.052, -0.04, 0.072, 7, 3],
      [-0.16, 0.055, -0.03, 0.072, 7, 3],
      [0.01, 0.18, 0.01, 0.076, 8, 3],
    ] as const;

    clumps.forEach(([x, y, z, r, sides, rows], i) => {
      k.add(leafage(r, sides, rows, 50 + i, 0.16), foliagePaint(y), { x, y, z, ry: i * 1.7, thin: 0.2 });
    });

    addLeafSprigs(
      k,
      clumps.map(([x, y, z, r]) => [x, y, z, r] as const),
      200,
    );

    // Arched low leaves hugging the ground along the skirt.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.35;
      const rad = 0.155 + (i % 2) * 0.025;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.add(
        sweep(
          [
            { at: [c * rad, 0.015, s * rad], w: 0.015, h: 0.006 },
            { at: [c * (rad + 0.045), 0.032, s * (rad + 0.045)], w: 0.013, h: 0.005 },
            { at: [c * (rad + 0.075), 0.004, s * (rad + 0.075)], w: 0.004, h: 0.003 },
          ],
          { sides: 4, ends: ["open", 0.006], side: [-s, 0, c] },
        ),
        i % 2 ? 0x5c9640 : 0x4b8236,
      );
    }

    // Ripe berry clusters sitting clearly outside any overlapping clump on sunlit upper surfaces.
    const pos = new Vector3();
    const center = new Vector3();
    let placed = 0;
    for (let i = 0; i < 24 && placed < 12; i++) {
      const ci = i % 9;
      const [cx, cy, cz, r] = clumps[ci]!;
      const a = i * 2.39996 + 0.3;
      const up = 0.55 + chance(i, 4) * 0.65;
      const bx = cx + Math.cos(a) * r * 1.02 * Math.cos(up);
      const by = cy + Math.sin(up) * r * 1.02;
      const bz = cz + Math.sin(a) * r * 1.02 * Math.cos(up);
      pos.set(bx, by, bz);
      if (clumps.some(([ox, oy, oz, or], j) => j !== ci && pos.distanceTo(center.set(ox, oy, oz)) < or * 0.98)) continue;

      const col = placed % 3 ? 0xe0463c : 0xf26e52;
      k.add(shape.rock(0.0125), col, { x: bx, y: by, z: bz, shine: 0.35 });
      const a2 = a + 0.35;
      k.add(shape.rock(0.0105), tone(col, 0.92), {
        x: bx + Math.cos(a2) * 0.014,
        y: by - 0.003,
        z: bz + Math.sin(a2) * 0.014,
        shine: 0.35,
      });
      if (placed % 2 === 0) {
        const a3 = a - 0.35;
        k.add(shape.rock(0.0095), tone(col, 1.06), {
          x: bx + Math.cos(a3) * 0.013,
          y: by - 0.004,
          z: bz + Math.sin(a3) * 0.013,
          shine: 0.35,
        });
      }
      placed++;
    }
  });

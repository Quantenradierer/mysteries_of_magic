// High-detail battlefield broadleaf tree (limit 2,000): fluted trunk with sweeping buttress roots, dark hollow,
// forked boughs and twigs, and a layered sculpted canopy of varied leafage tufts with broad tangential leaf pads.
import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { leafage } from "../places/parts";
import { smooth, sweep, type V3 } from "../shapes";

const TAU = Math.PI * 2;
const BARK = 0x8a6242;

const barkPaint: Paint = (x, y, z, n) => {
  const angle = Math.atan2(z, x);
  const furrow = Math.sin(angle * 7 + y * 8) * 0.09 + Math.sin(angle * 13 - y * 5) * 0.04;
  const grain = (chance(Math.round(angle * 16), Math.round(y * 40)) - 0.5) * 0.12;
  const moss = y < 0.09 && n.y > 0.3 ? Math.max(0, 1 - y / 0.09) * 0.45 : 0;
  const base = moss > 0 ? between(BARK, 0x5c803c, moss) : BARK;
  return tone(base, 0.91 + furrow + grain + n.y * 0.12);
};

const foliagePaint = (lowCol: number, highCol: number, from: number, to: number, y: number): Paint =>
  (px, py, pz, n) => {
    const t = (y + py - from) / (to - from) + n.y * 0.18;
    const speck = chance(Math.round((px + 1) * 70), Math.round((py + pz + 2) * 70));
    return tone(between(lowCol, highCol, t), 0.91 + speck * 0.17);
  };

/** Adds a curved limb along control points. */
function limb(k: Kit, points: readonly V3[], widths: readonly number[], sides: number, tip = 0): void {
  const rings = smooth(points.map((at, i) => ({ at, w: widths[i]! })), points.length * 2 - 1);
  const dir = [points[points.length - 1]![0] - points[0]![0], points[points.length - 1]![2] - points[0]![2]];
  const side: V3 = Math.abs(dir[0]!) > Math.abs(dir[1]!) ? [0, 0, 1] : [1, 0, 0];
  k.add(sweep(rings, { sides, ends: ["open", tip > 0 ? tip : "open"], side }), barkPaint);
}

/**
 * Adds broad, soft tangential leaf pads that shingle gently over the canopy lobes (not radial spikes),
 * giving a lush leafy texture from above and at battle zoom.
 */
function addLeafShingles(
  k: Kit,
  clumps: readonly (readonly [number, number, number, number])[],
  count: number,
): void {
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
    const a = (i * 2.39996 + chance(i, 13) * 0.6) % TAU;
    const elev = 0.05 + chance(i, 29) * 1.25;
    n.set(Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev)).normalize();
    center.set(cx + n.x * r * 0.96, cy + n.y * r * 0.89, cz + n.z * r * 0.96);

    // Skip shingles buried inside an adjacent larger clump.
    if (clumps.some(([ox, oy, oz, or], j) => j !== ci && center.distanceTo(p0.set(ox, oy, oz)) < or * 0.97)) continue;

    tang.crossVectors(upVec, n);
    if (tang.lengthSq() < 1e-4) tang.set(1, 0, 0);
    tang.normalize();
    bitan.crossVectors(n, tang).normalize();

    const w = 0.024 + chance(i, 41) * 0.012;
    const h = 0.028 + chance(i, 53) * 0.012;
    // Tip tilts slightly outward and downward like a drooping leaf sprig.
    p0.copy(center).addScaledVector(bitan, h * 0.65);
    p1.copy(center).addScaledVector(tang, -w).addScaledVector(n, 0.004);
    p2.copy(center).addScaledVector(bitan, -h * 0.85).addScaledVector(n, 0.012);
    p3.copy(center).addScaledVector(tang, w).addScaledVector(n, 0.004);

    // Lightly upturned surface normal so shingles blend softly with the foliage beneath.
    const sn = n.clone().lerp(upVec, 0.22).normalize();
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
      const idx = Math.abs(Math.round((x + 1) * 90) * 37 + Math.round((z + 1) * 90) * 19);
      return tone(between(0x2a6629, 0x9fd364, (y - 0.42) / 0.5 + normal.y * 0.12), 0.9 + chance(idx, 7) * 0.15);
    },
    { thin: 0.18 },
  );
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("tree");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Fluted gnarled trunk with flared root collar.
    const trunkRings = smooth([
      { at: [0, -0.02, 0], w: 0.095, h: 0.09 },
      { at: [0.003, 0.045, 0.001], w: 0.058, h: 0.055 },
      { at: [0.011, 0.15, -0.002], w: 0.047, h: 0.044 },
      { at: [0.02, 0.27, 0.003], w: 0.042, h: 0.039 },
      { at: [0.025, 0.38, 0.005], w: 0.034, h: 0.032 },
      { at: [0.022, 0.47, 0.002], w: 0.024, h: 0.023 },
    ], 10);
    const trunkGeo = sweep(trunkRings, { sides: 12, ends: ["open", "open"], turn: 0.2 });
    const tp = trunkGeo.getAttribute("position");
    for (let i = 0; i < tp.count; i++) {
      const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
      const a = Math.atan2(z, x);
      const rootFlare = Math.max(0, 1 - y / 0.18) ** 1.4;
      const twist = Math.cos(a * 5 + y * 5) * (0.04 + rootFlare * 0.2);
      tp.setXYZ(i, x * (1 + twist), y, z * (1 + twist));
    }
    trunkGeo.computeVertexNormals();
    k.add(trunkGeo, barkPaint);

    // Sweeping buttress roots flowing from the trunk collar into the soil.
    for (const [a, reach, h] of [
      [0.35, 0.155, 0.09],
      [1.62, 0.145, 0.08],
      [2.9, 0.16, 0.095],
      [4.2, 0.14, 0.08],
      [5.38, 0.15, 0.085],
    ] as const) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.add(
        sweep(
          smooth([
            { at: [c * 0.028, h, s * 0.028], w: 0.028, h: 0.032 },
            { at: [c * 0.075, h * 0.36, s * 0.075], w: 0.02, h: 0.022 },
            { at: [c * (reach * 0.84), 0.008, s * (reach * 0.84)], w: 0.012, h: 0.012 },
            { at: [c * reach, -0.02, s * reach], w: 0.006, h: 0.008 },
          ], 6),
          { sides: 6, ends: ["open", "open"], side: [-s, 0, c] },
        ),
        barkPaint,
      );
    }

    // Small dark tree hollow in the lower trunk.
    k.add(shape.rock(0.018), 0x3b2c22, { x: 0.016, y: 0.175, z: 0.043, s: [0.85, 1.35, 0.45] });

    // Primary boughs and secondary forks supporting the canopy lobes.
    limb(k, [[0.018, 0.28, 0.002], [0.095, 0.36, 0.035], [0.175, 0.46, 0.075]], [0.026, 0.02, 0.012], 6, 0.012);
    limb(k, [[0.105, 0.37, 0.04], [0.145, 0.47, -0.025]], [0.014, 0.008], 5, 0.008);

    limb(k, [[0.012, 0.24, 0], [-0.085, 0.33, -0.018], [-0.175, 0.45, -0.03]], [0.024, 0.018, 0.011], 6, 0.01);
    limb(k, [[-0.095, 0.34, -0.02], [-0.125, 0.47, 0.05]], [0.013, 0.007], 5, 0.008);

    limb(k, [[0.018, 0.31, -0.01], [0.032, 0.39, -0.095], [0.042, 0.47, -0.165]], [0.021, 0.015, 0.009], 5, 0.008);
    limb(k, [[0.014, 0.3, 0.01], [-0.025, 0.38, 0.095], [-0.05, 0.46, 0.165]], [0.02, 0.014, 0.009], 5, 0.008);

    // Sculpted multi-lobed crown: core lobes matching low's silhouette + nested secondary foliage tufts.
    const clumps = [
      [0.01, 0.68, 0, 0.222, 11, 5],
      [0.175, 0.56, 0.08, 0.158, 9, 4],
      [-0.18, 0.565, -0.03, 0.16, 9, 4],
      [0.04, 0.545, -0.17, 0.148, 9, 4],
      [-0.05, 0.54, 0.175, 0.144, 9, 4],
      [0.12, 0.735, 0.1, 0.12, 8, 3],
      [-0.1, 0.75, 0.07, 0.115, 8, 3],
      [0.13, 0.7, -0.12, 0.12, 8, 3],
      // Secondary tucked sub-lobes for rich silhouette breakup without enlarging bounds:
      [-0.09, 0.66, -0.11, 0.112, 8, 3],
      [0.02, 0.81, -0.02, 0.112, 8, 3],
      [0.21, 0.62, -0.02, 0.095, 7, 3],
      [-0.17, 0.63, 0.11, 0.095, 7, 3],
      [0.08, 0.61, 0.17, 0.09, 7, 3],
      [-0.06, 0.61, -0.17, 0.09, 7, 3],
      [0.09, 0.8, 0.04, 0.088, 7, 3],
      [-0.08, 0.79, -0.05, 0.086, 7, 3],
    ] as const;

    for (const [i, [x, y, z, r, sides, rows]] of clumps.entries()) {
      k.add(
        leafage(r, sides, rows, 20 + i, 0.16),
        foliagePaint(0x2a6629, 0x9fd364, 0.42, 0.92, y),
        { x, y, z, ry: i * 1.1, s: [1, 0.92, 1], thin: 0.22 },
      );
    }

    // Broad overlapping leaf pads along the outer canopy surface.
    addLeafShingles(
      k,
      clumps.map(([x, y, z, r]) => [x, y, z, r] as const),
      210,
    );
  });

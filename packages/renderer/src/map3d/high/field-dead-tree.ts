// High-detail battlefield dead tree (limit 2,000): helically fluted deadwood trunk with gnarled hollow collar,
// branching crooked buttress roots, curved primary/secondary/tertiary deadwood twigs, bracket fungi, and dry grass.
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, smooth, sweep, type V3 } from "../shapes";

const WOOD_DARK = 0x625347;
const WOOD_LIGHT = 0xbaa892;

const deadWoodPaint: Paint = (x, y, z, n) => {
  const angle = Math.atan2(z, x);
  const grain = Math.sin(angle * 8 + y * 13) * 0.11 + (chance(Math.round(angle * 18), Math.round(y * 38)) - 0.5) * 0.15;
  return tone(between(WOOD_DARK, WOOD_LIGHT, 0.34 + n.y * 0.4 + y * 0.52), 0.92 + grain);
};

/** Adds a crooked tapering dead branch or twig along control points. */
function deadLimb(k: Kit, points: readonly V3[], widths: readonly number[], sides: number, tip = 0.012): void {
  const rings = smooth(
    points.map((at, i) => ({ at, w: widths[i]! })),
    points.length * 2 - 1,
  );
  const dx = points[points.length - 1]![0] - points[0]![0];
  const dz = points[points.length - 1]![2] - points[0]![2];
  const side: V3 = Math.abs(dx) > Math.abs(dz) ? [0, 0, 1] : [1, 0, 0];
  k.add(sweep(rings, { sides, ends: ["open", tip], side }), deadWoodPaint);
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("dead-tree");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Twisted, deeply fluted deadwood trunk matching low's S-curve and height.
    const trunkGeo = sweep(
      smooth([
        { at: [0.01, -0.02, 0], w: 0.102 },
        { at: [0.002, 0.065, 0], w: 0.059 },
        { at: [-0.015, 0.18, 0.008], w: 0.049 },
        { at: [-0.018, 0.27, 0.01], w: 0.044 },
        { at: [0.016, 0.38, 0.004], w: 0.036 },
        { at: [0.024, 0.46, 0], w: 0.03 },
        { at: [0.002, 0.585, -0.01], w: 0.015 },
      ], 12),
      { sides: 14, ends: ["open", 0.045] },
    );
    const tp = trunkGeo.getAttribute("position");
    for (let i = 0; i < tp.count; i++) {
      const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
      const a = Math.atan2(z, x);
      const twist = Math.cos(a * 6 + y * 8) * (0.07 + Math.max(0, 1 - y / 0.18) * 0.15);
      tp.setXYZ(i, x * (1 + twist), y, z * (1 + twist));
    }
    trunkGeo.computeVertexNormals();
    k.add(trunkGeo, deadWoodPaint);

    // Gnarled buttress roots curving down into the earth with forked root spurs.
    for (const [a, reach, w0, spur] of [
      [0.4, 0.155, 0.031, 0.45],
      [2.5, 0.152, 0.03, -0.45],
      [4.4, 0.155, 0.031, 0.4],
      [1.45, 0.118, 0.019, 0],
      [5.45, 0.122, 0.02, 0],
    ] as const) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.add(
        sweep(
          smooth([
            { at: [c * 0.028, 0.056, s * 0.028], w: w0, h: w0 * 0.92 },
            { at: [c * (reach * 0.5), 0.034, s * (reach * 0.5)], w: w0 * 0.68, h: w0 * 0.62 },
            { at: [c * (reach * 0.82), 0.012, s * (reach * 0.82)], w: w0 * 0.4, h: w0 * 0.36 },
            { at: [c * reach, -0.016, s * reach], w: 0.006, h: 0.006 },
          ], 6),
          { sides: 6, ends: ["open", "open"], side: [-s, 0, c] },
        ),
        deadWoodPaint,
      );
      if (spur !== 0) {
        const sa = a + spur;
        const [sc, ss] = [Math.cos(sa), Math.sin(sa)];
        deadLimb(
          k,
          [
            [c * (reach * 0.48), 0.03, s * (reach * 0.48)],
            [sc * (reach * 0.78), 0.012, ss * (reach * 0.78)],
            [sc * (reach * 0.96), -0.012, ss * (reach * 0.96)],
          ],
          [0.012, 0.008, 0.004],
          5,
          0.006,
        );
      }
    }

    // Bark-rimmed hollow in the lower trunk.
    k.add(lathe([[0.025, -0.004], [0.028, 0.005], [0.02, 0.01]], 8, { ends: ["open", "open"] }), deadWoodPaint, {
      x: 0.002,
      y: 0.17,
      z: 0.043,
      rx: Math.PI / 2,
      s: [0.85, 0.55, 1.3],
    });
    k.add(shape.rock(0.019), 0x261e19, { x: 0.002, y: 0.17, z: 0.045, s: [0.75, 1.25, 0.45] });

    // Bracket fungi shelf mushrooms on the shaded back-left trunk.
    for (const [y, a, r] of [
      [0.13, 2.3, 0.021],
      [0.156, 2.55, 0.017],
      [0.21, 2.15, 0.014],
    ] as const) {
      k.add(
        lathe([[r * 0.35, -0.003], [r, 0], [r * 0.85, 0.005]], 6, { ends: [0.001, 0.001] }),
        (_px, py) => (py > 0.001 ? 0xd4c6a8 : 0x8d7b64),
        { x: Math.cos(a) * 0.042, y, z: Math.sin(a) * 0.042, s: [1.1, 1, 0.85] },
      );
    }

    // Crooked primary boughs and curved secondary/tertiary dead twigs matching low's silhouette.
    deadLimb(k, [[-0.01, 0.27, 0.01], [-0.11, 0.325, 0.042], [-0.2, 0.43, 0.06]], [0.026, 0.019, 0.01], 6, 0.015);
    deadLimb(k, [[-0.125, 0.345, 0.042], [-0.155, 0.435, 0.022], [-0.17, 0.52, -0.02]], [0.015, 0.01, 0.005], 5, 0.012);
    deadLimb(k, [[-0.16, 0.39, 0.05], [-0.195, 0.42, 0.095], [-0.225, 0.455, 0.11]], [0.009, 0.006, 0.003], 4, 0.008);
    deadLimb(k, [[-0.148, 0.43, 0.018], [-0.125, 0.495, -0.018], [-0.115, 0.545, -0.055]], [0.008, 0.005, 0.0025], 4, 0.007);
    deadLimb(k, [[-0.08, 0.31, 0.032], [-0.07, 0.385, 0.08], [-0.095, 0.445, 0.11]], [0.01, 0.006, 0.003], 4, 0.008);

    deadLimb(k, [[0.02, 0.37, 0], [0.11, 0.405, -0.025], [0.2, 0.5, -0.05]], [0.022, 0.015, 0.008], 6, 0.014);
    deadLimb(k, [[0.12, 0.425, -0.03], [0.18, 0.435, 0.008], [0.24, 0.42, 0.05]], [0.012, 0.008, 0.004], 5, 0.01);
    deadLimb(k, [[0.15, 0.455, -0.038], [0.182, 0.505, -0.068], [0.192, 0.555, -0.085]], [0.008, 0.005, 0.0025], 4, 0.007);
    deadLimb(k, [[0.095, 0.405, -0.02], [0.105, 0.47, 0.022], [0.13, 0.52, 0.045]], [0.008, 0.005, 0.0025], 4, 0.007);
    deadLimb(k, [[0.17, 0.432, 0.005], [0.205, 0.475, 0.035]], [0.007, 0.003], 4, 0.006);

    deadLimb(k, [[0.01, 0.47, 0], [-0.02, 0.525, 0.065], [-0.05, 0.63, 0.13]], [0.017, 0.011, 0.005], 5, 0.012);
    deadLimb(k, [[-0.02, 0.53, 0.065], [0.012, 0.585, 0.095], [0.03, 0.625, 0.115]], [0.008, 0.005, 0.0025], 4, 0.007);
    deadLimb(k, [[0.008, 0.545, -0.008], [-0.022, 0.59, -0.04], [-0.048, 0.63, -0.065]], [0.01, 0.006, 0.003], 4, 0.009);
    deadLimb(k, [[0.012, 0.56, -0.01], [0.042, 0.6, -0.02], [0.068, 0.64, -0.028]], [0.008, 0.005, 0.0025], 4, 0.007);

    // Upward-curving gnarled snag lower on the back-right trunk.
    deadLimb(k, [[0.016, 0.21, -0.012], [0.06, 0.23, -0.038], [0.085, 0.27, -0.045]], [0.013, 0.009, 0.004], 5, 0.009);

    // Fallen dead twig & small tuft of dry swamp sedge tucked between roots.
    deadLimb(k, [[0.055, 0.008, 0.095], [0.105, 0.01, 0.118], [0.145, 0.007, 0.132]], [0.007, 0.005, 0.003], 4, 0.005);
    for (let i = 0; i < 5; i++) {
      const a = 1.65 + i * 0.24;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.add(
        sweep(
          [
            { at: [c * 0.06, -0.005, s * 0.06], w: 0.007 },
            { at: [c * 0.085, 0.045 + (i % 2) * 0.015, s * 0.085], w: 0.004 },
          ],
          { sides: 3, ends: ["open", 0.025] },
        ),
        i % 2 ? 0xa49664 : 0x8e8056,
      );
    }
  });

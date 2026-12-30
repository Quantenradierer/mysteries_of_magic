// High-detail battlefield marsh reeds (limit 2,000): uneven mossy mud hummock, 26 gracefully arching
// tapering reed blades, 8 swaying cattail stalks with leaf sheaths, velvety rounded spikes and pollen tips,
// plus slender sedge plumes and wet bank pebbles.
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, shape } from "../kit";
import { boulder } from "../places/parts";
import { lathe, sheet, smooth, sweep, type V3 } from "../shapes";

const TAU = Math.PI * 2;

/** Adds a gracefully arching, tapering reed blade with a natural outward droop. */
function reedBlade(
  k: Kit,
  x: number,
  z: number,
  height: number,
  lean: number,
  way: number,
  width: number,
  colLow: number,
  colHigh: number,
): void {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  k.add(
    sweep(
      smooth([
        { at: [x, 0.004, z], w: width, h: width * 0.4 },
        { at: [x + c * lean * 0.25, height * 0.46, z + s * lean * 0.25], w: width * 0.9, h: width * 0.36 },
        { at: [x + c * lean * 0.55, height * 0.85, z + s * lean * 0.55], w: width * 0.52, h: width * 0.25 },
        { at: [x + c * lean * 0.72, height * 0.94, z + s * lean * 0.72], w: width * 0.16, h: width * 0.14 },
      ], 4),
      { sides: 3, ends: ["open", height * 0.1], side: [-s, 0, c] },
    ),
    (_px, py) => between(colLow, colHigh, py / height),
    { thin: 0.2 },
  );
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("reeds");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Uneven mossy mud hummock grounded cleanly into the earth.
    const n = 20;
    const bankRow = (r: number, y: number, wavy: number): V3[] =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * TAU;
        const w = r * (1 + wavy * (chance(i % n, 9) - 0.5));
        return [Math.cos(a) * w, y, Math.sin(a) * w * 0.85];
      });
    k.add(
      sheet([bankRow(0.0001, 0.018, 0), bankRow(0.16, 0.017, 0.06), bankRow(0.245, 0.009, 0.1), bankRow(0.275, -0.02, 0.08)], 0),
      (x, y, z) => {
        const edge = Math.hypot(x, z / 0.85) / 0.27;
        const speck = 0.93 + chance(Math.round((x + 1) * 60), Math.round((z + 1) * 60)) * 0.14;
        return tone(between(0x52683a, 0x8a844e, edge), (y < 0.005 ? 0.82 : 1) * speck);
      },
    );

    // Small wet bank stones tucked near the hummock margin.
    for (const [x, z, r, seed] of [
      [-0.19, 0.08, 0.028, 12],
      [0.2, -0.06, 0.024, 24],
      [0.05, 0.19, 0.022, 36],
    ] as const) {
      k.add(boulder(r, seed, 1, { sunk: 0.45, size: [1.15, 0.65, 0.95] }), 0x6f7368, { x, y: 0.006, z, ry: seed });
    }

    // 26 gracefully curving reed leaves + 8 swaying cattail stalks.
    const spikeProfile = [
      [0.007, -0.048],
      [0.017, -0.036],
      [0.019, 0],
      [0.016, 0.038],
      [0.006, 0.05],
    ] as const;

    for (let i = 0; i < 26; i++) {
      const idx = i < 20 ? i : i - 16;
      const a = i < 20 ? i * 2.4 : i * 2.4 + 0.5;
      const r = i < 20 ? 0.045 * Math.sqrt(idx) : 0.075 + (i - 20) * 0.018;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r * 0.85];
      const h = 0.25 + chance(i, 5) * 0.17;
      const lean = 0.045 + (i % 3) * 0.025;

      reedBlade(
        k,
        x,
        z,
        h * 0.86,
        lean,
        a,
        0.013,
        i % 3 ? 0x6a863a : 0x7e9244,
        i % 3 ? 0x9ab458 : 0xb8c468,
      );

      // Cattails on the original 7 positions plus one extra stalk near center.
      if ((i < 20 && i % 3 === 1) || i === 20) {
        const swayX = Math.cos(a + 0.5) * 0.016;
        const swayZ = Math.sin(a + 0.5) * 0.016;
        k.add(
          sweep(
            smooth([
              { at: [x, 0.005, z], w: 0.009 },
              { at: [x + swayX * 0.3, h * 0.45, z + swayZ * 0.3], w: 0.0075 },
              { at: [x + swayX, h + 0.04, z + swayZ], w: 0.0062 },
            ], 4),
            { sides: 5, ends: ["open", "open"], side: [-Math.sin(a), 0, Math.cos(a)] },
          ),
          (_px, py) => between(0x6e803f, 0x98a45a, py / h),
        );

        // Wrapping leaf sheath on lower stalk.
        k.add(
          sweep(
            [
              { at: [x, 0.005, z], w: 0.012 },
              { at: [x + swayX * 0.2, h * 0.24, z + swayZ * 0.2], w: 0.01 },
            ],
            { sides: 5, ends: ["open", "open"] },
          ),
          0x7c9646,
        );

        // Velvety brown cattail head + pale pollen tip seated cleanly in its crown.
        const hx = x + swayX * 0.92;
        const hz = z + swayZ * 0.92;
        k.add(
          lathe(spikeProfile, 7, { ends: [0.003, 0.003] }),
          (_px, py) => between(0x7c4a28, 0xa86e42, (py + 0.05) / 0.1),
          { x: hx, y: h, z: hz },
        );
        k.add(shape.cone(0.005, 0.048, 5), 0xcabf80, { x: hx + swayX * 0.08, y: h + 0.068, z: hz + swayZ * 0.08 });
      }
    }

    // Slender drooping golden sedge seed plumes for marsh variety.
    for (const [a, r, h] of [
      [0.85, 0.13, 0.3],
      [3.1, 0.14, 0.28],
      [5.1, 0.12, 0.31],
    ] as const) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [x, z] = [c * r, s * r * 0.85];
      k.add(
        sweep(
          smooth([
            { at: [x, 0.005, z], w: 0.005 },
            { at: [x + c * 0.02, h * 0.65, z + s * 0.02], w: 0.004 },
            { at: [x + c * 0.048, h, z + s * 0.048], w: 0.003 },
            { at: [x + c * 0.064, h - 0.014, z + s * 0.064], w: 0.007 },
            { at: [x + c * 0.072, h - 0.036, z + s * 0.072], w: 0.003 },
          ], 5),
          { sides: 4, ends: ["open", 0.006], side: [-s, 0, c] },
        ),
        (_px, py) => (py > h - 0.04 ? 0xd6c684 : 0x9ca858),
      );
    }
  });

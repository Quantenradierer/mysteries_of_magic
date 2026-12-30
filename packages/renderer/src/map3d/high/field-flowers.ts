// High-detail battlefield wildflowers (limit 2,000): curved stems with leaf pairs, green calyx cups,
// double-sided cupped five-petal blossoms with shaded throats, domed pollen centers, buds, and arched grass.
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, sheet, smooth, sweep, type V3 } from "../shapes";

const TAU = Math.PI * 2;
const PETALS = [0xffd84a, 0xf07a9c, 0xfbf6ea, 0x9a86f0] as const;

/** Adds a gracefully curving 3-sided blade of grass or meadow leaf. */
function curvedBlade(
  k: Kit,
  x: number,
  z: number,
  height: number,
  lean: number,
  way: number,
  width: number,
  colour: Paint,
): void {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  k.add(
    sweep(
      smooth([
        { at: [x, -0.005, z], w: width, h: width * 0.45 },
        { at: [x + c * lean * 0.4, height * 0.55, z + s * lean * 0.4], w: width * 0.85, h: width * 0.38 },
        { at: [x + c * lean * 0.85, height * 0.9, z + s * lean * 0.85], w: width * 0.42, h: width * 0.22 },
      ], 3),
      { sides: 3, ends: ["open", height * 0.16], side: [-s, 0, c] },
    ),
    colour,
  );
}

/** Adds one five-petal blossom with individually sculpted cupped petals, green calyx, and pollen dome. */
function addFlower(k: Kit, x: number, y: number, z: number, angle: number, r: number, col: number, centerCol: number): void {
  const tilt = {
    x: x + Math.cos(angle) * 0.012,
    y,
    z: z + Math.sin(angle) * 0.012,
    rx: Math.sin(angle) * 0.28,
    rz: -Math.cos(angle) * 0.28,
  };

  k.group(tilt, () => {
    // Green sepal calyx cup underneath the blossom.
    k.add(lathe([[0.004, -0.009], [0.015, 0.003]], 5, { ends: ["open", "open"] }), 0x4b8838);

    // Five individually cupped, broad rounded petals (+x -> -x so top face normal points +Y, with 0.002 thickness).
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * TAU + (angle % 0.6);
      const rows: V3[][] = [
        [[0.005, 0.002, 0.005], [0, 0.001, 0.004], [-0.005, 0.002, 0.005]],
        [[r * 0.44, 0.01, r * 0.52], [0, 0.005, r * 0.55], [-r * 0.44, 0.01, r * 0.52]],
        [[r * 0.34, 0.014, r * 0.96], [0, 0.01, r * 1.05], [-r * 0.34, 0.014, r * 0.96]],
      ];
      k.add(
        sheet(rows, 0.002),
        (px, _py, pz) => {
          const d = Math.hypot(px, pz) / r;
          if (d < 0.28) return tone(col, 0.68);
          if (d > 0.78) return tone(col, 1.05);
          return tone(col, 0.94);
        },
        { ry: a, glow: true },
      );
    }

    // Domed pollen center with warm golden collar.
    k.add(
      lathe([[0.008, 0.003], [0.014, 0.008], [0.004, 0.014]], 5, { ends: ["open", 0.001] }),
      (_px, py) => (py > 0.009 ? tone(centerCol, 1.12) : tone(centerCol, 0.82)),
    );
  });
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("flowers");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // 11 main flowers matching the ordinary model's layout.
    for (let i = 0; i < 11; i++) {
      const rad = 0.055 * Math.sqrt(i) * 1.55;
      const a = i * 2.4;
      const [x, z] = [Math.cos(a) * rad, Math.sin(a) * rad];
      const h = 0.085 + chance(i, 2) * 0.07;
      const [dx, dz] = [Math.cos(a) * 0.012, Math.sin(a) * 0.012];

      // Curved stem from root to blossom.
      k.add(
        sweep(
          smooth([
            { at: [x, -0.006, z], w: 0.0065 },
            { at: [x + dx * 0.45, h * 0.55, z + dz * 0.45], w: 0.005 },
            { at: [x + dx, h - 0.004, z + dz], w: 0.0042 },
          ], 3),
          { sides: 4, ends: ["open", "open"], side: [-Math.sin(a), 0, Math.cos(a)] },
        ),
        0x5a9a44,
      );

      // Small leaf partway up the stalk.
      const leafY = h * 0.42;
      const leafA = a + (i % 2 ? 1.1 : -1.1);
      k.add(
        sweep(
          [
            { at: [x + dx * 0.35, leafY, z + dz * 0.35], w: 0.008, h: 0.003 },
            { at: [x + Math.cos(leafA) * 0.028, leafY + 0.014, z + Math.sin(leafA) * 0.028], w: 0.009, h: 0.003 },
            { at: [x + Math.cos(leafA) * 0.044, leafY + 0.006, z + Math.sin(leafA) * 0.044], w: 0.002, h: 0.002 },
          ],
          { sides: 3, ends: ["open", 0.004], side: [-Math.sin(leafA), 0, Math.cos(leafA)] },
        ),
        0x66a64c,
      );

      addFlower(k, x, h, z, a, 0.043, PETALS[i % 4]!, i % 4 === 0 ? 0xc8762a : 0xffc93c);
    }

    // 4 unopened flower buds on side shoots.
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.55;
      const r = 0.095 + (i % 2) * 0.065;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const h = 0.06 + (i % 2) * 0.025;
      k.add(
        sweep(
          [
            { at: [x, -0.005, z], w: 0.005 },
            { at: [x + Math.cos(a) * 0.01, h, z + Math.sin(a) * 0.01], w: 0.0035 },
          ],
          { sides: 3, ends: ["open", "open"] },
        ),
        0x5a9a44,
      );
      k.add(shape.rock(0.01), PETALS[(i + 1) % 4]!, {
        x: x + Math.cos(a) * 0.011,
        y: h + 0.006,
        z: z + Math.sin(a) * 0.011,
        s: [0.85, 1.35, 0.85],
        glow: true,
      });
    }

    // Lush arched grass blades and broad meadow leaves across the clump.
    for (let i = 0; i < 14; i++) {
      const a = i * 2.1 + 0.15;
      const rad = 0.045 + (i % 6) * 0.04;
      const h = 0.065 + (i % 4) * 0.022;
      const w = i % 3 === 0 ? 0.014 : 0.01;
      curvedBlade(
        k,
        Math.cos(a) * rad,
        Math.sin(a) * rad,
        h,
        0.045 + (i % 3) * 0.012,
        a,
        w,
        (_px, py) => between(0x4c8838, 0x7abc58, py / h),
      );
    }
  });

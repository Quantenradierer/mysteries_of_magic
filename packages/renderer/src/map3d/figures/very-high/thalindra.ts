// Very-high-detail Thalindra, the Elven Archer: high-subdivision sculpted elven face with layered eyes, lashes,
// sculpted lips and pointed ears, 3-strand woven golden plait with beaded rings, 5-pinion winged circlet with
// prong-set emerald, leaf-veined cuirass with scrollwork, pleated under-skirt under 2-tier sculpted leaf skirt,
// high-resolution embroidered cloak with elven crest, quiver with 6 fletched arrows, articulated archer's hands,
// criss-cross laced boots with leaf knee-guards, and laminated recurve bow.
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { thalindra as ordinary } from "../thalindra";
import { inHead, point, rosy } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST, gaze, hair } from "../hero-form";
import { lock, measures } from "../heroes-17";
import { tone } from "../pelt";
import { both, CREAM, DARK_LEATHER, GOLD, LEATHER, type Measures, shade, WOOD } from "../soldier";

const SKIN = 0xf5d5b6;
const HAIR = 0xf0c65a;
const GREEN = 0x4f9558;
const LEAF = 0x6fb56a;
const EMERALD = 0x58d08a;
const BOOT = 0x5c9150;
const TUNIC = 0xf0e9d2;
const HOSE = 0xe9e2c8;

const HALF = Math.PI / 2;
const TAU = Math.PI * 2;
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const ease = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

const M: Measures = measures({ unit: 1.18, legs: 1.36, wide: 0.86, waist: 0.76, deep: 0.88, head: 0.93, arms: 1.1, arm: 0.78, leg: 0.86 });
const STANCE = {
  twist: -0.55,
  handR: [0.62, 0.04, 0.68] as V3,
  handL: [-0.34, 0.06, 0.93] as V3,
  elbowR: [-1, 0.2, 0.3] as V3,
  elbowL: [1, -0.7, 0] as V3,
  feet: { left: 0.075, right: -0.06 },
};

/** High-subdivision sculpted 3D leaf with curved edges, raised central & lateral gold veins, and crisp rim piping. */
function leaf(k: Kit, long: number, w: number, colour: number, bulge = 0.009, goldEdge = false): void {
  const profile = [
    [1.0, 0.03, 0.0],
    [0.92, 0.25, 0.28],
    [0.82, 0.52, 0.58],
    [0.7, 0.76, 0.82],
    [0.58, 0.92, 0.98],
    [0.44, 1.0, 1.05],
    [0.32, 0.96, 0.98],
    [0.2, 0.88, 0.86],
    [0.1, 0.78, 0.72],
    [0.0, 0.65, 0.55],
  ] as const;
  const cols = [-1, -0.84, -0.66, -0.46, -0.26, -0.1, 0, 0.1, 0.26, 0.46, 0.66, 0.84, 1];
  const rows = profile.map(([t, wide, up]) =>
    cols.map((a): V3 => [a * wide * w, -long * t, (1 - a * a) * bulge * up - Math.abs(a) * 0.0015]),
  );
  k.add(
    sheet(rows, 0.0022),
    (x, y) => {
      const shadeK = Math.max(0, 1 - Math.abs(x) / (w * 1.1)) * 0.35 + Math.max(0, 1 + y / long) * 0.15;
      return tone(shade(colour, 0.92), shade(colour, 1.1), shadeK);
    },
    { shine: 0.18 },
  );
  // Raised gold central vein.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, 0, bulge * 0.55 + 0.0018], w: w * 0.095, h: 0.0022 },
          { at: [0, -long * 0.42, bulge * 1.05 + 0.0018], w: w * 0.085, h: 0.002 },
          { at: [0, -long * 0.74, bulge * 0.76 + 0.0016], w: w * 0.055, h: 0.0015 },
          { at: [0, -long * 0.99, 0.0015], w: w * 0.022, h: 0.001 },
        ],
        14,
      ),
      { sides: 12, ends: [0.002, 0.001] },
    ),
    GOLD,
    { shine: 0.82 },
  );
  // Delicate lateral leaf veins.
  for (const t of [0.24, 0.48, 0.68]) {
    const span = t < 0.35 ? 0.62 : t < 0.55 ? 0.72 : 0.46;
    both((s) => {
      k.add(
        sweep(
          [
            { at: [0, -long * t, bulge * 0.88 + 0.0014], w: w * 0.032, h: 0.0012 },
            { at: [s * w * span * 0.5, -long * (t + 0.07), bulge * 0.55 + 0.001], w: w * 0.024, h: 0.001 },
            { at: [s * w * span, -long * (t + 0.14), 0.001], w: w * 0.012, h: 0.0008 },
          ],
          { sides: 8, ends: [0.001, 0.001], side: [0, 0, 1] },
        ),
        GOLD,
        { shine: 0.8 },
      );
    });
  }
  if (!goldEdge) return;
  // Crisp 3D gold rim piping along both margins of the leaf.
  both((s) => {
    k.add(
      sweep(
        smooth(
          [
            { at: [s * w * 0.64, 0, -0.0004], w: 0.0015 },
            { at: [s * w * 0.9, -long * 0.22, -0.0004], w: 0.0016 },
            { at: [s * w * 0.96, -long * 0.44, -0.0004], w: 0.0016 },
            { at: [s * w * 0.64, -long * 0.76, -0.0004], w: 0.0014 },
            { at: [s * w * 0.04, -long * 1.02, 0.0005], w: 0.0011 },
          ],
          16,
        ),
        { sides: 10, ends: [0.001, 0.001], side: [0, 0, 1] },
      ),
      GOLD,
      { shine: 0.82 },
    );
  });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // High-subdivision sculpted elven face and slender neck.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.086, 0.018], w: 0.018, h: 0.019 },
            { at: [0, -0.064, 0.011], w: 0.037, h: 0.041 },
            { at: [0, -0.025, 0.005], w: 0.059, h: 0.062 },
            { at: [0, 0.022, 0], w: 0.065, h: 0.066 },
            { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
          ],
          32,
        ),
        { sides: 72, ends: [0.004, 0.014] },
      ),
      rosy(SKIN),
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.122, -0.01], w: 0.029, h: 0.03 },
            { at: [0, -0.086, -0.007], w: 0.0265, h: 0.0275 },
            { at: [0, -0.05, -0.004], w: 0.025, h: 0.026 },
          ],
          10,
        ),
        { sides: 32, ends: ["open", "open"] },
      ),
      shade(SKIN, 0.89),
    );

    // Delicate nose with bridge, tip and sculpted nostrils; Cupid's-bow upper & lower lips.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.019, 0.061], w: 0.0045, h: 0.0055 },
            { at: [0, -0.008, 0.072], w: 0.006, h: 0.0072 },
            { at: [0, -0.022, 0.0745], w: 0.0074, h: 0.0075 },
            { at: [0, -0.028, 0.066], w: 0.0052, h: 0.0048 },
          ],
          18,
        ),
        { sides: 22, ends: [0, 0.002] },
      ),
      shade(SKIN, 0.96),
    );
    both((s) => k.add(new SphereGeometry(0.0036, 14, 10), shade(SKIN, 0.95), { x: s * 0.0068, y: -0.0225, z: 0.0665 }));
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.016, -0.0445, 0.0545], w: 0.0014 },
            { at: [-0.007, -0.0432, 0.0582], w: 0.0032 },
            { at: [0, -0.0444, 0.0592], w: 0.003 },
            { at: [0.007, -0.0432, 0.0582], w: 0.0032 },
            { at: [0.016, -0.0445, 0.0545], w: 0.0014 },
          ],
          13,
        ),
        { sides: 14, side: [0, 1, 0], ends: ["open", "open"] },
      ),
      0xc66760,
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.014, -0.0468, 0.0545], w: 0.0013 },
            { at: [0, -0.0476, 0.0588], w: 0.0036 },
            { at: [0.014, -0.0468, 0.0545], w: 0.0013 },
          ],
          11,
        ),
        { sides: 14, side: [0, 1, 0], ends: ["open", "open"] },
      ),
      0xd0746d,
    );

    // Expressive emerald eyes with sculpted upper/lower lash lines and slender golden brows.
    both((s) => {
      gaze(k, s, [0.0275, 0.001, 0.0595], 0.0138, 0x2f8a5a, { tall: 1.12 });
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.011, 0.0105, 0.065], w: 0.0014 },
              { at: [s * 0.028, 0.0148, 0.064], w: 0.0023 },
              { at: [s * 0.047, 0.0112, 0.053], w: 0.0014 },
            ],
            16,
          ),
          { sides: 12, side: [0, 1, 0] },
        ),
        0x453228,
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.013, -0.009, 0.063], w: 0.0009 },
              { at: [s * 0.028, -0.0115, 0.062], w: 0.0012 },
              { at: [s * 0.044, -0.008, 0.053], w: 0.0009 },
            ],
            12,
          ),
          { sides: 10, side: [0, 1, 0] },
        ),
        0x5a4236,
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.01, 0.0225, 0.0665], w: 0.0028 },
              { at: [s * 0.028, 0.0275, 0.064], w: 0.0034 },
              { at: [s * 0.048, 0.0215, 0.05], w: 0.0017 },
            ],
            16,
          ),
          { sides: 12, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        shade(HAIR, 0.72),
      );
    });

    // Combed golden hair crown + sweeping temple waves + layered face-framing side locks.
    hair(
      k,
      [
        { at: [0, -0.056, -0.034], w: 0.05, h: 0.034 },
        { at: [0, -0.02, -0.022], w: 0.07, h: 0.05 },
        { at: [0, 0.03, -0.012], w: 0.0755, h: 0.07 },
        { at: [0, 0.066, -0.004], w: 0.06, h: 0.064 },
        { at: [0, 0.088, -0.006], w: 0.026, h: 0.03 },
      ],
      HAIR,
      { sides: 84, steps: 32, depth: 0.085, tips: 0 },
    );

    both((s) => {
      const sideLockPts: V3[] = [
        [s * 0.004, 0.075, 0.048],
        [s * 0.018, 0.07, 0.055],
        [s * 0.034, 0.058, 0.057],
        [s * 0.05, 0.042, 0.052],
        [s * 0.062, 0.018, 0.044],
        [s * 0.067, -0.018, 0.035],
        [s * 0.066, -0.052, 0.033],
        [s * 0.062, -0.09, 0.034],
        [s * 0.055, -0.132, 0.038],
      ];
      lock(k, sideLockPts, 0.0155, (_x, y) => tone(HAIR, shade(HAIR, 1.14), (y + 0.13) / 0.2), { side: [0, 0, 1], sides: 20, tip: 0.12 });
      lock(
        k,
        [
          [s * 0.052, 0.035, 0.042],
          [s * 0.063, -0.005, 0.028],
          [s * 0.06, -0.058, 0.026],
          [s * 0.052, -0.105, 0.03],
        ],
        0.0085,
        shade(HAIR, 0.94),
        { side: [0, 0, 1], sides: 14, tip: 0.15 },
      );

      // Long pointed elven ears with sculpted inner helix & concha + filigree emerald drop earring.
      k.add(point([s * 0.058, -0.014, 0.0], [s * 0.108, 0.02, -0.022], [s * 0.172, 0.08, -0.054], 0.019, { flat: 0.38, full: 0.85, sides: 28 }), SKIN);
      k.add(point([s * 0.065, -0.011, 0.002], [s * 0.104, 0.017, -0.016], [s * 0.145, 0.056, -0.04], 0.0085, { flat: 0.35, full: 0.7, sides: 18 }), shade(SKIN, 0.88));
      k.add(lathe([[0.003, -0.01], [0.0075, -0.003], [0.0045, 0.008], [0.002, 0.014]], 22), GOLD, { x: s * 0.071, y: -0.036, z: 0.004, shine: 0.85 });
      k.add(lathe([[0.001, -0.009], [0.0045, -0.002], [0.0038, 0.005], [0.001, 0.009]], 14), EMERALD, { x: s * 0.071, y: -0.047, z: 0.004, shine: 0.78 });

      // Winged circlet: 5 sculpted feathered gold pinions per side with raised central quill.
      for (let i = 0; i < 5; i++) {
        k.group({ x: s * 0.075, y: 0.041, z: 0.021 - i * 0.0045, rx: -0.42 - i * 0.3, rz: -s * (0.18 + i * 0.035) }, () => {
          const len = 0.116 - i * 0.015;
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, 0, 0], w: 0.0045, h: 0.0092 },
                  { at: [0, len * 0.38, 0.002], w: 0.0055, h: 0.0135 - i * 0.001 },
                  { at: [0, len * 0.76, -0.004], w: 0.0035, h: 0.0088 },
                  { at: [0, len, -0.007], w: 0.0012, h: 0.0018 },
                ],
                18,
              ),
              { sides: 24, ends: ["open", 0.002] },
            ),
            (_x, y) => tone(GOLD, shade(GOLD, 1.18), y / 0.1),
            { shine: 0.88 },
          );
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.004, 0.005, 0], w: 0.0016 },
                  { at: [s * 0.0045, len * 0.5, 0], w: 0.0014 },
                  { at: [s * 0.002, len * 0.92, -0.006], w: 0.0008 },
                ],
                10,
              ),
              { sides: 8, ends: [0.001, 0.001] },
            ),
            shade(GOLD, 1.16),
            { shine: 0.9 },
          );
        });
      }
    });

    // Bevelled gold circlet band with engraved rim beading and prong-set emerald centerpiece.
    k.add(lathe([[0.0755, 0.031], [0.0795, 0.034], [0.0805, 0.039], [0.079, 0.044], [0.0755, 0.046]], 64, { ends: ["open", "open"] }), GOLD, { z: -0.006, shine: 0.88 });
    k.add(lathe([[0.078, 0.0305], [0.0802, 0.032], [0.078, 0.0335]], 48, { ends: ["open", "open"] }), shade(GOLD, 1.12), { z: -0.006, shine: 0.9 });
    k.add(lathe([[0.078, 0.0445], [0.0802, 0.046], [0.078, 0.0475]], 48, { ends: ["open", "open"] }), shade(GOLD, 1.12), { z: -0.006, shine: 0.9 });
    k.add(plate([[0, -0.016], [0.012, 0.006], [0, 0.034], [-0.012, 0.006]], 0.009, 0.0025), GOLD, { y: 0.035, z: 0.074, shine: 0.85 });
    k.add(plate([[0, -0.011], [0.0085, 0.006], [0, 0.028], [-0.0085, 0.006]], 0.007, 0.002), EMERALD, { y: 0.035, z: 0.078, shine: 0.85 });
    both((s) => k.add(new SphereGeometry(0.0022, 10, 8), GOLD, { x: s * 0.0082, y: 0.041, z: 0.082, shine: 0.9 }));

    // Woven 3-strand chevron golden plait down her back, bound with 3 beaded gold rings and wispy tassel tail.
    const spine = (t: number): V3 => {
      const i = t * 13;
      return [0, -0.03 - i * 0.024, -0.078 - Math.sin(Math.min(1, i / 3) * HALF) * 0.03 - i * 0.0085];
    };
    const braidNodes = Array.from({ length: 76 }, (_, j) => j / 75);
    both((s) => {
      const sideStrand = braidNodes.map((t): Ring => {
        const [bx, by, bz] = spine(t);
        const w = (1 - t * 0.36) * 0.0145;
        const weave = Math.sin(t * 20 + (s > 0 ? 0 : Math.PI));
        return { at: [bx + s * (0.0095 + weave * 0.004) * (1 - t * 0.3), by, bz - weave * 0.0045], w, h: w * 0.8 };
      });
      k.add(sweep(sideStrand, { sides: 20, ends: [0.006, 0.008] }), (_x, _y, _z, n) => shade(HAIR, n.x * s > 0 ? 1.12 : 0.96));
    });
    const centerStrand = braidNodes.map((t): Ring => {
      const [bx, by, bz] = spine(t);
      const w = (1 - t * 0.38) * 0.013;
      return { at: [bx + Math.sin(t * 22) * 0.003, by, bz - 0.0035], w, h: w * 0.9 };
    });
    k.add(sweep(centerStrand, { sides: 20, ends: [0.006, 0.008] }), shade(HAIR, 0.92));
    // Tapered multi-wisp hair tassel below the bottom gold ring.
    const tipBase = spine(0.95);
    k.add(
      sweep(
        smooth(
          [
            { at: tipBase, w: 0.014, h: 0.012 },
            { at: [tipBase[0], tipBase[1] - 0.036, tipBase[2] - 0.012], w: 0.009, h: 0.008 },
            { at: [tipBase[0], tipBase[1] - 0.068, tipBase[2] - 0.02], w: 0.0015, h: 0.0015 },
          ],
          12,
        ),
        { sides: 16, ends: ["open", 0.002] },
      ),
      shade(HAIR, 1.06),
    );
    for (const [y, z, r] of [[-0.1, -0.131, 0.0245], [-0.205, -0.168, 0.022], [-0.31, -0.203, 0.0195]] as const) {
      k.add(lathe([[r * 0.92, -0.008], [r * 1.1, -0.004], [r * 1.1, 0.004], [r * 0.92, 0.008]], 36), GOLD, { y, z, rx: 0.33, shine: 0.85 });
      for (let b = 0; b < 8; b++) {
        const a = (b / 8) * TAU;
        k.add(new SphereGeometry(0.0026, 8, 6), shade(GOLD, 1.12), {
          x: Math.cos(a) * r * 1.08,
          y: y - Math.sin(a) * Math.sin(0.33) * r * 1.08,
          z: z + Math.sin(a) * Math.cos(0.33) * r * 1.08,
          shine: 0.9,
        });
      }
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  // Softly fluted cream under-skirt tucked cleanly INSIDE the leaf skirt with 3D pleats.
  const skirtCols = 84;
  const skirtRows = [0, 0.16, 0.32, 0.48, 0.64, 0.78, 0.88, 1].map((t) =>
    Array.from({ length: skirtCols + 1 }, (_, i): V3 => {
      const a = (i / skirtCols) * TAU;
      const pleat = 1 + Math.sin(a * 16) * 0.03 * t;
      const rx = w.w * (0.98 + 0.26 * t) * pleat;
      const rz = w.h * (0.98 + 0.28 * t) * pleat;
      return [Math.sin(a) * rx, w.y - t * 0.066 * u, Math.cos(a) * rz];
    }),
  );
  k.add(
    sheet(skirtRows, 0.0025),
    (x, y) => (y < w.y - 0.058 * u ? GOLD : shade(TUNIC, 0.96 + Math.sin(x * 90) * 0.04)),
    { crisp: true },
  );

  // High-subdivision sculpted green & leaf-green cuirass.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, w.y - 0.006, 0], w: w.w * 1.04, h: w.h * 1.06 },
          { at: [0, w.y + 0.03 * u, 0.001], w: w.w * 1.08, h: w.h * 1.08 },
          { at: [0, c.y - 0.006, 0.005], w: c.w * 0.97, h: c.h * 1.13 },
          { at: [0, c.y + 0.016, 0.009], w: c.w * 1.01, h: c.h * 1.21 },
          { at: [0, s.y + 0.004, 0.002], w: c.w * 0.97, h: c.h * 0.94 },
          { at: [0, s.y + 0.03 * u, 0], w: 0.036 * u, h: 0.034 * u },
        ],
        46,
      ),
      { sides: 76, ends: ["open", "open"], square: 2.2 },
    ),
    (_x, y) => (y > s.y + 0.014 ? GOLD : y > c.y + 0.028 ? LEAF : GREEN),
    { crisp: true, shine: 0.22 },
  );

  // Raised 3D gold leaf-vein piping running along front V-ribs, center seam, and side scrollwork.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, w.y + 0.01, w.h * 1.09], w: 0.004 },
          { at: [0, c.y + 0.015, c.h * 1.23], w: 0.004 },
          { at: [0, s.y + 0.012, c.h * 0.94], w: 0.0035 },
        ],
        16,
      ),
      { sides: 12, ends: [0.002, 0.002], side: [1, 0, 0] },
    ),
    GOLD,
    { shine: 0.85 },
  );
  both((sd) => {
    k.add(
      sweep(
        smooth(
          [
            { at: [sd * 0.005, w.y + 0.01, w.h * 1.1], w: 0.0045 },
            { at: [sd * 0.034, c.y - 0.006, c.h * 1.18], w: 0.0045 },
            { at: [sd * 0.068, c.y + 0.036, c.h * 0.92], w: 0.004 },
          ],
          20,
        ),
        { sides: 12, ends: [0.002, 0.002], side: [0, 1, 0] },
      ),
      GOLD,
      { shine: 0.85 },
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [sd * 0.024, w.y + 0.028, w.h * 1.05], w: 0.0026 },
            { at: [sd * 0.058, c.y - 0.02, c.h * 1.02], w: 0.0026 },
            { at: [sd * 0.082, c.y + 0.01, c.h * 0.72], w: 0.0022 },
          ],
          14,
        ),
        { sides: 8, ends: [0.002, 0.002], side: [0, 1, 0] },
      ),
      GOLD,
      { shine: 0.82 },
    );
  });

  // Profiled gold belt with ornate leaf-clasp buckle and prong-set emerald cabochon.
  k.add(lathe([[1.02, -0.013 * u], [1.09, -0.009 * u], [1.11, 0], [1.09, 0.009 * u], [1.02, 0.013 * u]], 64, { square: 2.2, ends: ["open", "open"] }), GOLD, { y: w.y, s: [w.w * 1.03, 1, w.h * 1.05], shine: 0.82 });
  k.add(plate([[0, -0.02], [0.016, 0], [0, 0.022], [-0.016, 0]], 0.008, 0.002), GOLD, { y: w.y, z: w.h * 1.15, shine: 0.88 });
  k.add(new SphereGeometry(0.0075, 16, 12), EMERALD, { y: w.y, z: w.h * 1.19, s: [0.8, 1.15, 0.6], shine: 0.85 });
  both((sd) => k.add(new SphereGeometry(0.0022, 8, 6), GOLD, { x: sd * 0.0065, y: w.y, z: w.h * 1.2, shine: 0.9 }));

  // Two staggered tiers of sculpted curved leaves forming the tasset skirt.
  for (const [n, y, r, long, c0, rim] of [[12, -0.032, 1.27, 0.088, shade(GREEN, 0.94), true], [10, -0.006, 1.16, 0.068, LEAF, false]] as const) {
    for (let i = 0; i < n; i++) {
      const a = ((i + (n % 2 ? 0 : 0.5)) / n) * TAU;
      k.group({ x: Math.sin(a) * w.w * r, y: w.y + y, z: Math.cos(a) * w.h * r, ry: a }, () => {
        k.group({ rx: -0.44 }, () => leaf(k, long * u, 0.03 * u, c0, 0.009, rim));
      });
    }
  }
}

function buildCloak(k: Kit, m: Measures, banner: number): void {
  const y0 = m.shoulder.y + 0.022 * m.unit;
  const end = 0.18;
  const long = y0 - end;
  const top = 0.095;
  const hem = 0.175;
  const z = m.chest.h * 1.12;
  const back = 0.13;
  const wrap: readonly [number, number] = [0.032, 0.062];
  const folds = 7;
  const depth = 0.016;
  const from = 0.08;
  const edge = 0.065;

  const at = (a: number, t: number, fold: number): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [
      a * w,
      y0 - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022,
      -behind + a * a * (wrap[0] + (wrap[1] - wrap[0]) * t) + fold,
    ];
  };
  const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * depth * ease((t - from) / 0.55);

  k.part("x1", [0, y0, -z], () => {
    const cols = folds * 10;
    const down = Array.from({ length: 28 }, (_, j) => (j < 26 ? (j / 26) * (1 - edge) : j === 26 ? 1 - edge : 1));
    const across = (i: number): number => (i / cols) * 2 - 1;
    const rows = down.map((t) => Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t))));
    k.add(
      sheet(rows, 0),
      byCell(cols, (j, i) => (j === down.length - 2 || i <= 1 || i >= cols - 2 ? GOLD : banner)),
    );
    // High-resolution green lining.
    const liningDown = Array.from({ length: 14 }, (_, j) => 1 - (j / 13));
    k.add(
      sheet(
        liningDown.map((t) => Array.from({ length: 21 }, (_, i) => at(i / 10 - 1, t, depth * ease((t - from) / 0.55) + 0.007))),
        0,
      ),
      GREEN,
    );
    // Raised 3D gold hem piping along the bottom edge.
    const hemPipe = Array.from({ length: 37 }, (_, i): Ring => {
      const a = (i / 36) * 2 - 1;
      return { at: at(a, 1, deep(a, 1) - 0.002), w: 0.0024 };
    });
    k.add(sweep(hemPipe, { sides: 8, ends: [0.001, 0.001], side: [0, 1, 0] }), GOLD, { shine: 0.85 });

    // Elven leaf crest on the middle fold below the braid.
    const down0 = 0.7;
    const size = 0.048;
    const reach = (size * 1.15) / long;
    const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
    k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.006, ry: Math.PI }, () =>
      k.group({ rx: Math.atan2(p[2] - q[2], p[1] - q[1]) * -1, s: size }, () => {
        for (const o of CREST.leaf) k.add(plate(o, 0.12), GOLD, { shine: 0.65 });
      }),
    );
  });
}

function buildChestGear(k: Kit, m: Measures, banner: number): void {
  // Three-tiered overlapping leaf pauldrons on both shoulders.
  both((s) => {
    for (let i = 2; i >= 0; i--) {
      k.group({ x: s * (m.shoulder.x * 0.9 + i * 0.011), y: m.shoulder.y + 0.048 - i * 0.021, ry: s * HALF }, () => {
        k.group({ rx: -0.68 + i * 0.19 }, () => leaf(k, 0.084 - i * 0.005, 0.048 - i * 0.003, i === 1 ? LEAF : GREEN, 0.017, i === 0));
      });
    }
  });

  // High-resolution flowing cloak (`x1`) in owner's colour.
  buildCloak(k, m, banner);

  // Draped owner-colour collar/stole around neck and shoulders with gold edge trim, gold leaf brooch and emerald.
  k.add(
    sweep(
      smooth(
        [
          [-0.1, 0.012, 0.01],
          [-0.072, 0.036, -0.03],
          [0, 0.044, -0.052],
          [0.072, 0.036, -0.03],
          [0.1, 0.012, 0.01],
          [0.052, 0.004, 0.056],
          [0, -0.01, 0.068],
          [-0.052, 0.004, 0.056],
          [-0.1, 0.012, 0.01],
        ].map(([x, y, z]) => ({ at: [x!, m.shoulder.y + y!, z!] as V3, w: 0.0145, h: 0.012 })),
        32,
      ),
      { sides: 26, ends: ["open", "open"], side: [0, 1, 0] },
    ),
    (_x, y) => (y < m.shoulder.y + 0.001 ? GOLD : banner),
    { crisp: true },
  );
  k.group({ y: m.shoulder.y + 0.016, z: 0.08 }, () => {
    leaf(k, 0.046, 0.018, GOLD, 0.007);
    k.add(new SphereGeometry(0.0075, 16, 12), EMERALD, { y: -0.014, z: 0.008, s: [0.85, 1.2, 0.6], shine: 0.85 });
  });

  // Ornate leather & green quiver on her back + diagonal leather shoulder strap with gold buckle and studs.
  k.add(
    sweep(
      smooth(
        [
          { at: [-0.048, m.shoulder.y + 0.032, 0.022], w: 0.009, h: 0.004 },
          { at: [-0.018, m.chest.y + 0.016, m.chest.h * 1.28], w: 0.009, h: 0.004 },
          { at: [0.014, m.chest.y - 0.016, m.chest.h * 1.25], w: 0.009, h: 0.004 },
          { at: [0.042, m.waist.y + 0.022, m.waist.h * 1.18], w: 0.009, h: 0.004 },
          { at: [0.074, m.waist.y + 0.012, 0.0], w: 0.009, h: 0.004 },
          { at: [0.02, m.waist.y + 0.02, -m.waist.h * 1.12], w: 0.009, h: 0.004 },
          { at: [-0.055, m.chest.y + 0.02, -m.chest.h * 1.14], w: 0.009, h: 0.004 },
        ],
        32,
      ),
      { sides: 14, ends: ["open", "open"], side: [0, 0, 1] },
    ),
    DARK_LEATHER,
  );
  k.add(shape.box(0.016, 0.018, 0.006), GOLD, { x: -0.012, y: m.chest.y + 0.012, z: m.chest.h * 1.3, rz: -0.65, shine: 0.85 });

  k.group({ x: -0.055, y: m.chest.y + 0.03, z: -m.chest.h - 0.052, rz: 0.36, rx: -0.12, s: m.unit }, () => {
    k.add(lathe([[0.011, -0.135], [0.018, -0.12], [0.025, -0.1], [0.0285, -0.01], [0.031, 0.082]], 44, { ends: [0.004, "open"] }), GREEN, { shine: 0.2 });
    for (const y of [-0.08, -0.005, 0.076]) {
      const r = 0.03 + y * 0.03;
      k.add(lathe([[r, y - 0.008], [r + 0.005, y], [r, y + 0.008]], 40, { ends: ["open", y > 0.05 ? 0 : "open"] }), GOLD, { shine: 0.85 });
    }
    // Six fletched arrows at varied heights and angles.
    const arrows: readonly [number, number, number, number][] = [
      [-0.014, 0.008, 0.006, 0.05],
      [0.014, 0.01, 0, -0.06],
      [0.0, -0.014, 0.014, 0.02],
      [0.004, 0.003, 0.024, -0.03],
      [-0.008, -0.006, 0.018, 0.04],
      [0.009, -0.004, -0.004, -0.04],
    ];
    for (const [x, z, h, tilt] of arrows) {
      k.group({ x, y: 0.07 + h, z, rz: tilt }, () => {
        k.add(lathe([[0.0026, 0], [0.0026, 0.082]], 16), WOOD);
        k.add(lathe([[0.0032, 0.078], [0.004, 0.084], [0.0025, 0.088]], 16), GOLD, { shine: 0.8 });
        for (const ry of [0, TAU / 3, (TAU * 2) / 3]) {
          k.add(plate([[0, -0.024], [0.011, -0.02], [0.012, 0.018], [0, 0.03]], 0.0022, 0.0006), h > 0.01 ? LEAF : CREAM, { y: 0.056, ry, thin: 0.4 });
        }
      });
    }
  });
}

/** Articulated elven hand: palm + 4 multi-segment fingers + opposable thumb. */
function buildHand(k: Kit, m: Measures, at: V3, from: V3, isDrawHand: boolean): void {
  const size = 0.026 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.76, 32, 24), SKIN, { x: c * 0.28, z: d * 0.28, s: [0.95, 1.02, 0.9] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = smooth(
        [0, 0.28, 0.62, 1].map((t, idx): Ring => {
          const e = wrist + a + (b - a) * t;
          const kn = idx === 1 || idx === 2 ? 1.15 : 0.92;
          return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.22) * kn };
        }),
        14,
      );
      k.add(sweep(pts, { sides: 20, ends: ["open", w * 0.45], side: [0, 1, 0] }), isDrawHand && Math.abs(y) < 0.4 ? LEATHER : shade(SKIN, 1.02));
    };
    [-0.62, -0.22, 0.2, 0.62].forEach((y, i) => finger(y, 0.65, (isDrawHand ? 3.1 : 3.8) - Math.abs(i - 1.5) * 0.14, 0.84, 0.2));
    finger(0.54, -0.4, -2.0, 0.88, 0.21, 0.14);
  });
}

function buildBoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  const s = Math.sign(x) || 1;
  // Smooth 40-sided sculpted high boot with calf curve, ankle folds and gold cuff.
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.012 * u, z], w: 0.024 * m.leg },
          { at: lerp(ankle, knee, 0.12), w: 0.0225 * m.leg },
          { at: [lerp(ankle, knee, 0.55)[0], lerp(ankle, knee, 0.55)[1], lerp(ankle, knee, 0.55)[2] - 0.005], w: 0.0355 * m.leg },
          { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.038 * m.leg },
        ],
        36,
      ),
      { sides: 52, ends: ["open", 0] },
    ),
    (_px, py) => (py > knee[1] - 0.01 ? GOLD : BOOT),
    { crisp: true },
  );
  // Leather calf & ankle straps with gold buckles and outer boot lacing with eyelets.
  for (const [t, r] of [[0.14, 0.0245], [0.78, 0.0375]] as const) {
    const p = lerp(ankle, knee, t);
    k.add(lathe([[r * m.leg, -0.0045], [(r + 0.002) * m.leg, 0], [r * m.leg, 0.0045]], 32), DARK_LEATHER, { x: p[0], y: p[1], z: p[2] });
    k.add(shape.box(0.009, 0.011, 0.006), GOLD, { x: p[0] + s * r * m.leg, y: p[1], z: p[2], shine: 0.8 });
  }
  for (let i = 0; i < 6; i++) {
    const p = lerp(ankle, knee, 0.22 + i * 0.09);
    const r = (0.025 + i * 0.0018) * m.leg;
    k.add(shape.box(0.006, 0.0035, 0.012), GOLD, { x: p[0] + s * r, y: p[1], z: p[2], shine: 0.75 });
  }
  // Leaf-shaped knee guard with raised gold veins and rim.
  k.group({ x: knee[0], y: knee[1] - 0.044, z: knee[2] + 0.037 * m.leg, rx: Math.PI - 0.12 }, () => leaf(k, 0.088 * u, 0.028 * u, LEAF, 0.009, true));
  // Pointed elven shoe with separate dark leather sole and heel.
  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => {
    const shoe = smooth(
      [
        { at: [0, 0.021, -0.03], w: 0.0185, h: 0.018 },
        { at: [0, 0.024, 0.004], w: 0.0235, h: 0.024 },
        { at: [0, 0.015, 0.046], w: 0.022, h: 0.014 },
        { at: [0, 0.017, 0.076], w: 0.004, h: 0.005 },
      ],
      20,
    );
    k.add(sweep(shoe, { sides: 32, ends: [0.007, 0.003], square: 2.3 }), shade(BOOT, 0.88));
    k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.004, at[2] * 1.02] as V3, w: w * 1.06, h: 0.004 })), { sides: 18, ends: [0.005, 0.003] }), DARK_LEATHER);
  });
}

function buildBow(k: Kit): void {
  const [tip, back, nock] = [0.3, -0.066, -0.122];
  k.group({ rz: 0.12 }, () => {
    const line: readonly (readonly [number, number])[] = [
      [0, 0.012],
      [0.05, 0.016],
      [0.11, 0.004],
      [0.18, -0.034],
      [0.24, -0.062],
      [0.285, -0.064],
      [0.312, -0.036],
    ];
    const at = (i: number): V3 => {
      const [y, z] = line[Math.abs(i)]!;
      return [0, Math.sign(i) * y, z];
    };
    const bowPts = smooth(
      Array.from({ length: 13 }, (_, j) => j - 6).map((i) => ({
        at: at(i),
        w: 0.0135 - Math.abs(i) * 0.0011,
        h: 0.0125 - Math.abs(i) * 0.0012,
      })),
      96,
    );
    k.add(sweep(bowPts, { sides: 40, ends: [0.005, 0.005] }), (_x, _y, z) => (z < -0.04 ? 0xd9c28a : 0xe9d9ae), { shine: 0.25 });
    // Sculpted green leather grip with wrapped cord rings and gold ferrules.
    k.add(
      lathe(
        Array.from({ length: 17 }, (_, i) => [0.017 + (i % 2 ? 0.0022 : 0), -0.036 + i * 0.0045] as const),
        32,
      ),
      (_x, y) => (Math.abs(y) > 0.03 ? GOLD : GREEN),
      { z: 0.014, crisp: true },
    );
    both((s) => {
      for (const [y, z, rx] of [[0.078, 0.012, -0.1], [0.175, -0.034, -0.45], [0.25, -0.063, -0.15]] as const) {
        k.add(lathe([[0.016, -0.007], [0.019, 0], [0.016, 0.007]], 28), GOLD, { y: s * y, z, rx: s * rx, shine: 0.85 });
      }
      k.add(lathe([[0.007, -0.012], [0.0115, 0], [0.003, 0.02]], 24), GOLD, { y: s * 0.312, z: -0.036, rx: s * 0.65, shine: 0.85 });
    });

    k.part("string", [0, 0, nock], () => {
      k.soft(
        (_x, y) => 1 - Math.abs(y) / tip,
        () =>
          both((s) =>
            k.add(
              sweep(
                [0, 0.25, 0.5, 0.75, 1].map((t) => ({ at: [0, s * 0.285 * t, nock + (back - nock) * t] as V3, w: 0.003 })),
                { sides: 12, ends: ["open", "open"] },
              ),
              0xfff6da,
            ),
          ),
      );
      k.part("arrow", [0, 0, nock], () => {
        k.add(
          sweep(
            [0, 0.33, 0.66, 1].map((t) => ({ at: [0, 0.004 * t, nock + (0.11 - nock) * t] as V3, w: 0.0052 })),
            { sides: 20 },
          ),
          CREAM,
        );
        k.add(lathe([[0.006, 0], [0.007, 0.008], [0.005, 0.014]], 20), GOLD, { y: 0, z: nock, rx: HALF, shine: 0.8 });
        k.add(lathe([[0.0062, 0.098], [0.007, 0.106]], 20), GOLD, { y: 0.004, rx: HALF, shine: 0.85 });
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.004, 0.106], w: 0.005, h: 0.004 },
                { at: [0, 0.004, 0.12], w: 0.017, h: 0.0055 },
                { at: [0, 0.004, 0.168], w: 0.001, h: 0.001 },
              ],
              8,
            ),
            { sides: 8 },
          ),
          GOLD,
          { shine: 0.9, facet: true },
        );
        for (const rz of [0, TAU / 3, (TAU * 2) / 3]) {
          k.group({ rz, z: nock + 0.03 }, () => {
            k.add(
              sheet(
                [
                  [[0, 0.004, -0.025], [0, 0.004, -0.008], [0, 0.004, 0.009], [0, 0.004, 0.026]],
                  [[0, 0.013, -0.027], [0, 0.015, -0.01], [0, 0.014, 0.006], [0, 0.011, 0.019]],
                  [[0, 0.021, -0.029], [0, 0.022, -0.015], [0, 0.02, -0.001], [0, 0.018, 0.011]],
                ],
                0.0015,
              ),
              (_x, y) => (y > 0.014 ? CREAM : LEAF),
              { thin: 0.4 },
            );
          });
        }
      });
    });
  });
}

function buildThalindra(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);

  // Legs: right then left (matching ordinary soldier.ts order).
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(
        sweep(
          smooth(
            [
              { at: lerp(hip, mid, 0.08), w: 0.036 * M.leg },
              { at: lerp(hip, mid, 0.45), w: 0.039 * M.leg },
              { at: lerp(hip, mid, 0.8), w: 0.034 * M.leg },
              { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
            ],
            24,
          ),
          { sides: 36, ends: ["open", 0.014 * M.leg] },
        ),
        HOSE,
      );
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildBoot(k, M, end, mid));
    });
  });

  // Upper body: chest (with cloak x1), head, armR -> foreR, armL -> foreL (with bow, string, arrow).
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, M, banner);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number =>
          0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        const past = (x: number, y: number, z: number): number =>
          ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (M.fore * M.fore);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              // Smooth pleated cream sleeve.
              k.add(
                sweep(smooth([up(-0.14, 0.029), up(0.22, 0.039), up(0.86, 0.031), down(0.24, 0.03)], 36), {
                  sides: 48,
                  ends: [0.014 * M.arm, "open"],
                }),
                TUNIC,
              );
              // Contoured green archer's bracer with gold cuff bands.
              k.add(
                sweep(
                  smooth(
                    [
                      down(0.12, 0.0345),
                      down(0.17, 0.0365),
                      down(0.22, 0.034),
                      down(0.5, 0.031),
                      down(0.76, 0.0265),
                      down(0.82, 0.0285),
                      down(0.86, 0.0265),
                    ],
                    30,
                  ),
                  { sides: 48, ends: ["open", "open"] },
                ),
                (x, y, z) => {
                  const t = past(x, y, z);
                  return t < 0.19 || t > 0.79 ? GOLD : GREEN;
                },
                { shine: 0.2, crisp: true },
              );
            });
            buildHand(k, M, end, mid, side < 0);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {});
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -twist, s: M.unit }, () => buildBow(k));
      });
    });
  });
}

export const thalindra: Finished = {
  ...ordinary,
  build: buildThalindra,
};

// High-detail Jin, the ninja (docs/art/high-detail.md): narrowed fierce shinobi eyes under sculpted
// hood and 3D pleated face mask; riveted steel-and-gold hachimaki plate with ruby bezel and bevelled
// crescent blades; pleated gi jacket with crisp hem, chest harness with shuriken, kunai pouch and scroll
// tube; coiled two-loop neck scarf with billowing straight-bordered owner-colour tails; five-lame laced
// sode shoulder guards with vertical cords; twin crossed scabbards with sageo cords and sheathed katana;
// pleated hakama trousers, criss-cross forearm/shin wraps with suneate splints and tabi boots; martial
// open hand; and bevelled single-edged ninjato with pierced tsuba and diamond-wrapped tsuka.
import { SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { dome, elbow, lathe, oval, plate, sheet, smooth, sweep, type V3 } from "../../shapes";
import { fluted, inHead } from "../body";
import type { Finished } from "../finished";
import { byCell, gaze } from "../hero-form";
import { along, band, openHand, strand } from "../heroes-16";
import { both, DARK_LEATHER, GOLD, type Measures, shade } from "../soldier";

const SKIN = 0xe0b088;
const SKIN_SHADE = 0xc8966e;
const CLOTH = 0x4a5474;
const CLOTH_DARK = 0x39415e;
const WRAP = 0x8791ae;
const WRAP_DARK = 0x6b7594;
const DARK = 0x363e58;
const CRIMSON = 0x8b2f36;
const STEEL = 0xb9c3ce;
const HALF = Math.PI / 2;

const ORD = finished("jin")!;

const M: Measures = {
  unit: 1.12,
  hip: { x: 0.05, y: 0.205 },
  thigh: 0.106,
  shin: 0.1,
  shoulder: { x: 0.112, y: 0.375, z: 0.035 },
  upper: 0.098,
  fore: 0.096,
  head: { y: 0.492, z: 0.07, r: 0.08 },
  chest: { y: 0.33, w: 0.096, h: 0.07 },
  waist: { y: 0.25, w: 0.074, h: 0.058 },
  arm: 1.12,
  leg: 1.12,
  lean: 0.035,
};

const TWIST = -0.45;
const STANCE = {
  handR: [-0.62, 0.42, -0.1] as V3,
  handL: [0.1, -0.12, 0.8] as V3,
  elbowR: [-1, -0.1, 0.1] as V3,
  elbowL: [0.8, -0.9, 0] as V3,
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Upper face & neck under hood/mask, with narrowed fierce shinobi eyes & brows.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.018], w: 0.022, h: 0.02 },
            { at: [0, -0.064, 0.01], w: 0.045, h: 0.045 },
            { at: [0, -0.024, 0.004], w: 0.0625, h: 0.0635 },
            { at: [0, 0.024, 0], w: 0.066, h: 0.066 },
            { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
          ],
          10,
        ),
        { sides: 22, ends: [0.004, 0.014] },
      ),
      SKIN,
    );
    k.add(
      sweep(
        [
          { at: [0, -0.135, -0.012], w: 0.044 },
          { at: [0, -0.05, -0.004], w: 0.036 },
        ],
        { sides: 16, ends: ["open", "open"] },
      ),
      SKIN_SHADE,
    );

    both((s) => {
      // Subtle eye-socket shadow + intense focused gaze + stern upper lid crease + fierce brow.
      k.add(new SphereGeometry(0.016, 10, 7), SKIN_SHADE, { x: s * 0.027, y: 0.001, z: 0.054, s: [1.1, 0.9, 0.5] });
      gaze(k, s, [0.0275, -0.001, 0.0595], 0.0118, 0x1d161a, { tall: 1.02 });
      k.add(
        sweep(
          [
            { at: [s * 0.014, 0.007, 0.064], w: 0.0032 },
            { at: [s * 0.029, 0.011, 0.0625], w: 0.0042 },
            { at: [s * 0.046, 0.008, 0.05], w: 0.0024 },
          ],
          { sides: 6, ends: [0.001, 0.001], side: [0, 1, 0] },
        ),
        0x2a1d1a,
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.01, 0.017, 0.066], w: 0.0048 },
              { at: [s * 0.03, 0.026, 0.062], w: 0.0062 },
              { at: [s * 0.05, 0.027, 0.048], w: 0.0026 },
            ],
            7,
          ),
          { sides: 7, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        0x241c1c,
      );
    });

    // Smooth sculpted shinobi hood with crown seams.
    const hood = sweep(
      smooth(
        [
          { at: [0, -0.125, -0.02], w: 0.056, h: 0.05 },
          { at: [0, -0.07, -0.014], w: 0.06, h: 0.052 },
          { at: [0, -0.01, -0.02], w: 0.074, h: 0.058 },
          { at: [0, 0.03, -0.012], w: 0.076, h: 0.066 },
          { at: [0, 0.064, -0.008], w: 0.063, h: 0.066 },
          { at: [0, 0.088, -0.01], w: 0.034, h: 0.04 },
        ],
        16,
      ),
      { sides: 30, ends: ["open", 0.008] },
    );
    k.add(hood, CLOTH);

    // Sculpted 3D pleated cloth face mask (real raised pleats).
    const maskRings = smooth(
      [
        { at: [0, -0.098, -0.004], w: 0.04, h: 0.036 },
        { at: [0, -0.082, 0.008], w: 0.046, h: 0.049 },
        { at: [0, -0.066, 0.011], w: 0.058, h: 0.06 },
        { at: [0, -0.052, 0.01], w: 0.062, h: 0.063 },
        { at: [0, -0.038, 0.01], w: 0.067, h: 0.068 },
        { at: [0, -0.026, 0.008], w: 0.066, h: 0.068 },
        { at: [0, -0.016, 0.006], w: 0.0705, h: 0.0725 },
      ],
      16,
    ).map((r, i) => (i % 2 === 1 && i > 1 && i < 14 ? { ...r, w: r.w * 1.024, h: r.h! * 1.026 } : r));
    k.add(sweep(maskRings, { sides: 26, ends: ["open", "open"] }), DARK);
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.052, 0.071], w: 0.02, h: 0.014 },
            { at: [0, -0.019, 0.08], w: 0.013, h: 0.012 },
          ],
          7,
        ),
        { sides: 14, ends: [0.006, 0.004] },
      ),
      shade(DARK, 1.08),
    );

    // Dark hachimaki headband wrapping the crown, with bevelled steel-and-gold forehead plate & 8 rivets.
    k.add(
      sweep(
        [
          { at: [0, 0.029, -0.006], w: 0.0745, h: 0.0725 },
          { at: [0, 0.036, -0.006], w: 0.08, h: 0.078 },
          { at: [0, 0.055, -0.007], w: 0.076, h: 0.074 },
        ],
        { sides: 30, ends: ["open", "open"] },
      ),
      DARK,
    );
    for (const [wide, high, c, z, shine] of [
      [0.74, 0.0175, GOLD, 0, 0.88],
      [0.64, 0.0118, STEEL, 0.003, 0.9],
    ] as const) {
      const row = (y: number): V3[] =>
        [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((a) => [Math.sin(a * wide) * (0.0815 + z), 0.044 + y, Math.cos(a * wide) * (0.0795 + z) - 0.006]);
      k.add(sheet([row(-high), row(high)], 0.0035), c, { shine });
    }
    both((s) => {
      for (const a of [0.18, 0.34, 0.48, 0.6]) {
        k.add(new SphereGeometry(0.0034, 6, 4), GOLD, { x: s * Math.sin(a) * 0.0845, y: 0.044, z: Math.cos(a) * 0.0825 - 0.006, shine: 0.9 });
      }
    });

    // Twin bevelled golden crescent-moon brow blades & bezel-set ruby.
    both((s) => {
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.004, 0.052, 0.082], w: 0.014, h: 0.0048 },
              { at: [s * 0.036, 0.064, 0.082], w: 0.015, h: 0.0048 },
              { at: [s * 0.062, 0.094, 0.074], w: 0.011, h: 0.004 },
              { at: [s * 0.068, 0.144, 0.062], w: 0.001, h: 0.002 },
            ],
            14,
          ),
          { sides: 8, ends: [0.002, "open"], side: [0, 1, 0] },
        ),
        GOLD,
        { shine: 0.9 },
      );
    });
    k.add(lathe([[0.012, 0], [0.015, 0.004], [0.01, 0.007]], 14), GOLD, { y: 0.054, z: 0.081, rx: HALF, shine: 0.88 });
    k.add(shape.gem(0.0115), 0xd23a34, { y: 0.054, z: 0.087, s: [1, 1, 0.6], shine: 0.65 });

    // Hachimaki knot & flowing dark ribbons behind the head.
    k.add(new SphereGeometry(0.015, 12, 8), DARK, { y: 0.044, z: -0.086 });
    for (const [x, y] of [[0.054, 0.014], [-0.032, -0.022]] as const) {
      strand(k, [[0, 0.044, -0.088], [x * 0.6, 0.05 + y * 0.5, -0.115], [x, 0.052 + y, -0.142], [x * 1.65, 0.028 + y, -0.182]], 0.015, DARK, { flat: 0.25, sides: 8, root: 0.6 });
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s } = m;
  const l = 0.035;
  // Crossed shinobi gi jacket with finely pleated skirt & crisp grey hem band (`byCell`).
  const sides = 36;
  const gi = sweep(
    [
      { at: [0, w.y - 0.078, 0], w: w.w * 1.38, h: w.h * 1.44 },
      { at: [0, w.y - 0.058, 0], w: w.w * 1.35, h: w.h * 1.41 },
      { at: [0, w.y - 0.022, 0], w: w.w * 1.11, h: w.h * 1.13 },
      { at: [0, w.y + 0.012, 0.004], w: w.w, h: w.h },
      { at: [0, c.y - 0.01, l * 0.65], w: c.w * 0.96, h: c.h * 0.98 },
      { at: [0, c.y + 0.025, l * 0.9], w: c.w, h: c.h },
      { at: [0, s.y + 0.006, l], w: c.w * 0.95, h: c.h * 0.84 },
      { at: [0, s.y + 0.04, l * 1.3], w: 0.05, h: 0.046 },
    ],
    { sides, square: 2.3, ends: ["open", "open"] },
  );
  fluted(gi, sides, (y) => (y < w.y ? 0.065 * Math.min(1, (w.y - y) / 0.07) : 0));
  k.add(gi, byCell(sides, (j) => (j === 0 ? WRAP : CLOTH)));

  // Crossed gi V-lapels with crisp folded seam.
  for (const e of [1, -1]) {
    k.add(
      sheet(
        [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): V3[] => {
          const at = (o: number): V3 => {
            const x = e * (0.052 - t * 0.092) + e * o;
            const y = s.y + 0.026 - t * (s.y - w.y + 0.01);
            return [x, y, l * (1 - t) + 0.006 + (t < 0.2 ? 0.045 : c.h * (1.02 - t * 0.16)) * Math.sqrt(Math.max(0.1, 1 - (x / c.w) ** 2)) + (e > 0 ? 0.003 : 0)];
          };
          return e > 0 ? [at(-0.013), at(0.013)] : [at(0.013), at(-0.013)];
        }),
        0.0045,
      ),
      WRAP,
    );
  }

  // Wide wrapped obi belt & inner wrap cord.
  band(k, w.y + 0.002, [w.w * 1.08, w.h * 1.12], 0.025, DARK, 0, 28);
  band(k, w.y + 0.002, [w.w * 1.12, w.h * 1.16], 0.007, WRAP, 0, 28);

  // Shinobi kunai pouch on right hip (with protruding kunai ring!) + scroll tube behind waist.
  k.group({ x: -w.w * 1.14, y: w.y - 0.024, z: w.h * 0.55, ry: -1.1 }, () => {
    k.add(
      sweep(
        [
          { at: [0, -0.024, 0], w: 0.019, h: 0.011 },
          { at: [0, 0.016, 0], w: 0.02, h: 0.012 },
        ],
        { sides: 14, square: 3, ends: [0.003, 0.002] },
      ),
      DARK_LEATHER,
    );
    k.add(plate([[-0.018, 0.014], [-0.015, -0.006], [0, -0.012], [0.015, -0.006], [0.018, 0.014]], 0.004), DARK, { z: 0.012 });
    k.add(shape.gem(0.0045), GOLD, { y: -0.008, z: 0.016, shine: 0.85 });
    k.add(shape.ring(0.0065, 0.0018), STEEL, { x: 0.008, y: 0.022, shine: 0.85 });
  });
  k.group({ x: -w.w * 0.72, y: w.y - 0.01, z: -w.h * 1.15, rz: 0.25 }, () => {
    k.add(lathe([[0.013, -0.048], [0.014, 0.048]], 16), CRIMSON, { rz: HALF });
    both((e) => k.add(lathe([[0.015, -0.008], [0.016, 0.008]], 16), GOLD, { x: e * 0.044, rz: HALF, shine: 0.85 }));
  });
}

function buildChestKit(k: Kit, m: Measures, banner: number, trunkAngle: number): void {
  const { shoulder: s, chest: c, waist: w } = m;
  // Two-loop coiled pleated owner-colour muffler scarf wrapped around the neck & shoulders.
  const scarf = sweep(
    smooth(
      [
        { at: [0, s.y - 0.022, 0.034], w: 0.072, h: 0.072 },
        { at: [0, s.y - 0.004, 0.032], w: 0.095, h: 0.093 },
        { at: [0, s.y + 0.026, 0.03], w: 0.091, h: 0.089 },
        { at: [0, s.y + 0.046, 0.028], w: 0.068, h: 0.066 },
      ],
      14,
    ),
    { sides: 34, ends: ["open", "open"] },
  );
  fluted(scarf, 34, () => 0.06, 0.031);
  k.add(scarf, (_x, _y, z) => (z > 0.03 ? shade(banner, 1.08) : banner));

  // Streaming twin owner-colour scarf tails (`part("tail")`) with monotonic steps so gold border never folds over itself!
  k.part("tail", [0.03, s.y + 0.035, -0.07], () => {
    k.soft(
      (_x, _y, z) => (-0.06 - z) / 0.16,
      () => {
        const tSteps = [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.89, 1];
        const nRows = tSteps.length - 1;
        const aCols = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1];
        for (const [x, dy, long] of [[0.075, 0.03, 0.27], [-0.02, -0.035, 0.2]] as const) {
          const row = (t: number): V3[] => {
            const y = s.y + 0.036 + dy * t + Math.sin(t * 5.2) * 0.026;
            const width = 0.022 + t * 0.019;
            // Swallowtail notch stays strictly behind the previous row (`0.11 * 0.2 = 0.022 > 0.012`).
            const notch = t ** 3 * (1 - Math.abs(aCols[3]!)) * 0.012;
            return aCols.map((a) => [
              0.02 + x * t + a * width * 0.55,
              y + a * width,
              -0.068 - t * long + (1 - Math.abs(a)) * t ** 3 * 0.014 + notch * 0,
            ]);
          };
          k.add(
            sheet(tSteps.map(row), 0.005),
            byCell(aCols.length - 1, (j) => ((j % nRows) === nRows - 1 ? GOLD : banner)),
          );
        }
      },
    );
  });

  // Five-lame laced shinobi shoulder guards (sode) with vertical silk cords & gold studs.
  both((e) => {
    k.group({ x: e * s.x * 1.02, y: s.y + 0.014, z: 0.035, rz: -e * 0.42 }, () => {
      for (let i = 4; i >= 0; i--) {
        const yOff = -0.015 * i;
        k.add(
          sweep(
            [
              { at: [0, -0.02 + yOff, 0], w: 0.056 - i * 0.001, h: 0.062 },
              { at: [0, -0.014 + yOff, 0], w: 0.055 - i * 0.001, h: 0.061 },
              { at: [0, 0.002 + yOff, 0], w: 0.051, h: 0.056 },
              { at: [0, 0.014 + yOff, 0], w: 0.034, h: 0.038 },
            ],
            { sides: 20, ends: ["open", 0.006] },
          ),
          (_x, y) => (y < -0.0135 + yOff ? GOLD : i === 1 || i === 3 ? banner : DARK),
          { crisp: true, shine: 0.35 },
        );
        for (let r = 0; r < 6; r++) {
          const a = (r / 6) * Math.PI * 2;
          k.add(new SphereGeometry(0.0032, 5, 4), GOLD, { x: Math.cos(a) * 0.053, y: -0.006 + yOff, z: Math.sin(a) * 0.058, shine: 0.88 });
        }
      }
      // Vertical silk lacing cords running down front & back of the sode.
      for (const a of [-0.5, 0.5, Math.PI - 0.5, Math.PI + 0.5]) {
        k.add(
          sweep(
            [
              { at: [Math.sin(a) * 0.055, 0.006, Math.cos(a) * 0.061], w: 0.0032 },
              { at: [Math.sin(a) * 0.053, -0.075, Math.cos(a) * 0.061], w: 0.0032 },
            ],
            { sides: 6, ends: [0.002, 0.002] },
          ),
          banner,
        );
      }
    });
  });

  // Owner-colour sash & crisp straight-bordered front tails + twin scabbards + shuriken chest harness.
  k.group({ ry: trunkAngle }, () => {
    band(k, w.y + 0.002, [w.w * 1.14, w.h * 1.18], 0.018, banner, 0, 28);
    for (const [x, long] of [[0.03, 0.15], [0.052, 0.12]] as const) {
      const tSteps = [1, 0.89, 0.72, 0.5, 0.25, 0];
      const nRows = tSteps.length - 1;
      const aCols = [-1, -0.5, 0, 0.5, 1];
      k.add(
        sheet(
          tSteps.map((t): V3[] =>
            aCols.map((a) => [
              x + t * 0.022 + a * (0.013 + t * 0.009),
              // Monotonic y (notch depth 0.006 < step 0.0132) so row 0 never folds behind row 1!
              w.y - t * long + Math.abs(a) * t ** 3 * 0.006,
              w.h * 1.24 + t * 0.045 + (a === 0 ? 0.006 * t : 0),
            ]),
          ),
          0.005,
        ),
        byCell(aCols.length - 1, (j) => ((j % nRows) === 0 ? GOLD : banner)),
      );
    }

    // Twin crossed lacquered scabbards behind the back with sageo cord wraps, gold fittings & sheathed katana hilt.
    for (const lean of [0.75, -0.75]) {
      k.group({ x: 0.01, y: c.y + 0.015, z: -c.h - 0.018 - (lean < 0 ? 0.022 : 0), rz: lean }, () => {
        k.add(
          sweep(
            [
              { at: [0, -0.19, 0], w: 0.0155, h: 0.0105 },
              { at: [0, 0.13, 0], w: 0.0175, h: 0.012 },
            ],
            { sides: 18, ends: [0.006, 0] },
          ),
          DARK_LEATHER,
          { shine: 0.3 },
        );
        // Cord-wrapped sageo band around middle of scabbard.
        for (const sy of [0.04, 0.056, 0.072]) {
          k.add(sweep([{ at: [0, sy - 0.005, 0], w: 0.0185, h: 0.013 }, { at: [0, sy + 0.005, 0], w: 0.0185, h: 0.013 }], { sides: 14, ends: ["open", "open"] }), CRIMSON);
        }
        if (lean < 0) {
          k.add(shape.box(0.044, 0.009, 0.044), GOLD, { y: 0.133, shine: 0.85 });
          for (let i = 0; i < 8; i++) {
            k.add(lathe([[0.011, 0], [0.0135, 0.0052], [0.011, 0.0105]], 14, { ends: ["open", "open"] }), i % 2 ? WRAP : CRIMSON, { y: 0.14 + i * 0.0105 });
          }
          k.add(lathe([[0.012, 0], [0.015, 0.006], [0.013, 0.012]], 14), GOLD, { y: 0.224, shine: 0.85 });
        }
        for (const y of [-0.187, 0.118]) {
          k.add(
            sweep(
              [
                { at: [0, y - 0.01, 0], w: 0.0195, h: 0.0145 },
                { at: [0, y + 0.012, 0], w: 0.0195, h: 0.0145 },
              ],
              { sides: 18, ends: [0.003, 0] },
            ),
            GOLD,
            { shine: 0.85 },
          );
        }
      });
    }

    // Diagonal leather chest strap with throwing shuriken & gold medallion clasp.
    k.add(
      sheet(
        [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): V3[] =>
          [-0.013, 0.013].map((o): V3 => {
            const x = -0.075 + t * 0.15;
            return [x, s.y + 0.01 - t * 0.115 + o, (c.h + 0.012) * Math.sqrt(Math.max(0.05, 1 - (x / (c.w * 1.25)) ** 2))];
          }),
        ).reverse(),
        0.005,
      ),
      0x8a5c38,
    );
    k.add(lathe([[0.018, 0], [0.014, 0.009]], 18), GOLD, { y: c.y - 0.005, z: c.h + 0.016, rx: HALF, shine: 0.88 });
    for (const [sx, sy] of [[-0.045, s.y - 0.015], [0.042, s.y - 0.08]] as const) {
      const sz = (c.h + 0.02) * Math.sqrt(Math.max(0.05, 1 - (sx / (c.w * 1.25)) ** 2));
      k.group({ x: sx, y: sy, z: sz, ry: sx * 3.5 }, () => {
        for (let r = 0; r < 4; r++) {
          k.add(shape.cone(0.004, 0.014, 4), STEEL, { x: Math.cos((r * Math.PI) / 2) * 0.008, y: Math.sin((r * Math.PI) / 2) * 0.008, rz: (r * Math.PI) / 2 - HALF, shine: 0.9 });
        }
      });
    }
  });
}

function buildHandAndWraps(k: Kit, m: Measures, at: V3, from: V3, side: 1 | -1): void {
  const on = along(at, from);
  // 9 overlapping cloth forearm wraps (tekko/kyahan).
  for (let i = 0; i < 9; i++) {
    k.add(
      sweep(
        [
          { at: on(0.28 + i * 0.075), w: (0.0275 + i * 0.0014) * m.arm },
          { at: on(0.345 + i * 0.075), w: (0.0315 + i * 0.0014) * m.arm },
        ],
        { sides: 18, ends: ["open", "open"] },
      ),
      i % 2 ? WRAP : WRAP_DARK,
    );
  }
  k.add(
    sweep(
      [
        { at: on(0.28), w: 0.03 * m.arm },
        { at: on(0.02), w: 0.0285 * m.arm },
      ],
      { sides: 18, ends: ["open", 0.004] },
    ),
    CLOTH,
  );
  // Armored dark tekko hand guard plate with gold stud over back of wrist.
  k.add(dome(oval(0.021, 0.027, 14), 0.007, 0.005, 1), DARK, { x: on(0.16)[0], y: on(0.16)[1], z: on(0.16)[2] + 0.012, shine: 0.35 });
  k.add(shape.gem(0.0038), GOLD, { x: on(0.16)[0], y: on(0.16)[1], z: on(0.16)[2] + 0.018, shine: 0.85 });

  if (side > 0) {
    openHand(k, SKIN, at, from, { size: 0.032, palm: [-1, 0.15, 0], way: [-0.1, 0.95, 0.35], curl: 0.1, side: 1 });
  } else {
    openHand(k, SKIN, at, from, { size: 0.032, palm: [1, 0, 0.2], way: [0, 0.3, 1], curl: 1.15, side: -1 });
  }
}

function buildFootAndWraps(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const at = (t: number, back = 0): V3 => [ankle[0] + (knee[0] - ankle[0]) * t, ankle[1] + (knee[1] - ankle[1]) * t, ankle[2] + (knee[2] - ankle[2]) * t - back];
  const w = 0.027 * m.leg * 0.9;
  // Shinobi split-toe tabi boots & dark leggings.
  k.add(
    sweep(
      smooth(
        [
          { at: at(-0.15), w: w * 0.95 },
          { at: at(0.12), w },
          { at: at(0.55, 0.005), w: w * 1.32 },
          { at: at(0.8), w: w * 1.34 },
        ],
        10,
      ),
      { sides: 20, ends: ["open", 0] },
    ),
    DARK,
  );
  k.group({ x: ankle[0], y: 0, z: ankle[2], ry: Math.sign(ankle[0]) * 0.26, s: m.unit }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.022, -0.034], w: 0.022 * 0.9, h: 0.021 },
            { at: [0, 0.028, 0.004], w: 0.029 * 0.9, h: 0.028 },
            { at: [0, 0.019, 0.044], w: 0.028 * 0.9, h: 0.019 },
            { at: [0, 0.013, 0.068], w: 0.015 * 0.9, h: 0.011 },
          ],
          10,
        ),
        { sides: 18, ends: [0.008, 0.008], square: 2.6 },
      ),
      shade(DARK, 0.88),
    );
    k.add(shape.box(0.034 * 0.9, 0.014, 0.022), shade(DARK, 0.7), { y: 0.008, z: -0.03 });
  });

  // 8 overlapping shin cloth wrap bands (kyahan) + front shin splint plate (suneate).
  const on = along(ankle, knee);
  for (let i = 0; i < 8; i++) {
    k.add(
      sweep(
        [
          { at: on(0.08 + i * 0.09), w: (0.029 + i * 0.0015) * m.leg },
          { at: on(0.155 + i * 0.09), w: (0.034 + i * 0.0015) * m.leg },
        ],
        { sides: 18, ends: ["open", "open"] },
      ),
      i % 2 ? WRAP : WRAP_DARK,
    );
  }
  k.add(
    sweep(
      [
        { at: at(0.18, -0.028), w: 0.011, h: 0.005 },
        { at: at(0.55, -0.032), w: 0.013, h: 0.006 },
        { at: at(0.76, -0.03), w: 0.011, h: 0.005 },
      ],
      { sides: 8, ends: [0.002, 0.002] },
    ),
    DARK,
    { shine: 0.45 },
  );

  // Sculpted armored knee guard with gold rivets.
  k.add(dome(oval(0.031, 0.033, 16), 0.014, 0.01, 2), DARK, { x: knee[0], y: knee[1], z: knee[2] + 0.02, rx: -0.2, shine: 0.4 });
  k.add(shape.gem(0.0048), GOLD, { x: knee[0], y: knee[1], z: knee[2] + 0.034, shine: 0.85 });
}

function buildWeapon(k: Kit): void {
  // Straight single-edged ninjato raised over the head with bevelled hamon edge, pierced square tsuba & diamond grip.
  k.group({ rx: 0.95, rz: -0.32 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.03, 0], w: 0.0068, h: 0.018 },
            { at: [0, 0.18, 0.002], w: 0.0065, h: 0.0175 },
            { at: [0, 0.35, 0.004], w: 0.006, h: 0.0165 },
            { at: [0, 0.402, 0.014], w: 0.002, h: 0.003 },
          ],
          14,
        ),
        { sides: 10, ends: [0, 0.002] },
      ),
      (_x, _y, z) => (z > 0.004 ? 0xe6edf5 : 0xc0cad6),
      { facet: true, shine: 0.95 },
    );
    k.add(shape.box(0.015, 0.014, 0.038), GOLD, { y: 0.042, shine: 0.88 });
    k.add(shape.box(0.052, 0.011, 0.052), GOLD, { y: 0.034, shine: 0.88 });
    k.add(shape.box(0.042, 0.013, 0.042), DARK, { y: 0.034, shine: 0.4 });
    for (let i = 0; i < 8; i++) {
      k.add(lathe([[0.012, 0], [0.015, 0.0052], [0.012, 0.0105]], 14, { ends: ["open", "open"] }), i % 2 ? WRAP : CRIMSON, { y: -0.055 + i * 0.0105 });
    }
    k.add(lathe([[0.013, 0], [0.017, 0.007], [0.015, 0.015]], 16), GOLD, { y: -0.068, shine: 0.88 });
  });
}

function buildJin(k: Kit, banner: number): void {
  const m = M;
  const reach = m.upper + m.fore;
  const feet = {
    L: { x: 0.105, z: 0.1, knee: [0.45, 0, 1] as V3 },
    R: { x: -0.12, z: -0.07, knee: [-0.7, 0, 1] as V3 },
  };
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], TWIST);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -TWIST);
  const hintL = turned(STANCE.elbowL, -TWIST);

  // Poised crouched legs with pleated baggy hakama trousers.
  both((side) => {
    const foot = side > 0 ? feet.L : feet.R;
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const { mid, end } = elbow(hip, [foot.x, 0.04 * m.unit, foot.z], m.thigh, m.shin, foot.knee);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      const thighG = sweep(
        smooth(
          [
            { at: lerp(hip, mid, 0), w: 0.054 },
            { at: lerp(hip, mid, 0.45), w: 0.059 },
            { at: lerp(hip, mid, 0.95), w: 0.046 },
          ],
          12,
        ),
        { sides: 26, ends: ["open", 0.015 * m.leg] },
      );
      fluted(thighG, 26, () => 0.045);
      k.add(thighG, (_x, y) => (y < mid[1] + 0.03 ? CLOTH_DARK : CLOTH));
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFootAndWraps(k, m, end, mid));
    });
  });

  // Chest -> tail (scarf), head, armR -> foreR -> weapon, armL -> foreL.
  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: TWIST }, () => {
      k.group({ z: m.lean ?? 0 }, () => buildChestKit(k, { ...m, shoulder: { ...m.shoulder, z: 0 } }, banner, -TWIST * 0.3));
      k.group({ ry: -TWIST }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: (h: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const armG = sweep(
                smooth(
                  [
                    { at: lerp(shoulder, mid, -0.16), w: 0.029 * m.arm },
                    { at: lerp(shoulder, mid, 0.2), w: 0.0385 * m.arm },
                    { at: lerp(shoulder, mid, 0.86), w: 0.03 * m.arm },
                    { at: lerp(mid, end, 0.15), w: 0.0305 * m.arm },
                    { at: lerp(mid, end, 0.42), w: 0.0315 * m.arm },
                    { at: lerp(mid, end, 0.82), w: 0.024 * m.arm },
                  ],
                  16,
                ),
                { sides: 24, ends: [0.014 * m.arm, "open"] },
              );
              fluted(armG, 24, () => 0.025);
              k.add(armG, CLOTH);
            });
            buildHandAndWraps(k, m, end, mid, side);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, hintR, (hand) => {
        k.part("weapon", hand, () => k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -TWIST, s: m.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });
}

export const jin: Finished = {
  gait: ORD.gait,
  build: (k, banner) => buildJin(k, banner),
};

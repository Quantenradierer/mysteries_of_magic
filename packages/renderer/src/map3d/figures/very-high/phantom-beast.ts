// Very-high-detail Phantom Beast (~8x geometric resolution): ethereal blue-light horned predator
// with 64-sided sculpted feline musculature, 38-sided ribbed sweeping solid horns and 18-sided
// temple hornlets, luminous white eyes beneath sculpted brows, interlocking solid fangs,
// 38-sided segmented clawed paws, trailing 22-sided elbow/hock flame wisps, and roaring
// cold-fire mane and tail.
import { SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { both } from "../soldier";
import { blend, flow, type Knot } from "../sorcery";

const PALE = 0xe2f1ff;
const LIGHT = 0xa3cbf6;
const BLUE = 0x5f93e2;
const DARK = 0x2c55a6;

const hide: Paint = (_x, y, _z, n) => blend(DARK, blend(BLUE, LIGHT, n.y * 0.9), 0.35 + y * 1.1);

/** A curling S-curved tongue of cold spectral flame through 5 points with tapered tip. */
function wisp(k: Kit, a: V3, b: V3, c: V3, w: number, solid = 0.5, curl: V3 = [0, 0.025, 0]): void {
  const mid1: V3 = [a[0] * 0.6 + b[0] * 0.4 + curl[0] * 0.5, a[1] * 0.6 + b[1] * 0.4 + curl[1] * 0.5, a[2] * 0.6 + b[2] * 0.4 + curl[2] * 0.5];
  const mid2: V3 = [b[0] * 0.45 + c[0] * 0.55 - curl[0] * 0.45, b[1] * 0.45 + c[1] * 0.55 + curl[1] * 0.35, b[2] * 0.45 + c[2] * 0.55 - curl[2] * 0.45];
  const knots: Knot[] = [
    [...a, w],
    [...mid1, w * 0.94],
    [...b, w * 0.78],
    [...mid2, w * 0.44],
    [...c, 0.002],
  ];
  k.add(
    sweep(flow(knots, 32), { sides: 22, ends: [w * 0.38, 0.001] }),
    (_x, _y, z) => blend(PALE, LIGHT, (a[2] - z) * 4.5),
    { solid },
  );
}

/** Articulated translucent paw with 3 sculpted toes, curved solid claws, and inner dewclaw. */
function paw(k: Kit, x: number, z: number, size: number, side: 1 | -1): void {
  k.group({ x, z, s: size }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.05, -0.05], w: 0.052, h: 0.046 },
            { at: [0, 0.05, 0.02], w: 0.07, h: 0.052 },
            { at: [0, 0.035, 0.082], w: 0.066, h: 0.035 },
          ],
          12,
        ),
        { sides: 38, ends: ["open", 0.015], square: 2.6 },
      ),
      BLUE,
    );
    for (const i of [-1, 0, 1]) {
      const tx = i * 0.043;
      k.add(
        sweep(
          smooth(
            [
              { at: [tx * 0.85, 0.034, 0.075], w: 0.019, h: 0.018 },
              { at: [tx * 1.05, 0.024, 0.112], w: 0.016, h: 0.015 },
            ],
            6,
          ),
          { sides: 20, ends: ["open", 0.005] },
        ),
        LIGHT,
        { solid: 0.62 },
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [tx * 1.05, 0.024, 0.106], w: 0.0145 },
              { at: [tx * 1.1, 0.022, 0.134], w: 0.0095 },
              { at: [tx * 1.15, 0.002, 0.158], w: 0.0012 },
            ],
            8,
          ),
          { sides: 18, ends: ["open", 0.001] },
        ),
        PALE,
        { solid: 0.94, shine: 0.3 },
      );
    }
    k.add(
      sweep(
        smooth(
          [
            { at: [-side * 0.055, 0.042, 0.01], w: 0.012 },
            { at: [-side * 0.074, 0.034, 0.034], w: 0.006 },
            { at: [-side * 0.078, 0.016, 0.048], w: 0.0012 },
          ],
          8,
        ),
        { sides: 16, ends: ["open", 0.001] },
      ),
      PALE,
      { solid: 0.88 },
    );
  });
}

function build(k: Kit): void {
  const trunk: Knot[] = [
    [0, 0.5, -0.4, 0.072, 0.082],
    [0, 0.505, -0.34, 0.128, 0.148],
    [0, 0.49, -0.2, 0.122, 0.132],
    [0, 0.505, -0.04, 0.154, 0.174],
    [0, 0.565, 0.12, 0.19, 0.23],
    [0, 0.6, 0.24, 0.158, 0.194],
  ];
  k.add(sweep(flow(trunk, 64), { sides: 64, ends: [0.03, 0.03] }), hide);

  both((s) => {
    const f = s > 0;
    // Pillar-like forelegs with muscled shoulders & elbow/fetlock flame wisps.
    k.part(f ? "legL" : "legR", [s * 0.13, 0.52, 0.14], () => {
      k.add(
        sweep(
          flow(
            [
              [s * 0.11, 0.6, 0.13, 0.076, 0.112],
              [s * 0.15, 0.48, 0.15, 0.087, 0.107],
              [s * 0.155, 0.36, 0.17, 0.064, 0.072],
              [s * 0.155, 0.27, 0.17, 0.056, 0.06],
            ],
            32,
          ),
          { sides: 44, ends: ["open", 0.02] },
        ),
        hide,
      );
      wisp(k, [s * 0.16, 0.31, 0.12], [s * 0.18, 0.35, 0.05], [s * 0.19, 0.42, -0.01], 0.02, 0.35, [s * 0.01, 0.02, 0]);
      k.part(f ? "shinL" : "shinR", [s * 0.155, 0.28, 0.17], () => {
        k.add(
          sweep(
            flow(
              [
                [s * 0.155, 0.29, 0.17, 0.058],
                [s * 0.155, 0.17, 0.165, 0.056],
                [s * 0.155, 0.06, 0.155, 0.049],
              ],
              26,
            ),
            { sides: 40, ends: ["open", 0] },
          ),
          hide,
        );
        paw(k, s * 0.155, 0.17, 1.08, s);
        wisp(k, [s * 0.155, 0.13, 0.12], [s * 0.168, 0.165, 0.03], [s * 0.175, 0.25, -0.04], 0.027, 0.45, [s * 0.015, 0.02, 0]);
        wisp(k, [s * 0.155, 0.1, 0.125], [s * 0.175, 0.125, 0.06], [s * 0.185, 0.17, 0.0], 0.018, 0.32, [s * 0.01, -0.01, 0]);
      });
    });

    // Coiled-spring haunches + hocks + twin hock flame wisps.
    k.part(f ? "legBL" : "legBR", [s * 0.1, 0.5, -0.29], () => {
      k.add(
        sweep(
          flow(
            [
              [s * 0.085, 0.57, -0.3, 0.062, 0.092],
              [s * 0.12, 0.46, -0.27, 0.077, 0.117],
              [s * 0.13, 0.34, -0.22, 0.052, 0.067],
              [s * 0.13, 0.28, -0.23, 0.044, 0.05],
            ],
            32,
          ),
          { sides: 44, ends: ["open", 0.02] },
        ),
        hide,
      );
      k.part(f ? "shinBL" : "shinBR", [s * 0.13, 0.29, -0.23], () => {
        k.add(
          sweep(
            flow(
              [
                [s * 0.13, 0.3, -0.225, 0.045],
                [s * 0.13, 0.2, -0.33, 0.038],
                [s * 0.13, 0.06, -0.31, 0.038],
              ],
              28,
            ),
            { sides: 40, ends: ["open", 0] },
          ),
          hide,
        );
        paw(k, s * 0.13, -0.295, 0.92, s);
        wisp(k, [s * 0.13, 0.21, -0.34], [s * 0.138, 0.27, -0.42], [s * 0.145, 0.36, -0.48], 0.024, 0.45, [s * 0.015, 0.02, 0]);
        wisp(k, [s * 0.13, 0.18, -0.34], [s * 0.142, 0.22, -0.4], [s * 0.15, 0.27, -0.44], 0.016, 0.32, [s * 0.01, -0.01, 0]);
      });
    });
  });

  k.part("neck", [0, 0.62, 0.18], () => {
    k.soft(
      (_x, _y, z) => (z - 0.16) / 0.1,
      () =>
        k.add(
          sweep(
            flow(
              [
                [0, 0.61, 0.16, 0.152, 0.182],
                [0, 0.635, 0.29, 0.127, 0.152],
                [0, 0.62, 0.38, 0.102, 0.117],
              ],
              28,
            ),
            { sides: 48, ends: ["open", 0.02] },
          ),
          hide,
        ),
    );

    k.part("head", [0, 0.64, 0.33], () => {
      // Broad predatory wedge skull.
      k.add(
        sweep(
          flow(
            [
              [0, 0.635, 0.31, 0.086, 0.096],
              [0, 0.645, 0.38, 0.108, 0.102],
              [0, 0.61, 0.47, 0.084, 0.074],
              [0, 0.575, 0.555, 0.064, 0.052],
              [0, 0.56, 0.6, 0.049, 0.037],
            ],
            44,
          ),
          { sides: 52, ends: [0.02, 0.012], square: 2.4 },
        ),
        hide,
        { solid: 0.78 },
      );
      // Nose leather & subtle sculpted snout bridge.
      k.add(new SphereGeometry(0.028, 24, 18), DARK, { y: 0.585, z: 0.612, s: [1.3, 0.82, 0.72], solid: 0.92 });
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.648, 0.43], w: 0.018, h: 0.008 },
              { at: [0, 0.61, 0.53], w: 0.015, h: 0.007 },
              { at: [0, 0.59, 0.592], w: 0.012, h: 0.006 },
            ],
            12,
          ),
          { sides: 18, ends: [0.004, 0.004] },
        ),
        BLUE,
        { solid: 0.75 },
      );

      k.part("jaw", [0, 0.56, 0.4], () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.545, 0.38], w: 0.068, h: 0.037 },
                { at: [0, 0.512, 0.49], w: 0.053, h: 0.027 },
                { at: [0, 0.492, 0.582], w: 0.037, h: 0.019 },
              ],
              18,
            ),
            { sides: 32, ends: [0.01, 0.012] },
          ),
          BLUE,
          { solid: 0.75 },
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.54, 0.43], w: 0.026, h: 0.008 },
                { at: [0, 0.52, 0.52], w: 0.018, h: 0.006 },
                { at: [0, 0.508, 0.565], w: 0.009, h: 0.004 },
              ],
              10,
            ),
            { sides: 18 },
          ),
          LIGHT,
          { solid: 0.65 },
        );
        both((s) => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.032, 0.502, 0.568], w: 0.014 },
                  { at: [s * 0.032, 0.528, 0.571], w: 0.009 },
                  { at: [s * 0.03, 0.556, 0.568], w: 0.0015 },
                ],
                10,
              ),
              { sides: 16, ends: ["open", 0.001] },
            ),
            PALE,
            { solid: 1, shine: 0.2 },
          );
          for (const [z, h] of [[0.53, 0.026], [0.502, 0.022], [0.475, 0.018]] as const) {
            k.add(shape.cone(0.007, h, 10), PALE, { x: s * 0.04, y: 0.514 + h * 0.4, z, solid: 1 });
          }
        });
      });

      both((s) => {
        // Large luminous spectral white eyes beneath fierce dark brow ridges.
        k.add(new SphereGeometry(0.026, 26, 18), 0xffffff, { x: s * 0.071, y: 0.648, z: 0.465, rz: s * 0.45, s: [0.85, 0.78, 1.25], glow: true });
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.03, 0.665, 0.522], w: 0.013 },
                { at: [s * 0.076, 0.69, 0.46], w: 0.023 },
                { at: [s * 0.108, 0.702, 0.39], w: 0.013 },
              ],
              14,
            ),
            { sides: 20, ends: [0.005, 0.005] },
          ),
          DARK,
          { solid: 0.9 },
        );

        // Solid upper canine fangs + 3 premolars + 2 front incisors.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.04, 0.556, 0.59], w: 0.014 },
                { at: [s * 0.04, 0.526, 0.592], w: 0.0085 },
                { at: [s * 0.037, 0.495, 0.586], w: 0.0015 },
              ],
              10,
            ),
            { sides: 16, ends: ["open", 0.001] },
          ),
          PALE,
          { solid: 1, shine: 0.2 },
        );
        for (const [z, h] of [[0.555, 0.026], [0.525, 0.022], [0.495, 0.018]] as const) {
          k.add(shape.cone(0.0075, h, 10), PALE, { x: s * 0.052, y: 0.55 - h * 0.3, z, rx: Math.PI, solid: 1 });
        }
        k.add(shape.cone(0.006, 0.02, 10), PALE, { x: s * 0.016, y: 0.542, z: 0.608, rx: Math.PI, solid: 1 });

        // Solid ribbed sweeping horns + smaller secondary temple hornlets.
        const hornRings = flow(
          [
            [s * 0.06, 0.71, 0.4, 0.044],
            [s * 0.17, 0.765, 0.37, 0.043],
            [s * 0.255, 0.835, 0.42, 0.032],
            [s * 0.255, 0.925, 0.51, 0.018],
            [s * 0.215, 0.99, 0.58, 0.002],
          ],
          48,
        ).map((g, idx) => ({
          ...g,
          w: g.w * (idx > 0 && idx < 47 ? 1 + (idx % 2 ? 0.08 : -0.06) : 1),
        }));
        k.add(
          sweep(hornRings, { sides: 38, ends: ["open", 0.001] }),
          (x, y) => (Math.sin(Math.hypot(x, y - 0.6) * 95) > 0.3 ? LIGHT : 0xffffff),
          { solid: 1, shine: 0.35 },
        );
        // Temple brow hornlet curving back below main horn.
        k.add(
          sweep(
            flow(
              [
                [s * 0.088, 0.685, 0.38, 0.018],
                [s * 0.14, 0.715, 0.32, 0.012],
                [s * 0.172, 0.742, 0.255, 0.002],
              ],
              18,
            ),
            { sides: 18, ends: ["open", 0.001] },
          ),
          PALE,
          { solid: 0.96, shine: 0.3 },
        );

        // Swept-back pointed ears.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.085, 0.69, 0.35], w: 0.03, h: 0.015 },
                { at: [s * 0.132, 0.692, 0.29], w: 0.025, h: 0.013 },
                { at: [s * 0.165, 0.705, 0.225], w: 0.002 },
              ],
              12,
            ),
            { sides: 20, ends: [0, 0.001] },
          ),
          LIGHT,
          { solid: 0.72 },
        );
      });
    });

    // Dense roaring multi-layered cold-flame mane blowing back from neck & cheeks.
    for (const [x, y, z, r, l, sld, crl] of [
      [0, 0.74, 0.35, 0.052, 1.05, 0.62, [0, 0.03, 0]],
      [0.04, 0.732, 0.34, 0.046, 0.98, 0.56, [0.015, 0.025, 0]],
      [0.078, 0.71, 0.33, 0.046, 0.92, 0.52, [0.02, 0.02, 0]],
      [0.105, 0.675, 0.33, 0.042, 0.88, 0.48, [0.022, 0.018, 0]],
      [0.122, 0.64, 0.33, 0.045, 0.84, 0.5, [0.025, 0.015, 0]],
      [0.118, 0.56, 0.32, 0.042, 0.72, 0.45, [0.02, 0.01, 0]],
      [0.065, 0.505, 0.33, 0.042, 0.64, 0.42, [0.015, -0.01, 0]],
      [0, 0.71, 0.28, 0.044, 0.95, 0.42, [0, 0.04, 0]],
      [0.065, 0.685, 0.27, 0.038, 0.86, 0.38, [0.02, 0.03, 0]],
      [0.105, 0.63, 0.26, 0.036, 0.78, 0.35, [0.022, 0.02, 0]],
    ] as const) {
      for (const s of x === 0 ? [1] : [-1, 1]) {
        wisp(k, [s * x, y, z], [s * (x + 0.05), y + 0.075 * l, z - 0.11], [s * (x + 0.05), y + 0.13 * l, z - 0.28 * l], r, sld, [s * crl[0], crl[1], crl[2]]);
      }
    }
  });

  // Layered shoulder & spine mane wisps streaming backward like smoke.
  for (const [x, y, z, r, l, sld] of [
    [0, 0.775, 0.17, 0.062, 1.04, 0.6],
    [0.042, 0.768, 0.145, 0.052, 1.0, 0.54],
    [0.085, 0.755, 0.12, 0.052, 0.98, 0.5],
    [0.125, 0.72, 0.12, 0.048, 0.94, 0.48],
    [0.152, 0.68, 0.12, 0.048, 0.9, 0.46],
    [0.15, 0.61, 0.11, 0.042, 0.78, 0.4],
    [0, 0.735, 0.05, 0.054, 0.92, 0.52],
    [0.05, 0.72, 0.03, 0.044, 0.85, 0.45],
    [0, 0.7, -0.05, 0.048, 0.8, 0.48],
    [0.04, 0.68, -0.07, 0.036, 0.7, 0.38],
    [0, 0.64, -0.15, 0.038, 0.64, 0.44],
    [0, 0.585, -0.26, 0.032, 0.54, 0.38],
  ] as const) {
    for (const s of x === 0 ? [1] : [-1, 1]) {
      wisp(k, [s * x, y, z], [s * (x + 0.02), y + 0.092 * l, z - 0.095], [s * (x + 0.02), y + 0.138 * l, z - 0.27 * l], r, sld, [s * 0.015, 0.025, 0]);
    }
  }

  k.part("tail", [0, 0.53, -0.4], () => {
    k.soft(
      (_x, _y, z) => (-0.36 - z) / 0.08,
      () => {
        k.add(
          sweep(
            flow(
              [
                [0, 0.53, -0.37, 0.047],
                [0, 0.56, -0.46, 0.037],
                [0, 0.63, -0.55, 0.04],
              ],
              30,
            ),
            { sides: 38, ends: ["open", 0.02] },
          ),
          LIGHT,
          { solid: 0.48 },
        );
      },
    );
    k.part("tailEnd", [0, 0.6, -0.52], () => {
      // Swirling multi-plume spectral flame tail.
      wisp(k, [0, 0.62, -0.53], [0, 0.72, -0.6], [0, 0.88, -0.6], 0.052, 0.45, [0, 0.03, 0.02]);
      wisp(k, [0, 0.62, -0.53], [0, 0.69, -0.64], [0, 0.8, -0.71], 0.042, 0.34, [0, 0.02, -0.02]);
      both((s) => {
        wisp(k, [s * 0.015, 0.61, -0.53], [s * 0.05, 0.675, -0.62], [s * 0.055, 0.76, -0.71], 0.038, 0.38, [s * 0.02, 0.02, 0]);
        wisp(k, [s * 0.018, 0.605, -0.535], [s * 0.065, 0.64, -0.6], [s * 0.075, 0.69, -0.67], 0.026, 0.28, [s * 0.025, 0.01, 0]);
      });
    });
  });
}

const BASE = finished("phantom-beast")!;

export const phantomBeast: Finished = {
  gait: BASE.gait,
  plain: BASE.plain,
  wide: BASE.wide,
  ghost: BASE.ghost,
  build,
};

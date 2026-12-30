// Very-high-detail Hell Hounds: heavy smooth-haired mastiff with 52-sided sculpted musculature,
// volcanic crusted magma fissures across trunk and haunches, 56-sided riveted spiked iron collar with
// throat ring, wrinkled mastiff brow and muzzle pads, glowing ember nostrils, full snarling dentition,
// 11x9 rounded folded ears, 4-toed clawed paws with tendon detail, and lush multi-layered spinal and tail flames.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { EMBER, FLAME, mix, ring, skin, tongue } from "../chaos";
import type { Finished } from "../finished";
import { both, shade } from "../soldier";

const ORDINARY = finished("hell-hounds")!;
const TAU = Math.PI * 2;
const COAT = 0x604644;
const DARK = 0x3d2b2b;
const TAN = 0x9a4a2c;
const IRON = 0x8d949e;
const IRON_DARK = 0x5c626c;
const TOOTH = 0xf7efdc;
const HALF = Math.PI / 2;

const TRUNK: readonly Ring[] = [
  ring(0, 0.375, -0.255, 0.056, 0.06),
  ring(0, 0.385, -0.2, 0.09, 0.09),
  ring(0, 0.395, -0.09, 0.08, 0.075),
  ring(0, 0.38, 0.03, 0.099, 0.102),
  ring(0, 0.385, 0.13, 0.113, 0.122),
  ring(0, 0.415, 0.2, 0.086, 0.1),
];

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const coat = (_x: number, _y: number, _z: number, n: { y: number }): number =>
  n.y > 0 ? mix(COAT, DARK, n.y * 1.2) : mix(COAT, 0x8a4430, -n.y * 0.9 - 0.2);

/** A curved claw or tooth with root shading and smooth taper. */
function claw(k: Kit, base: V3, tip: V3, w: number, sides = 14): void {
  const mid = lerp(base, tip, 0.55);
  k.add(
    sweep(
      smooth(
        [
          { at: base, w },
          { at: [mid[0] * 1.02, mid[1], mid[2] + 0.002], w: w * 0.65 },
          { at: tip, w: w * 0.08 },
        ],
        6,
      ),
      { sides, ends: ["open", 0.001], side: [1, 0, 0] },
    ),
    (_x, y) => (Math.abs(y - base[1]) < Math.abs(tip[1] - base[1]) * 0.25 ? 0xd9c6a4 : TOOTH),
    { shine: 0.38 },
  );
}

/** A glowing magma fissure tapering cleanly into the cracked dark hide. */
function magmaCrack(k: Kit, pts: readonly V3[], w: number): void {
  const line = smooth(
    pts.map((at, i) => {
      const t = i / (pts.length - 1);
      const end = Math.sin(t * Math.PI);
      return { at, w: w * (0.22 + 0.78 * end) };
    }),
    pts.length * 10,
  );
  k.add(sweep(line, { sides: 18, ends: [0.001, 0.001] }), (_x, y, z) => (y > 0.375 || z > 0.04 ? 0xffc640 : EMBER), { glow: true });
}

function buildLeg(k: Kit, s: 1 | -1, front: boolean): void {
  const at = ([x, y, z]: V3): V3 => [s * x, y, z];
  const top = at(front ? [0.084, 0.36, 0.13] : [0.066, 0.365, -0.185]);
  const knee = at(front ? [0.092, 0.205, 0.105] : [0.084, 0.225, -0.125]);
  const hock = front ? undefined : at([0.082, 0.125, -0.23]);
  const paw = at(front ? [0.094, 0.026, 0.135] : [0.084, 0.026, -0.19]);
  const [a, b, c] = front ? [0.05, 0.034, 0.027] : [0.058, 0.036, 0.024];
  const f = front ? 0.04 : 0.037;
  const sock = (_x: number, y: number): number => mix(TAN, COAT, (y - 0.06) * 11);
  const names = front
    ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const)
    : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], top, () => {
    const mid = lerp(top, knee, 0.54);
    const back = front ? 0 : a * 0.12;
    k.add(
      sweep(
        smooth(
          [
            { at: [top[0] - s * a * 0.18, top[1] + a * 0.95, top[2] - back], w: a * 0.44, h: a * 0.74 },
            { at: [top[0], top[1] - a * 0.06, top[2] - back * 0.5], w: a * 0.98, h: a * (front ? 1.26 : 1.54) },
            { at: [mid[0] + s * 0.004, mid[1], mid[2]], w: b * 1.18, h: b * (front ? 1.38 : 1.74) },
            { at: lerp(top, knee, 0.84), w: b * 1.0, h: b * 1.18 },
            { at: knee, w: b * 0.88, h: b * 1.04 },
          ],
          32,
        ),
        { sides: 48, ends: [a * 0.2, b * 0.3] },
      ),
      coat,
      { shine: 0.12 },
    );

    if (front) {
      magmaCrack(
        k,
        [
          [top[0] + s * 0.044, top[1] - 0.015, top[2] + 0.014],
          [mid[0] + s * 0.042, mid[1] + 0.02, mid[2] - 0.004],
          [mid[0] + s * 0.038, mid[1] - 0.022, mid[2] + 0.014],
        ],
        0.0062,
      );
    } else {
      magmaCrack(
        k,
        [
          [top[0] + s * 0.05, top[1] + 0.008, top[2] - 0.008],
          [mid[0] + s * 0.048, mid[1] + 0.022, mid[2] + 0.018],
          [mid[0] + s * 0.042, mid[1] - 0.018, mid[2] - 0.012],
        ],
        0.0062,
      );
    }

    k.add(new SphereGeometry(b * 0.96, 22, 16), COAT, { x: knee[0], y: knee[1], z: knee[2], s: [0.92, 1.02, 1.05] });

    k.part(names[1], knee, () => {
      const ankle: V3 = [paw[0], paw[1] + f * 0.75, paw[2] - f * 0.35];
      const lowerRings = hock
        ? smooth(
            [
              { at: knee, w: b * 0.86, h: b * 1.02 },
              { at: lerp(knee, hock, 0.45), w: b * 0.8, h: b * 1.1 },
              { at: hock, w: c * 0.78, h: c * 1.24 },
              { at: lerp(hock, ankle, 0.55), w: c * 0.84, h: c * 0.95 },
              { at: ankle, w: c * 0.98 },
            ],
            28,
          )
        : smooth(
            [
              { at: knee, w: b * 0.86, h: b * 1.02 },
              { at: lerp(knee, ankle, 0.32), w: b * 0.88, h: b * 1.08 },
              { at: lerp(knee, ankle, 0.74), w: c * 0.8, h: c * 0.9 },
              { at: ankle, w: c * 0.98 },
            ],
            26,
          );
      k.add(sweep(lowerRings, { sides: 40, ends: ["open", "open"] }), sock, { shine: 0.1 });
      if (hock) k.add(new SphereGeometry(c * 0.92, 18, 14), DARK, { x: hock[0], y: hock[1], z: hock[2] - 0.004 });
      k.add(new SphereGeometry(f * 0.28, 14, 10), DARK, { x: ankle[0], y: ankle[1] + f * 0.22, z: ankle[2] - f * 0.42 });
      k.add(shape.cone(f * 0.11, f * 0.32, 12), 0x221818, { x: ankle[0], y: ankle[1] + f * 0.12, z: ankle[2] - f * 0.62, rx: -2.2 });

      k.add(
        sweep(
          smooth(
            [
              { at: [paw[0], paw[1] + f * 0.12, paw[2] - f * 0.75], w: f * 0.62, h: f * 0.55 },
              { at: [paw[0], paw[1] + f * 0.16, paw[2] + f * 0.2], w: f * 0.98, h: f * 0.7 },
              { at: [paw[0], paw[1] - f * 0.02, paw[2] + f * 0.62], w: f * 0.92, h: f * 0.5 },
            ],
            24,
          ),
          { sides: 36, ends: [f * 0.2, f * 0.1], square: 2.6 },
        ),
        sock,
      );

      for (const tx of [-0.66, -0.22, 0.22, 0.66]) {
        const reach = 1.15 - Math.abs(tx) * 0.22;
        k.add(
          sweep(
            smooth(
              [
                { at: [paw[0] + tx * f * 0.95, paw[1] + f * 0.08, paw[2] + f * 0.48], w: f * 0.26, h: f * 0.34 },
                { at: [paw[0] + tx * f * 1.04, paw[1] + f * 0.04, paw[2] + f * (0.85 * reach)], w: f * 0.29, h: f * 0.33 },
                { at: [paw[0] + tx * f * 1.06, paw[1] - f * 0.12, paw[2] + f * reach], w: f * 0.24, h: f * 0.26 },
              ],
              8,
            ),
            { sides: 16, ends: ["open", f * 0.14] },
          ),
          sock,
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [paw[0] + tx * f * 1.05, paw[1] - f * 0.08, paw[2] + f * reach], w: f * 0.15 },
                { at: [paw[0] + tx * f * 1.08, paw[1] - f * 0.2, paw[2] + f * (reach + 0.36)], w: f * 0.1 },
                { at: [paw[0] + tx * f * 1.1, paw[1] - f * 0.44, paw[2] + f * (reach + 0.54)], w: 0.0015 },
              ],
              8,
            ),
            { sides: 14, ends: ["open", 0.001], side: [1, 0, 0] },
          ),
          0x221818,
          { shine: 0.38 },
        );
      }
    });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.585, 0.255], () => {
    k.group({ y: 0.605, z: 0.285, rx: 0.12 }, () => {
      const skull = sweep(
        smooth(
          [
            ring(0, 0, -0.062, 0.05, 0.052),
            ring(0, 0.012, -0.02, 0.081, 0.072),
            ring(0, 0.01, 0.035, 0.075, 0.063),
            ring(0, -0.004, 0.06, 0.054, 0.045),
            ring(0, -0.006, 0.125, 0.052, 0.04),
            ring(0, -0.004, 0.158, 0.045, 0.034),
          ],
          36,
        ),
        { sides: 64, ends: [0.012, 0.008], square: 2.6 },
      );
      const sp = skull.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < sp.count; i++) {
        const [x, y, z] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
        if (y > 0.02 && z > 0.04 && z < 0.14 && Math.abs(x) < 0.04) {
          const wr = Math.sin(z * 190) * 0.0022;
          sp.setY(i, y + wr);
        }
      }
      skull.computeVertexNormals();
      k.add(skull, (x, y, z) => {
        if (z > 0.055 && y < 0.02) return shade(TAN, 1 + Math.sin(z * 45) * 0.06);
        if (y > 0.03 && Math.abs(x) < 0.035 && z > 0.01 && z < 0.09) return shade(DARK, 0.92 + Math.sin(z * 190) * 0.08);
        return y > 0.032 ? DARK : COAT;
      });

      k.add(
        sweep(smooth([ring(0, 0.018, 0.154, 0.023, 0.017), ring(0, 0.02, 0.172, 0.02, 0.015)], 8), {
          sides: 30,
          ends: [0.006, 0.006],
          square: 2.5,
        }),
        0x1b1212,
        { shine: 0.55 },
      );
      both((s) => k.add(new SphereGeometry(0.0055, 12, 8), 0xff8c20, { x: s * 0.011, y: 0.02, z: 0.179, glow: true }));

      k.add(sweep([ring(0, -0.048, 0.018, 0.043, 0.022), ring(0, -0.048, 0.142, 0.031, 0.014)], { sides: 28 }), 0xffa834, { glow: true });

      both((s) => {
        k.add(new SphereGeometry(0.022, 22, 16), 0x20100c, { x: s * 0.046, y: 0.027, z: 0.054, s: [0.78, 0.95, 0.8] });
        k.add(new SphereGeometry(0.0172, 24, 18), 0xffd23a, { x: s * 0.047, y: 0.027, z: 0.063, s: [0.7, 0.9, 1.1], glow: true });
        k.add(new SphereGeometry(0.0078, 14, 10), 0xfff8be, { x: s * 0.049, y: 0.028, z: 0.072, s: [0.7, 0.9, 0.7], glow: true });

        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.014, 0.041, 0.077], w: 0.009, h: 0.008 },
                { at: [s * 0.043, 0.051, 0.065], w: 0.012, h: 0.009 },
                { at: [s * 0.069, 0.051, 0.041], w: 0.011, h: 0.009 },
              ],
              22,
            ),
            { sides: 24, ends: [0.004, 0.006], side: [0, 1, 0] },
          ),
          DARK,
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.03, 0.011, 0.07], w: 0.0055, h: 0.004 },
                { at: [s * 0.054, 0.013, 0.054], w: 0.006, h: 0.0045 },
              ],
              10,
            ),
            { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] },
          ),
          COAT,
        );

        k.add(new SphereGeometry(0.019, 20, 14), TAN, { x: s * 0.034, y: -0.014, z: 0.138, s: [0.95, 0.9, 1.3] });
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.045, -0.026, 0.042], w: 0.012, h: 0.022 },
                { at: [s * 0.047, -0.044, 0.098], w: 0.013, h: 0.028 },
                { at: [s * 0.036, -0.031, 0.148], w: 0.01, h: 0.017 },
              ],
              24,
            ),
            { sides: 28, ends: [0.006, 0.006] },
          ),
          TAN,
        );

        claw(k, [s * 0.026, -0.028, 0.148], [s * 0.028, -0.078, 0.157], 0.0088, 14);
        for (const [pz, h] of [
          [0.116, 0.019],
          [0.094, 0.021],
          [0.072, 0.016],
        ] as const) {
          claw(k, [s * 0.034, -0.028, pz], [s * 0.035, -0.028 - h, pz + 0.002], 0.0062, 12);
        }

        k.add(new SphereGeometry(0.022, 18, 14), DARK, { x: s * 0.056, y: 0.068, z: -0.016, s: [0.85, 0.85, 1.25] });
        const vSteps = Array.from({ length: 11 }, (_, i) => i / 10);
        const uSteps = Array.from({ length: 11 }, (_, i) => i / 10);
        const fold: V3[][] = uSteps.map((u) =>
          vSteps.map((v) => {
            const x = s * (0.038 + u * 0.088 - u * u * 0.012 + v * (0.015 - u * 0.023));
            const y = 0.066 + Math.sin(u * Math.PI * 0.72) * 0.034 - u * 0.08 + v * (0.006 - u * 0.008);
            const z = -0.032 - Math.sin(u * Math.PI * 0.6) * 0.008 + u * 0.044 + v * (0.046 + Math.sin(u * Math.PI) * 0.018 - u * 0.02);
            return [x, y, z] as V3;
          }),
        );
        if (s < 0) for (const r of fold) r.reverse();
        k.add(sheet(fold, 0.013), (_x, y) => (y < 0.02 ? shade(DARK, 0.86) : DARK));
      });
      for (const ix of [-0.014, -0.005, 0.005, 0.014]) {
        claw(k, [ix, -0.026, 0.156], [ix, -0.043, 0.16], 0.004, 10);
      }

      k.part("jaw", [0, -0.034, 0.0], () => {
        k.group({ y: -0.036, rx: 0.42 }, () => {
          k.add(
            sweep(
              smooth(
                [
                  ring(0, -0.016, -0.02, 0.046, 0.022),
                  ring(0, -0.026, 0.05, 0.043, 0.02),
                  ring(0, -0.022, 0.132, 0.036, 0.0165),
                ],
                28,
              ),
              { sides: 38, ends: [0.01, 0.01], square: 2.6 },
            ),
            TAN,
          );
          both((s) => {
            claw(k, [s * 0.026, -0.012, 0.128], [s * 0.028, 0.031, 0.135], 0.0082, 14);
            claw(k, [s * 0.034, -0.012, 0.092], [s * 0.036, 0.014, 0.095], 0.0068, 12);
            claw(k, [s * 0.035, -0.012, 0.068], [s * 0.036, 0.009, 0.07], 0.0058, 12);
          });
          for (const ix of [-0.012, -0.004, 0.004, 0.012]) {
            claw(k, [ix, -0.012, 0.134], [ix, 0.004, 0.138], 0.0038, 10);
          }
          tongue(k, [0, -0.012, 0.072], { height: 0.058, width: 0.022, lean: [0, 0.054], sides: 22, from: 0.14 });
        });
      });
    });
  });
}

export function buildHellHound(k: Kit): void {
  const trunkGeo = sweep(smooth(TRUNK, 56), { sides: 68, ends: [0.025, 0.03] });
  const tp = trunkGeo.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
    if (Math.abs(x) > 0.055 && z > -0.1 && z < 0.09 && y > 0.3 && y < 0.45) {
      const rib = Math.sin(z * 145) * 0.0022;
      tp.setX(i, x + Math.sign(x) * rib);
    }
  }
  trunkGeo.computeVertexNormals();
  k.add(trunkGeo, coat, { shine: 0.14 });

  both((s) => {
    const side = (t: number, a: number): V3 => skin(TRUNK, t, s > 0 ? a : Math.PI - a, 0.0015);
    magmaCrack(k, [side(3.05, 1.18), side(3.35, 0.72), side(3.05, 0.35), side(3.4, -0.1), side(3.2, -0.6)], 0.0095);
    magmaCrack(k, [side(3.35, 0.72), side(3.9, 0.55), side(4.25, 0.85)], 0.0082);
    magmaCrack(k, [side(3.9, 0.55), side(4.05, 0.15), side(3.8, -0.25)], 0.0062);
    magmaCrack(k, [side(2.05, 1.04), side(2.4, 0.5), side(2.1, 0.1), side(2.4, -0.4)], 0.009);
    magmaCrack(k, [side(2.4, 0.5), side(2.72, 0.25), side(2.65, -0.1)], 0.0064);
    magmaCrack(k, [side(1.02, 1.12), side(1.3, 0.75), side(1.65, 0.82)], 0.0078);
    magmaCrack(k, [side(1.3, 0.75), side(1.12, 0.38), side(1.38, 0.05)], 0.0062);

    buildLeg(k, s, true);
    buildLeg(k, s, false);
  });

  // Rich multi-layered licking flame mane along the spine ridge.
  for (const [z, y, h, w] of [
    [0.13, 0.494, 0.112, 0.032],
    [0.095, 0.488, 0.12, 0.033],
    [0.06, 0.48, 0.122, 0.033],
    [0.025, 0.471, 0.11, 0.032],
    [-0.01, 0.465, 0.102, 0.03],
    [-0.045, 0.461, 0.098, 0.03],
    [-0.08, 0.457, 0.095, 0.029],
    [-0.115, 0.457, 0.092, 0.028],
    [-0.15, 0.458, 0.086, 0.028],
    [-0.185, 0.462, 0.078, 0.026],
  ] as const) {
    tongue(k, [0, y, z], { height: h, width: w, lean: [0, -0.062], sides: 20, from: 0.08 });
    tongue(k, [w * 0.34, y - 0.004, z - 0.01], { height: h * 0.6, width: w * 0.55, lean: [0.016, -0.04], sides: 12, from: 0.2 });
    tongue(k, [-w * 0.3, y - 0.005, z + 0.008], { height: h * 0.52, width: w * 0.48, lean: [-0.014, -0.035], sides: 12, from: 0.25 });
  }

  // Muscular neck + heavy riveted spiked iron collar with clasp and throat ring.
  k.part("neck", [0, 0.45, 0.16], () => {
    k.soft(
      (_x, y, z) => (y + z - 0.55) / 0.14,
      () => {
        k.add(
          sweep(
            smooth([ring(0, 0.415, 0.13, 0.092, 0.1), ring(0, 0.5, 0.2, 0.081, 0.084), ring(0, 0.585, 0.25, 0.068, 0.07)], 40),
            { sides: 64, ends: ["open", 0.02] },
          ),
          coat,
          { shine: 0.1 },
        );
      },
    );
    k.group({ y: 0.512, z: 0.207, rx: 0.62 }, () => {
      k.add(
        lathe(
          [
            [0.082, -0.023],
            [0.093, -0.017],
            [0.096, 0],
            [0.093, 0.017],
            [0.082, 0.023],
          ],
          56,
          { ends: ["open", "open"] },
        ),
        (_x, y) => (Math.abs(y) > 0.015 ? IRON_DARK : IRON),
        { shine: 0.74, crisp: true },
      );
      k.add(shape.box(0.028, 0.032, 0.012), IRON_DARK, { y: 0, z: 0.096, shine: 0.7 });
      k.add(new TorusGeometry(0.022, 0.0055, 14, 36), shade(IRON, 1.15), { y: -0.006, z: 0.107, rx: 0.35, shine: 0.78 });
      for (let i = 0; i < 15; i++) {
        const a = -HALF + ((i + 0.5) / 15) * TAU;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        k.add(
          sweep(
            smooth(
              [
                { at: [ca * 0.088, 0, sa * 0.088], w: 0.017 },
                { at: [ca * 0.096, 0, sa * 0.096], w: 0.014 },
                { at: [ca * 0.138, 0, sa * 0.138], w: 0.0015 },
              ],
              8,
            ),
            { sides: 16, ends: ["open", 0.001], side: [0, 1, 0] },
          ),
          (_x, _y, z) => (z > 0.09 ? shade(IRON, 1.25) : IRON),
          { shine: 0.75, facet: true },
        );
        const ar = a + Math.PI / 15;
        k.add(new SphereGeometry(0.0046, 14, 10), IRON_DARK, { x: Math.cos(ar) * 0.096, y: 0, z: Math.sin(ar) * 0.096, shine: 0.7 });
      }
    });
    buildHead(k);
  });

  // Tapered whip tail with ember cracks and roaring multi-tongued flame plume.
  k.part("tail", [0, 0.41, -0.26], () => {
    k.add(
      sweep(
        smooth(
          [
            ring(0, 0.405, -0.25, 0.025),
            ring(0, 0.425, -0.32, 0.02),
            ring(0, 0.5, -0.385, 0.016),
            ring(0, 0.575, -0.4, 0.011),
          ],
          30,
        ),
        { sides: 34, ends: ["open", 0.005] },
      ),
      COAT,
    );
    tongue(k, [0, 0.55, -0.4], {
      height: 0.155,
      width: 0.036,
      lean: [0, -0.055],
      sides: 26,
      fire: { root: FLAME.root, middle: EMBER, tip: FLAME.tip },
    });
    tongue(k, [-0.014, 0.56, -0.395], {
      height: 0.095,
      width: 0.021,
      lean: [-0.02, -0.03],
      sides: 18,
      from: 0.18,
      fire: { root: FLAME.root, middle: EMBER, tip: FLAME.tip },
    });
    tongue(k, [0.014, 0.56, -0.405], {
      height: 0.095,
      width: 0.021,
      lean: [0.02, -0.03],
      sides: 18,
      from: 0.18,
      fire: { root: FLAME.root, middle: EMBER, tip: FLAME.tip },
    });
  });
}

export const hellHounds: Finished = {
  gait: ORDINARY.gait,
  plain: ORDINARY.plain,
  wide: ORDINARY.wide,
  lift: ORDINARY.lift,
  ghost: ORDINARY.ghost,
  whole: ORDINARY.whole,
  build: (k) => buildHellHound(k),
};

// High-detail Air Elemental (docs/art/high-detail.md): high-resolution 64-sided spiral storm funnels with inner
// vortex walls and cambered multi-strand wind streaks, blazing cyan-white eyes framed by multi-plume gust brows
// and cloud cheekbones, howling vortex maw with curling storm-beard wisps, and braided storm-wind arms with
// swirling shoulder gusts, coiling forearm bands, and 5 curved tapered wind-talons.
import { BufferAttribute, SphereGeometry } from "three";
import { finished } from "..";
import { type Kit } from "../../kit";
import { TAU } from "../../motion";
import type { PartName } from "../../rig";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { both } from "../soldier";
import { blend, flow, type Knot, type Whirl, whirl, windy } from "../sorcery";

const DEEP = 0x4a80c4;
const MID = 0x7daed9;
const PALE = 0xe6f3fb;
const MAW = 0x16315a;
const EYE_CORE = 0xffffff;
const EYE_RIM = 0xaee2ff;

const FUNNELS: readonly { part: PartName; x: number; z: number; y: number; r: readonly [number, number]; high: number; lean: number }[] = [
  { part: "x1", x: 0.012, z: 0, y: 0.015, r: [0.05, 0.14], high: 0.17, lean: 0.06 },
  { part: "x2", x: -0.022, z: 0.01, y: 0.145, r: [0.09, 0.2], high: 0.19, lean: -0.09 },
  { part: "x3", x: 0.022, z: -0.008, y: 0.295, r: [0.13, 0.265], high: 0.2, lean: 0.09 },
  { part: "x4", x: -0.014, z: 0, y: 0.45, r: [0.19, 0.305], high: 0.27, lean: -0.05 },
  { part: "x5", x: 0.02, z: -0.06, y: 0.685, r: [0.265, 0.35], high: 0.17, lean: 0.07 },
];

/** Cambered tapered wind ribbon sweeping around the y axis without blunt ends. */
function windRibbon(
  k: Kit,
  from: number,
  turn: number,
  a: readonly [number, number],
  b: readonly [number, number],
  wide: number,
  steps: number,
  colour: number,
  solid: number,
): void {
  const row = (side: number): V3[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const taper = Math.sin(Math.PI * t) ** 0.75;
      const r = a[0] + (b[0] - a[0]) * t + (side === 0 ? 0.004 * taper : 0);
      const y = a[1] + (b[1] - a[1]) * t;
      const at = from + turn * t;
      return [Math.sin(at) * r, y + side * wide * taper, Math.cos(at) * r];
    });
  k.add(sheet([row(-0.55), row(0), row(0.55)], 0), colour, { solid });
}

function buildAirElemental(k: Kit): void {
  FUNNELS.forEach(({ part, x, z, y, r, high, lean }, i) => {
    const profile: [number, number][] = Array.from({ length: 13 }, (_, idx) => {
      const t = idx / 12;
      const rad = r[0] + (r[1] - r[0]) * (0.86 * t + 0.14 * t * t);
      return [rad, high * t];
    });
    if (i === 4) {
      // Soft curled cloud-lip at the top of the uppermost funnel.
      profile.push([r[1] * 0.96, high + 0.016], [r[1] * 0.87, high + 0.022], [r[1] * 0.78, high + 0.008]);
    } else {
      profile.push([r[1] * 0.93, high + 0.02]);
    }

    const w: Whirl = { profile, ridges: 5 + (i % 2), twist: 0.65, deep: 0.058, sides: 64 };
    k.part(part, [x, y, z], () => {
      k.group({ x, y, z, rz: lean, rx: lean * 0.6 }, () => {
        k.add(whirl(w), windy(w, blend(DEEP, 0x86b2d4, 1 - i / 5), PALE), { solid: 0.62 + i * 0.03 });

        // Nested inner vortex wall in the upper funnels so the top-down game view sees churning storm layers.
        if (i >= 3) {
          const inner: Whirl = {
            profile: Array.from({ length: 8 }, (_, idx) => {
              const t = idx / 7;
              return [(r[0] * 0.65 + (r[1] * 0.72 - r[0] * 0.65) * t), high * (0.15 + 0.82 * t)];
            }),
            ridges: 4,
            twist: -0.55,
            deep: 0.075,
            sides: 40,
          };
          k.add(whirl(inner), windy(inner, DEEP, MID), { solid: 0.52 });
        }

        // Four smooth cambered wind ribbons wrapping cleanly outside each funnel.
        for (let n = 0; n < (i >= 2 ? 4 : 3); n++) {
          windRibbon(
            k,
            n * 1.65 + i * 1.3,
            2.45,
            [r[0] * 1.32 + 0.018, high * (0.1 + n * 0.05)],
            [r[1] * 1.12, high * (0.94 - n * 0.05)],
            0.032 - n * 0.004,
            34,
            n % 2 === 0 ? 0xffffff : PALE,
            0.94 - n * 0.04,
          );
        }
      });
    });
  });

  // Scowling storm face: glowing eyes, layered sweeping gust brows, cheekbone swirls, and howling maw.
  k.part("head", [0, 0.6, 0.1], () => {
    k.group({ y: 0.61, z: 0.02 }, () => {
      both((s) => {
        // Large blazing glowing eyes (keeping full size) with crisp cyan aura clear of the brows.
        k.add(new SphereGeometry(0.036, 14, 10), EYE_CORE, { x: s * 0.095, y: 0.028, z: 0.27, rz: s * 0.42, s: [1.3, 0.84, 0.66], glow: true });
        k.add(new SphereGeometry(0.042, 12, 8), EYE_RIM, { x: s * 0.095, y: 0.027, z: 0.256, rz: s * 0.42, s: [1.34, 0.8, 0.5], glow: true });

        // Primary & secondary sweeping cloud-gust brows framing the eyes fiercely.
        k.add(
          sweep(
            flow(
              [
                [s * 0.018, 0.048, 0.308, 0.014],
                [s * 0.088, 0.075, 0.304, 0.025],
                [s * 0.168, 0.114, 0.264, 0.019],
                [s * 0.236, 0.172, 0.194, 0.002],
              ],
              16,
            ),
            { sides: 10, ends: [0.008, 0.002], side: [0, 1, 0] },
          ),
          (_x, y) => blend(MID, PALE, Math.min(1, (y - 0.04) * 9)),
          { solid: 1 },
        );
        k.add(
          sweep(
            flow(
              [
                [s * 0.035, 0.064, 0.296, 0.008],
                [s * 0.112, 0.096, 0.285, 0.015],
                [s * 0.192, 0.145, 0.235, 0.009],
                [s * 0.248, 0.2, 0.165, 0.0015],
              ],
              14,
            ),
            { sides: 8, ends: [0.005, 0.0015], side: [0, 1, 0] },
          ),
          0xffffff,
          { solid: 0.95 },
        );

        // Cheekbone wind-gust framing below the eye toward the temples.
        k.add(
          sweep(
            flow(
              [
                [s * 0.048, -0.006, 0.288, 0.008],
                [s * 0.118, 0.004, 0.268, 0.012],
                [s * 0.184, 0.032, 0.222, 0.008],
                [s * 0.224, 0.068, 0.168, 0.002],
              ],
              12,
            ),
            { sides: 8, ends: [0.004, 0.002], side: [0, 1, 0] },
          ),
          PALE,
          { solid: 0.92 },
        );
      });

      // Central brow furrow storm-ridge.
      k.add(
        sweep(
          flow(
            [
              [0, 0.025, 0.302, 0.009],
              [0, 0.056, 0.306, 0.013],
              [0, 0.092, 0.292, 0.005],
            ],
            8,
          ),
          { sides: 8, ends: [0.004, 0.003] },
        ),
        PALE,
        { solid: 0.98 },
      );

      // Howling storm mouth (`jaw`) with curled wind-moustache/lip gusts and wisps.
      k.part("jaw", [0, -0.075, 0.245], () => {
        const line = (y: number, z: number, w: number, h: number): Knot[] =>
          [-1, -0.55, 0, 0.55, 1].map((a): Knot => [a * 0.094, y - a * a * 0.036, z - a * a * 0.03, w * (1 - a * a * 0.78), h * (1 - a * a * 0.78)]);
        k.add(sweep(flow(line(-0.072, 0.252, 0.028, 0.035), 16), { sides: 12, ends: [0.003, 0.003], side: [0, 0, 1] }), MAW, { solid: 1 });
        // Sculpted upper wind-lip curling smoothly down past the mouth corners.
        k.add(
          sweep(flow(line(-0.032, 0.27, 0.013, 0.011), 16), { sides: 10, ends: [0.006, 0.006], side: [0, 0, 1] }),
          (_x, y) => blend(MID, PALE, Math.min(1, (y + 0.06) * 20)),
          { solid: 0.96 },
        );
        // Subtle lower storm-chin wisp + curling side mouth-eddies framing the howling maw.
        k.add(
          sweep(
            flow(
              [
                [-0.064, -0.105, 0.236, 0.004],
                [0, -0.118, 0.256, 0.01],
                [0.064, -0.105, 0.236, 0.004],
              ],
              12,
            ),
            { sides: 8, ends: [0.002, 0.002], side: [0, 0, 1] },
          ),
          PALE,
          { solid: 0.92 },
        );
        both((s) =>
          k.add(
            sweep(
              flow(
                [
                  [s * 0.072, -0.076, 0.238, 0.008],
                  [s * 0.108, -0.095, 0.222, 0.006],
                  [s * 0.125, -0.122, 0.195, 0.002],
                ],
                8,
              ),
              { sides: 6, ends: [0.002, 0.001], side: [0, 0, 1] },
            ),
            PALE,
            { solid: 0.9 },
          ),
        );
      });
    });
  });

  // Braided storm-wind arms with swept shoulder gusts, coiling forearm bands, and 5 curved wind-talon fingers.
  both((s) => {
    const shoulder: V3 = [s * 0.24, 0.62, 0.02];
    k.part(s > 0 ? "armL" : "armR", shoulder, () => {
      const armKnots: readonly Knot[] = [
        [s * 0.262, 0.605, 0.01, 0.05],
        [s * 0.36, 0.565, 0.06, 0.055],
        [s * 0.45, 0.49, 0.17, 0.058],
        [s * 0.425, 0.5, 0.3, 0.062, 0.048],
      ];
      const armRings = flow(armKnots, 26);
      const armSides = 18;
      const armGeo = sweep(armRings, { sides: armSides, ends: [0.018, 0.028] });
      const ap = armGeo.getAttribute("position") as BufferAttribute;
      armRings.forEach(({ at: [cx, cy, cz] }, j) => {
        const twistPhase = (j / 26) * TAU * 1.1;
        for (let i = 0; i < armSides; i++) {
          const idx = j * armSides + i;
          const a = (i / armSides) * TAU;
          const flute = Math.sin(a * 4 - twistPhase * s) * 0.08;
          ap.setXYZ(idx, cx + (ap.getX(idx) - cx) * (1 + flute), cy + (ap.getY(idx) - cy) * (1 + flute), cz + (ap.getZ(idx) - cz) * (1 + flute));
        }
      });
      armGeo.computeVertexNormals();
      k.add(armGeo, (_x, y, z) => blend(DEEP, PALE, 0.5 + 0.45 * Math.sin(z * 48 + y * 24)), { solid: 0.82 });

      // Swept cloud-gust plumes wrapping smoothly back from each shoulder around the flank.
      for (const [dy, dz, len] of [
        [0.028, -0.02, 1.0],
        [-0.014, -0.036, 0.85],
      ] as const) {
        k.add(
          sweep(
            flow(
              [
                [s * 0.23, 0.625 + dy * 0.4, 0.01 + dz * 0.4, 0.022],
                [s * 0.295, 0.61 + dy, -0.02 + dz, 0.026],
                [s * 0.305, 0.575 + dy * 1.2, -0.075 + dz * 1.4 * len, 0.016],
                [s * 0.26, 0.54 + dy * 1.4, -0.13 + dz * 1.7 * len, 0.002],
              ],
              12,
            ),
            { sides: 10, ends: [0.006, 0.002] },
          ),
          (_x, y) => blend(MID, PALE, Math.min(1, (y - 0.52) * 8)),
          { solid: 0.88 },
        );
      }

      // Two braided wind cords hugging the arm cleanly into the wrist.
      for (const phase of [0, Math.PI]) {
        const cordRings: Ring[] = armRings.map((r, j) => {
          const t = j / (armRings.length - 1);
          const a = t * TAU * 1.3 + phase;
          const rad = r.w * 0.72;
          return {
            at: [r.at[0] + Math.cos(a) * rad * 0.8, r.at[1] + Math.sin(a) * rad, r.at[2] + Math.cos(a) * rad * 0.4],
            w: 0.011 * (0.3 + 0.7 * Math.sin(t * Math.PI)),
          };
        });
        k.add(sweep(cordRings, { sides: 8, ends: [0.002, 0.002] }), PALE, { solid: 0.9 });
      }

      // Five sculpted curved wind-talon fingers + thumb.
      const fingers: readonly [dx: number, dy: number, dz: number, len: number][] = [
        [-0.078, 0.028, 0.125, 1.0],
        [-0.026, 0.072, 0.14, 1.08],
        [0.032, 0.065, 0.132, 1.02],
        [0.072, 0.025, 0.105, 0.88],
        [-0.068, -0.052, 0.085, 0.82],
      ];
      for (const [dx, dy, dz, lenScale] of fingers) {
        k.add(
          sweep(
            flow(
              [
                [s * 0.425, 0.5, 0.305, 0.026],
                [s * (0.425 + dx * 0.65), 0.5 + dy * 0.95, 0.3 + dz * 0.62 * lenScale, 0.022],
                [s * (0.425 + dx * 1.15), 0.5 + dy * 0.85, 0.3 + dz * 1.02 * lenScale, 0.013],
                [s * (0.425 + dx * 1.55), 0.5 + dy * 0.55, 0.3 + dz * 1.3 * lenScale, 0.002],
              ],
              10,
            ),
            { sides: 8, ends: [0, 0.002] },
          ),
          (_x, _y, z) => blend(MID, 0xffffff, Math.min(1, (z - 0.3) * 7)),
          { solid: 0.92 },
        );
      }

      // Tightly fitted tapered spiral vortex band coiling cleanly around each forearm.
      k.group({ x: s * 0.43, y: 0.505, z: 0.16, rx: 1.35 }, () =>
        windRibbon(k, 0, 4.5, [0.072, -0.055], [0.084, 0.05], 0.026, 28, 0xffffff, 0.94),
      );
    });
  });
}

const BASE = finished("air-elemental")!;
export const airElemental: Finished = {
  ...BASE,
  build: (k) => buildAirElemental(k),
};

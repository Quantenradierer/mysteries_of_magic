// High-detail Wall of Fire (docs/art/high-detail.md): scorched basalt and glowing ember coal bed,
// sinuous S-curved primary flame tongues with forked upper licks, bright white-gold flame hearts
// visible from both sides, and rising sparks, leaving gaps between flames as in the ordinary model.
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { boulder } from "../places/parts";
import { smooth, sweep, type V3 } from "../shapes";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { fireModel } from "../../battle3d/walls";

const { gem } = shape;

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => fireModel();

/** A sinuous S-curved flame tongue rising along y with a smooth tip taper (no cone-collar kink). */
function flame(
  k: Kit,
  x: number,
  y0: number,
  z: number,
  h: number,
  w: number,
  bendX: number,
  bendZ: number,
  rings: number,
  sides: number,
  colour: Paint,
): void {
  const pts = smooth(
    [
      { at: [x, y0, z], w: w * 0.78, h: w * 0.5 },
      { at: [x + bendX * 0.55, y0 + h * 0.22, z + bendZ * 0.4], w, h: w * 0.66 },
      { at: [x + bendX * 0.12, y0 + h * 0.5, z - bendZ * 0.35], w: w * 0.68, h: w * 0.46 },
      { at: [x - bendX * 0.5, y0 + h * 0.76, z + bendZ * 0.2], w: w * 0.32, h: w * 0.23 },
      { at: [x - bendX * 0.85, y0 + h * 0.92, z + bendZ * 0.32], w: w * 0.11, h: w * 0.09 },
    ],
    rings,
  );
  k.add(sweep(pts, { sides, ends: ["open", h * 0.08] }), colour, { glow: true });
}

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Scorched basalt & ash stones along the base (lit bounding box matches low.lit within tolerance)
    for (let i = 0; i < 8; i++) {
      const x = -0.39 + i * 0.11;
      const z = (i % 2 ? 1 : -1) * (0.025 + chance(i, 2) * 0.022);
      const r = 0.028 + chance(i, 5) * 0.012;
      k.add(
        boulder(r, i + 17, 0, { sunk: 0.25, size: [1.35, 0.55, 1.0] }),
        (_px, y) => (y < 0.01 ? 0x3b2a26 : tone(0x5a4a46, 0.85 + y * 6)),
        { x, y: 0.004, z, ry: i * 1.1 },
      );
    }

    // Glowing molten coals & dark charcoal chunks nestled between the basalt stones
    for (let i = 0; i < 16; i++) {
      const x = -0.43 + (i / 15) * 0.85;
      const z = (i % 2 ? -1 : 1) * (0.018 + chance(i, 9) * 0.032);
      const hot = i % 2 === 0;
      k.add(gem(hot ? 0.016 : 0.02), hot ? (i % 4 === 0 ? 0xffa832 : 0xff5a14) : 0x3b2f2c, {
        x,
        y: 0.008,
        z,
        s: [1.35, 0.55, 1.0],
        ry: i * 0.8,
        glow: hot,
      });
    }

    // 8 primary S-curved flames matching the ordinary cadence with gaps between them
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x = -0.5 + (i + 0.5) / n;
      const tall = i % 2 === 1;
      const h = 0.23 + chance(i, 4) * 0.09 + (tall ? 0.14 : 0);
      const bendX = (i % 2 ? 1 : -1) * (0.048 + chance(i, 7) * 0.045);
      const bendZ = (i % 3 === 0 ? 1 : -1) * 0.024;
      const w = tall ? 0.064 : 0.054;
      flame(
        k,
        x,
        0,
        0,
        h,
        w,
        bendX,
        bendZ,
        8,
        6,
        (_x, y) => (y < h * 0.24 ? between(0xffe478, 0xffa42a, y / (h * 0.24)) : between(0xff9622, 0xd42206, (y - h * 0.24) / (h * 0.68))),
      );

      // Forked upper flamelet branching off mid-height on the tallest tongues
      if (tall) {
        const fh = h * 0.44;
        flame(
          k,
          x + bendX * 0.25,
          h * 0.34,
          0,
          fh,
          0.028,
          -bendX * 0.9,
          -bendZ * 0.8,
          5,
          5,
          (_x, y) => between(0xffaa2c, 0xd82808, (y - h * 0.34) / fh),
        );
      }

      // Secondary lower lick-flame beside shorter tongues
      if (!tall) {
        const sh = 0.15 + chance(i, 12) * 0.06;
        flame(
          k,
          x + 0.045,
          0,
          (i % 2 ? 1 : -1) * 0.01,
          sh,
          0.032,
          -bendX * 0.7,
          0.015,
          5,
          5,
          (_x, y) => between(0xffc842, 0xe2320a, y / sh),
        );
      }

      // Bright white-gold flame hearts visible from both sides
      if (tall) {
        for (const z of [-0.026, 0.026]) {
          const corePts: V3[] = [
            [x, 0, z],
            [x + bendX * 0.45, h * 0.17, z],
            [x + bendX * 0.18, h * 0.36, z * 0.82],
          ];
          k.add(
            sweep(
              smooth(
                corePts.map((at, idx) => ({ at, w: [0.028, 0.034, 0.014][idx]!, h: [0.018, 0.022, 0.01][idx]! })),
                4,
              ),
              { sides: 5, ends: ["open", h * 0.12] },
            ),
            (_x, y) => between(0xfffee6, 0xffd24a, y / (h * 0.44)),
            { glow: true },
          );
        }
      }
    }

    // Rising glowing sparks and embers above and between the flame crests
    for (let i = 0; i < 12; i++) {
      const x = -0.43 + (i / 11) * 0.86;
      const y = 0.28 + chance(i, 19) * 0.22;
      const z = (chance(i, 23) - 0.5) * 0.07;
      k.add(gem(0.01 + chance(i, 29) * 0.006), i % 3 === 0 ? 0xfff5b8 : 0xffaa38, {
        x,
        y,
        z,
        s: [0.8, 1.35, 0.8],
        ry: i * 0.7,
        glow: true,
      });
    }
  });

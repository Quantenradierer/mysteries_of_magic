// High-detail Magic Spirit (docs/art/high-detail.md): silky high-resolution arcane wisp with smooth aurora energy ripples
// and curling flame tongues, glossy deep-sapphire eyes with starlight catchlights, smooth tapered brows and smile,
// silky broad fluted trailing ribbons, seamless coiling tail filament, dual tapered orbiting light bands, and 3 faceted
// star-crystal motes with smooth glowing comet trails.
import { BufferAttribute, SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { type Ring, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { both } from "../soldier";

const PALE = 0xe2f4ff;
const BLUE = 0x7fb4ff;
const DEEP_BLUE = 0x5d8ef5;
const VIOLET = 0x7a62e6;
const DEEP_VIOLET = 0x6249d4;

const mix = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};

const Y = 0.44;

function buildMagicSpirit(k: Kit): void {
  const glow = (x: number, y: number, z: number, n: { x: number; y: number; z: number }): number => {
    const t = 0.5 + n.y * 0.5 + n.x * 0.12;
    const base = t > 0.5 ? mix(BLUE, PALE, (t - 0.5) * 1.9) : mix(VIOLET, BLUE, t * 2);
    const a = Math.atan2(x, z);
    const vein = Math.max(0, Math.sin(a * 5 + y * 20)) * 0.16;
    return mix(base, PALE, vein);
  };

  // Main teardrop wisp & curling top flame (`head` soft joint).
  k.part("head", [0, 0.6, -0.015], () =>
    k.soft(
      (_x, y) => (y - 0.59) / 0.1,
      () => {
        const bodySides = 56;
        const bodyControl: Ring[] = [
          ...[
            [0.222, 0.05],
            [0.236, 0.082],
            [0.262, 0.118],
            [0.3, 0.151],
            [0.345, 0.177],
            [0.395, 0.193],
            [0.445, 0.197],
            [0.495, 0.188],
            [0.54, 0.167],
            [0.58, 0.138],
          ].map(([y, w]): Ring => ({ at: [0, y!, -((y! - 0.43) ** 2) * 0.5], w: w! })),
          { at: [0, 0.618, -0.02], w: 0.105 },
          { at: [0.004, 0.657, -0.032], w: 0.075 },
          { at: [0.012, 0.7, -0.054], w: 0.052 },
          { at: [0.022, 0.735, -0.088], w: 0.036 },
          { at: [0.034, 0.75, -0.13], w: 0.024 },
          { at: [0.039, 0.742, -0.168], w: 0.013 },
          { at: [0.034, 0.722, -0.19], w: 0.003 },
        ];
        const bodyRings = smooth(bodyControl, 38);
        const bodyGeo = sweep(bodyRings, { sides: bodySides, ends: [0.012, 0.002] });
        const bp = bodyGeo.getAttribute("position") as BufferAttribute;
        bodyRings.forEach(({ at: [cx, cy, cz] }, j) => {
          const upper = Math.max(0, (cy - 0.58) / 0.18);
          for (let i = 0; i < bodySides; i++) {
            const idx = j * bodySides + i;
            const [vx, vy, vz] = [bp.getX(idx), bp.getY(idx), bp.getZ(idx)];
            const a = Math.atan2(vx - cx, vz - cz);
            const wave = Math.sin(a * 5 + cy * 16) * 0.028 * upper;
            bp.setXYZ(idx, cx + (vx - cx) * (1 + wave), vy, cz + (vz - cz) * (1 + wave));
          }
        });
        bodyGeo.computeVertexNormals();
        k.add(bodyGeo, (x, y, z, n) => mix(glow(x, y, z, n), 0xffffff, (y - 0.62) * 6.5), { glow: true });

        // Graceful curling side flame tongues (keeping the exact twin-flame silhouette of the ordinary model).
        both((s) => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.072, 0.525, -0.028], w: 0.06 },
                  { at: [s * 0.114, 0.6, -0.045], w: 0.037 },
                  { at: [s * 0.128, 0.652, -0.076], w: 0.018 },
                  { at: [s * 0.115, 0.684, -0.108], w: 0.002 },
                ],
                18,
              ),
              { sides: 20, ends: ["open", 0.002] },
            ),
            (_x, y, _z, n) => mix(mix(BLUE, PALE, 0.55 + n.y * 0.4), 0xffffff, (y - 0.57) * 6.5),
            { glow: true },
          );
          // Delicate glowing aurora ridge hugging closely inside the upper curl.
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.036, 0.59, -0.024], w: 0.012 },
                  { at: [s * 0.028, 0.648, -0.036], w: 0.009 },
                  { at: [s * 0.022, 0.702, -0.064], w: 0.006 },
                  { at: [s * 0.026, 0.732, -0.115], w: 0.0025 },
                ],
                12,
              ),
              { sides: 8, ends: [0.002, 0.001] },
            ),
            0xffffff,
            { glow: true },
          );
        });
      },
    ),
  );

  // Inner lit core so the spirit casts its ground shadow cleanly.
  k.add(shape.ball(0.15, 12), PALE, { y: 0.42 });

  // Smooth face surface helper.
  const on = (a: number, y: number, out = 0): V3 => {
    const r = Math.sqrt(Math.max(0, 0.196 ** 2 - ((y - Y) * 0.92) ** 2)) + out;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const stroke = (points: readonly (readonly [number, number])[], w: number, steps: number, colour: number): void => {
    const rings = smooth(
      points.map(([a, y], i): Ring => ({
        at: on(a, y, 0.0015),
        w: w * (i === 0 || i === points.length - 1 ? 0.35 : 1),
      })),
      steps,
    );
    k.add(sweep(rings, { sides: 12, ends: [0.002, 0.002], side: [0, 0, 1] }), colour, { glow: true });
  };

  both((s) => {
    const [x, y, z] = on(s * 0.36, 0.455, -0.006);
    // Glossy deep-sapphire eyes (lit) with rich iris gradient and starlight catchlights.
    k.add(
      new SphereGeometry(0.03, 24, 18),
      (_px, py) => (py > 0.005 ? 0x20246a : py < -0.008 ? 0x4e5cd0 : 0x383f9c),
      { x, y, z, ry: s * 0.36, s: [0.86, 1.25, 0.5], shine: 0.55 },
    );
    k.add(new SphereGeometry(0.009, 14, 10), 0xffffff, { x: x + 0.0085, y: y + 0.0135, z: z + 0.013, s: [0.9, 1.1, 0.6], glow: true });
    k.add(new SphereGeometry(0.004, 8, 6), PALE, { x: x - 0.0055, y: y - 0.0105, z: z + 0.0145, glow: true });

    // Smooth arched brows tapering cleanly at both ends.
    stroke([[s * 0.19, 0.516], [s * 0.28, 0.528], [s * 0.37, 0.533], [s * 0.46, 0.529], [s * 0.55, 0.516]], 0.0058, 16, 0xffffff);

    // Broad silky trailing ribbons (`x2`, `x1`) with smooth bevelled crest and inner shadow cores.
    k.part(s > 0 ? "x1" : "x2", [s * 0.07, 0.27, 0], () =>
      k.soft(
        (px, py) => (0.3 - py) / 0.09 + Math.max(0, Math.abs(px) - 0.1) * 6,
        () => {
          const path: readonly [number, number, number, number][] = [
            [0.02, 0.315, 0.0, 0.08],
            [0.075, 0.262, 0.03, 0.045],
            [0.15, 0.205, 0.05, 0.032],
            [0.225, 0.15, 0.03, 0.03],
            [0.272, 0.102, -0.03, 0.031],
            [0.272, 0.076, -0.1, 0.03],
            [0.222, 0.085, -0.145, 0.025],
            [0.178, 0.122, -0.135, 0.018],
            [0.172, 0.16, -0.1, 0.011],
            [0.195, 0.182, -0.078, 0.002],
          ];
          const baseRings = path.map(([px, py, pz, w]): Ring => ({ at: [s * px, py, pz], w: w * 0.36, h: w * 1.12 }));
          const smoothRings = smooth(baseRings, 40);
          // Thin lit shadow core strictly inside the ribbon.
          k.add(
            sweep(
              smooth(
                baseRings.map((r) => ({ at: r.at, w: r.w * 0.22, h: (r.h ?? r.w) * 0.25 })),
                20,
              ),
              { sides: 5, ends: ["open", "open"], side: [0, 0, 1] },
            ),
            PALE,
          );
          // Main silky ribbon with soft gentle ripple along its length.
          const ribSides = 20;
          const ribGeo = sweep(smoothRings, { sides: ribSides, ends: ["open", 0.002], side: [0, 0, 1] });
          const rp = ribGeo.getAttribute("position") as BufferAttribute;
          smoothRings.forEach(({ at: [cx, cy, cz] }, j) => {
            const ripple = Math.sin((j / 39) * Math.PI * 5) * 0.035;
            for (let i = 0; i < ribSides; i++) {
              const idx = j * ribSides + i;
              const f = 1 + ripple * (i % 2 ? 1 : -0.6);
              rp.setXYZ(idx, cx + (rp.getX(idx) - cx) * f, cy + (rp.getY(idx) - cy) * f, cz + (rp.getZ(idx) - cz) * f);
            }
          });
          ribGeo.computeVertexNormals();
          k.add(
            ribGeo,
            (px, _py, pz, n) => mix(mix(VIOLET, 0xa9c4ff, (Math.abs(px) - 0.05) * 5 + n.y * 0.3), 0xffffff, Math.max(0, -pz - 0.02) * 6 + n.y * 0.15),
            { glow: true },
          );
        },
      ),
    );
  });

  // Smooth expressive smile tapering neatly at the corners.
  stroke([[-0.26, 0.39], [-0.15, 0.374], [0, 0.366], [0.15, 0.374], [0.26, 0.39]], 0.0058, 18, 0x464eb8);

  // Silky long trailing wisp tail with continuous coiling filament (`tail` -> `tailEnd`).
  k.part("tail", [0, 0.29, -0.06], () => {
    const path: readonly [number, number, number, number][] = [
      [0, 0.32, -0.06, 0.11],
      [-0.01, 0.235, -0.12, 0.076],
      [-0.03, 0.17, -0.18, 0.05],
      [-0.03, 0.13, -0.25, 0.036],
      [0, 0.125, -0.32, 0.024],
      [0.03, 0.155, -0.37, 0.013],
      [0.035, 0.195, -0.385, 0.002],
    ];
    const baseRings = path.map(([x, y, z, w]): Ring => ({ at: [x, y, z], w }));
    const tailUpper = smooth(baseRings.slice(0, 4), 16);
    const tailLower = smooth(baseRings.slice(3), 18);
    const coilOffset = (i: number, w: number, fade: number): [number, number] => [
      Math.sin(i * 0.42) * w * 0.92 * fade,
      Math.cos(i * 0.42) * w * 0.92 * fade,
    ];
    k.soft(
      (_x, _y, z) => (-0.06 - z) / 0.1,
      () => {
        k.add(sweep(tailUpper, { sides: 28, ends: ["open", "open"] }), (_x, _y, z) => mix(DEEP_VIOLET, 0x9fb4ff, (-z - 0.08) * 5.8), { glow: true });
        k.add(
          sweep(
            tailUpper.map((r, i): Ring => {
              const [ox, oy] = coilOffset(i, r.w, Math.min(1, i / 3));
              return { at: [r.at[0] + ox, r.at[1] + oy, r.at[2]], w: Math.max(0.002, r.w * 0.16) };
            }),
            { sides: 10, ends: [0.002, "open"] },
          ),
          (_x, _y, z) => mix(BLUE, PALE, (-z - 0.06) * 5),
          { glow: true },
        );
      },
    );
    k.part("tailEnd", [-0.03, 0.13, -0.25], () =>
      k.soft(
        (_x, _y, z) => (-0.22 - z) / 0.08,
        () => {
          k.add(sweep(tailLower, { sides: 28, ends: ["open", 0.002] }), (_x, _y, z) => mix(0x9fb4ff, 0xeef7ff, (-z - 0.25) * 7.5), { glow: true });
          k.add(
            sweep(
              tailLower.map((r, i): Ring => {
                const [ox, oy] = coilOffset(15 + i, r.w, 1 - i / 17);
                return { at: [r.at[0] + ox, r.at[1] + oy, r.at[2]], w: Math.max(0.001, r.w * 0.2) };
              }),
              { sides: 10, ends: ["open", 0.001] },
            ),
            0xffffff,
            { glow: true },
          );
        },
      ),
    );
  });

  // Dual tapered smooth arcane ribbons winding cleanly behind the face (never protruding past temples).
  const skinAt = (y: number): number => 0.197 * Math.sqrt(Math.max(0, 1 - ((y - 0.44) / 0.245) ** 2));
  const bandSweep = (from: number, to: number, y0: number, y1: number, wMax: number, steps: number, out: number, colourAt: (y: number) => number): void => {
    const rings = Array.from({ length: steps }, (_, i): Ring => {
      const t = i / (steps - 1);
      const [a, y] = [from + (to - from) * t, y0 + (y1 - y0) * t];
      const r = skinAt(y) + out;
      const taper = Math.sin(t * Math.PI);
      return {
        at: [Math.sin(a) * r, y, Math.cos(a) * r - (y - 0.43) ** 2 * 0.5],
        w: 0.0018 + 0.0042 * taper,
        h: 0.0012 + wMax * taper,
      };
    });
    k.add(sweep(rings, { sides: 12, ends: [0.001, 0.001], side: [0, 1, 0] }), (_x, y) => colourAt(y), { glow: true });
  };
  bandSweep(0.95, 5.33, 0.315, 0.555, 0.016, 48, 0.011, (y) => mix(0xb7a6ff, 0xffffff, (y - 0.24) * 4.5));
  bandSweep(1.95, 4.33, 0.515, 0.355, 0.0075, 36, 0.015, (y) => mix(BLUE, 0xffffff, (y - 0.3) * 4));

  // Three faceted star-crystal motes (`spark`) with smooth curved comet-trail streams.
  k.group({ y: 0.42, rz: 0.2 }, () =>
    k.part("spark", [0, 0, 0], () => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.9;
        const yBase = (i - 1) * 0.05;
        const rOrbit = 0.29;
        const mx = Math.sin(a) * rOrbit;
        const mz = Math.cos(a) * rOrbit;

        // 6-ray tapered star-crystal mote + diagonal flare rays.
        k.group({ x: mx, y: yBase, z: mz }, () => {
          k.add(new SphereGeometry(0.011, 10, 8), 0xffffff, { glow: true });
          const starSpike = (dir: V3, len: number, w: number): void =>
            void k.add(
              sweep(
                [
                  { at: [-dir[0] * len, -dir[1] * len, -dir[2] * len], w: 0.001 },
                  { at: [0, 0, 0], w },
                  { at: [dir[0] * len, dir[1] * len, dir[2] * len], w: 0.001 },
                ],
                { sides: 8, ends: [0.001, 0.001], side: Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0] },
              ),
              0xf4fbff,
              { glow: true },
            );
          starSpike([0, 1, 0], 0.034, 0.0072);
          starSpike([1, 0, 0], 0.026, 0.0062);
          starSpike([0, 0, 1], 0.021, 0.0055);
        });

        // Smooth curved comet-trail ribbon behind each mote.
        const trail = Array.from({ length: 24 }, (_, j): Ring => {
          const t = j / 23;
          const ang = a - t * 0.78;
          return {
            at: [Math.sin(ang) * rOrbit, yBase - t * 0.034 + Math.sin(t * Math.PI * 2) * 0.005, Math.cos(ang) * rOrbit],
            w: 0.0095 * (1 - t) ** 1.2 + 0.0008,
          };
        });
        k.add(
          sweep(trail, { sides: 12, ends: ["open", 0.001], side: [0, 1, 0] }),
          (px, _py, pz) => {
            const dist = Math.hypot(px - mx, pz - mz);
            return mix(0xf4fbff, DEEP_BLUE, Math.min(1, dist * 4.2));
          },
          { glow: true },
        );
        // Three smooth luminous droplets trailing past the comet tail.
        for (const sIdx of [1, 2, 3]) {
          const ang = a - 0.85 - sIdx * 0.12;
          k.add(new SphereGeometry(0.0055 - sIdx * 0.001, 8, 6), mix(PALE, VIOLET, sIdx * 0.28), {
            x: Math.sin(ang) * rOrbit,
            y: yBase - 0.038 - sIdx * 0.005,
            z: Math.cos(ang) * rOrbit,
            glow: true,
          });
        }
      }
    }),
  );
}

const BASE = finished("magic-spirit")!;
export const magicSpirit: Finished = {
  ...BASE,
  build: (k) => buildMagicSpirit(k),
};

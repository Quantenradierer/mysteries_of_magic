// Very-high-detail Shadow Stalker (~8x geometric resolution): gaunt sinewy shadow predator
// with 64-sided torso and exposed ribcage (20-sided ribs), sculpted dorsal vertebrae and
// flared shoulder ridges, flowing 32-sided multi-forked shadow cloak wisps, 60-sided gaunt
// horned skull with blazing eye-flames and luminous jagged fangs, 44-sided limbs, and
// articulated 4-fingered claws and 3-toed paws.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { on, type Side, tint } from "../fiends";
import type { Finished } from "../finished";
import { flesh, muscle, spot } from "../pelt";
import { both } from "../soldier";

const ORDINARY = finished("shadow-stalker")!;

const SHADE = 0x7168a0;
const DEEP = 0x4b4474;
const EDGE = 0xb3a9ea;
const CLAW = 0xd8d2f2;
const SOCKET = 0x1d1830;

const shadow: Paint = (_x, _y, _z, n) =>
  tint(tint(DEEP, SHADE, 0.55 + n.y * 0.7 - n.z * 0.25), EDGE, (n.y * 0.7 - n.z * 0.5 - 0.35) * 0.9);

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V3, ...more: readonly (readonly [V3, number])[]): V3 =>
  more.reduce<V3>((p, [v, f]) => [p[0] + v[0] * f, p[1] + v[1] * f, p[2] + v[2] * f], a);
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A flowing, tattered shadow ribbon with curled secondary tendrils and pale rim lighting. */
function wisp(k: Kit, from: V3, to: V3, w: number, bow: number, sideSign = 1): void {
  const at = (t: number): V3 => [
    from[0] + (to[0] - from[0]) * t + Math.sin(t * Math.PI * 1.4) * w * 0.2 * sideSign,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t - Math.sin(t * Math.PI) * bow,
  ];
  const mainRings = smooth(
    [0, 0.2, 0.42, 0.65, 0.85, 1].map((t) => ({
      at: at(t),
      w: w * (1 - t ** 1.5 * 0.96),
      h: w * 0.34 * (1 - t * 0.86),
    })),
    34,
  );
  const paintWisp: Paint = (_x, y, _z, n) =>
    tint(tint(SHADE, EDGE, Math.abs(n.x) * 0.48), DEEP, Math.max(0, (from[1] - y) / Math.max(0.05, from[1] - to[1])) * 1.05);
  k.add(sweep(mainRings, { sides: 32, ends: ["open", 0.002] }), paintWisp);

  for (const [startT, spread, drop, widthScale] of [
    [0.34, 0.48, 0.24, 0.48],
    [0.56, -0.42, 0.19, 0.36],
  ] as const) {
    const p = at(startT);
    const branchRings = smooth(
      [
        { at: [p[0] + w * spread * 0.5, p[1], p[2]], w: w * widthScale, h: w * widthScale * 0.45 },
        { at: [p[0] + w * spread * 1.3, p[1] - drop * 0.5, p[2] - 0.025], w: w * widthScale * 0.65, h: w * widthScale * 0.32 },
        { at: [p[0] + w * spread * 1.6, p[1] - drop, p[2] - 0.06], w: 0.002, h: 0.002 },
      ],
      20,
    );
    k.add(sweep(branchRings, { sides: 20, ends: ["open", 0.001] }), paintWisp);
  }
}

/** A sculpted shadow-fur/smoke lock with subtle curve and pale edge tip. */
function shadowLock(k: Kit, p: { at: V3; out: V3 }, long: number, w: number, flow: V3, lift = 0.28, colour = SHADE): void {
  const along = unit(plus(flow, [p.out, -(flow[0] * p.out[0] + flow[1] * p.out[1] + flow[2] * p.out[2])]));
  const side = cross(along, p.out);
  const root = plus(p.at, [p.out, -w * 0.15]);
  const r1 = plus(p.at, [along, long * 0.32], [p.out, long * lift * 0.5]);
  const r2 = plus(p.at, [along, long * 0.68], [p.out, long * lift * 0.85]);
  const tip = plus(p.at, [along, long], [p.out, long * lift]);
  const rings: Ring[] = smooth(
    [
      { at: root, w: w * 0.88, h: w * 0.3 },
      { at: r1, w: w * 0.96, h: w * 0.34 },
      { at: r2, w: w * 0.56, h: w * 0.24 },
      { at: tip, w: 0.002, h: 0.002 },
    ],
    12,
  );
  k.add(sweep(rings, { sides: 24, ends: ["open", 0.001], side }), (x, y, z) => {
    const d = Math.hypot(x - tip[0], y - tip[1], z - tip[2]);
    return tint(colour, EDGE, Math.max(0, 1 - d / (long * 0.45)) * 0.85);
  });
}

/** Sculpted articulated 4-fingered predatory claw hand with dorsal tendons and curved talons. */
function sculptedClawHand(k: Kit, s: Side, at: V3, from: V3): void {
  const size = 0.042;
  const d = unit(minus(at, from));
  const n = unit(cross(d, [1, 0, 0.001]));
  const a = unit(cross(n, d));

  k.add(
    sweep(
      smooth(
        [
          { at: plus(at, [d, -size * 0.25]), w: size * 0.44, h: size * 0.36 },
          { at: plus(at, [d, size * 0.28]), w: size * 0.7, h: size * 0.44 },
          { at: plus(at, [d, size * 0.78]), w: size * 0.64, h: size * 0.34 },
        ],
        8,
      ),
      { sides: 28, ends: ["open", size * 0.12], side: a },
    ),
    shadow,
  );

  const finger = (root: V3, way: V3, len: number, w: number): void => {
    const curl: V3 = [0, -0.5, 0.5];
    const j1 = plus(root, [way, len * 0.36]);
    const j2 = plus(j1, [way, len * 0.3], [curl, len * 0.16]);
    const nail = plus(j2, [way, len * 0.18], [curl, len * 0.18]);
    const tip = plus(nail, [way, len * 0.2], [curl, len * 0.42]);
    k.add(sweep([{ at: plus(at, [d, size * 0.15]), w: w * 0.55 }, { at: root, w: w * 0.85 }], { sides: 14, ends: ["open", "open"] }), tint(SHADE, EDGE, 0.35));
    const segs = smooth(
      [
        { at: root, w: w * 1.05 },
        { at: lerp(root, j1, 0.5), w: w * 0.86 },
        { at: j1, w: w * 1.02 },
        { at: lerp(j1, j2, 0.5), w: w * 0.78 },
        { at: j2, w: w * 0.92 },
        { at: nail, w: w * 0.72 },
      ],
      24,
    );
    k.add(sweep(segs, { sides: 24, ends: ["open", "open"] }), SHADE);
    k.add(
      sweep(
        smooth(
          [
            { at: nail, w: w * 0.86, h: w * 0.95 },
            { at: lerp(nail, tip, 0.55), w: w * 0.52, h: w * 0.68 },
            { at: tip, w: 0.0015, h: 0.0015 },
          ],
          16,
        ),
        { sides: 22, ends: ["open", 0.001] },
      ),
      (_x, y) => tint(CLAW, EDGE, Math.max(0, (nail[1] - y) * 5)),
      { shine: 0.22 },
    );
  };

  for (let i = 0; i < 4; i++) {
    const t = (i / 3) * 2 - 1;
    finger(plus(at, [d, size * 0.7], [a, t * size * 0.46]), unit(plus(d, [a, t * 0.55])), size * 2.46 * (1 - Math.abs(t) * 0.12), size * 0.22);
  }
  finger(plus(at, [d, size * 0.2], [a, -s * size * 0.45]), unit(plus(d, [a, -s * 1.1])), size * 1.38, size * 0.21);
}

/** Sculpted predatory 3-toed foot with articulated phalanges and long curved talons. */
function sculptedPaw(k: Kit, s: Side, [x, y, z]: V3): void {
  const size = 0.046;
  k.group({ x, z, ry: s * 0.2 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, y, -size * 0.36], w: size * 0.42, h: size * 0.4 },
            { at: [0, size * 0.42, size * 0.24], w: size * 0.64, h: size * 0.4 },
            { at: [0, size * 0.26, size * 0.94], w: size * 0.72, h: size * 0.26 },
          ],
          20,
        ),
        { sides: 28, ends: [size * 0.2, size * 0.15], square: 2.5 },
      ),
      SHADE,
    );
    for (let i = -1; i <= 1; i++) {
      const tx = i * size * 0.52;
      const root: V3 = [tx * 0.8, size * 0.28, size * 0.88];
      const knuckle: V3 = [tx * 0.98, size * 0.2, size * 1.24];
      const clawBase: V3 = [tx * 1.06, size * 0.12, size * (1.42 - Math.abs(i) * 0.08)];
      const clawTip: V3 = [tx * 1.14, size * 0.04, size * (1.82 - Math.abs(i) * 0.1)];
      k.add(
        sweep(
          smooth(
            [
              { at: root, w: size * 0.24 },
              { at: knuckle, w: size * 0.27 },
              { at: clawBase, w: size * 0.2 },
            ],
            10,
          ),
          { sides: 20, ends: ["open", "open"] },
        ),
        SHADE,
      );
      k.add(
        sweep(
          smooth(
            [
              { at: clawBase, w: size * 0.21 },
              { at: lerp(clawBase, clawTip, 0.5), w: size * 0.12 },
              { at: clawTip, w: 0.0015 },
            ],
            14,
          ),
          { sides: 18, ends: ["open", 0.001] },
        ),
        CLAW,
        { shine: 0.22 },
      );
    }
    k.add(
      sweep(
        [
          { at: [0, size * 0.32, -size * 0.35], w: size * 0.14 },
          { at: [0, size * 0.14, -size * 0.72], w: 0.002 },
        ],
        { sides: 14, ends: ["open", 0.001] },
      ),
      CLAW,
      { shine: 0.2 },
    );
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.69, 0.07], () =>
    k.group({ y: 0.735, z: 0.128, rx: 0.12, s: 1.28 }, () => {
      const cranium = sweep(
        smooth(
          [
            { at: [0, -0.07, 0.034], w: 0.025, h: 0.024 },
            { at: [0, -0.042, 0.02], w: 0.05, h: 0.045 },
            { at: [0, 0, 0.004], w: 0.068, h: 0.06 },
            { at: [0, 0.036, -0.012], w: 0.059, h: 0.056 },
            { at: [0, 0.058, -0.022], w: 0.03, h: 0.036 },
          ],
          36,
        ),
        { sides: 60, ends: ["open", 0.006] },
      );
      const cp = cranium.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        let [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
        if (z > 0.006 && y > -0.04 && y < 0.025) {
          const hollow = Math.max(0, 1 - Math.abs(y + 0.012) / 0.032) * Math.max(0, (Math.abs(x) - 0.034) / 0.03);
          x *= 1 - hollow * 0.16;
        }
        cp.setXYZ(i, x, y, z);
      }
      cranium.computeVertexNormals();
      k.add(cranium, shadow);

      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.054, -0.01], w: 0.006, h: 0.008 },
              { at: [0, 0.024, 0.042], w: 0.007, h: 0.007 },
              { at: [0, -0.01, 0.066], w: 0.0065, h: 0.006 },
            ],
            14,
          ),
          { sides: 16, ends: [0.002, 0.003] },
        ),
        tint(SHADE, EDGE, 0.5),
      );

      both((s) => {
        // Long swept ridged shadow horns.
        const hornRings = smooth(
          [
            { at: [s * 0.036, 0.03, -0.004], w: 0.026, h: 0.02 },
            { at: [s * 0.07, 0.085, -0.03], w: 0.02, h: 0.014 },
            { at: [s * 0.086, 0.15, -0.04], w: 0.013, h: 0.009 },
            { at: [s * 0.068, 0.215, -0.022], w: 0.002, h: 0.002 },
          ],
          40,
        ).map((r, idx) => ({ ...r, w: r.w * (idx % 2 ? 0.92 : 1.06), h: (r.h ?? r.w) * (idx % 2 ? 0.92 : 1.06) }));
        k.add(sweep(hornRings, { sides: 36, ends: ["open", 0.001] }), (_x, y) => tint(SHADE, EDGE, (y - 0.03) / 0.12), { shine: 0.18 });

        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.056, -0.01, 0.024], w: 0.0065 },
                { at: [s * 0.05, -0.022, 0.048], w: 0.0115 },
                { at: [s * 0.032, -0.048, 0.052], w: 0.005 },
              ],
              18,
            ),
            { sides: 16, ends: ["open", 0.004] },
          ),
          tint(SHADE, EDGE, 0.42),
        );

        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.005, 0.008, 0.064], w: 0.0055 },
                { at: [s * 0.03, 0.02, 0.06], w: 0.008 },
                { at: [s * 0.054, 0.022, 0.04], w: 0.0065 },
              ],
              16,
            ),
            { sides: 14, ends: ["open", 0.003] },
          ),
          tint(SHADE, EDGE, 0.4),
        );

        // Deep dark orbital hollow + cohesive sweeping burning eye flames.
        k.add(shape.ball(0.024, 24), SOCKET, { x: s * 0.031, y: 0.002, z: 0.05, s: [1.2, 0.8, 0.5], rz: s * 0.5 });
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.011, -0.007, 0.0655], w: 0.0035 },
                { at: [s * 0.026, 0.001, 0.0655], w: 0.0125 },
                { at: [s * 0.044, 0.013, 0.057], w: 0.01 },
                { at: [s * 0.072, 0.04, 0.034], w: 0.001 },
              ],
              26,
            ),
            { sides: 22, ends: [0.002, 0.001], side: [0, 1, 0] },
          ),
          (x) => tint(0xffb23e, 0xff2f45, (Math.abs(x) - 0.024) * 40),
          { glow: true },
        );
        k.add(new SphereGeometry(0.0078, 16, 12), 0xfff0c0, { x: s * 0.028, y: 0.002, z: 0.0755, s: [1.3, 0.8, 0.5], rz: s * 0.5, glow: true });
      });

      // Bold glowing jagged grin + sculpted sharp fangs.
      k.add(
        sweep(
          [
            { at: [-0.038, -0.038, 0.056], w: 0.006, h: 0.012 },
            { at: [0, -0.042, 0.064], w: 0.008, h: 0.014 },
            { at: [0.038, -0.038, 0.056], w: 0.006, h: 0.012 },
          ],
          { sides: 12, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        SOCKET,
      );
      const zig = Array.from({ length: 25 }, (_, i): V3 => {
        const x = (i - 12) * 0.003;
        return [x, -0.037 + (i % 2 ? -0.0085 : 0.005) + Math.abs(i - 12) * 0.0006, 0.067 - x * x * 9];
      });
      k.add(sheet([zig.map(([x, y, z]): V3 => [x, y - 0.0075, z]), zig.map(([x, y, z]): V3 => [x, y + 0.0025, z])], 0), 0xf2ecff, { glow: true });
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.011;
        const z = 0.0675 - x * x * 9;
        k.add(shape.cone(0.0036, 0.012, 10), 0xffffff, { x, y: -0.035 + Math.abs(i) * 0.0015, z, rx: Math.PI, glow: true });
      }
    }),
  );
}

function build(k: Kit): void {
  k.part("chest", [0, 0.4, -0.04], () => {
    k.soft(
      (_x, y) => (y - 0.36) / 0.09,
      () =>
        k.add(
          flesh(
            [
              { at: [0, 0.35, -0.05], w: 0.064, h: 0.056 },
              { at: [0, 0.42, -0.052], w: 0.047, h: 0.044 },
              { at: [0, 0.52, -0.03], w: 0.09, h: 0.074 },
              { at: [0, 0.62, 0.005], w: 0.15, h: 0.092 },
              { at: [0, 0.68, 0.03], w: 0.128, h: 0.076 },
              { at: [0, 0.72, 0.065], w: 0.056, h: 0.054 },
            ],
            84,
            { sides: 80, ends: ["open", "open"] },
          ),
          shadow,
        ),
    );

    // Recessed dark ribcage hollow + sculpted sternum ridge.
    k.add(
      sweep(
        [
          { at: [0, 0.495, 0.028], w: 0.046, h: 0.032 },
          { at: [0, 0.565, 0.046], w: 0.074, h: 0.044 },
          { at: [0, 0.625, 0.062], w: 0.07, h: 0.04 },
        ],
        { sides: 18, ends: ["open", "open"] },
      ),
      SOCKET,
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.505, 0.056], w: 0.01, h: 0.008 },
            { at: [0, 0.575, 0.084], w: 0.014, h: 0.01 },
            { at: [0, 0.638, 0.098], w: 0.018, h: 0.011 },
          ],
          16,
        ),
        { sides: 20, ends: [0.003, 0.004] },
      ),
      tint(SHADE, EDGE, 0.48),
    );

    both((s) => {
      for (const [y, z, w, rW] of [
        [0.618, 0.088, 0.124, 0.0095],
        [0.584, 0.076, 0.116, 0.01],
        [0.548, 0.064, 0.104, 0.0095],
        [0.514, 0.05, 0.088, 0.0085],
        [0.482, 0.036, 0.072, 0.0075],
      ] as const) {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.012, y + 0.012, z + 0.014], w: rW * 0.72 },
                { at: [s * w * 0.55, y + 0.011, z], w: rW * 1.1 },
                { at: [s * w * 0.98, y - 0.012, z - 0.062], w: rW * 0.55 },
              ],
              22,
            ),
            { sides: 20, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          tint(SHADE, EDGE, 0.5),
        );
      }
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.016, 0.646, 0.098], w: 0.011 },
              { at: [s * 0.075, 0.664, 0.068], w: 0.01 },
              { at: [s * 0.138, 0.678, 0.016], w: 0.013 },
            ],
            18,
          ),
          { sides: 18, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        tint(SHADE, EDGE, 0.45),
      );
      k.add(sweep([{ at: [s * 0.03, 0.722, 0.1], w: 0.012 }, { at: [s * 0.018, 0.66, 0.1], w: 0.008 }], { sides: 16, ends: ["open", "open"] }), tint(SHADE, EDGE, 0.34));
      k.add(sweep([{ at: [s * 0.044, 0.716, 0.088], w: 0.008 }, { at: [s * 0.056, 0.668, 0.074], w: 0.007 }], { sides: 14, ends: ["open", "open"] }), SHADE);
    });

    // Rich layered tattered shadow mantle/collar over the shoulders and upper back.
    const collar: Ring[] = [
      { at: [0, 0.61, 0.0], w: 0.152, h: 0.098 },
      { at: [0, 0.68, 0.03], w: 0.13, h: 0.08 },
      { at: [0, 0.73, 0.065], w: 0.06, h: 0.058 },
    ];
    for (const [t, n, long, w] of [
      [0.32, 28, 0.18, 0.034],
      [0.6, 24, 0.145, 0.03],
      [0.85, 20, 0.115, 0.025],
    ] as const) {
      for (let i = 0; i < n; i++) {
        const p = spot(collar, t, Math.PI / 2 + (i - (n - 1) / 2) * (4.1 / n));
        shadowLock(k, p, long * (i % 2 ? 1.0 : 0.8), w, [p.out[0] * 0.85, -1, p.out[2] * 0.85], 0.25, t > 0.5 ? SHADE : tint(SHADE, DEEP, 0.45));
      }
    }

    // Flared ridged shoulder blades & back scapula spurs.
    both((s) => {
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.06, 0.7, -0.01], w: 0.04, h: 0.032 },
              { at: [s * 0.15, 0.715, -0.01], w: 0.046, h: 0.034 },
              { at: [s * 0.228, 0.768, -0.05], w: 0.003, h: 0.003 },
            ],
            24,
          ),
          { sides: 26, ends: ["open", 0.002] },
        ),
        (x) => tint(SHADE, EDGE, (Math.abs(x) - 0.11) * 8.5),
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.07, 0.62, -0.06], w: 0.03 },
              { at: [s * 0.105, 0.642, -0.105], w: 0.018 },
              { at: [s * 0.132, 0.662, -0.152], w: 0.003 },
            ],
            18,
          ),
          { sides: 20, ends: ["open", 0.002] },
        ),
        (_x, _y, z) => tint(SHADE, EDGE, (-z - 0.06) * 9),
      );
    });

    // Sculpted upper dorsal spine spikes emerging cleanly above and through the cloak ridge.
    for (const [y, z, len] of [
      [0.7, -0.032, 0.095],
      [0.645, -0.068, 0.102],
      [0.585, -0.1, 0.096],
      [0.515, -0.112, 0.082],
    ] as const) {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, y, z], w: 0.019, h: 0.013 },
              { at: [0, y + 0.018, z - len * 0.5], w: 0.011, h: 0.008 },
              { at: [0, y + 0.028, z - len], w: 0.002, h: 0.002 },
            ],
            16,
          ),
          { sides: 18, ends: ["open", 0.001], side: [1, 0, 0] },
        ),
        (_x, _py, pz) => tint(SHADE, EDGE, (z - pz) / len),
      );
    }

    // Back shadow wisps (x1).
    k.part("x1", [0, 0.64, -0.08], () =>
      k.soft(
        (_x, y) => (0.66 - y) / 0.2,
        () => {
          wisp(k, [0, 0.66, -0.075], [0.01, 0.13, -0.27], 0.092, 0.05, 1);
          both((s) => wisp(k, [s * 0.09, 0.66, -0.06], [s * 0.15, 0.2, -0.24], 0.076, 0.04, s));
        },
      ),
    );

    buildHead(k);

    both((s: Side) => {
      const shoulder: V3 = on(s, [0.148, 0.665, 0.01]);
      const elbow: V3 = on(s, [0.258, 0.43, -0.052]);
      const wrist: V3 = on(s, [0.236, 0.215, 0.075]);
      const bendU = unit(minus(lerp(shoulder, wrist, 0.5), elbow));
      k.part(s > 0 ? "armL" : "armR", shoulder, () => {
        k.add(
          sweep(smooth(muscle(shoulder, elbow, 0.046, 0.041, 0.024, bendU, 0.42), 38), {
            sides: 54,
            ends: ["open", 0.012],
          }),
          shadow,
        );
        // Sculpted elbow cap & olecranon spur.
        k.add(shape.ball(0.022, 18), shadow, { x: elbow[0], y: elbow[1], z: elbow[2] });
        k.add(
          sweep(
            smooth(
              [
                { at: elbow, w: 0.021 },
                { at: [elbow[0] + s * 0.018, elbow[1] + 0.008, elbow[2] - 0.048], w: 0.012 },
                { at: [elbow[0] + s * 0.032, elbow[1] + 0.014, elbow[2] - 0.092], w: 0.002 },
              ],
              16,
            ),
            { sides: 20, ends: ["open", 0.001] },
          ),
          (_x, _y, z) => tint(SHADE, EDGE, (elbow[2] - z) * 11),
        );
        k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
          k.add(
            sweep(smooth(muscle(elbow, wrist, 0.024, 0.033, 0.017, plus([0, 0, 0], [bendU, -1]), 0.3), 38), {
              sides: 54,
              ends: ["open", "open"],
            }),
            shadow,
          );
          k.add(
            sweep(
              [
                { at: lerp(elbow, wrist, 0.12), w: 0.009 },
                { at: lerp(elbow, wrist, 0.5), w: 0.011 },
                { at: lerp(elbow, wrist, 0.88), w: 0.006 },
              ],
              { sides: 16, ends: ["open", "open"] },
            ),
            tint(SHADE, EDGE, 0.38),
          );
          sculptedClawHand(k, s, wrist, elbow);
        });
      });
    });
  });

  both((s: Side) => {
    const hip: V3 = on(s, [0.056, 0.375, -0.05]);
    const knee: V3 = on(s, [0.112, 0.25, 0.045]);
    const hock: V3 = on(s, [0.104, 0.115, -0.09]);
    const ankle: V3 = on(s, [0.106, 0.036, -0.03]);
    const bend = unit(minus(lerp(hip, hock, 0.5), knee));
    k.part(s > 0 ? "legL" : "legR", hip, () => {
      const thighRings = smooth(
        muscle(hip, knee, 0.05, 0.052, 0.024, plus([0, 0, 0], [bend, -1])).map((r) => ({ ...r, w: r.w * 0.92, h: r.w * 1.06 })),
        38,
      );
      k.add(sweep(thighRings, { sides: 54, ends: ["open", 0.012] }), shadow);
      k.add(shape.ball(0.018, 18), tint(SHADE, EDGE, 0.35), { x: knee[0], y: knee[1] + 0.005, z: knee[2] + 0.014, s: [0.85, 1.1, 0.7] });

      k.part(s > 0 ? "shinL" : "shinR", knee, () => {
        const lowerRings = smooth(
          [...muscle(knee, hock, 0.023, 0.032, 0.018, bend, 0.32).slice(0, 3), { at: hock, w: 0.018 }, { at: ankle, w: 0.016 }],
          34,
        );
        k.add(sweep(lowerRings, { sides: 40, ends: ["open", "open"] }), shadow);
        k.add(
          sweep(
            [
              { at: [knee[0], knee[1] - 0.02, knee[2] - 0.018], w: 0.0065 },
              { at: [hock[0], hock[1] + 0.01, hock[2] - 0.012], w: 0.0055 },
            ],
            { sides: 14, ends: ["open", "open"] },
          ),
          tint(SHADE, EDGE, 0.4),
        );
        k.add(
          sweep(
            smooth(
              [
                { at: hock, w: 0.018 },
                { at: [hock[0], hock[1] + 0.022, hock[2] - 0.028], w: 0.01 },
                { at: [hock[0], hock[1] + 0.038, hock[2] - 0.056], w: 0.002 },
              ],
              16,
            ),
            { sides: 20, ends: ["open", 0.001] },
          ),
          (_x, _y, z) => tint(SHADE, EDGE, (hock[2] - z) * 18),
        );
        sculptedPaw(k, s, ankle);
      });
    });
  });

  k.part("x2", [0, 0.38, -0.08], () =>
    k.soft(
      (_x, y) => (0.4 - y) / 0.15,
      () => both((s) => wisp(k, [s * 0.036, 0.385, -0.07], [s * 0.05, 0.1, -0.2], 0.054, 0.024, s)),
    ),
  );
}

export const shadowStalker: Finished = { ...ORDINARY, build };

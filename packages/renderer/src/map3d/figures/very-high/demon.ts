// Very-high-detail Demon: ~8x geometric resolution of high-detail Demon,
// with 64-sided muscular crimson torso, 8x21 segmented belly scutes, 32-sided pectorals/lats,
// 58-sided fanged head with 36-sided ridged ivory horns, 18x24 veined leather bat wings,
// 46-sided limbs with 20-sided articulated 4-fingered claw hands and 18-sided clawed toes,
// and 34-sided spine-ridged barbed tail.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { on, type Side, tint } from "../fiends";
import type { Finished } from "../finished";
import { followsFinger, muscle, nearBone } from "../pelt";
import { both, shade } from "../soldier";

const ORDINARY = finished("demon")!;

const SKIN = 0xe4553a;
const BACK = 0xc23c30;
const BELLY = 0xf2a765;
const HORN = 0xf4e8c8;
const CLAW = 0xf4e8c8;
const MOUTH = 0x4a1512;

const hide: Paint = (_x, _y, _z, n) => tint(SKIN, BACK, (-n.z + n.y * 0.25 - 0.3) * 1.3);
const limb: Paint = (x, y, _z, n) =>
  tint(BACK, tint(SKIN, BACK, (-n.z + n.y * 0.25 - 0.3) * 1.3), Math.abs(x) > 0.17 ? (y - 0.3) * 9 : (y - 0.04) * 8);

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V3, ...more: readonly (readonly [V3, number])[]): V3 =>
  more.reduce<V3>((p, [v, f]) => [p[0] + v[0] * f, p[1] + v[1] * f, p[2] + v[2] * f], a);
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Sculpted articulated demon claw hand with knuckle ridges, 4 fingers + thumb and curved ivory talons. */
function demonHand(k: Kit, s: Side, at: V3, from: V3): void {
  const size = 0.056;
  const d = unit(minus(at, from));
  const n = unit(cross(d, [1, 0, 0.001]));
  const a = unit(cross(n, d));

  k.add(
    sweep(
      smooth([
        { at: plus(at, [d, -size * 0.25]), w: size * 0.44, h: size * 0.36 },
        { at: plus(at, [d, size * 0.3]), w: size * 0.72, h: size * 0.44 },
        { at: plus(at, [d, size * 0.8]), w: size * 0.64, h: size * 0.34 },
      ], 8),
      { sides: 32, ends: ["open", size * 0.12], side: a },
    ),
    BACK,
  );

  const finger = (root: V3, way: V3, len: number, w: number): void => {
    const curl: V3 = [0, -0.7, 0.2];
    const j1 = plus(root, [way, len * 0.42]);
    const j2 = plus(j1, [way, len * 0.26], [curl, len * 0.16]);
    const nail = plus(j2, [way, len * 0.18], [curl, len * 0.18]);
    const tip = plus(nail, [way, len * 0.24], [curl, len * 0.42]);
    k.add(sweep(smooth([{ at: plus(at, [d, size * 0.18]), w: w * 0.55 }, { at: root, w: w * 0.85 }], 8), { sides: 14, ends: ["open", "open"] }), shade(BACK, 0.94));
    const segs = smooth(
      [
        { at: root, w: w * 1.04 },
        { at: j1, w: w * 0.98 },
        { at: j2, w: w * 0.88 },
        { at: nail, w: w * 0.74 },
      ],
      24,
    );
    k.add(sweep(segs, { sides: 24, ends: ["open", "open"] }), BACK);
    k.add(
      sweep(
        smooth(
          [
            { at: nail, w: w * 0.86 },
            { at: lerp(nail, tip, 0.52), w: w * 0.52 },
            { at: tip, w: 0.0015 },
          ],
          18,
        ),
        { sides: 22, ends: ["open", 0.001] },
      ),
      CLAW,
      { shine: 0.22 },
    );
  };

  for (let i = 0; i < 4; i++) {
    const t = (i / 3) * 2 - 1;
    finger(plus(at, [d, size * 0.7], [a, t * size * 0.46]), unit(plus(d, [a, t * 0.6])), size * 1.7 * (1 - Math.abs(t) * 0.12), size * 0.23);
  }
  finger(plus(at, [d, size * 0.2], [a, -s * size * 0.45]), unit(plus(d, [a, -s * 1.1])), size * 1.15, size * 0.22);
}

/** Sculpted muscular clawed demon foot with 3 articulated toes + rear dewclaw. */
function demonFoot(k: Kit, s: Side, [x, y, z]: V3): void {
  const size = 0.058;
  k.group({ x, z, ry: s * 0.2 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, y, -size * 0.35], w: size * 0.42, h: size * 0.4 },
            { at: [0, size * 0.42, size * 0.25], w: size * 0.64, h: size * 0.4 },
            { at: [0, size * 0.27, size * 0.95], w: size * 0.72, h: size * 0.26 },
          ],
          20,
        ),
        { sides: 30, ends: ["open", size * 0.15], square: 2.5 },
      ),
      BACK,
    );
    for (let i = -1; i <= 1; i++) {
      const tx = i * size * 0.5;
      const root: V3 = [tx * 0.78, size * 0.28, size * 0.86];
      const knuckle: V3 = [tx * 0.95, size * 0.22, size * 1.18];
      const base: V3 = [tx * 1.02, size * 0.15, size * (1.3 - Math.abs(i) * 0.1)];
      const tip: V3 = [tx * 1.14, size * 0.04, size * (1.76 - Math.abs(i) * 0.14)];
      k.add(sweep(smooth([{ at: root, w: size * 0.25 }, { at: knuckle, w: size * 0.28 }, { at: base, w: size * 0.22 }], 10), { sides: 18, ends: ["open", "open"] }), BACK);
      k.add(
        sweep(
          smooth(
            [
              { at: base, w: size * 0.22 },
              { at: lerp(base, tip, 0.55), w: size * 0.12 },
              { at: tip, w: 0.0015 },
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
        smooth([
          { at: [0, size * 0.32, -size * 0.35], w: size * 0.15 },
          { at: [0, size * 0.16, -size * 0.68], w: 0.002 },
        ], 8),
        { sides: 14, ends: ["open", 0.001] },
      ),
      CLAW,
      { shine: 0.2 },
    );
  });
}

/** High-resolution veined bat wing with smooth finger bones, sculpted thumb claw and taut scalloped membrane. */
function sculptedBatWing(k: Kit, s: Side): void {
  const bone = BACK;
  const inner = 0x9c3a30;
  const outer = 0xf0904e;
  const thick = 0.021;
  const cut = 0.22;
  const root = on(s, [0.07, 0.5, -0.075]);
  const elbow = on(s, [0.215, 0.665, -0.15]);
  const wrist = on(s, [0.32, 0.79, -0.13]);
  const foot = on(s, [0.06, 0.32, -0.08]);
  const tips = ([
    [0.57, 0.83, -0.18],
    [0.6, 0.62, -0.24],
    [0.5, 0.42, -0.28],
    [0.31, 0.32, -0.25],
  ] as const).map((p) => on(s, p));

  const reach = Math.hypot(...minus(tips[0]!, wrist));
  const finger = (i: number, t: number): V3 =>
    plus(lerp(wrist, tips[i]!, t), [[s * 0.35, 1, -0.3], Math.sin(t * Math.PI) * reach * 0.1 * (1 - i * 0.2)]);
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], reach * 0.16);
  const paint: Paint = (x, y, z) => {
    const vein = Math.max(0, Math.sin((x * 38 + y * 52) * 1.4)) * 0.14;
    return tint(tint(inner, outer, (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach - 0.2) * 1.2), bone, Math.min(1, near(x, y, z) * 0.62 + vein));
  };

  const rows = 24;
  const cols = 32;
  const skin = (edge: (t: number, u: number) => V3): void => {
    const grid = Array.from({ length: rows }, (_, j) =>
      Array.from({ length: cols }, (_, i): V3 => {
        const [t, u] = [j / (rows - 1), i / (cols - 1)];
        const arc = Math.sin(u * Math.PI);
        const p = edge(t * (1 - cut * arc), u);
        return [p[0], p[1] - arc * t * reach * 0.03, p[2] - arc * t * reach * 0.09];
      }),
    );
    if (s < 0) for (const r of grid) r.reverse();
    k.add(sheet(grid, 0.004), paint);
  };

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: root, w: thick * 1.75 },
            { at: lerp(root, elbow, 0.5), w: thick * 1.38 },
            { at: elbow, w: thick * 1.15 },
            { at: lerp(elbow, wrist, 0.5), w: thick * 1.06 },
            { at: wrist, w: thick },
          ],
          32,
        ),
        { sides: 28, ends: ["open", thick * 0.6], side: [0, 0, 1] },
      ),
      bone,
    );
    k.add(new SphereGeometry(thick * 1.2, 20, 14), bone, { x: elbow[0], y: elbow[1], z: elbow[2] });
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      tips.forEach((_, i) =>
        k.add(
          sweep(
            smooth(
              [0, 0.35, 0.7, 1].map((t): Ring => ({ at: finger(i, t), w: thick * 0.82 * (1 - t * 0.8) })),
              24,
            ),
            { sides: 20, ends: ["open", thick * 0.35], side: [0, 0, 1] },
          ),
          bone,
        ),
      );
      for (let i = 0; i + 1 < tips.length; i++) skin((t, u) => lerp(finger(i, t), finger(i + 1, t), u));
      k.add(
        sweep(
          smooth(
            [
              { at: wrist, w: thick * 0.8 },
              { at: plus(wrist, [[s * 0.1, 0.8, 0.5], thick * 3.0]), w: thick * 0.55 },
              { at: plus(wrist, [[0, 0.75, 1], thick * 4.7]), w: 0.0015 },
            ],
            14,
          ),
          { sides: 16, ends: ["open", 0.001] },
        ),
        HORN,
        { shine: 0.3 },
      );
      const arms = (u: number): V3 => (u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1));
      const last = tips.length - 1;
      k.soft(followsFinger([foot, root, elbow, wrist], (t) => finger(last, t)), () => {
        skin((t, u) => (u <= 0.001 ? finger(last, t) : lerp(arms(1 - u), lerp(tips[last]!, foot, u), t)));
      });
    });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.555, 0.04], () =>
    k.group({ y: 0.624, z: 0.075, s: 1.34 }, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.036, 0.004], w: 0.058, h: 0.054 },
              { at: [0, -0.008, 0], w: 0.068, h: 0.06 },
              { at: [0, 0.028, -0.006], w: 0.062, h: 0.058 },
              { at: [0, 0.054, -0.01], w: 0.04, h: 0.042 },
            ],
            34,
          ),
          { sides: 58, ends: ["open", 0.01] },
        ),
        hide,
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.034, 0.03], w: 0.047, h: 0.036 },
              { at: [0, -0.012, 0.035], w: 0.044, h: 0.032 },
            ],
            14,
          ),
          { sides: 34, ends: ["open", 0.006], square: 2.4 },
        ),
        SKIN,
      );
      k.add(sweep(smooth([{ at: [0, 0.014, 0.056], w: 0.012 }, { at: [0, -0.012, 0.066], w: 0.014 }], 10), { sides: 18, ends: ["open", 0.004] }), BACK);
      k.add(
        sweep(
          smooth([
            { at: [0, -0.044, 0.028], w: 0.05, h: 0.036 },
            { at: [0, -0.032, 0.03], w: 0.048, h: 0.037 },
          ], 8),
          { sides: 26, ends: [0, 0], square: 2.4 },
        ),
        MOUTH,
      );
      for (const x of [-0.026, -0.01, 0.01, 0.026]) {
        k.add(shape.cone(0.0048, 0.013, 14), 0xfffaf0, { x, y: -0.036, z: 0.066 - x * x * 4, rx: Math.PI });
      }

      k.part("jaw", [0, -0.04, -0.01], () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, -0.072, 0.026], w: 0.038, h: 0.03 },
                { at: [0, -0.052, 0.024], w: 0.056, h: 0.046 },
                { at: [0, -0.041, 0.022], w: 0.057, h: 0.047 },
              ],
              18,
            ),
            { sides: 40, ends: [0.006, 0], square: 2.4 },
          ),
          shade(SKIN, 0.9),
        );
        k.add(sweep(smooth([{ at: [-0.018, -0.066, 0.052], w: 0.007 }, { at: [0, -0.07, 0.057], w: 0.009 }, { at: [0.018, -0.066, 0.052], w: 0.007 }], 14), { sides: 16, ends: [0.003, 0.003], side: [0, 1, 0] }), shade(SKIN, 0.86));
        both((s) =>
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.032, -0.046, 0.062], w: 0.0105 },
                  { at: [s * 0.037, -0.022, 0.072], w: 0.008 },
                  { at: [s * 0.033, 0.002, 0.07], w: 0.0015 },
                ],
                16,
              ),
              { sides: 18, ends: ["open", 0.001] },
            ),
            0xfffaf0,
            { shine: 0.2 },
          ),
        );
        for (const x of [-0.018, -0.009, 0, 0.009, 0.018]) {
          k.add(shape.cone(0.0046, 0.015, 14), 0xfffaf0, { x, y: -0.036, z: 0.067 - x * x * 4 });
        }
      });

      both((s) => {
        k.add(shape.rock(0.0165, 2), 0x5a1612, { x: s * 0.03, y: 0.013, z: 0.05, s: [1.2, 0.85, 0.5] });
        k.add(new SphereGeometry(0.0125, 24, 18), 0xffe04a, { x: s * 0.03, y: 0.012, z: 0.0565, s: [1.2, 0.8, 0.6], rz: s * 0.35, glow: true });
        k.add(new SphereGeometry(0.0065, 14, 10), 0xfff8c8, { x: s * 0.029, y: 0.012, z: 0.0625, s: [1.0, 0.7, 0.5], rz: s * 0.35, glow: true });
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.004, 0.02, 0.063], w: 0.0095 },
                { at: [s * 0.032, 0.034, 0.058], w: 0.012 },
                { at: [s * 0.06, 0.036, 0.03], w: 0.006 },
              ],
              18,
            ),
            { sides: 18, ends: [0.004, 0.004] },
          ),
          BACK,
        );
        k.add(new SphereGeometry(0.0062, 10, 8), MOUTH, { x: s * 0.01, y: -0.013, z: 0.068 });
        const hornRings = smooth(
          [
            { at: [s * 0.042, 0.032, -0.002], w: 0.024 },
            { at: [s * 0.088, 0.054, 0], w: 0.021 },
            { at: [s * 0.116, 0.1, 0.004], w: 0.013 },
            { at: [s * 0.112, 0.146, 0.01], w: 0.0015 },
          ],
          40,
        ).map((r, idx) => ({ ...r, w: r.w * (idx % 2 ? 0.92 : 1.06) }));
        k.add(
          sweep(hornRings, { sides: 36, ends: ["open", 0.001] }),
          (_x, y) => (y < 0.05 ? shade(HORN, 0.72) : HORN),
          { shine: 0.25 },
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.058, -0.006, -0.006], w: 0.019, h: 0.009 },
                { at: [s * 0.084, 0, -0.02], w: 0.011, h: 0.0055 },
                { at: [s * 0.11, 0.005, -0.038], w: 0.002, h: 0.002 },
              ],
              16,
            ),
            { sides: 18, ends: ["open", 0.001], side: [0, 1, 0] },
          ),
          SKIN,
        );
      });
    }),
  );
}

function build(k: Kit): void {
  k.part("chest", [0, 0.32, 0], () => {
    k.soft(
      (_x, y) => (y - 0.27) / 0.09,
      () =>
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.235, -0.02], w: 0.084, h: 0.074 },
                { at: [0, 0.3, -0.004], w: 0.102, h: 0.09 },
                { at: [0, 0.38, 0.008], w: 0.118, h: 0.098 },
                { at: [0, 0.465, 0.014], w: 0.158, h: 0.106 },
                { at: [0, 0.525, 0.014], w: 0.146, h: 0.088 },
                { at: [0, 0.57, 0.03], w: 0.07, h: 0.066 },
              ],
              68,
            ),
            { sides: 72, ends: [0.03, 0.01], square: 2.2 },
          ),
          hide,
        ),
    );

    both((s) => {
      k.add(new SphereGeometry(0.062, 32, 24), BACK, { x: s * 0.062, y: 0.465, z: -0.062, s: [0.95, 1.08, 0.62], rz: s * 0.35 });
      k.add(
        sweep(
          smooth([
            { at: [s * 0.022, 0.522, 0.072], w: 0.013 },
            { at: [s * 0.088, 0.526, 0.052], w: 0.014 },
            { at: [s * 0.146, 0.512, 0.018], w: 0.015 },
          ], 14),
          { sides: 18, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        BACK,
      );
      for (const [sx, sy, sz, sr] of [
        [0.142, 0.53, 0.016, 0.014],
        [0.166, 0.516, 0.01, 0.012],
      ] as const) {
        k.add(shape.cone(sr, sr * 1.4, 14), shade(HORN, 0.85), { x: s * sx, y: sy, z: sz, rz: -s * 0.55 });
      }
    });

    k.soft(
      (_x, y) => (y - 0.27) / 0.09,
      () => {
        for (const [y, z, w, h, dark] of [
          [0.252, 0.064, 0.052, 0.022, true],
          [0.288, 0.075, 0.06, 0.024, false],
          [0.324, 0.086, 0.067, 0.026, true],
          [0.362, 0.094, 0.071, 0.028, false],
          [0.398, 0.1, 0.065, 0.026, true],
        ] as const) {
          const rows = Array.from({ length: 10 }, (_, rIdx) => {
            const u = rIdx / 9;
            const dy = -0.016 + u * 0.032;
            const bulge = Math.sin(u * Math.PI) * 0.35 + 0.65;
            return Array.from({ length: 27 }, (_, i): V3 => {
              const a = ((i / 26) - 0.5) * Math.PI * 0.95;
              const cleft = i === 13 ? 0.94 : 1.0;
              return [Math.sin(a) * w, y + dy, z + Math.cos(a) * h * bulge * cleft];
            });
          });
          k.add(sheet(rows, 0), dark ? shade(BELLY, 0.91) : BELLY);
        }
        both((s) => {
          k.add(new SphereGeometry(0.058, 32, 24), SKIN, { x: s * 0.058, y: 0.454, z: 0.082, s: [1.08, 0.72, 0.6], rz: s * 0.1 });
          for (const sy of [0.37, 0.402, 0.43]) {
            k.add(
              sweep(
                smooth([
                  { at: [s * 0.082, sy, 0.072], w: 0.0075 },
                  { at: [s * 0.122, sy - 0.006, 0.02], w: 0.0085 },
                  { at: [s * 0.104, sy - 0.01, -0.042], w: 0.0055 },
                ], 12),
                { sides: 14, ends: ["open", "open"] },
              ),
              shade(SKIN, 0.9),
            );
          }
        });
      },
    );

    for (const [y, z, len, r] of [
      [0.545, -0.058, 0.075, 0.021],
      [0.485, -0.088, 0.086, 0.023],
      [0.42, -0.09, 0.082, 0.021],
      [0.355, -0.088, 0.074, 0.019],
      [0.295, -0.084, 0.062, 0.016],
    ] as const) {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, y, z], w: r },
              { at: [0, y + 0.012, z - len * 0.55], w: r * 0.55 },
              { at: [0, y + 0.002, z - len], w: 0.002 },
            ],
            16,
          ),
          { sides: 18, ends: ["open", 0.001], side: [1, 0, 0] },
        ),
        (_x, _py, pz) => (pz > z - len * 0.35 ? shade(HORN, 0.78) : HORN),
        { shine: 0.2 },
      );
    }

    buildHead(k);

    both((s: Side) => {
      const shoulder = on(s, [0.155, 0.505, 0.014]);
      const elbow = on(s, [0.258, 0.395, -0.002]);
      const wrist = on(s, [0.262, 0.33, 0.14]);
      const bend = unit(minus(lerp(shoulder, wrist, 0.5), elbow));
      k.part(s > 0 ? "armL" : "armR", shoulder, () => {
        k.add(sweep(smooth(muscle(shoulder, elbow, 0.064, 0.064, 0.04, bend, 0.42), 44), { sides: 54, ends: [0.036, 0.02] }), limb);
        k.add(new SphereGeometry(0.032, 22, 16), limb, { x: elbow[0], y: elbow[1], z: elbow[2] });
        k.add(
          sweep(
            smooth([
              { at: elbow, w: 0.016 },
              { at: [elbow[0] + s * 0.018, elbow[1] + 0.012, elbow[2] - 0.048], w: 0.002 },
            ], 10),
            { sides: 16, ends: ["open", 0.001] },
          ),
          HORN,
          { shine: 0.2 },
        );
        k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
          k.add(sweep(smooth(muscle(elbow, wrist, 0.039, 0.057, 0.032, plus([0, 0, 0], [bend, -1]), 0.3), 44), { sides: 54, ends: ["open", "open"] }), limb);
          for (const t of [0.28, 0.54, 0.78]) {
            const p = lerp(elbow, wrist, t);
            k.add(shape.cone(0.009, 0.022, 14), HORN, { x: p[0] + s * 0.032, y: p[1] + 0.012, z: p[2] - 0.02, rx: -0.6, rz: -s * 0.8 });
          }
          demonHand(k, s, wrist, elbow);
        });
      });

      sculptedBatWing(k, s);
    });
  });

  both((s: Side) => {
    const hip = on(s, [0.074, 0.25, -0.01]);
    const knee = on(s, [0.122, 0.17, 0.06]);
    const hock = on(s, [0.114, 0.1, -0.052]);
    const ankle = on(s, [0.116, 0.05, -0.02]);
    const bend = unit(minus(lerp(hip, hock, 0.5), knee));
    k.part(s > 0 ? "legL" : "legR", hip, () => {
      const thighRings = smooth(
        muscle(hip, knee, 0.068, 0.074, 0.043, plus([0, 0, 0], [bend, -1])).map((r) => ({ ...r, w: r.w * 0.92, h: r.w * 1.06 })),
        44,
      );
      k.add(sweep(thighRings, { sides: 54, ends: ["open", 0.02] }), limb);
      k.add(new SphereGeometry(0.028, 22, 16), limb, { x: knee[0], y: knee[1] + 0.005, z: knee[2] + 0.015 });
      k.part(s > 0 ? "shinL" : "shinR", knee, () => {
        const lowerRings = smooth(
          [...muscle(knee, hock, 0.042, 0.046, 0.032, bend, 0.32).slice(0, 3), { at: hock, w: 0.032 }, { at: ankle, w: 0.029 }],
          44,
        );
        k.add(sweep(lowerRings, { sides: 52, ends: ["open", "open"] }), limb);
        k.add(
          sweep(
            smooth([
              { at: hock, w: 0.014 },
              { at: [hock[0], hock[1] + 0.022, hock[2] - 0.04], w: 0.002 },
            ], 10),
            { sides: 14, ends: ["open", 0.001] },
          ),
          HORN,
        );
        demonFoot(k, s, ankle);
      });
    });
  });

  k.part("tail", [0, 0.25, -0.07], () => {
    k.soft(
      (_x, _y, z) => (-0.05 - z) / 0.08,
      () =>
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.25, -0.06], w: 0.042 },
                { at: [0.02, 0.19, -0.15], w: 0.034 },
                { at: [0.09, 0.15, -0.23], w: 0.027 },
              ],
              24,
            ),
            { sides: 34, ends: ["open", "open"] },
          ),
          hide,
        ),
    );
    k.part("tailEnd", [0.09, 0.15, -0.23], () => {
      const endRings = smooth(
        [
          { at: [0.09, 0.15, -0.23], w: 0.027 },
          { at: [0.19, 0.15, -0.25], w: 0.021 },
          { at: [0.27, 0.21, -0.22], w: 0.016 },
          { at: [0.29, 0.28, -0.19], w: 0.012 },
        ],
        32,
      );
      k.add(sweep(endRings, { sides: 34, ends: ["open", "open"] }), hide);
      for (const [tx, ty, tz, rx, rz] of [
        [0.14, 0.174, -0.245, -0.2, -0.2],
        [0.2, 0.174, -0.248, -0.2, -0.45],
        [0.255, 0.21, -0.226, 0.2, -0.75],
      ] as const) {
        k.add(shape.cone(0.0085, 0.026, 14), HORN, { x: tx, y: ty, z: tz, rx, rz });
      }
      k.group({ x: 0.291, y: 0.29, z: -0.187, rx: 0.3 }, () => {
        const bladeRows: V3[][] = [
          [[-0.01, -0.012, 0], [-0.005, -0.01, 0.008], [0, -0.008, 0.012], [0.005, -0.01, 0.008], [0.01, -0.012, 0], [0.005, -0.01, -0.008], [0, -0.008, -0.012], [-0.005, -0.01, -0.008], [-0.01, -0.012, 0]],
          [[-0.048, 0.002, 0], [-0.024, 0.005, 0.011], [0, 0.008, 0.016], [0.024, 0.005, 0.011], [0.048, 0.002, 0], [0.024, 0.005, -0.011], [0, 0.008, -0.016], [-0.024, 0.005, -0.011], [-0.048, 0.002, 0]],
          [[-0.037, 0.024, 0], [-0.018, 0.026, 0.009], [0, 0.028, 0.013], [0.018, 0.026, 0.009], [0.037, 0.024, 0], [0.018, 0.026, -0.009], [0, 0.028, -0.013], [-0.018, 0.026, -0.009], [-0.037, 0.024, 0]],
          [[-0.026, 0.046, 0], [-0.013, 0.047, 0.007], [0, 0.048, 0.01], [0.013, 0.047, 0.007], [0.026, 0.046, 0], [0.013, 0.047, -0.007], [0, 0.048, -0.01], [-0.013, 0.047, -0.007], [-0.026, 0.046, 0]],
          [[-0.013, 0.072, 0], [-0.006, 0.073, 0.003], [0, 0.073, 0.005], [0.006, 0.073, 0.003], [0.013, 0.072, 0], [0.006, 0.073, -0.003], [0, 0.073, -0.005], [-0.006, 0.073, -0.003], [-0.013, 0.072, 0]],
          [[0, 0.098, 0], [0, 0.098, 0], [0, 0.098, 0], [0, 0.098, 0], [0, 0.098, 0], [0, 0.098, 0], [0, 0.098, 0], [0, 0.098, 0], [0, 0.098, 0]],
        ];
        k.add(sheet(bladeRows, 0), (_x, y) => (y > 0.05 ? shade(BACK, 0.88) : BACK), { facet: true });
      });
    });
  });
}

export const demon: Finished = { ...ORDINARY, build };

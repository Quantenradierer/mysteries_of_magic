// High-detail Demon Lord (docs/art/high-detail.md): towering crimson-violet overlord with 3-tier riveted
// iron-and-gold pauldrons, sculpted musculature over glowing chest fissures, gold-trimmed bracers and
// blazing spell-flame in the raised left hand, ridged ram's horns and jeweled crown of flame, sculpted
// gold skull belt buckle, folded loincloths, cloven iron hooves, veined violet wings, and barbed tail.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import type { Fire } from "../chaos";
import { on, type Side, tint } from "../fiends";
import type { Finished } from "../finished";
import { followsFinger, muscle, nearBone } from "../pelt";
import { both, cap, GOLD, shade } from "../soldier";

const ORDINARY = finished("demon-lord")!;

const SKIN = 0xb02c44;
const BACK = 0x8c2a4e;
const DARK_SKIN = 0x7c1f3e;
const HORN = 0xe9dcc4;
const CLAW = 0xf0e4cc;
const IRON = 0x6a5a78;
const CLOTH = 0x6a4480;
const FIRE: Fire = { root: 0xffee9a, middle: 0xffa52a, tip: 0xe8481a };
const TAU = Math.PI * 2;

const hide: Paint = (_x, _y, _z, n) => tint(SKIN, BACK, (-n.z + n.y * 0.2 - 0.25) * 1.3);
const limb: Paint = (x, y, z, n) =>
  tint(DARK_SKIN, hide(x, y, z, n), Math.abs(x) > 0.2 ? (y - 0.44) * 7 : (y - 0.1) * 5);

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V3, ...more: readonly (readonly [V3, number])[]): V3 =>
  more.reduce<V3>((p, [v, f]) => [p[0] + v[0] * f, p[1] + v[1] * f, p[2] + v[2] * f], a);
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Sculpted smooth curling flame tongue. */
function flameTongue(k: Kit, origin: V3, height: number, width: number, bend: number, sides = 8, steps = 7): void {
  const wide = [0.64, 1.0, 0.86, 0.54, 0.03];
  const curl = bend < 0 ? -0.35 : 0.35;
  const control = [0, 0.22, 0.46, 0.74, 1].map((t, i): Ring => {
    const swing = Math.sin(t * Math.PI * 1.35) * curl * width;
    const far = t * t;
    return {
      at: [origin[0] + bend * far + swing, origin[1] + height * t, origin[2]],
      w: width * wide[i]!,
    };
  });
  k.add(
    sweep(smooth(control, steps), { sides, ends: [width * 0.28, 0.001] }),
    (_x, y) => {
      const t = Math.min(1, Math.max(0, (y - origin[1]) / height));
      return t < 0.45
        ? tint(FIRE.root, FIRE.middle, t / 0.45)
        : tint(FIRE.middle, FIRE.tip, (t - 0.45) / 0.55);
    },
    { glow: true },
  );
}

/** Articulated 4-fingered claw hand with segmented phalanges and ivory talons. */
function lordHand(k: Kit, s: Side, at: V3, from: V3, size: number, long: number, spread: number, curl: V3): void {
  const d = unit(minus(at, from));
  const n = unit(cross(d, [1, 0, 0.001]));
  const a = unit(cross(n, d));
  const skinCol = 0x9a2844;

  k.add(
    sweep(
      [
        { at: plus(at, [d, -size * 0.25]), w: size * 0.44, h: size * 0.36 },
        { at: plus(at, [d, size * 0.3]), w: size * 0.7, h: size * 0.44 },
        { at: plus(at, [d, size * 0.8]), w: size * 0.62, h: size * 0.34 },
      ],
      { sides: 12, ends: ["open", size * 0.12], side: a },
    ),
    skinCol,
  );

  const finger = (root: V3, way: V3, len: number, w: number): void => {
    const j1 = plus(root, [way, len * 0.42]);
    const j2 = plus(j1, [way, len * 0.26], [curl, len * 0.16]);
    const nail = plus(j2, [way, len * 0.18], [curl, len * 0.18]);
    const tip = plus(nail, [way, len * 0.24], [curl, len * 0.4]);
    const segs = smooth(
      [
        { at: root, w: w * 1.04 },
        { at: j1, w: w * 0.96 },
        { at: j2, w: w * 0.86 },
        { at: nail, w: w * 0.72 },
      ],
      7,
    );
    k.add(sweep(segs, { sides: 7, ends: ["open", "open"] }), skinCol);
    k.add(
      sweep(
        smooth(
          [
            { at: nail, w: w * 0.85 },
            { at: lerp(nail, tip, 0.52), w: w * 0.5 },
            { at: tip, w: 0.0015 },
          ],
          5,
        ),
        { sides: 7, ends: ["open", 0.001] },
      ),
      CLAW,
      { shine: 0.22 },
    );
  };

  for (let i = 0; i < 4; i++) {
    const t = (i / 3) * 2 - 1;
    finger(plus(at, [d, size * 0.7], [a, t * size * 0.46]), unit(plus(d, [a, t * spread])), size * 1.7 * long * (1 - Math.abs(t) * 0.12), size * 0.22);
  }
  finger(plus(at, [d, size * 0.2], [a, -s * size * 0.45]), unit(plus(d, [a, -s * 1.1])), size * 1.15 * Math.sqrt(long), size * 0.21);
}

/** Gold-trimmed dark iron bracer with raised rims and rivets. */
function lordBracer(k: Kit, at: V3, from: V3): void {
  const p = (t: number): V3 => lerp(at, from, t);
  k.add(sweep([{ at: p(0.08), w: 0.05 }, { at: p(0.3), w: 0.06 }, { at: p(0.52), w: 0.068 }], { sides: 16, ends: [0, 0] }), IRON, { shine: 0.65 });
  for (const t of [0.08, 0.46]) {
    k.add(sweep([{ at: p(t), w: 0.053 + t * 0.036 }, { at: p(t + 0.08), w: 0.054 + t * 0.038 }], { sides: 16, ends: [0, 0] }), GOLD, { shine: 0.75 });
  }
  // Raised dorsal vambrace rib.
  k.add(sweep([{ at: p(0.12), w: 0.012 }, { at: p(0.46), w: 0.015 }], { sides: 6, ends: [0.004, 0.004] }), GOLD, { shine: 0.75 });
}

/** Ornate 3-tier lapped iron-and-gold shoulder pauldron with rivets and ridged horns. */
function pauldron(k: Kit, s: Side): void {
  const pivot: V3 = [s * 0.19, 0.74, 0];
  k.part(s > 0 ? "x1" : "x2", pivot, () =>
    k.group({ x: s * 0.194, y: 0.755, z: 0.006, rz: -s * 0.42 }, () => {
      for (let i = 2; i >= 0; i--) {
        const r = 0.088 - i * 0.006;
        const dx = s * i * 0.018;
        const dy = -i * 0.028;
        k.add(cap(r, 0.06, 16), IRON, { x: dx, y: dy, shine: 0.65 });
        k.add(
          sweep(
            [
              { at: [0, -0.024, 0], w: r * 1.02 },
              { at: [0, -0.016, 0], w: r * 1.05 },
              { at: [0, -0.008, 0], w: r * 1.0 },
            ],
            { sides: 16, ends: ["open", "open"] },
          ),
          GOLD,
          { x: dx, y: dy, shine: 0.75 },
        );
        // Rivets around each tier rim.
        const count = 10;
        for (let j = 0; j < count; j++) {
          const a = (j / count) * TAU;
          k.add(new SphereGeometry(0.0038, 5, 4), shade(GOLD, 1.15), {
            x: dx + Math.cos(a) * r * 1.04,
            y: dy - 0.016,
            z: Math.sin(a) * r * 1.04,
            shine: 0.85,
          });
        }
      }
      // Fluted curved shoulder horn + secondary spike.
      const hornRings = smooth(
        [
          { at: [0, 0.03, 0], w: 0.024 },
          { at: [s * 0.012, 0.09, 0], w: 0.015 },
          { at: [s * -0.008, 0.15, 0], w: 0.0015 },
        ],
        9,
      ).map((r, idx) => ({ ...r, w: r.w * (idx % 2 ? 0.92 : 1.05) }));
      k.add(sweep(hornRings, { sides: 10, ends: ["open", 0.001] }), HORN, { shine: 0.25 });
      k.add(
        sweep(
          [
            { at: [s * 0.032, 0.024, 0], w: 0.016 },
            { at: [s * 0.088, 0.056, 0], w: 0.002 },
          ],
          { sides: 8, ends: ["open", 0.001] },
        ),
        HORN,
        { shine: 0.25 },
      );
    }),
  );
}

/** High-resolution veined violet bat wing. */
function lordBatWing(k: Kit, s: Side): void {
  const bone = 0x5c3a66;
  const inner = 0x6a4480;
  const outer = 0xb069c4;
  const thick = 0.026;
  const cut = 0.22;
  const root = on(s, [0.075, 0.71, -0.075]);
  const elbow = on(s, [0.29, 0.92, -0.17]);
  const wrist = on(s, [0.45, 1.1, -0.13]);
  const foot = on(s, [0.06, 0.45, -0.075]);
  const tips = ([
    [0.86, 1.17, -0.22],
    [0.92, 0.84, -0.32],
    [0.78, 0.53, -0.38],
    [0.5, 0.36, -0.36],
  ] as const).map((p) => on(s, p));

  const reach = Math.hypot(...minus(tips[0]!, wrist));
  const finger = (i: number, t: number): V3 =>
    plus(lerp(wrist, tips[i]!, t), [[s * 0.35, 1, -0.3], Math.sin(t * Math.PI) * reach * 0.1 * (1 - i * 0.2)]);
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], reach * 0.16);
  const paint: Paint = (x, y, z) => {
    const vein = Math.max(0, Math.sin((x * 26 + y * 34) * 1.3)) * 0.12;
    return tint(
      tint(inner, outer, (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach - 0.2) * 1.2),
      bone,
      Math.min(1, near(x, y, z) * 0.6 + vein),
    );
  };

  const rows = 7;
  const cols = 10;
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
    k.add(sheet(grid, 0.0045), paint);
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
          11,
        ),
        { sides: 11, ends: ["open", thick * 0.6], side: [0, 0, 1] },
      ),
      bone,
    );
    k.add(shape.ball(thick * 1.2, 8), bone, { x: elbow[0], y: elbow[1], z: elbow[2] });
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      tips.forEach((_, i) =>
        k.add(
          sweep(
            smooth(
              [0, 0.35, 0.7, 1].map((t): Ring => ({ at: finger(i, t), w: thick * 0.8 * (1 - t * 0.8) })),
              9,
            ),
            { sides: 8, ends: ["open", thick * 0.35], side: [0, 0, 1] },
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
              { at: plus(wrist, [[s * 0.1, 0.8, 0.5], thick * 3]), w: thick * 0.55 },
              { at: plus(wrist, [[0, 0.75, 1], thick * 4.6]), w: 0.0015 },
            ],
            5,
          ),
          { sides: 7, ends: ["open", 0.001] },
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
  k.part("head", [0, 0.8, 0.03], () =>
    k.group({ y: 0.888, z: 0.06, s: 1.46 }, () => {
      // Sculpted regal demon skull.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.078, 0.034], w: 0.022, h: 0.02 },
              { at: [0, -0.056, 0.022], w: 0.043, h: 0.042 },
              { at: [0, -0.02, 0.006], w: 0.06, h: 0.058 },
              { at: [0, 0.02, -0.002], w: 0.062, h: 0.06 },
              { at: [0, 0.052, -0.006], w: 0.046, h: 0.048 },
            ],
            14,
          ),
          { sides: 24, ends: [0.012, 0.01] },
        ),
        hide,
      );
      // Sharp aquiline demon nose & nostrils.
      k.add(shape.cone(0.012, 0.044, 7), shade(SKIN, 1.12), { y: -0.012, z: 0.066, rx: -0.2 });
      both((s) => k.add(shape.gem(0.0045), 0x3c0e1c, { x: s * 0.007, y: -0.024, z: 0.068 }));
      // Dagger-like chin beard spike.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.078, 0.046], w: 0.018 },
              { at: [0, -0.095, 0.053], w: 0.011 },
              { at: [0, -0.114, 0.058], w: 0.0015 },
            ],
            6,
          ),
          { sides: 8, ends: [0.004, 0.001] },
        ),
        0x4c1a34,
      );
      // Dark snarling mouth cavity with upper & lower fangs.
      k.add(shape.box(0.052, 0.012, 0.012), 0x3c0e1c, { y: -0.044, z: 0.057 });
      for (const x of [-0.022, -0.008, 0.008, 0.022]) {
        k.add(shape.cone(0.0038, 0.01, 5), 0xfffaf0, { x, y: -0.049, z: 0.062, rx: 0 });
      }
      both((s) => {
        // Prominent twin upper fangs.
        k.add(shape.cone(0.006, 0.026, 6), 0xfffaf0, { x: s * 0.016, y: -0.054, z: 0.063, rx: Math.PI });
        // Deep dark eye socket + large blazing amber eyes.
        k.add(shape.rock(0.0165, 1), 0x3c0e1c, { x: s * 0.027, y: 0.006, z: 0.05, s: [1.2, 0.8, 0.5] });
        k.add(shape.ball(0.012, 11), 0xffb52e, { x: s * 0.027, y: 0.005, z: 0.0565, s: [1.3, 0.75, 0.6], rz: s * 0.4, glow: true });
        k.add(shape.gem(0.006), 0xfff8c8, { x: s * 0.026, y: 0.005, z: 0.062, s: [1.0, 0.65, 0.5], rz: s * 0.4, glow: true });
        // Scowling brows & cheekbones.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.005, 0.012, 0.064], w: 0.008 },
                { at: [s * 0.03, 0.028, 0.058], w: 0.01 },
                { at: [s * 0.056, 0.036, 0.028], w: 0.005 },
              ],
              6,
            ),
            { sides: 7, ends: [0.003, 0.003] },
          ),
          0x4c1a34,
        );
        k.add(
          sweep(
            [
              { at: [s * 0.052, -0.012, 0.024], w: 0.006 },
              { at: [s * 0.044, -0.022, 0.048], w: 0.008 },
              { at: [s * 0.026, -0.036, 0.054], w: 0.004 },
            ],
            { sides: 6, ends: [0.003, 0.003] },
          ),
          shade(SKIN, 0.88),
        );
        // Pointed demon ears.
        k.add(
          sweep(
            [
              { at: [s * 0.058, -0.004, -0.004], w: 0.013, h: 0.007 },
              { at: [s * 0.098, 0.01, -0.026], w: 0.002, h: 0.002 },
            ],
            { sides: 6, ends: ["open", 0.001], side: [0, 1, 0] },
          ),
          SKIN,
        );
        // Massive ridged ram's horns curling around the ears.
        const horn: readonly [number, number, number, number][] = [
          [0.038, 0.034, 0, 0.026],
          [0.076, 0.074, -0.022, 0.028],
          [0.114, 0.072, -0.052, 0.026],
          [0.14, 0.03, -0.06, 0.023],
          [0.146, -0.018, -0.036, 0.018],
          [0.142, -0.04, 0.012, 0.012],
          [0.15, -0.032, 0.058, 0.0015],
        ];
        const hornRings = smooth(
          horn.map(([x, y, z, w]) => ({ at: [s * x, y, z] as V3, w })),
          17,
        ).map((r, idx) => ({ ...r, w: r.w * (idx % 2 ? 0.91 : 1.07) }));
        k.add(
          sweep(hornRings, { sides: 14, ends: ["open", 0.001] }),
          (x, y, z) => (Math.sin((Math.abs(x) + y * 0.4 - z) * 150) > 0.55 ? shade(HORN, 0.72) : HORN),
          { shine: 0.25 },
        );
      });

      // Molded ornate gold crown with pointed fleurons & crimson jewels, topped by flames.
      k.add(
        sweep(
          [
            { at: [0, 0.029, -0.004], w: 0.058 },
            { at: [0, 0.042, -0.004], w: 0.065 },
            { at: [0, 0.056, -0.004], w: 0.058 },
          ],
          { sides: 20, ends: ["open", "open"] },
        ),
        GOLD,
        { shine: 0.75 },
      );
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const [cx, cz] = [Math.sin(a) * 0.06, Math.cos(a) * 0.06 - 0.004];
        k.add(shape.cone(0.009, 0.024, 5), GOLD, { x: cx, y: 0.064, z: cz, shine: 0.75 });
        k.add(shape.gem(0.0052), 0xd82a38, { x: Math.sin(a) * 0.066, y: 0.042, z: Math.cos(a) * 0.066 - 0.004, shine: 0.85 });
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        flameTongue(
          k,
          [Math.sin(a) * 0.044, 0.05, Math.cos(a) * 0.042 - 0.004],
          i === 0 ? 0.155 : i % 2 ? 0.11 : 0.13,
          0.027,
          Math.sin(a) * 0.024,
          8,
          7,
        );
      }
    }),
  );
}

function build(k: Kit): void {
  k.part("chest", [0, 0.47, 0], () => {
    k.soft(
      (_x, y) => (y - 0.43) / 0.09,
      () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.4, -0.012], w: 0.082, h: 0.07 },
                { at: [0, 0.47, -0.004], w: 0.096, h: 0.078 },
                { at: [0, 0.56, 0.008], w: 0.128, h: 0.092 },
                { at: [0, 0.66, 0.012], w: 0.184, h: 0.114 },
                { at: [0, 0.735, 0.01], w: 0.176, h: 0.098 },
                { at: [0, 0.79, 0.02], w: 0.082, h: 0.07 },
                { at: [0, 0.83, 0.03], w: 0.046, h: 0.044 },
              ],
              24,
            ),
            { sides: 28, ends: [0.02, "open"], square: 2.2 },
          ),
          hide,
        );

        both((s) => {
          // Sculpted pectorals & back latissimus muscles.
          k.add(shape.ball(0.066, 15), SKIN, { x: s * 0.066, y: 0.68, z: 0.095, s: [1.14, 0.76, 0.55], rz: s * 0.12 });
          k.add(shape.ball(0.066, 12), BACK, { x: s * 0.078, y: 0.66, z: -0.078, s: [0.95, 1.2, 0.55], rz: s * 0.35 });
          // Sculpted 6-pack abdominal plates.
          for (const y of [0.508, 0.554, 0.6]) {
            k.add(shape.ball(0.032, 10), SKIN, { x: s * 0.032, y, z: 0.075 + (y - 0.508) * 0.17, s: [1.0, 0.72, 0.6] });
          }
        });

        // Glowing magma chest fissures.
        const crack = (line: readonly V3[]): void =>
          void k.add(
            sweep(
              line.map((at, i) => ({ at, w: i === 0 || i === line.length - 1 ? 0.002 : 0.0068 })),
              { sides: 5, ends: ["open", "open"], side: [0, 0, 1] },
            ),
            0xffa030,
            { glow: true },
          );
        crack([[0, 0.735, 0.108], [0.007, 0.7, 0.124], [-0.006, 0.665, 0.128], [0.004, 0.62, 0.118]]);
        crack([[-0.006, 0.665, 0.127], [-0.045, 0.69, 0.133], [-0.09, 0.678, 0.129]]);
        crack([[0.007, 0.7, 0.123], [0.05, 0.706, 0.13], [0.092, 0.688, 0.128]]);
      },
    );

    // Dorsal bone ridges along upper spine.
    for (const [y, z, r] of [
      [0.73, -0.088, 0.018],
      [0.65, -0.108, 0.02],
      [0.57, -0.098, 0.017],
    ] as const) {
      k.add(
        sweep(
          [
            { at: [0, y, z], w: r },
            { at: [0, y + 0.01, z - r * 2.4], w: 0.002 },
          ],
          { sides: 7, ends: ["open", 0.001], side: [1, 0, 0] },
        ),
        HORN,
      );
    }

    // Exact ordinary order: s = -1 (x2, wingR, tipR), then s = 1 (x1, wingL, tipL).
    both((s: Side) => {
      pauldron(k, s);
      lordBatWing(k, s);
    });

    // Right arm (armR -> foreR).
    {
      const s: Side = -1;
      const shoulder = on(s, [0.19, 0.715, 0.01]);
      const elbow = on(s, [0.3, 0.565, -0.02]);
      const wrist = on(s, [0.305, 0.44, 0.1]);
      const bend = unit(minus(lerp(shoulder, wrist, 0.5), elbow));
      k.part("armR", shoulder, () => {
        k.add(sweep(smooth(muscle(shoulder, elbow, 0.074, 0.08, 0.05, bend, 0.42), 14), { sides: 18, ends: ["open", 0.025] }), limb);
        k.add(shape.ball(0.042, 9), limb, { x: elbow[0], y: elbow[1], z: elbow[2] });
        k.part("foreR", elbow, () => {
          k.add(sweep(smooth(muscle(elbow, wrist, 0.049, 0.068, 0.041, plus([0, 0, 0], [bend, -1]), 0.3), 14), { sides: 18, ends: ["open", "open"] }), limb);
          lordBracer(k, wrist, elbow);
          lordHand(k, s, wrist, elbow, 0.07, 1.1, 0.55, [0, -0.6, 0.4]);
        });
      });
    }

    // Left arm (armL -> foreL -> spark).
    {
      const s: Side = 1;
      const shoulder = on(s, [0.19, 0.715, 0.01]);
      const elbow = on(s, [0.315, 0.6, 0.02]);
      const wrist = on(s, [0.345, 0.725, 0.13]);
      const bend = unit(minus(lerp(shoulder, wrist, 0.5), elbow));
      k.part("armL", shoulder, () => {
        k.add(sweep(smooth(muscle(shoulder, elbow, 0.074, 0.08, 0.05, bend, 0.42), 14), { sides: 18, ends: ["open", 0.025] }), limb);
        k.add(shape.ball(0.042, 9), limb, { x: elbow[0], y: elbow[1], z: elbow[2] });
        k.part("foreL", elbow, () => {
          k.add(sweep(smooth(muscle(elbow, wrist, 0.049, 0.068, 0.041, plus([0, 0, 0], [bend, -1]), 0.3), 14), { sides: 18, ends: ["open", "open"] }), limb);
          lordBracer(k, wrist, elbow);
          lordHand(k, s, wrist, elbow, 0.066, 0.95, 0.85, [0, 0.9, 0.1]);
          k.part("spark", [0.36, 0.815, 0.16], () => {
            k.add(shape.rock(0.042, 2), 0xffd86a, { x: 0.36, y: 0.83, z: 0.16, glow: true });
            for (let i = 0; i < 5; i++) {
              const a = (i / 5) * TAU + 0.4;
              flameTongue(
                k,
                [0.36 + Math.sin(a) * 0.026, 0.83, 0.16 + Math.cos(a) * 0.024],
                i % 2 ? 0.13 : 0.17,
                0.036,
                Math.sin(a) * 0.026,
                8,
                7,
              );
            }
          });
        });
      });
    }

    buildHead(k);
  });

  // Digitigrade legs with muscular thighs, iron greave bands, and cloven iron hooves.
  both((s: Side) => {
    const hip = on(s, [0.074, 0.41, -0.01]);
    const knee = on(s, [0.112, 0.27, 0.052]);
    const hock = on(s, [0.108, 0.14, -0.062]);
    const ankle = on(s, [0.112, 0.07, -0.024]);
    const bend = unit(minus(lerp(hip, hock, 0.5), knee));
    k.part(s > 0 ? "legL" : "legR", hip, () => {
      const thighRings = smooth(
        muscle(hip, knee, 0.084, 0.094, 0.052, plus([0, 0, 0], [bend, -1])).map((r) => ({ ...r, w: r.w * 0.92, h: r.w * 1.06 })),
        14,
      );
      k.add(sweep(thighRings, { sides: 18, ends: ["open", 0.026] }), limb);
      k.add(shape.ball(0.036, 9), limb, { x: knee[0], y: knee[1] + 0.005, z: knee[2] + 0.018 });
      k.part(s > 0 ? "shinL" : "shinR", knee, () => {
        const lowerRings = smooth(
          [...muscle(knee, hock, 0.051, 0.054, 0.036, bend, 0.32).slice(0, 3), { at: hock, w: 0.036 }, { at: ankle, w: 0.034 }],
          14,
        );
        k.add(sweep(lowerRings, { sides: 18, ends: ["open", "open"] }), limb);
        const [x, , z] = ankle;
        // Cloven iron hoof with sculpted gold cuff and rivets.
        k.add(
          sweep(
            [
              { at: [x, 0.012, z + 0.022], w: 0.06, h: 0.07 },
              { at: [x, 0.05, z + 0.01], w: 0.051, h: 0.056 },
              { at: [x, 0.085, z], w: 0.037, h: 0.038 },
            ],
            { sides: 16, ends: [0, "open"] },
          ),
          IRON,
          { shine: 0.45 },
        );
        // Dark cloven front notch line.
        k.add(shape.box(0.008, 0.036, 0.026), 0x2a2030, { x, y: 0.026, z: z + 0.078 });
        k.add(
          sweep(
            [
              { at: [x, 0.076, z + 0.002], w: 0.045 },
              { at: [x, 0.086, z - 0.002], w: 0.047 },
              { at: [x, 0.096, z - 0.006], w: 0.044 },
            ],
            { sides: 16, ends: [0, 0] },
          ),
          GOLD,
          { shine: 0.75 },
        );
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          k.add(shape.gem(0.0042), shade(GOLD, 1.15), { x: x + Math.cos(a) * 0.047, y: 0.086, z: z - 0.002 + Math.sin(a) * 0.047, shine: 0.8 });
        }
      });
    });
  });

  // Studded iron belt, sculpted 3D gold horned-skull buckle, and folded violet-and-gold loincloths.
  k.add(
    sweep(
      [
        { at: [0, 0.402, -0.008], w: 0.114, h: 0.096 },
        { at: [0, 0.424, -0.007], w: 0.116, h: 0.098 },
        { at: [0, 0.446, -0.006], w: 0.108, h: 0.09 },
      ],
      { sides: 22, ends: [0, 0] },
    ),
    IRON,
    { shine: 0.55 },
  );
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    if (Math.sin(a) > 0.75 && Math.abs(Math.cos(a)) < 0.35) continue;
    k.add(new SphereGeometry(0.0055, 5, 4), GOLD, { x: Math.cos(a) * 0.116, y: 0.424, z: Math.sin(a) * 0.098 - 0.007, shine: 0.75 });
  }
  // 3D Gold Skull Belt Buckle with recessed eyes, nose, cheekbones & horns.
  k.group({ y: 0.424, z: 0.1, s: 1.25 }, () => {
    k.add(
      sweep(
        [
          { at: [0, -0.036, -0.004], w: 0.018, h: 0.014 },
          { at: [0, -0.01, 0], w: 0.028, h: 0.018 },
          { at: [0, 0.018, 0], w: 0.03, h: 0.018 },
          { at: [0, 0.036, -0.004], w: 0.02, h: 0.014 },
        ],
        { sides: 10, ends: [0.004, 0.004] },
      ),
      GOLD,
      { shine: 0.75 },
    );
    both((s) => {
      k.add(shape.gem(0.0068), 0x2c1a10, { x: s * 0.012, y: 0.008, z: 0.015 });
      k.add(
        sweep(
          [
            { at: [s * 0.022, 0.026, 0.002], w: 0.007 },
            { at: [s * 0.044, 0.044, 0.008], w: 0.0015 },
          ],
          { sides: 6, ends: ["open", 0.001] },
        ),
        GOLD,
        { shine: 0.75 },
      );
    });
    k.add(shape.gem(0.005), 0x2c1a10, { y: -0.008, z: 0.017 });
  });

  // High-resolution folded front & back loincloth banners with gold border trim.
  for (const f of [1, -1] as const) {
    const row = (t: number, rag = 0): V3[] =>
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * 2 - 1;
        const fold = Math.sin(a * Math.PI * 2.5) * 0.008 * t;
        const point = i === 4 ? rag : i === 2 || i === 6 ? rag * 0.45 : 0;
        return [a * (0.058 + t * 0.014), 0.41 - t * 0.2 - point, f * (0.088 + t * 0.03 - a * a * 0.016 + fold)];
      });
    const rows = [row(1, 0.05), row(0.86, 0.045), row(0.6, 0.018), row(0.32), row(0)];
    k.add(
      sheet(f > 0 ? rows : rows.map((r) => r.reverse()), 0.006),
      (x, y) => (y < 0.236 || Math.abs(x) > 0.056 + (0.41 - y) * 0.065 ? GOLD : CLOTH),
      { crisp: true },
    );
  }

  // Muscular curled tail with dorsal scute ridges and 3 barbed horn tips.
  k.part("tail", [0, 0.42, -0.06], () => {
    k.soft(
      (_x, _y, z) => (-0.05 - z) / 0.08,
      () =>
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.42, -0.05], w: 0.042 },
                { at: [-0.02, 0.32, -0.16], w: 0.036 },
                { at: [-0.09, 0.22, -0.25], w: 0.029 },
              ],
              10,
            ),
            { sides: 14, ends: ["open", "open"] },
          ),
          hide,
        ),
    );
    k.part("tailEnd", [-0.09, 0.22, -0.25], () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [-0.09, 0.22, -0.25], w: 0.029 },
              { at: [-0.21, 0.13, -0.3], w: 0.024 },
              { at: [-0.35, 0.12, -0.27], w: 0.019 },
              { at: [-0.44, 0.18, -0.2], w: 0.014 },
            ],
            14,
          ),
          { sides: 14, ends: ["open", "open"] },
        ),
        hide,
      );
      for (const [tx, ty, tz] of [
        [-0.17, 0.165, -0.285],
        [-0.27, 0.145, -0.288],
        [-0.36, 0.15, -0.258],
      ] as const) {
        k.add(shape.cone(0.0085, 0.025, 6), HORN, { x: tx, y: ty, z: tz, rz: 0.4 });
      }
      for (const a of [-0.7, 0, 0.7]) {
        k.add(
          sweep(
            [
              { at: [-0.445, 0.185, -0.195], w: 0.015 },
              { at: [-0.452 + Math.sin(-a) * 0.05, 0.235 + Math.cos(a) * 0.022, -0.185], w: 0.0015 },
            ],
            { sides: 7, ends: ["open", 0.001] },
          ),
          HORN,
          { shine: 0.25 },
        );
      }
    });
  });
}

export const demonLord: Finished = { ...ORDINARY, build };
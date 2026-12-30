// High-detail Dread Bat (docs/art/high-detail.md): giant fiery chaos bat with sculpted furry musculature,
// layered warm cinnamon collar ruff, funnel ears with internal cartilage ribs and tragus, multi-part spear nose-leaf,
// interlocking fangs, fiery gullet, jointed wing fingers with branching vein ridges, ember-hot scalloped wing hems,
// 3D flame tongues, tail vertebrae with calcar spurs, and four-toed grasping talons.
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { eye, FLAME, fireAt, lerp, mix, ring, spike, tongue } from "../chaos";
import type { Finished } from "../finished";
import { followsFinger, lock, nearBone, pelt } from "../pelt";
import { both } from "../soldier";
import { flow, type Knot } from "../sorcery";

const ordinary = finished("dread-bat")!;

const FUR = 0x7c4c56;
const FUR_DARK = 0x583846;
const FUR_DEEP = 0x3e2632;
const RUFF = 0xcc7650;
const RUFF_LIGHT = 0xe39468;
const WEB_DARK = 0x6b2430;
const WEB_WARM = 0xd85a30;
const WEB_EMBER = 0xff7a2a;
const BONE = 0x8a3b40;
const BONE_DARK = 0x66282e;
const PINK = 0xc77a6a;
const PINK_DARK = 0x995348;
const FANG = 0xf7efdc;
const CLAW = 0xeadcbc;

const TRUNK_KNOTS: readonly Knot[] = [
  [0, 0.27, -0.09, 0.05, 0.05],
  [0, 0.35, -0.06, 0.105, 0.1],
  [0, 0.47, -0.02, 0.145, 0.132],
  [0, 0.59, 0.03, 0.15, 0.135],
  [0, 0.68, 0.06, 0.1, 0.095],
];

const furPaint: Paint = (_x, y, _z, n) => mix(FUR, n.z > 0 ? mix(FUR, RUFF, (y - 0.42) * 3) : FUR_DARK, Math.abs(n.z) * 0.9);

/** A curved tapered tooth or claw with subtle root-to-tip shading. */
function curvedSpike(k: Kit, a: V3, mid: V3, b: V3, w: number, colour: Paint, sides = 5, shine = 0.35): void {
  k.add(
    sweep(
      [
        { at: a, w },
        { at: mid, w: w * 0.62 },
        { at: b, w: Math.max(0.0008, w * 0.06) },
      ],
      { sides, ends: ["open", 0.001], side: Math.abs(b[0] - a[0]) > Math.hypot(b[1] - a[1], b[2] - a[2]) ? [0, 0, 1] : [1, 0, 0] },
    ),
    colour,
    { shine },
  );
}

/** Sculpted bat torso with layered warm chest ruff and dark spine fur locks. */
function buildTrunk(k: Kit): void {
  const rings = flow(TRUNK_KNOTS, 22);
  k.add(sweep(rings, { sides: 26, ends: [0.03, 0.03], square: 2.15 }), furPaint);

  // Sculpted pectoral muscle fullness at the upper chest.
  both((s) => {
    k.add(
      sweep(
        smooth(
          [
            { at: [s * 0.018, 0.57, 0.115], w: 0.045, h: 0.05 },
            { at: [s * 0.075, 0.585, 0.105], w: 0.052, h: 0.054 },
            { at: [s * 0.125, 0.61, 0.05], w: 0.036, h: 0.042 },
          ],
          6,
        ),
        { sides: 12, ends: [0.01, 0.01] },
      ),
      (_x, y) => mix(FUR, RUFF, Math.max(0, (y - 0.5) * 3.5)),
    );
  });

  // Layered warm cinnamon chest & collar ruff on the front/sides (-PI + 0.18 to -0.18).
  // Deterministic variation in length, width and flow keeps the fur shaggy instead of shingled.
  pelt(
    k,
    rings,
    [
      { t: 0.9, from: -Math.PI + 0.18, to: -0.18, n: 12 },
      { t: 0.77, from: -Math.PI + 0.14, to: -0.14, n: 13 },
      { t: 0.62, from: -Math.PI + 0.2, to: -0.2, n: 12 },
      { t: 0.47, from: -Math.PI + 0.28, to: -0.28, n: 10 },
      { t: 0.32, from: -Math.PI + 0.42, to: -0.42, n: 8 },
    ],
    (t, turn, idx) => {
      const vary = Math.sin(idx * 4.7 + t * 11) * 0.22;
      const sway = Math.cos(idx * 3.1) * 0.18;
      const c = t > 0.7 ? RUFF : t > 0.46 ? mix(FUR, RUFF, 0.65) : FUR;
      const tip = t > 0.7 ? RUFF_LIGHT : RUFF;
      return {
        long: (0.105 + t * 0.048) * (1 + vary),
        w: (0.022 + t * 0.006) * (1 - vary * 0.3),
        flow: [Math.cos(turn) * 0.14 + sway, -1, 0.2 + t * 0.12],
        lift: 0.34 + t * 0.08,
        colour: c,
        tip,
        ridge: 0.48,
        flat: true,
      };
    },
  );

  // Shaggy dark fur locks along the spine and shoulder blades (+PI*0.22 to +PI*0.78).
  pelt(
    k,
    rings,
    [
      { t: 0.86, from: Math.PI * 0.22, to: Math.PI * 0.78, n: 8 },
      { t: 0.68, from: Math.PI * 0.2, to: Math.PI * 0.8, n: 9 },
      { t: 0.5, from: Math.PI * 0.24, to: Math.PI * 0.76, n: 8 },
      { t: 0.32, from: Math.PI * 0.28, to: Math.PI * 0.72, n: 7 },
    ],
    (t, turn, idx) => {
      const vary = Math.sin(idx * 5.3 + t * 9) * 0.22;
      const sway = Math.cos(idx * 2.9) * 0.14;
      return {
        long: (0.095 + (1 - t) * 0.02) * (1 + vary),
        w: 0.024 * (1 - vary * 0.25),
        flow: [Math.cos(turn) * 0.1 + sway, -0.85, -0.52],
        lift: 0.25,
        colour: mix(FUR_DARK, FUR, 0.3),
        tip: FUR_DARK,
        ridge: 0.35,
        flat: true,
      };
    },
  );
}

/** Muscular leg, four-toed grasping foot, and curved ivory talons. */
function buildLeg(k: Kit, s: 1 | -1): void {
  k.part(s > 0 ? "legL" : "legR", [s * 0.055, 0.32, -0.05], () => {
    k.add(
      sweep(
        smooth(
          [
            ring(s * 0.05, 0.33, -0.055, 0.046),
            ring(s * 0.072, 0.25, -0.028, 0.038),
            ring(s * 0.08, 0.19, -0.025, 0.03),
            ring(s * 0.08, 0.13, -0.04, 0.021),
          ],
          11,
        ),
        { sides: 14, ends: [0.012, 0.01] },
      ),
      (_x, y) => (y < 0.16 ? mix(FUR_DARK, PINK, (0.16 - y) * 18) : FUR_DARK),
    );
    // Knee fur tufts.
    for (const [off, len] of [[-0.012, 0.06], [0.012, 0.055]] as const) {
      lock(k, { at: [s * 0.078, 0.21 + off, -0.02], out: [s * 0.3, -0.2, 0.9] }, { long: len, w: 0.014, flow: [s * 0.1, -0.9, -0.3], colour: FUR_DARK, tip: FUR, flat: true });
    }
    // Ankle heel & 4 grasping toes (3 forward + 1 rear opposable hallux).
    k.add(shape.ball(0.022, 10), PINK_DARK, { x: s * 0.08, y: 0.13, z: -0.04, s: [1, 0.85, 1.1] });
    for (const [a, len, r] of [
      [-0.65, 0.072, 0.014],
      [0, 0.08, 0.015],
      [0.65, 0.072, 0.014],
      [Math.PI, 0.056, 0.013],
    ] as const) {
      const [c, d] = [Math.sin(a), Math.cos(a)];
      const base: V3 = [s * 0.08, 0.13, -0.04];
      const knuckle: V3 = [s * 0.08 + c * len * 0.72, 0.105, -0.036 + d * len * 0.78];
      const tip: V3 = [s * 0.08 + c * len * 0.92, 0.06, -0.036 + d * len * 1.02];
      k.add(
        sweep(
          smooth(
            [
              { at: base, w: r },
              { at: lerp(base, knuckle, 0.5), w: r * 0.9 },
              { at: knuckle, w: r * 0.96 },
              { at: tip, w: r * 0.62 },
            ],
            8,
          ),
          { sides: 9, ends: [0.008, "open"] },
        ),
        (_x, y) => (y > 0.095 ? PINK_DARK : PINK),
      );
      curvedSpike(
        k,
        [tip[0], tip[1] + 0.002, tip[2]],
        [tip[0] - c * 0.006, 0.034, tip[2] - d * 0.006],
        [s * 0.08 + c * len * 0.68, 0.007, -0.036 + d * len * 0.72],
        r * 0.72,
        CLAW,
        6,
        0.35,
      );
    }
  });
}

/** Articulated bat wing with jointed fingers, branching veins, ember hem, and 3D flame tongues. */
function buildWing(k: Kit, s: 1 | -1): void {
  const m = ([x, y, z]: V3): V3 => [s * x, y, z];
  const [root, elbow, wrist, foot] = (
    [
      [0.11, 0.63, 0.02],
      [0.32, 0.78, -0.07],
      [0.5, 0.965, 0.04],
      [0.075, 0.33, -0.11],
    ] as const
  ).map(m) as [V3, V3, V3, V3];
  const tips = (
    [
      [1.0, 1.02, -0.05],
      [0.99, 0.72, -0.16],
      [0.78, 0.5, -0.24],
      [0.48, 0.38, -0.26],
    ] as const
  ).map(m);
  const armW = 0.045;
  const cut = 0.2;
  const reach = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));

  const finger = (i: number, t: number): V3 => {
    const p = lerp(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * 0.048;
    return [p[0] + s * b * 0.3, p[1] + b, p[2]];
  };
  const steps = (n: number): number[] => Array.from({ length: n }, (_, i) => i / (n - 1));
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], reach * 0.14);
  const webPaint: Paint = (x, y, z) => {
    const far = Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach;
    const base = mix(WEB_DARK, WEB_WARM, far * 1.15 - 0.15);
    const rimGlow = far > 0.84 ? mix(base, WEB_EMBER, ((far - 0.84) / 0.16) * 0.65) : base;
    return mix(rimGlow, mix(BONE, WEB_DARK, 0.45), near(x, y, z) * 0.72);
  };
  const put = (all: V3[][], turn: boolean): void => {
    if (turn) for (const r of all) r.reverse();
    k.add(sheet(all, 0.004), webPaint, { thin: 0.35 });
  };

  /** Sculpted 3D flame tongues + glowing ember rim along the scalloped wing hem. */
  const burnEdge = (hem: (u: number) => V3, inner: (u: number) => V3, count: number): void => {
    const n = count * 2 + 1;
    const rimPts = steps(n).map((u) => {
      const p = hem(u);
      const q = inner(u);
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) || 1;
      const out = (t: number): V3 => [p[0] + ((p[0] - q[0]) / d) * 0.03 * t, p[1] + ((p[1] - q[1]) / d) * 0.03 * t, p[2] + ((p[2] - q[2]) / d) * 0.03 * t];
      return [out(-0.45), out(0.25), out(1)] as const;
    });
    const strip = [0, 1, 2].map((r) => rimPts.map((c) => c[r]!));
    k.add(sheet(strip.slice(0, 2), 0), (x, y, z) => (strip[0]!.some((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 1e-5) ? FLAME.root : FLAME.middle), { glow: true });
    k.add(sheet(strip.slice(1), 0), (x, y, z) => (strip[1]!.some((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 1e-5) ? FLAME.middle : FLAME.tip), { glow: true });

    // Sculpted curved 3D flame tongues trailing off the burning scalloped hems.
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count;
      const p = hem(u);
      const q = inner(u);
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) || 1;
      const dir: V3 = [(p[0] - q[0]) / d, (p[1] - q[1]) / d, (p[2] - q[2]) / d];
      const len = (0.082 + ((i * 5) % 4) * 0.014) * (1 - Math.abs(u - 0.5) * 0.2);
      const w = 0.018 + (i % 2) * 0.005;
      const flare = (t: number): V3 => [
        p[0] + dir[0] * len * t + s * Math.sin(t * Math.PI) * 0.01,
        p[1] + dir[1] * len * t + t * t * 0.028,
        p[2] + dir[2] * len * t,
      ];
      k.add(
        sweep(
          [
            { at: flare(-0.08), w: w * 0.65, h: w * 0.48 },
            { at: flare(0.22), w, h: w * 0.68 },
            { at: flare(0.56), w: w * 0.68, h: w * 0.5 },
            { at: flare(0.84), w: w * 0.34, h: w * 0.28 },
            { at: flare(1), w: 0.0015, h: 0.0015 },
          ],
          { sides: 6, ends: ["open", 0.001], side: [0, 1, 0] },
        ),
        (x, y, z) => fireAt(Math.min(1, Math.hypot(x - p[0], y - p[1], z - p[2]) / len)),
        { glow: true },
      );
    }
  };

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    // Muscular upper arm and forearm.
    k.add(
      sweep(
        smooth(
          [
            { at: root, w: armW * 1.05, h: armW * 1.1 },
            { at: lerp(root, elbow, 0.45), w: armW * 0.88, h: armW * 0.95 },
            { at: elbow, w: armW * 0.62, h: armW * 0.68 },
          ],
          9,
        ),
        { sides: 14, ends: [armW * 0.3, armW * 0.3], side: [0, 0, 1] },
      ),
      BONE,
      { shine: 0.15 },
    );
    k.add(
      sweep(
        smooth(
          [
            { at: elbow, w: armW * 0.62, h: armW * 0.68 },
            { at: lerp(elbow, wrist, 0.42), w: armW * 0.58, h: armW * 0.62 },
            { at: wrist, w: armW * 0.48, h: armW * 0.52 },
          ],
          9,
        ),
        { sides: 14, ends: [armW * 0.2, armW * 0.3], side: [0, 0, 1] },
      ),
      BONE,
      { shine: 0.15 },
    );
    // Leading-edge propatagium skin fold between shoulder and wrist.
    const neckJoin: V3 = [s * 0.095, 0.68, 0.05];
    const leadRows = [0, 0.33, 0.67, 1].map((t) =>
      [0, 0.25, 0.5, 0.75, 1].map((u): V3 => {
        const arc = Math.sin(u * Math.PI);
        const front = lerp(neckJoin, wrist, u);
        const back = u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1);
        const p = lerp(front, back, t);
        return [p[0], p[1] - 0.015 * arc * (1 - t), p[2] + 0.018 * arc * (1 - t)];
      }),
    );
    if (s < 0) for (const r of leadRows) r.reverse();
    k.add(sheet(leadRows, 0.004), BONE_DARK);

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      // Jointed wing fingers with knuckle swellings.
      tips.forEach((_, i) => {
        const fRings = [0, 0.18, 0.38, 0.58, 0.78, 1].map((t, idx) => {
          const knuckle = idx === 2 || idx === 4 ? 1.22 : 1;
          return { at: finger(i, t), w: armW * 0.42 * (1 - t * 0.76) * knuckle };
        });
        k.add(sweep(smooth(fRings, 10), { sides: 9, ends: ["open", 0.01], side: [0, 0, 1] }), BONE, { shine: 0.15 });
      });

      // Finer cambered membrane bays between fingers + branching tendon veins + 3D burning hems.
      for (let i = 0; i + 1 < tips.length; i++) {
        const p = (t: number, u: number): V3 => {
          const arc = Math.sin(u * Math.PI);
          const [a, b, c] = [finger(i, t * (1 - cut * arc)), finger(i + 1, t * (1 - cut * arc)), 0.05 * arc * t];
          const mid = lerp(a, b, u);
          return [mid[0], mid[1] - c * 0.4, mid[2] - c];
        };
        put(steps(10).map((t) => steps(11).map((u) => p(t, u))), s < 0);
        // Anatomical tendon/vein ridges branching across the membrane.
        for (const tVein of [0.28, 0.52, 0.74]) {
          k.add(
            sweep(
              [0, 0.25, 0.5, 0.75, 1].map((u) => ({ at: p(tVein + Math.sin(u * Math.PI) * 0.04, u), w: 0.0038 })),
              { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
            ),
            BONE_DARK,
          );
        }
        burnEdge((u) => p(1, u), (u) => p(0.82, u), i === 0 ? 6 : 5);
      }

      // Hooked thumb digit & curved wrist claw.
      const thumbKnuckle: V3 = [wrist[0] - s * 0.008, wrist[1] + 0.055, wrist[2] + 0.042];
      k.add(sweep([{ at: wrist, w: armW * 0.36 }, { at: thumbKnuckle, w: armW * 0.26 }], { sides: 7, ends: ["open", "open"] }), BONE_DARK);
      curvedSpike(k, thumbKnuckle, [wrist[0] - s * 0.014, wrist[1] + 0.09, wrist[2] + 0.08], [wrist[0] - s * 0.025, wrist[1] + 0.1, wrist[2] + 0.115], armW * 0.24, CLAW, 6, 0.35);

      // Flank membrane following arm on one side and last finger on the other.
      const last = tips.length - 1;
      k.soft(followsFinger([foot, root, elbow, wrist], (t) => finger(last, t)), () => {
        const armLine = (u: number): V3 => (u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1));
        const p = (t: number, u: number): V3 => {
          if (u > 0.999) return finger(last, t);
          const arc = Math.sin(u * Math.PI);
          const d = lerp(armLine(u), lerp(foot, tips[last]!, u), t * (1 - cut * arc));
          return [d[0], d[1], d[2] - 0.032 * arc * t];
        };
        put(steps(10).map((t) => steps(11).map((u) => p(t, u))), s > 0);
        for (const tVein of [0.35, 0.65]) {
          k.add(
            sweep(
              [0, 0.25, 0.5, 0.75, 1].map((u) => ({ at: p(tVein, u), w: 0.0036 })),
              { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
            ),
            BONE_DARK,
          );
        }
        burnEdge((u) => p(1, u), (u) => p(0.82, u), 5);
      });
    });
  });
}

/** Tail membrane with central tail vertebrae, ankle calcar spurs, and 7 trailing flame plumes. */
function buildTail(k: Kit): void {
  k.part("tail", [0, 0.31, -0.09], () => {
    const rows = [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1].map((t) =>
      [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((u): V3 => {
        const w = 0.05 + t * 0.052;
        const arch = (1 - Math.abs(u)) * 0.036 * t;
        const scallop = t > 0.75 ? -Math.sin(Math.abs(u) * Math.PI) * 0.025 : 0;
        const tt = t + scallop;
        return [u * w, 0.31 - tt * 0.165 + arch, -0.1 - tt * 0.14];
      }),
    );
    k.add(sheet(rows, 0.004), (x, y, z) => mix(WEB_DARK, WEB_WARM, Math.max(0, (-0.1 - z) / 0.16 + (0.28 - y) * 2) * 0.7), { thin: 0.35 });

    // Central segmented tail spine & side calcar spurs.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.31, -0.095], w: 0.016 },
            { at: [0, 0.24, -0.16], w: 0.012 },
            { at: [0, 0.18, -0.23], w: 0.008 },
          ],
          8,
        ),
        { sides: 8, ends: ["open", 0.004] },
      ),
      BONE_DARK,
    );
    both((s) => {
      k.add(sweep([{ at: [s * 0.05, 0.31, -0.1], w: 0.01 }, { at: [s * 0.095, 0.145, -0.195], w: 0.004 }], { sides: 6, ends: ["open", 0.002] }), BONE_DARK);
    });

    // 7 sculpted trailing flame tongues along the tail hem.
    for (const [x, y, z, h, w] of [
      [-0.092, 0.142, -0.198, 0.098, 0.023],
      [-0.06, 0.158, -0.218, 0.086, 0.021],
      [-0.03, 0.172, -0.235, 0.098, 0.023],
      [0, 0.182, -0.248, 0.118, 0.027],
      [0.03, 0.172, -0.235, 0.098, 0.023],
      [0.06, 0.158, -0.218, 0.086, 0.021],
      [0.092, 0.142, -0.198, 0.098, 0.023],
    ] as const) {
      k.group({ x, y, z, rx: -2.45 }, () => tongue(k, [0, 0, 0], { height: h, width: w, from: 0.1, sides: 6 }));
    }
  });
}

/** Ferocious horned bat head: spear nose-leaf, funnel ears with cartilage ribs, glowing eyes, fiery gullet, and fangs. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.69, 0.07], () => {
    k.group({ y: 0.765, z: 0.115, s: 1.18 }, () => {
      // Sculpted bat cranium & tapered snout.
      k.add(
        sweep(
          smooth(
            [
              ring(0, -0.005, -0.075, 0.06, 0.06),
              ring(0, 0.006, -0.025, 0.1, 0.092),
              ring(0, 0.002, 0.03, 0.094, 0.082),
              ring(0, -0.013, 0.075, 0.063, 0.052),
              ring(0, -0.018, 0.105, 0.045, 0.034),
            ],
            16,
          ),
          { sides: 24, ends: [0.015, 0.012] },
        ),
        (_x, y, z) => (z > 0.07 ? mix(FUR, PINK, 0.55) : mix(FUR, FUR_DARK, y * 9)),
      );

      // Multi-part spear nose-leaf + nasal ridge + dark nostril pits.
      k.add(
        sweep(
          [
            { at: [0, -0.002, 0.11], w: 0.024, h: 0.011 },
            { at: [0, 0.022, 0.107], w: 0.022, h: 0.008 },
            { at: [0, 0.054, 0.102], w: 0.003, h: 0.0025 },
          ],
          { sides: 8, ends: [0.004, 0.002], side: [1, 0, 0] },
        ),
        (_x, y) => (y > 0.028 ? PINK : PINK_DARK),
      );
      k.add(
        sweep(
          [
            { at: [0, 0.002, 0.114], w: 0.005, h: 0.004 },
            { at: [0, 0.042, 0.108], w: 0.002, h: 0.002 },
          ],
          { sides: 5, ends: [0.002, 0.001] },
        ),
        PINK,
      );

      // Glowing molten-fire gullet inside the mouth.
      k.add(
        sweep(
          [
            ring(0, -0.046, 0.025, 0.048, 0.019),
            ring(0, -0.044, 0.065, 0.042, 0.016),
            ring(0, -0.043, 0.098, 0.033, 0.011),
          ],
          { sides: 10, ends: [0.004, 0.004] },
        ),
        (_x, _y, z) => (z < 0.065 ? 0xffc642 : 0xff7a2a),
        { glow: true },
      );

      both((s) => {
        k.add(shape.ball(0.007, 7), 0x2a1216, { x: s * 0.014, y: -0.009, z: 0.119, s: [0.9, 1.1, 0.7] });

        // Clean glowing golden-amber eyes with slit pupil + subtle dark socket rim behind them.
        k.add(shape.ball(0.03, 9), FUR_DEEP, { x: s * 0.052, y: 0.02, z: 0.056, s: [0.7, 0.88, 0.85] });
        eye(k, [s * 0.055, 0.02, 0.071], 0.029, 0xffc23a, s);

        // Heavy scowling brow ridge.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.016, 0.042, 0.088], w: 0.01 },
                { at: [s * 0.054, 0.055, 0.064], w: 0.014 },
                { at: [s * 0.088, 0.053, 0.032], w: 0.012 },
              ],
              7,
            ),
            { sides: 8, ends: [0.005, 0.006], side: [0, 1, 0] },
          ),
          FUR_DARK,
        );

        // Interlocking upper fangs, incisors, and side molars.
        curvedSpike(k, [s * 0.027, -0.028, 0.105], [s * 0.029, -0.068, 0.111], [s * 0.028, -0.104, 0.109], 0.012, FANG, 6, 0.35);
        curvedSpike(k, [s * 0.012, -0.035, 0.112], [s * 0.012, -0.05, 0.115], [s * 0.012, -0.063, 0.114], 0.0065, FANG, 5, 0.3);
        for (const [z, h, r] of [[0.088, 0.024, 0.0065], [0.072, 0.02, 0.006], [0.056, 0.016, 0.0055]] as const) {
          spike(k, [s * (0.036 + (0.088 - z) * 0.28), -0.032, z], [s * (0.037 + (0.088 - z) * 0.28), -0.032 - h, z], r, FANG, 5);
        }

        // Giant funnel ears: sculpted outer shell, pink inner funnel, transverse cartilage ribs, and upright tragus.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.058, 0.045, -0.015], w: 0.044, h: 0.024 },
                { at: [s * 0.108, 0.105, -0.022], w: 0.07, h: 0.026 },
                { at: [s * 0.15, 0.165, -0.03], w: 0.044, h: 0.018 },
                { at: [s * 0.185, 0.228, -0.038], w: 0.003, h: 0.003 },
              ],
              14,
            ),
            { sides: 14, ends: ["open", 0.001] },
          ),
          (_x, y) => (y > 0.16 ? FUR_DEEP : FUR_DARK),
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.066, 0.062, 0.004], w: 0.027, h: 0.012 },
                { at: [s * 0.109, 0.11, 0.002], w: 0.048, h: 0.01 },
                { at: [s * 0.146, 0.16, -0.014], w: 0.026, h: 0.007 },
                { at: [s * 0.17, 0.198, -0.026], w: 0.002, h: 0.002 },
              ],
              10,
            ),
            { sides: 12, ends: [0.004, 0.001] },
          ),
          (_x, y) => (y > 0.15 ? PINK_DARK : PINK),
        );
        for (const [y, x0, x1, z] of [[0.09, 0.08, 0.125, 0.007], [0.125, 0.1, 0.145, 0.002], [0.158, 0.122, 0.156, -0.008]] as const) {
          k.add(sweep([{ at: [s * x0, y, z], w: 0.0035 }, { at: [s * x1, y + 0.006, z - 0.004], w: 0.0025 }], { sides: 5, ends: [0.001, 0.001] }), PINK_DARK);
        }
        k.add(
          sweep(
            [
              { at: [s * 0.072, 0.056, 0.016], w: 0.01 },
              { at: [s * 0.082, 0.102, 0.014], w: 0.002 },
            ],
            { sides: 6, ends: ["open", 0.001] },
          ),
          PINK,
        );

        // Layered cheek ruff fur tufts.
        lock(k, { at: [s * 0.084, 0.002, 0.016], out: [s * 0.85, 0.1, 0.5] }, { long: 0.075, w: 0.022, flow: [s * 0.35, -0.92, 0.1], colour: RUFF, tip: RUFF_LIGHT, flat: true });
        lock(k, { at: [s * 0.088, -0.012, -0.005], out: [s * 0.9, 0, 0.35] }, { long: 0.085, w: 0.026, flow: [s * 0.3, -0.95, 0], colour: RUFF, tip: RUFF_LIGHT, flat: true });
      });

      k.part("jaw", [0, -0.045, 0.01], () => {
        k.group({ y: -0.05, rx: 0.35 }, () => {
          k.add(
            sweep(
              smooth(
                [
                  ring(0, -0.012, 0, 0.053, 0.021),
                  ring(0, -0.016, 0.055, 0.045, 0.018),
                  ring(0, -0.01, 0.1, 0.029, 0.013),
                ],
                10,
              ),
              { sides: 14, ends: [0.01, 0.01] },
            ),
            (_x, y) => (y > -0.008 ? 0xff6b24 : FUR_DARK),
          );
          k.add(
            sweep(
              [
                { at: [0, -0.003, 0.02], w: 0.018, h: 0.006 },
                { at: [0, 0.001, 0.065], w: 0.012, h: 0.005 },
                { at: [0, 0.004, 0.095], w: 0.004, h: 0.003 },
              ],
              { sides: 7, ends: [0.002, 0.002] },
            ),
            0xffb43a,
            { glow: true },
          );
          both((s) => {
            curvedSpike(k, [s * 0.021, -0.004, 0.092], [s * 0.022, 0.018, 0.095], [s * 0.022, 0.039, 0.096], 0.0088, FANG, 6, 0.35);
            for (const [z, h] of [[0.075, 0.02], [0.058, 0.017]] as const) {
              spike(k, [s * (0.029 + (0.075 - z) * 0.35), -0.004, z], [s * (0.03 + (0.075 - z) * 0.35), h, z], 0.0055, FANG, 5);
            }
          });
        });
      });
    });
  });
}

function build(k: Kit): void {
  buildTrunk(k);
  both((s) => {
    buildLeg(k, s);
    buildWing(k, s);
  });
  buildTail(k);
  buildHead(k);
}

export const dreadBat: Finished = {
  gait: ordinary.gait,
  plain: ordinary.plain,
  wide: ordinary.wide,
  lift: ordinary.lift,
  whole: ordinary.whole,
  ghost: ordinary.ghost,
  build,
};

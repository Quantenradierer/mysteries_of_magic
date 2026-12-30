// Very-high-detail Enigma, the Unknown (~8x geometric resolution): tall silent figure with
// 49x57 sculpted porcelain mask framed in gold with beveled X-cross and central jewel;
// silky-smooth 112-column high gold-trimmed cowl with 25 depth rings, drape folds and ridge
// crest; double-layered 112-column scalloped shoulder mantle with mystic brooches, owner-colour
// chest cloth and gem-set diamond buckle; X-crested 16-fold cloak lined in owner colour;
// flowing 88-column pleated hanging sleeves with indigo-and-gold cuffs; articulated 5-fingered
// gloved hands with signet rings framing a 48x32 luminous core orb, 96-sided orbital arcs and
// three smoothly trailing 49-ring coloured lights; deeply pleated 144x18 floor-length robes
// with razor-clean double borders and gold-embroidered owner-colour front stole.
import { SphereGeometry, TorusGeometry, Vector3 } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import type { Finished } from "../finished";
import { byCell } from "../hero-form";
import { along, band, cloak, mirrored, panel, trunkOf } from "../heroes-16";
import { enigma as ordinary } from "../enigma";
import { both, GOLD, type Measures, shade } from "../soldier";

const ROBE = 0x857cc0;
const ROBE_LIGHT = shade(ROBE, 1.12);
const LINING = 0x5b5096;
const GLOVE = 0xe8e4da;
const MASK = 0xf6f2e6;

const CROSS = [1, -1].map((s) =>
  mirrored(
    [
      [-0.7, -0.95],
      [-0.42, -0.95],
      [0.12, 0],
      [0.66, 0.95],
      [0.5, 0.95],
      [-0.12, 0.02],
    ],
    s as 1 | -1,
  ),
);

const M: Measures = {
  unit: 1.24,
  hip: { x: 0.05, y: 0.265 },
  thigh: 0.112,
  shin: 0.106,
  shoulder: { x: 0.106, y: 0.5 },
  upper: 0.112,
  fore: 0.108,
  head: { y: 0.622, z: 0.016, r: 0.08 },
  chest: { y: 0.44, w: 0.1, h: 0.076 },
  waist: { y: 0.35, w: 0.084, h: 0.068 },
  arm: 1.08,
  leg: 1.05,
};

const STANCE = {
  handR: [0.1, -0.56, 0.66] as V3,
  handL: [-0.1, -0.2, 0.68] as V3,
  elbowR: [-1, -0.5, -0.1] as V3,
  elbowL: [1, -0.5, -0.1] as V3,
  feet: { left: 0.012, right: -0.012 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function buildHead(k: Kit, banner: number): void {
  inHead(k, M, () => {
    // Inner cowl neck & shadow backing so nothing pokes through from behind.
    k.add(
      sweep(
        [
          { at: [0, -0.13, -0.01], w: 0.05 },
          { at: [0, -0.09, -0.008], w: 0.05 },
          { at: [0, -0.05, -0.006], w: 0.05 },
        ],
        { sides: 48, ends: ["open", "open"] },
      ),
      LINING,
    );
    k.add(new SphereGeometry(0.07, 36, 26), LINING, { y: -0.012, z: -0.016, s: [1, 1.12, 0.9] });

    // Smooth porcelain mask with subtle sculpted brow/cheek planes.
    const half = (a: number, b: number): V3 => {
      const w = Math.sin(b);
      return [Math.sin(a) * w * 0.058, -Math.cos(b) * 0.082 - 0.004, Math.cos(a) * w * (0.066 - Math.cos(b) * -0.004) + 0.012];
    };
    k.add(
      sheet(
        Array.from({ length: 64 }, (_, j) => Array.from({ length: 72 }, (_u, i) => half(((i / 71) * 2 - 1) * 1.6, 0.08 + (j / 63) * 2.98))),
        0.0045,
      ),
      MASK,
      { shine: 0.45 },
    );

    // Gold mask rim framing the porcelain edge + inlaid gold X-cross with flared tips and center jewel.
    k.add(
      sweep(
        Array.from({ length: 73 }, (_, i) => {
          const t = (i / 72) * Math.PI * 2;
          const a = Math.cos(t) * 1.56;
          const b = 1.57 + Math.sin(t) * 1.46;
          return { at: half(a, b), w: 0.0032 };
        }),
        { sides: 16, ends: ["open", "open"] },
      ),
      GOLD,
      { shine: 0.85 },
    );

    both((s) => {
      const pts = Array.from({ length: 21 }, (_, idx) => {
        const t = (idx / 20) * 2 - 1;
        const [x, y] = [s * t * 0.027, 0.006 + t * 0.036];
        const w = Math.sqrt(Math.max(0, 1 - ((y + 0.004) / 0.082) ** 2));
        return {
          at: [x, y, Math.sqrt(Math.max(0, 1 - (x / (0.058 * w)) ** 2)) * w * 0.066 + 0.0148] as V3,
          w: Math.abs(t) < 0.08 ? 0.0056 : Math.abs(t) > 0.85 ? 0.0052 : 0.0042,
          h: 0.0034,
        };
      });
      k.add(sweep(pts, { sides: 16, ends: [0.001, 0.001] }), GOLD, { shine: 0.88 });
    });
    k.add(new SphereGeometry(0.0055, 20, 14), banner, { y: 0.006, z: 0.083, s: [0.85, 1.15, 0.55], shine: 0.75 });

    // Silky-smooth high pointed cowl with 25 depth rings, 112 circumferential points, drape folds & gold ridge trim.
    const cols = 144;
    const ring = (r: number, z: number, high: number, foldAmp = 0): V3[] =>
      Array.from({ length: cols + 1 }, (_, i) => {
        const far = z > 0.05 ? 2.7 : z > 0 ? 2.95 : Math.PI;
        const a = far * ((i / cols) * 2 - 1);
        const top = Math.max(0, Math.cos(a));
        const fold = foldAmp * Math.sin(a * 6);
        return [
          Math.sin(a) * (r + fold) * (1 - top * 0.12),
          -0.006 + Math.cos(a) * (r + fold) * 1.15 + top ** 3 * high,
          z - top * 0.004 - Math.max(0, -Math.cos(a)) * 0.012,
        ];
      });
    const baseSpecs: readonly [number, number, number, number][] = [
      [0.068, 0.058, 0.03, 0],
      [0.079, 0.062, 0.05, 0.0008],
      [0.083, 0.052, 0.059, 0.0014],
      [0.085, 0.038, 0.066, 0.002],
      [0.086, 0.02, 0.071, 0.0025],
      [0.085, 0, 0.074, 0.0025],
      [0.084, -0.02, 0.073, 0.002],
      [0.08, -0.04, 0.068, 0.0015],
      [0.074, -0.055, 0.06, 0.001],
      [0.064, -0.068, 0.05, 0],
      [0.048, -0.078, 0.038, 0],
      [0.03, -0.087, 0.028, 0],
      [0.001, -0.095, 0.018, 0],
    ];
    const cowlSpecs: [number, number, number, number][] = [];
    for (let i = 0; i < baseSpecs.length - 1; i++) {
      const [r0, z0, h0, f0] = baseSpecs[i]!;
      const [r1, z1, h1, f1] = baseSpecs[i + 1]!;
      cowlSpecs.push([r0, z0, h0, f0]);
      cowlSpecs.push([(r0 + r1) * 0.5, (z0 + z1) * 0.5, (h0 + h1) * 0.5, (f0 + f1) * 0.5]);
    }
    cowlSpecs.push(baseSpecs[baseSpecs.length - 1]!);
    k.add(
      sheet(
        cowlSpecs.map(([r, z, h, f]) => ring(r, z, h, f)),
        0.005,
      ),
      byCell(cols, (j) => (j <= 1 ? LINING : j > 16 ? shade(ROBE, 0.92) : ROBE)),
    );
    // Gold front border cord & central gold ridge piping up the cowl peak.
    k.add(
      sweep(
        ring(0.0795, 0.062, 0.05).map((at) => ({ at, w: 0.0058 })),
        { sides: 22, ends: [0.002, 0.002], side: [0, 0, 1] },
      ),
      GOLD,
      { shine: 0.85 },
    );
    k.add(
      sweep(
        cowlSpecs.slice(2, 20).map(([r, z, h]) => ({ at: [0, -0.006 + r * 1.15 + h + 0.002, z - 0.004] as V3, w: 0.0042 })),
        { sides: 16, ends: [0.002, 0.002] },
      ),
      GOLD,
      { shine: 0.85 },
    );
  });
}

function buildTrunk(k: Kit): void {
  const { waist: w, chest: c, shoulder: s } = M;
  trunkOf(
    k,
    [
      [w.y - 0.03, w.w * 1.08, w.h * 1.08],
      [w.y, w.w, w.h],
      [(w.y + c.y) * 0.5, (w.w + c.w) * 0.5, (w.h + c.h) * 0.5],
      [c.y, c.w * 0.98, c.h],
      [s.y - 0.004, c.w * 1.0, c.h * 0.9],
      [s.y + 0.03, c.w * 0.72, c.h * 0.76],
      [s.y + 0.055, 0.056, 0.054],
    ],
    ROBE,
    { sides: 72 },
  );
}

function buildChestGear(k: Kit, banner: number): void {
  const { waist: w, chest: c, shoulder: s } = M;
  // Cross-crested cloak lined in vivid owner colour, flowing in deep folds down the back.
  cloak(k, M, {
    colour: LINING,
    trim: GOLD,
    edge: 0.04,
    lining: banner,
    wide: [0.115, 0.215],
    top: s.y - 0.006,
    long: s.y - 0.021,
    back: [c.h * 1.1, c.h * 1.1 + 0.115],
    fold: 0.018,
    folds: 16,
    crest: { outline: CROSS, colour: GOLD, at: 0.4, size: 0.075 },
  });

  // Double-layered sculpted shoulder mantle & high collar with scalloped gold-trimmed lower capelet.
  const mantleCols = 112;
  const mantleLevels: readonly [y: number, w: number, h: number, amp: number][] = [
    [s.y - 0.058, c.w * 1.54, c.h * 1.46, 0.012],
    [s.y - 0.05, c.w * 1.52, c.h * 1.44, 0.009],
    [s.y - 0.042, c.w * 1.5, c.h * 1.42, 0.006],
    [s.y - 0.029, c.w * 1.43, c.h * 1.36, 0.0045],
    [s.y - 0.016, c.w * 1.36, c.h * 1.3, 0.003],
    [s.y - 0.001, c.w * 1.26, c.h * 1.21, 0.0015],
    [s.y + 0.014, c.w * 1.16, c.h * 1.12, 0],
    [s.y + 0.032, 0.094, 0.09, 0],
    [s.y + 0.05, 0.072, 0.07, 0],
    [s.y + 0.063, 0.069, 0.067, 0],
    [s.y + 0.076, 0.066, 0.064, 0],
  ];
  const mantleRows = mantleLevels.map(([y, mw, mh, amp]) =>
    Array.from({ length: mantleCols + 1 }, (_, i): V3 => {
      const a = (i / mantleCols) * Math.PI * 2;
      const scallop = amp * Math.cos(a * 10);
      return [Math.sin(a) * mw, y + scallop, Math.cos(a) * mh];
    }),
  );
  k.add(
    sheet(mantleRows, 0.004),
    byCell(mantleCols, (j) => {
      if (j <= 1 || j >= mantleLevels.length - 3) return GOLD;
      if (j <= 3) return LINING;
      return ROBE;
    }),
  );

  // Ornate gold shoulder medallions with owner-colour gems + collar clasp.
  both((e) => {
    k.add(plate([[0, -0.018], [0.016, 0], [0, 0.018], [-0.016, 0]], 0.008, 0.003), GOLD, { x: e * c.w * 1.32, y: s.y - 0.012, z: 0.016, ry: e * 1.2, shine: 0.85 });
    k.add(new SphereGeometry(0.0065, 20, 14), banner, { x: e * c.w * 1.37, y: s.y - 0.012, z: 0.02, shine: 0.7 });
  });

  // Owner-colour chest cloth with gold side borders & central arcane diamond motif.
  const top = s.y - 0.034;
  k.add(
    sheet(
      [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((t): V3[] =>
        [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((x) => [
          x * 0.054,
          w.y + (top - w.y) * t,
          w.h * 1.1 + (c.h * 1.16 - w.h * 1.1) * Math.min(1, t * 1.6) - Math.abs(x) * 0.012,
        ]),
      ),
      0.004,
    ),
    (x) => (Math.abs(x) > 0.044 ? GOLD : banner),
    { crisp: true },
  );
  k.add(plate([[0, -0.015], [0.011, 0], [0, 0.015], [-0.011, 0]], 0.006, 0.002), GOLD, { y: c.y - 0.02, z: c.h * 1.16, shine: 0.85 });

  // Sash belt + beveled gold diamond buckle with arcane crystal.
  band(k, w.y, [w.w * 1.12, w.h * 1.18], 0.014, LINING, 0, 72);
  k.add(plate([[0, -0.024], [0.024, 0], [0, 0.024], [-0.024, 0]], 0.012, 0.004), GOLD, { y: w.y, z: w.h * 1.24, shine: 0.88 });
  k.add(new SphereGeometry(0.009, 20, 14), banner, { y: w.y, z: w.h * 1.24 + 0.008, s: [0.9, 1.1, 0.55], shine: 0.8 });

  // The arcane light between the hands: silky-smooth luminous core (`spark`) + 3 orbiting spheres, orbital rings & trails (`x1`).
  const reach = M.upper + M.fore;
  const at: V3 = [0, M.shoulder.y - 0.36 * reach, 0.72 * reach + 0.02];
  k.part("spark", at, () => {
    k.add(new SphereGeometry(0.033, 48, 32), 0xf4f0ff, { x: at[0], y: at[1], z: at[2], glow: true });
  });
  k.part("x1", at, () => {
    // Delicate intersecting orbital rings around the light core.
    k.add(new TorusGeometry(0.056, 0.0024, 16, 96), 0xcfd6ff, { x: at[0], y: at[1], z: at[2], rx: 1.2, ry: 0.4, glow: true });
    k.add(new TorusGeometry(0.056, 0.0024, 16, 96), 0xe6c8ff, { x: at[0], y: at[1], z: at[2], rx: -1.1, rz: 0.5, glow: true });
    [0x7f8cff, 0xd48cff, 0x7ff0d8].forEach((colour, i) => {
      const a = (i * Math.PI * 2) / 3 + 0.5;
      const on = (b: number, r: number): V3 => [at[0] + Math.sin(a + b) * r, at[1] + Math.sin(a + b * 0.9) * 0.018, at[2] + Math.cos(a + b) * r];
      const [x, y, z] = on(0, 0.07);
      k.add(new SphereGeometry(0.021, 36, 26), colour, { x, y, z, glow: true });
      const trail = Array.from({ length: 49 }, (_, j) => {
        const t = j / 48;
        return { at: on(-t * 1.7, 0.07), w: 0.015 * (1 - t * 0.9) };
      });
      k.add(sweep(trail, { sides: 28, ends: ["open", 0.001], side: [0, 1, 0] }), colour, { glow: true });
    });
  });
}

function buildHandAndSleeve(k: Kit, at: V3, from: V3): void {
  const side: 1 | -1 = at[0] > 0 ? 1 : -1;
  const on = along(at, from);
  const u = M.arm;

  // Flowing wide hanging cowl sleeves with deep drape folds, indigo inner cuff & gold border.
  const cols = 112;
  const row = (t: number, r: number, drop: number): V3[] =>
    Array.from({ length: cols + 1 }, (_, i) => {
      const a = (i / cols) * Math.PI * 2;
      const p = on(t);
      const wave = 1 + 0.045 * Math.sin(a * 6) * (1 - t);
      return [
        p[0] + Math.sin(a) * r * wave,
        p[1] + Math.cos(a) * r * wave - Math.max(0, -Math.cos(a)) * drop,
        p[2] - Math.max(0, -Math.cos(a)) * drop * 0.3,
      ];
    });
  k.add(
    sheet(
      [
        row(1, 0.034 * u, 0),
        row(0.92, 0.035 * u, 0.004),
        row(0.84, 0.036 * u, 0.008),
        row(0.76, 0.038 * u, 0.014),
        row(0.68, 0.04 * u, 0.02),
        row(0.6, 0.042 * u, 0.028),
        row(0.52, 0.044 * u, 0.036),
        row(0.44, 0.046 * u, 0.044),
        row(0.36, 0.048 * u, 0.052),
        row(0.28, 0.05 * u, 0.06),
        row(0.24, 0.051 * u, 0.065),
        row(0.2, 0.052 * u, 0.07),
      ].map((r) => r.reverse()),
      0.005,
    ),
    (_x, y) => (y < at[1] - 0.04 ? ROBE_LIGHT : ROBE),
  );
  const cuffRows = [
    row(0.27, 0.051 * u, 0.066),
    row(0.25, 0.052 * u, 0.068),
    row(0.23, 0.053 * u, 0.07),
    row(0.218, 0.0535 * u, 0.071),
    row(0.205, 0.054 * u, 0.072),
    row(0.197, 0.0543 * u, 0.0725),
    row(0.19, 0.0545 * u, 0.073),
  ].map((r) => r.reverse());
  k.add(sheet(cuffRows, 0.007), byCell(cols, (j) => (j >= 4 ? GOLD : LINING)));

  // Articulated 5-fingered gloved casting hand with gold wrist cuff & finger signet ring.
  k.add(sweep([{ at: on(0.16), w: 0.025 * u }, { at: on(0.08), w: 0.026 * u }], { sides: 36, ends: ["open", "open"] }), GOLD, { shine: 0.85 });
  const size = 0.036;
  const palm: V3 = [-side, 0.12, 0.05];
  const way: V3 = [-side * 0.05, side > 0 ? 0.35 : -0.1, 1];
  const f = new Vector3(...way).normalize();
  const n = new Vector3(...palm).addScaledVector(f, -f.dot(new Vector3(...palm))).normalize();
  const s = new Vector3().crossVectors(f, n);
  const p = (a: number, b: number, c: number): V3 => {
    const v = new Vector3(...at).addScaledVector(f, a * size).addScaledVector(s, b * size).addScaledVector(n, c * size);
    return [v.x, v.y, v.z];
  };
  const across = s.toArray() as unknown as V3;
  k.add(
    sweep(
      [
        { at: p(-0.8, 0, 0), w: size * 0.55, h: size * 0.45 },
        { at: p(-0.4, 0, 0), w: size * 0.72, h: size * 0.45 },
        { at: p(0, 0, 0), w: size * 0.88, h: size * 0.44 },
        { at: p(0.4, 0, 0.015), w: size * 0.86, h: size * 0.39 },
        { at: p(0.8, 0, 0.03), w: size * 0.84, h: size * 0.33 },
      ],
      { sides: 36, ends: [size * 0.2, size * 0.12], side: across },
    ),
    GLOVE,
  );
  for (const i of [-1.5, -0.5, 0.5, 1.5]) {
    const long = Math.abs(i) > 1 ? 0.86 : 1;
    k.add(
      sweep(
        [
          { at: p(0.7, i * 0.44, 0), w: size * 0.23 },
          { at: p(0.72 + 0.25 * long, i * 0.47, 0.11), w: size * 0.225 },
          { at: p(0.75 + 0.5 * long, i * 0.5, 0.22), w: size * 0.22 },
          { at: p(0.75 + 0.7 * long, i * 0.515, 0.34), w: size * 0.205 },
          { at: p(0.75 + 0.9 * long, i * 0.53, 0.46), w: size * 0.19 },
          { at: p(0.75 + 1.08 * long, i * 0.54, 0.67), w: size * 0.165 },
          { at: p(0.75 + 1.25 * long, i * 0.55, 0.88), w: size * 0.14 },
        ],
        { sides: 22, ends: ["open", size * 0.09], side: across },
      ),
      GLOVE,
    );
  }
  const ringPt = p(1.05, 0.5 * 0.5, 0.18);
  k.add(new SphereGeometry(0.0046, 16, 12), GOLD, { x: ringPt[0], y: ringPt[1], z: ringPt[2], shine: 0.85 });
  const t = -side;
  k.add(
    sweep(
      [
        { at: p(-0.3, t * 0.6, 0.05), w: size * 0.27 },
        { at: p(0.02, t * 0.9, 0.2), w: size * 0.25 },
        { at: p(0.35, t * 1.2, 0.35), w: size * 0.23 },
        { at: p(0.6, t * 1.28, 0.5), w: size * 0.195 },
        { at: p(0.85, t * 1.35, 0.65), w: size * 0.16 },
      ],
      { sides: 22, ends: ["open", size * 0.09], side: across },
    ),
    GLOVE,
  );
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const at = (t: number, back = 0): V3 => [
    ankle[0] + (knee[0] - ankle[0]) * t,
    ankle[1] + (knee[1] - ankle[1]) * t,
    ankle[2] + (knee[2] - ankle[2]) * t - back,
  ];
  const w = 0.027 * M.leg;
  k.add(
    sweep(
      [
        { at: at(-0.15), w: w * 0.95 },
        { at: at(0.12), w },
        { at: at(0.55, 0.005), w: w * 1.32 },
        { at: at(0.9), w: w * 1.34 },
      ],
      { sides: 38, ends: ["open", 0] },
    ),
    LINING,
  );
  k.group({ x: ankle[0], y: 0, z: ankle[2], ry: Math.sign(ankle[0]) * 0.26, s: M.unit }, () => {
    const shoe = smooth(
      [
        { at: [0, 0.022, -0.034], w: 0.022, h: 0.021 },
        { at: [0, 0.028, 0.004], w: 0.029, h: 0.028 },
        { at: [0, 0.019, 0.044], w: 0.028, h: 0.019 },
        { at: [0, 0.013, 0.068], w: 0.015, h: 0.011 },
      ],
      22,
    );
    k.add(sweep(shoe, { sides: 40, ends: [0.008, 0.008], square: 2.6 }), shade(LINING, 0.88));
    k.add(shape.box(0.034, 0.014, 0.022), shade(LINING, 0.7), { y: 0.008, z: -0.03 });
  });
}

function buildRobeSkirt(k: Kit, side: 1 | -1, banner: number): void {
  const { waist } = M;
  const top = waist.y;
  const hem = 0.01;
  const long = top - hem;
  const folds = 18;
  const n = Math.round(folds * 2) * 5;
  const at = (t: number, i: number): V3 => {
    const a = (Math.PI * i) / n;
    const grow = t ** 1.05;
    const r = 1 - Math.sin((i * Math.PI) / 5) * 1.3 * 0.038 * t;
    return [
      side * Math.sin(a) ** 0.95 * (waist.w + (0.165 - waist.w) * grow) * r,
      top - t * long,
      Math.cos(a) * (waist.h + (0.155 - waist.h) * grow) * r,
    ];
  };
  k.soft(
    (x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85,
    () => {
      const tStops = [1, 0.97, 0.94, 0.915, 0.89, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1, 0.05, 0];
      const rows = tStops.map((t) => Array.from({ length: n + 1 }, (_, i) => at(t, i)));
      k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), byCell(n, (j) => (j <= 1 ? GOLD : j <= 3 ? LINING : ROBE)));
    },
  );
  if (side < 0) return;
  panel(k, M, { colour: (_x, y) => (y < 0.055 ? GOLD : banner), half: 0.05, deep: 0.158, bell: 1.05, hem: 0.032, flare: 0.25 });
  k.soft(
    () => 0,
    () => {
      for (const yEm of [0.24, 0.16, 0.09]) {
        const t = (top - yEm) / (top - 0.032);
        const zEm = waist.h + (0.158 - waist.h) * t ** 1.05 + 0.014;
        k.add(plate([[0, -0.016], [0.012, 0], [0, 0.016], [-0.012, 0]], 0.005, 0.002), GOLD, { y: yEm, z: zEm, shine: 0.85 });
        k.add(new SphereGeometry(0.005, 16, 12), LINING, { y: yEm, z: zEm + 0.004 });
      }
    },
  );
}

function buildEnigma(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const target = (side: 1 | -1, h: V3): V3 => [side * M.shoulder.x + h[0] * reach, M.shoulder.y + h[1] * reach, h[2] * reach];
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };

  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      buildRobeSkirt(k, side, banner);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => buildTrunk(k));
    buildChestGear(k, banner);
    k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, banner));

    const buildArm = (side: 1 | -1, hand: V3, hint: V3): void => {
      const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, 0];
      const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
      const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
      const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
      const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
      const size = Math.hypot(...way) || 1;
      const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
      k.part(side > 0 ? "armL" : "armR", shoulder, () => {
        k.part(side > 0 ? "foreL" : "foreR", mid, () => {
          k.soft(bent, () => {
            k.add(
              sweep(
                smooth(
                  [
                    up(-0.16, 0.029),
                    up(0.2, 0.0385),
                    up(0.86, 0.03),
                    down(0.15, 0.0305),
                    down(0.42, 0.0315),
                    down(0.82, 0.024),
                  ],
                  40,
                ),
                { sides: 56, ends: [0.014 * M.arm, "open"] },
              ),
              ROBE,
            );
          });
          buildHandAndSleeve(k, end, mid);
        });
      });
    };

    buildArm(-1, hands.R, STANCE.elbowR);
    buildArm(1, hands.L, STANCE.elbowL);
  });
}

export const enigma: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildEnigma(k, banner),
};

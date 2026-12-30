// Very-high-detail Phantom Warriors (~8x geometric resolution): spectral blue warriors with
// 42-sided hollow dark-core faces and bright glowing white-blue eyes under sculpted 56-sided
// open helms with nasal bridge, 7x5 contoured cheek guards, 48-sided fluted collar aventail,
// and flowing 32-sided multi-strand smoky plumes; billowing 42x21 tattered spectral cloak,
// 44-sided 3-lame pauldrons, 44-sided mailed arms and greaves, knee poleyns, 24-sided
// fullered broadsword, and ornate 96-segment cross-shield.
import { type BufferGeometry, SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { HUMAN } from "../human";
import { onHead, strapped } from "../sets";
import { both, DARK_LEATHER, type Fit, shade } from "../soldier";
import { blend, flow } from "../sorcery";

const M = HUMAN.m;
const LIGHT = 0xc6dffc;
const BLUE = 0x86b4f2;
const MIDDLE = 0x5b8be0;
const DARK = 0x2f56a8;
const BLADE = 0x9cc8ff;
const VOID = 0x1d3570;
const SHINE = 0.5;
const TAU = Math.PI * 2;

const STANCE = {
  twist: -0.32,
  handR: [-0.46, -0.28, 0.6] as V3,
  handL: [-0.36, -0.46, 0.62] as V3,
  elbowR: [-0.8, -0.6, -0.3] as V3,
  elbowL: [1, -0.4, 0.15] as V3,
  feet: { left: 0.045, right: -0.04 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.65) - 0.32);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

function loop(points: readonly (readonly [number, number])[], n: number): [number, number][] {
  const c = points.length;
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * c;
    const [j, f] = [Math.floor(t), t - Math.floor(t)];
    const [p, q, r, s] = [-1, 0, 1, 2].map((d) => points[(j + d + c) % c]!) as [
      readonly [number, number],
      readonly [number, number],
      readonly [number, number],
      readonly [number, number],
    ];
    const mid = (a: 0 | 1): number =>
      0.5 * (2 * q[a] + (r[a] - p[a]) * f + (2 * p[a] - 5 * q[a] + 4 * r[a] - s[a]) * f * f + (3 * q[a] - p[a] - 3 * r[a] + s[a]) * f ** 3);
    return [mid(0), mid(1)];
  });
}

function buildTrunk(k: Kit): void {
  const { waist, chest, shoulder } = M;
  const hem = waist.y - 0.115;
  const torn = 0.024;
  const trimFlat = hem + 0.036;
  const rings: Ring[] = [
    { at: [0, hem, 0], w: waist.w * 1.44, h: waist.h * 1.5 },
    { at: [0, trimFlat, 0], w: waist.w * 1.32, h: waist.h * 1.36 },
    ...smooth(
      [
        { at: [0, trimFlat + 0.012, 0], w: waist.w * 1.27, h: waist.h * 1.3 },
        { at: [0, waist.y - 0.035, 0], w: waist.w * 1.17, h: waist.h * 1.17 },
        { at: [0, waist.y, 0], w: waist.w, h: waist.h },
        { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
        { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 },
        { at: [0, shoulder.y + 0.036, 0], w: 0.04, h: 0.036 },
      ],
      32,
    ),
  ];
  const g = folds(sweep(rings, { sides: 68, ends: ["open", "open"], square: 2.3 }), 11, (y) => 0.085 * Math.min(1, Math.max(0, (waist.y - 0.01 - y) / 0.095)));
  const p = g.getAttribute("position");
  for (let i = 0; i < 68; i++) if (i % 3) p.setY(i, p.getY(i) + torn * ((i % 3) * 0.5));
  g.computeVertexNormals();
  k.add(g, (_x, y) => (y < trimFlat - 0.004 ? LIGHT : MIDDLE), { crisp: true });

  // Spectral belt with open-frame silver-blue buckle, metallic studs, and hip satchel.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(lathe([[1, -0.014], [1.07, -0.011], [1.07, 0.011], [1, 0.014]], 60, { square: 2.3, ends: ["open", "open"] }), DARK, { y: waist.y, s });
  const front = waist.h * 1.13;
  for (const [w, h, x, y] of [[0.036, 0.006, 0, 0.016], [0.036, 0.006, 0, -0.016], [0.006, 0.032, 0.016, 0], [0.006, 0.032, -0.016, 0]] as const) {
    k.add(shape.box(w, h, 0.007), LIGHT, { x, y: waist.y + y, z: front, shine: 0.65 });
  }
  for (const a of [-1.4, -1.0, -0.6, 0.6, 1.0, 1.4, 2.2, -2.2]) {
    k.add(new SphereGeometry(0.0032, 12, 8), LIGHT, { x: Math.sin(a) * waist.w * 1.1, y: waist.y, z: Math.cos(a) * waist.h * 1.1, shine: 0.7 });
  }
  k.group({ x: -waist.w * 0.84, y: waist.y - 0.024, z: waist.h * 0.82, ry: -0.75 }, () => {
    k.add(sweep([{ at: [0, -0.024, 0], w: 0.019, h: 0.012 }, { at: [0, 0.018, 0], w: 0.017, h: 0.01 }], { sides: 24, square: 3, ends: [0.003, 0.002] }), DARK);
  });
}

function buildHead(k: Kit, fit: Fit): void {
  // Inner hollow spectral void + glowing white-blue eyes.
  k.group({ y: M.head.y, z: M.head.z, s: M.head.r / 0.07 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.07, 0.01], w: 0.036 },
            { at: [0, -0.02, 0.002], w: 0.06 },
            { at: [0, 0.03, 0], w: 0.063 },
          ],
          20,
        ),
        { sides: 42, ends: [0.01, 0.01] },
      ),
      VOID,
      { solid: 0.95 },
    );
    both((s) => k.add(new SphereGeometry(0.0175, 24, 18), 0xffffff, { x: s * 0.027, y: -0.002, z: 0.0595, s: [1.15, 0.92, 0.72], glow: true }));
  });

  onHead(k, fit, () => {
    // Open helm bowl, riveted brow band, nasal strip, fluted neck aventail, cheek plates, and smoky plumes.
    k.add(
      lathe(
        smooth(
          [
            [0.073, 0.004],
            [0.079, 0.02],
            [0.07, 0.066],
            [0.034, 0.1],
          ].map(([w, y]) => ({ at: [0, y, 0] as V3, w })),
          24,
        ).map(({ at, w }) => [w, at[1]] as const),
        56,
        { ends: ["open", 0.01] },
      ),
      LIGHT,
      { z: -0.004, solid: 0.9, shine: SHINE * 0.7 },
    );
    k.add(lathe([[0.078, 0.005], [0.083, 0.015], [0.079, 0.025]], 56, { ends: ["open", "open"] }), LIGHT, { z: -0.004, solid: 0.9, shine: SHINE * 0.75 });
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) / 24) * TAU;
      k.add(new SphereGeometry(0.004, 12, 8), shade(LIGHT, 1.1), { x: Math.cos(a) * 0.083, y: 0.015, z: Math.sin(a) * 0.083 - 0.004, solid: 0.92 });
    }
    k.add(sweep([{ at: [0, 0.014, 0.076], w: 0.008, h: 0.004 }, { at: [0, -0.008, 0.074], w: 0.006, h: 0.004 }], { sides: 14, ends: ["open", 0.002] }), LIGHT, { solid: 0.9 });
    // Smooth fluted spectral mail aventail.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.095, -0.03], w: 0.066, h: 0.04 },
            { at: [0, -0.035, -0.024], w: 0.07, h: 0.05 },
            { at: [0, 0.012, -0.014], w: 0.075, h: 0.062 },
          ],
          22,
        ).map((r, i) => ({ ...r, w: r.w! * (i % 2 ? 1.018 : 0.99), h: r.h! * (i % 2 ? 1.018 : 0.99) })),
        { sides: 48, ends: ["open", "open"] },
      ),
      BLUE,
    );
    // Curved hinged cheek plates framing the jaw.
    both((s) => {
      const rows: V3[][] = [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1].map((t) =>
        [0, 0.25, 0.5, 0.75, 1].map(
          (u) => [s * (0.073 - t * 0.012 - u * 0.023), 0.011 - t * 0.084, 0.022 + u * 0.037 + t * 0.005] as V3,
        ),
      );
      const oriented = s > 0 ? rows : rows.map((r) => [...r].reverse());
      k.add(sheet(oriented, 0.006), LIGHT, { solid: 0.9 });
      k.add(new SphereGeometry(0.0038, 12, 8), shade(LIGHT, 1.1), { x: s * 0.072, y: 0.003, z: 0.028, solid: 0.9 });
    });
    // Plume socket + multi-strand flowing smoky crest.
    k.add(lathe([[0.016, 0], [0.02, 0.018], [0.013, 0.032]], 32, { ends: ["open", "open"] }), LIGHT, { y: 0.074, z: 0.048, rx: 0.45, solid: 0.9 });
    k.add(
      sweep(
        flow(
          [
            [0, 0.09, 0.062, 0.006, 0.012],
            [0, 0.128, 0.03, 0.014, 0.036],
            [0, 0.145, -0.03, 0.018, 0.046],
            [0, 0.118, -0.1, 0.015, 0.042],
            [0, 0.066, -0.155, 0.01, 0.03],
            [0, 0.04, -0.215, 0.005, 0.016],
            [0, 0.052, -0.265, 0.001, 0.002],
          ],
          48,
        ),
        { sides: 32, ends: [0.004, 0.001] },
      ),
      (_x, y, z) => blend(LIGHT, BLUE, -z * 3.2 + (0.1 - y) * 3),
    );
    both((s) =>
      k.add(
        sweep(
          flow(
            [
              [s * 0.01, 0.11, -0.01, 0.006, 0.012],
              [s * 0.028, 0.09, -0.1, 0.009, 0.018],
              [s * 0.04, 0.04, -0.2, 0.002, 0.004],
            ],
            32,
          ),
          { sides: 20, ends: [0.003, 0.001] },
        ),
        BLUE,
        { solid: 0.55 },
      ),
    );
  });
}

function buildChestGear(k: Kit): void {
  // 3-lame spectral shoulder pauldrons.
  both((s) =>
    k.group({ x: s * M.shoulder.x * 1.03, y: M.shoulder.y + 0.008, rz: -s * 0.35 }, () => {
      const lame = (y: number, r: number, h: number, last: boolean): void => {
        k.add(
          sweep(
            [
              { at: [0, y, 0], w: r * 1.03 },
              { at: [0, y + 0.004, 0], w: r * 1.05 },
              { at: [0, y + h, 0], w: r * 0.93 },
            ],
            { sides: 44, ends: ["open", "open"] },
          ),
          (_x, py) => (last && py < y + 0.0025 ? BLUE : LIGHT),
          { shine: SHINE * 0.85, crisp: true },
        );
      };
      lame(-0.027, 0.05, 0.019, true);
      lame(-0.012, 0.0475, 0.019, false);
      k.add(sweep([{ at: [0, 0.003, 0], w: 0.0455 }, { at: [0, 0.022, 0], w: 0.04 }, { at: [0, 0.038, 0], w: 0.024 }], { sides: 44, ends: ["open", 0.006] }), LIGHT, { shine: SHINE * 0.85 });
      k.add(new SphereGeometry(0.007, 16, 12), shade(LIGHT, 1.08), { y: 0.046, shine: SHINE * 0.8 });
    }),
  );
  k.add(plate([[0, -0.034], [0.024, 0], [0, 0.034], [-0.024, 0]], 0.01, 0.0035), LIGHT, { y: M.chest.y, z: M.chest.h * 1.06, shine: SHINE * 0.75 });
  k.add(new SphereGeometry(0.0065, 16, 12), shade(LIGHT, 1.15), { y: M.chest.y, z: M.chest.h * 1.13, shine: SHINE * 0.9 });

  // Billowing wispy spectral cloak (42 cols x 21 rows).
  const cols = 42;
  const rows = Array.from({ length: 21 }, (_, i) => i / 20).map((t) =>
    Array.from({ length: cols }, (_, ci): V3 => {
      const a = -1 + (2 * ci) / (cols - 1);
      const tear = ci % 3 === 1 ? 0.24 : 0.32;
      const wave = Math.cos(a * Math.PI * 5) * (0.004 + 0.01 * t);
      return [
        a * (0.085 + t * 0.08),
        M.shoulder.y + 0.022 - t * tear,
        -0.064 - t * (0.09 + (ci % 3 === 1 ? 0.032 : 0)) + a * a * 0.032 + wave,
      ];
    }),
  );
  k.add(sheet(rows, 0.004), (_x, y) => blend(LIGHT, MIDDLE, (M.shoulder.y - y) / 0.16), { solid: 0.5 });
}

function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.029 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 22, 16), BLUE, { x: c * 0.3, z: d * 0.3 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      k.add(
        sweep(
          [0, 0.18, 0.38, 0.56, 0.74, 0.87, 1].map((t): Ring => {
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
          }),
          { sides: 16, ends: ["open", w * 0.45], side: [0, 1, 0] },
        ),
        LIGHT,
      );
    };
    [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.6) * 0.15, 0.84, 0.24));
    finger(0.55, -0.4, -2.1, 0.9, 0.24, 0.15);
  });
}

function buildSword(k: Kit): void {
  k.group({ rx: 0.3, rz: 0.1 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.045, 0], w: 0.024, h: 0.0085 },
            { at: [0, 0.16, 0], w: 0.0215, h: 0.0078 },
            { at: [0, 0.27, 0], w: 0.019, h: 0.007 },
            { at: [0, 0.31, 0], w: 0.0115, h: 0.0055 },
            { at: [0, 0.337, 0], w: 0.0012, h: 0.0012 },
          ],
          24,
        ),
        { sides: 24 },
      ),
      BLADE,
      { facet: true, shine: SHINE * 0.9 },
    );
    k.add(shape.box(0.0065, 0.17, 0.0165), BLUE, { y: 0.135, shine: SHINE * 0.7 });
    k.add(
      sweep(
        smooth(
          [-1, -0.82, -0.3, 0.3, 0.82, 1].map((t): Ring => ({
            at: [t * 0.054, 0.038 + t * t * 0.011, 0],
            w: Math.abs(t) > 0.9 ? 0.0135 : 0.0085,
            h: Math.abs(t) > 0.9 ? 0.0135 : 0.0085,
          })),
          20,
        ),
        { sides: 22, side: [0, 0, 1], ends: [0.004, 0.004] },
      ),
      LIGHT,
      { shine: SHINE * 0.8 },
    );
    k.add(lathe(Array.from({ length: 23 }, (_, i) => [i % 2 ? 0.0125 : 0.01, -0.038 + i * 0.0034] as const), 28, { ends: ["open", "open"] }), DARK);
    k.add(lathe([[0.01, -0.009], [0.021, -0.005], [0.021, 0.005], [0.01, 0.009]], 32), LIGHT, { y: -0.05, rx: Math.PI / 2, shine: SHINE * 0.8 });
  });
}

function buildShield(k: Kit, fit: Fit): void {
  const count = 96;
  const outline = loop(
    [[0, -0.162], [0.054, -0.102], [0.089, -0.03], [0.1, 0.05], [0.099, 0.112], [0.05, 0.124], [0, 0.128], [-0.05, 0.124], [-0.099, 0.112], [-0.1, 0.05], [-0.089, -0.03], [-0.054, -0.102]],
    count,
  );
  strapped(k, fit, 0.42, -0.1, () => {
    const bulge = (x: number, y: number): number => 0.036 - (x * x + y * y) * 1.55;
    const shells = (scales: readonly number[], off: number): V3[][] => scales.map((s) => [...outline, outline[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) + off]));
    k.add(sheet(shells([0.94, 0.85, 0.76, 0.64, 0.52, 0.38, 0.25, 0.12, 0.02], 0.006), 0), (x, y) => {
      const e = Math.max(Math.abs(x) / 0.1, -y / 0.16, y / 0.125);
      return shade(MIDDLE, e > 0.74 ? 0.86 : 1.06);
    });
    k.add(sweep([...outline, outline[0]!].map(([x, y]) => ({ at: [x * 0.965, y * 0.965, bulge(x, y) + 0.004] as V3, w: 0.0085, h: 0.0095 })), { sides: 20, ends: ["open", "open"], side: [0, 0, 1] }), LIGHT, { shine: SHINE * 0.7 });
    outline.forEach(([x, y], i) => {
      if (i % 4 === 0) k.add(new SphereGeometry(0.005, 12, 8), shade(LIGHT, 1.12), { x: x * 0.965, y: y * 0.965, z: bulge(x, y) + 0.013, shine: SHINE * 0.85 });
    });
    const bar = (from: V3, to: V3): void => {
      const upright = from[0] === to[0];
      k.add(
        sweep(
          Array.from({ length: 13 }, (_, i) => i / 12).map((t) => {
            const [x, y] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
            return { at: [x, y, bulge(x, y) + 0.0065] as V3, w: 0.0075 + Math.abs(t - 0.5) ** 2 * 0.032, h: 0.005 };
          }),
          { sides: 14, side: upright ? [1, 0, 0] : [0, 1, 0], ends: ["open", "open"] },
        ),
        LIGHT,
        { shine: SHINE * 0.7, facet: true },
      );
    };
    bar([0, 0.108, 0], [0, -0.138, 0]);
    bar([-0.086, 0.03, 0], [0.086, 0.03, 0]);
    k.add(lathe([[0.023, 0], [0.024, 0.004], [0.017, 0.011], [0.008, 0.016]], 40, { ends: ["open", 0.002] }), LIGHT, { y: 0.03, z: bulge(0, 0.03) + 0.005, rx: Math.PI / 2, shine: SHINE * 0.9 });
  });
}

function buildArm(k: Kit, side: 1 | -1, target: V3, hint: V3, hold: (hand: V3) => void): void {
  const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
  const { mid, end } = elbow(shoulder, target, M.upper, M.fore, hint);
  const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
  const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
  const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
  const size = Math.hypot(...way) || 1;
  const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
  const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (M.fore * M.fore);

  k.part(side > 0 ? "armL" : "armR", shoulder, () => {
    k.part(side > 0 ? "foreL" : "foreR", mid, () => {
      k.soft(bent, () => {
        const sleeve = smooth([up(-0.16, 0.029), up(0.2, 0.0385), up(0.86, 0.03), down(0.24, 0.03)], 38);
        k.add(
          sweep(
            sleeve.map((g, i) => ({ ...g, w: g.w! * (1 + (i % 2 ? 0.022 : -0.022)), h: g.h! * (1 + (i % 2 ? 0.022 : -0.022)) })),
            { sides: 44, ends: ["open", "open"] },
          ),
          BLUE,
          { shine: SHINE * 0.4, crisp: true },
        );
        k.add(
          sweep(
            smooth([[0.16, 0.0355], [0.2, 0.0375], [0.24, 0.0345], [0.5, 0.0325], [0.8, 0.026], [0.85, 0.0295], [0.89, 0.027]].map(([t, w]) => down(t!, w!)), 18),
            { sides: 44, ends: ["open", "open"] },
          ),
          (x, y, z) => {
            const t = past(x, y, z);
            return t < 0.21 || t > 0.81 ? LIGHT : BLUE;
          },
          { shine: SHINE * 0.85, crisp: true },
        );
        k.add(new SphereGeometry(0.036 * M.arm, 26, 18), LIGHT, { x: mid[0], y: mid[1], z: mid[2], shine: SHINE * 0.85 });
      });
      buildHand(k, end, mid);
      hold(end);
    });
  });
}

function buildLeg(k: Kit, side: 1 | -1, forward: number): void {
  const hip: V3 = [side * M.hip.x, M.hip.y, 0];
  const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
  k.part(side > 0 ? "legL" : "legR", hip, () => {
    k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
    k.add(
      sweep(
        smooth(
          [
            { at: lerp(hip, mid, 0.1), w: 0.036 * M.leg },
            { at: lerp(hip, mid, 0.42), w: 0.038 * M.leg },
            { at: lerp(hip, mid, 0.76), w: 0.034 * M.leg },
            { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
          ],
          22,
        ),
        { sides: 44, ends: ["open", 0.015 * M.leg] },
      ),
      MIDDLE,
    );

    k.part(side > 0 ? "shinL" : "shinR", mid, () => {
      const [x, y, z] = end;
      const top: V3 = [mid[0], mid[1] - 0.004, mid[2]];
      const on = (t: number, w: number, back = 0): Ring => ({ at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back], w: w * M.leg });
      k.add(sweep(smooth([on(-0.15, 0.027), on(0.05, 0.0285), on(0.25, 0.0295), on(0.55, 0.0335, 0.003), on(0.74, 0.0345)], 20), { sides: 40, ends: ["open", "open"] }), DARK);
      k.add(sweep(smooth([on(0.68, 0.038), on(0.95, 0.041), on(1, 0.0365)], 14), { sides: 40, ends: ["open", "open"] }), BLUE);
      k.add(new SphereGeometry(0.032 * M.leg, 26, 18), LIGHT, { x: mid[0], y: mid[1], z: mid[2] + 0.01 * M.leg, s: [0.95, 1.05, 0.78], solid: 0.9 });
      k.group({ x, y: y - 0.04, z, ry: Math.sign(x) * 0.22 }, () => {
        const shoe = smooth([{ at: [0, 0.024, -0.03], w: 0.021, h: 0.019 }, { at: [0, 0.027, 0.004], w: 0.0275, h: 0.024 }, { at: [0, 0.02, 0.05], w: 0.0265, h: 0.016 }], 18);
        k.add(sweep(shoe, { sides: 34, ends: [0.008, 0.012], square: 2.5 }), DARK);
      });
    });
  });
}

function build(k: Kit): void {
  const reach = M.upper + M.fore;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], STANCE.twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -STANCE.twist);
  };
  const handR = target(-1, STANCE.handR);
  const handL = target(1, STANCE.handL);
  const hintL = turned(STANCE.elbowL, -STANCE.twist);
  const hintR = turned(STANCE.elbowR, -STANCE.twist);
  const left = elbow([M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], handL, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], STANCE.twist);
  const fit: Fit = {
    m: M,
    banner: MIDDLE,
    handR,
    handL,
    dress: { tunic: MIDDLE, sleeve: BLUE, cuff: LIGHT, legs: MIDDLE, boots: DARK, belt: DARK },
    skin: BLUE,
    foreL: seen(left.end, left.mid),
    shaft: seen(handR, handL),
    trunk: -STANCE.twist * 0.3,
    twoHands: false,
  };
  const held = (hand: V3): { x: number; y: number; z: number; ry: number; s: number } => ({ x: hand[0], y: hand[1], z: hand[2], ry: -STANCE.twist, s: M.unit });

  both((s) => buildLeg(k, s, s > 0 ? STANCE.feet.left : STANCE.feet.right));
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: STANCE.twist * 0.7 }, () => buildTrunk(k)));
    k.group({ ry: STANCE.twist }, () => {
      buildChestGear(k);
      k.group({ ry: -STANCE.twist }, () => {
        k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, fit));
      });
      buildArm(k, -1, handR, hintR, (hand) => {
        k.part("weapon", hand, () => k.group(held(hand), () => buildSword(k)));
      });
      buildArm(k, 1, handL, hintL, (hand) => {
        k.group(held(hand), () => k.dyed((c) => (c === DARK_LEATHER ? DARK : c), 1, () => buildShield(k, fit)));
      });
    });
  });
}

export const phantomWarriors: Finished = {
  gait: finished("phantom-warriors")!.gait,
  build,
  plain: true,
  ghost: finished("phantom-warriors")!.ghost,
};

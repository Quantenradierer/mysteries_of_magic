// High-detail Battle Bears (docs/art/high-detail.md): massive grizzly war bear with sculpted shoulder hump and haunch
// musculature, dense fine multi-layered shaggy fur pelt across trunk, rump, neck ruff, crown, cheeks and outer shanks,
// sculpted muzzle with nostrils and full teeth/tongue, expressive eyes with glints, tufted ears, and 5-toed paws with curved claws.
import { SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { type Ring, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { blend, grain } from "../nature";
import { lock, pelt, spot, tone } from "../pelt";
import { both, shade } from "../soldier";

const ORDINARY = finished("battle-bears")!;
const FUR = 0xac6e3c;
const DARK = 0x744628;
const GRIZZLE = 0xe2b479;
const MUZZLE = 0xd9b07c;
const CLAW = 0xf2e8d0;

const coat = (_x: number, y: number, _z: number, n: { y: number }): number =>
  blend(blend(FUR, DARK, (0.36 - y) * 4), 0xc98a52, (n.y - 0.35) * 0.9);

const between3 = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** A curved ivory claw or canine tooth. */
function curvedPoint(k: Kit, base: V3, mid: V3, tip: V3, w: number, baseCol: number, tipCol: number, sides = 6): void {
  k.add(sweep([
    { at: base, w },
    { at: mid, w: w * 0.68 },
    { at: tip, w: w * 0.08 },
  ], { sides, ends: ["open", 0.001], side: [1, 0, 0] }), (_x, y) => (Math.abs(y - base[1]) < Math.abs(tip[1] - base[1]) * 0.28 ? baseCol : tipCol), { shine: 0.25 });
}

function buildLeg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.17 : -0.33;
  const step = (front ? 0.03 : -0.02) * s;
  const top: V3 = [s * 0.125, front ? 0.42 : 0.38, z];
  const knee: V3 = [s * 0.15, 0.19, z + (front ? -0.015 : 0.03) + step * 0.5];
  const paw: V3 = [s * 0.155, 0.05, z + (front ? 0.01 : -0.01) + step];
  const names = front
    ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const)
    : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], top, () => {
    const upperRings = smooth([
      { at: [s * 0.112, top[1] + 0.092, z], w: 0.046, h: 0.086 },
      { at: [s * 0.137, top[1] - 0.008, z], w: 0.09, h: front ? 0.12 : 0.144 },
      { at: [s * 0.146, top[1] - 0.115, (z + knee[2]) / 2], w: 0.084, h: front ? 0.092 : 0.114 },
      { at: knee, w: 0.068, h: 0.074 },
    ], 13);
    k.add(sweep(upperRings, { sides: 20, ends: [0.02, 0.02] }), coat);
    k.add(new SphereGeometry(0.068, 12, 8), coat, { x: knee[0], y: knee[1], z: knee[2], s: [0.95, 1, 1.05] });

    // Organic shaggy fur fringe along the rear edge of the upper leg (blended seamlessly with coat tones).
    const legRows = [
      { t: 0.25, from: -2.1, to: -0.9, n: 4 },
      { t: 0.45, from: -2.15, to: -0.95, n: 5 },
      { t: 0.65, from: -2.1, to: -1.0, n: 4 },
      { t: 0.85, from: -2.05, to: -1.1, n: 4 },
    ];
    for (const { t, from, to, n } of legRows) {
      for (let i = 0; i < n; i++) {
        const j = grain(i, t, front ? 3 : 7);
        const turn = from + ((to - from) * (i + 0.3 + j * 0.4)) / n;
        const sp = spot(upperRings, t, s > 0 ? turn : Math.PI - turn);
        lock(k, sp, {
          long: 0.088 + j * 0.032,
          w: 0.022 + j * 0.008,
          flow: [(j - 0.5) * 0.25, -1, -0.25],
          lift: 0.12 + j * 0.06,
          ridge: 0.15,
          flat: true,
          colour: tone(FUR, DARK, 0.35 + j * 0.25),
          tip: tone(FUR, DARK, 0.15),
        });
      }
    }

    k.part(names[1], knee, () => {
      const lowerRings = smooth([
        { at: [knee[0], knee[1] + 0.02, knee[2]], w: 0.068, h: 0.074 },
        { at: between3(knee, paw), w: 0.065, h: 0.069 },
        { at: [paw[0], 0.042, paw[2] + 0.005], w: 0.072, h: 0.077 },
      ], 11);
      k.add(sweep(lowerRings, { sides: 18, ends: [0.01, 0.012] }), (_x, y) => tone(DARK, FUR, (y - 0.12) * 5));

      // Shaggy rear ankle feathers.
      for (const t of [0.3, 0.65]) {
        for (const xOff of [-0.03, 0, 0.03]) {
          const y = knee[1] + (paw[1] - knee[1]) * t;
          const pz = knee[2] + (paw[2] - knee[2]) * t;
          lock(k, { at: [paw[0] + xOff, y, pz - 0.064], out: [xOff * 4, 0, -1] }, {
            long: 0.062,
            w: 0.018,
            flow: [0, -1, -0.24],
            lift: 0.12,
            ridge: 0.15,
            flat: true,
            colour: DARK,
            tip: FUR,
          });
        }
      }

      // Broad padded bear paw + 5 articulated toes + 5 long curved ivory claws.
      k.add(sweep(smooth([
        { at: [paw[0], 0.036, paw[2] - 0.024], w: 0.072, h: 0.038 },
        { at: [paw[0], 0.038, paw[2] + 0.055], w: 0.078, h: 0.035 },
        { at: [paw[0], 0.028, paw[2] + 0.098], w: 0.058, h: 0.022 },
      ], 7), { sides: 14, ends: [0.01, 0.012], square: 2.4 }), DARK);

      for (const i of [-2, -1, 0, 1, 2]) {
        const tx = paw[0] + i * 0.028;
        const tz = paw[2] + 0.096 - Math.abs(i) * 0.008;
        k.add(sweep([
          { at: [tx * 0.96 + paw[0] * 0.04, 0.03, paw[2] + 0.055], w: 0.017, h: 0.02 },
          { at: [tx, 0.028, tz], w: 0.019, h: 0.021 },
          { at: [tx, 0.02, tz + 0.024], w: 0.014, h: 0.015 },
        ], { sides: 8, ends: ["open", 0.008] }), DARK);
        curvedPoint(
          k,
          [tx, 0.024, tz + 0.016],
          [tx, 0.025, tz + 0.044],
          [tx, 0.005, tz + 0.068],
          0.0095,
          0xb49f7d,
          CLAW,
          6,
        );
      }
    });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.5, 0.3], () => k.group({ y: 0.49, z: 0.37, rx: 0.1, s: 1.12 }, () => {
    // Broad sculpted bear cranium.
    const headRings = smooth([
      { at: [0, 0.01, -0.092], w: 0.102, h: 0.102 },
      { at: [0, 0.018, -0.03], w: 0.13, h: 0.118 },
      { at: [0, 0.012, 0.03], w: 0.116, h: 0.102 },
      { at: [0, -0.004, 0.075], w: 0.076, h: 0.068 },
    ], 14);
    k.add(sweep(headRings, { sides: 24, ends: [0.02, 0.01] }), coat);

    // Pale sculpted grizzly muzzle with whisker pads & nasal bridge ridge.
    k.add(sweep(smooth([
      { at: [0, -0.012, 0.055], w: 0.072, h: 0.058 },
      { at: [0, -0.014, 0.11], w: 0.058, h: 0.044 },
      { at: [0, -0.012, 0.152], w: 0.046, h: 0.035 },
    ], 9), { sides: 16, ends: ["open", 0.012], square: 2.4 }), (_x, y, z) => (y > 0.022 && z < 0.12 ? tone(MUZZLE, FUR, 0.35) : MUZZLE));

    // Large sculpted dark wet nose pad with recessed nostrils.
    k.add(sweep([
      { at: [0, 0.013, 0.148], w: 0.027, h: 0.02 },
      { at: [0, 0.015, 0.167], w: 0.024, h: 0.018 },
    ], { sides: 12, ends: [0.006, 0.006], square: 2.4 }), 0x2c2220, { shine: 0.45 });
    both((s) => k.add(shape.gem(0.0062), 0x120b0a, { x: s * 0.012, y: 0.015, z: 0.174 }));

    // Dark recessed upper mouth roof behind teeth.
    k.add(sweep([
      { at: [0, -0.034, 0.045], w: 0.044, h: 0.018 },
      { at: [0, -0.032, 0.125], w: 0.034, h: 0.014 },
    ], { sides: 8, ends: ["open", 0.004] }), 0x3b1f1e);

    both((s) => {
      // Sculpted eye socket, expressive glossy dark eye with bright glint, and heavy brow ridge.
      k.add(new SphereGeometry(0.021, 9, 7), DARK, { x: s * 0.055, y: 0.039, z: 0.072, s: [0.85, 1.05, 0.7] });
      k.add(new SphereGeometry(0.017, 10, 7), 0x241612, { x: s * 0.056, y: 0.04, z: 0.08, s: [0.9, 1.1, 0.7], shine: 0.6 });
      k.add(shape.gem(0.0052), 0xffffff, { x: s * 0.059, y: 0.044, z: 0.089 });
      k.add(sweep(smooth([
        { at: [s * 0.028, 0.061, 0.085], w: 0.0095, h: 0.008 },
        { at: [s * 0.062, 0.072, 0.071], w: 0.0135, h: 0.01 },
        { at: [s * 0.092, 0.059, 0.04], w: 0.007, h: 0.007 },
      ], 7), { sides: 8, ends: [0.004, 0.004], side: [0, 1, 0] }), DARK);

      // Rounded fluffy ears with hollowed pale inner ear and ear-rim tufts.
      k.add(new SphereGeometry(0.046, 12, 9), FUR, { x: s * 0.098, y: 0.115, z: -0.03, s: [1, 1.05, 0.55] });
      k.add(new SphereGeometry(0.029, 10, 7), MUZZLE, { x: s * 0.099, y: 0.113, z: -0.012, s: [1, 1.05, 0.5] });
      for (const a of [0.2, 0.75, 1.3, 1.85]) {
        lock(k, { at: [s * (0.095 + Math.cos(a) * 0.034), 0.115 + Math.sin(a) * 0.034, -0.026], out: [s * Math.cos(a), Math.sin(a), 0.2] }, {
          long: 0.038,
          w: 0.014,
          flow: [s * 0.5, 0.6, -0.4],
          lift: 0.14,
          ridge: 0.15,
          flat: true,
          colour: FUR,
          tip: GRIZZLE,
        });
      }

      // Fine layered cheek ruff locks sweeping back from jaw and face.
      for (const [y, z, long, w] of [
        [0.042, -0.038, 0.078, 0.02],
        [0.015, -0.028, 0.088, 0.021],
        [-0.015, -0.018, 0.092, 0.022],
        [-0.045, -0.006, 0.086, 0.02],
        [-0.068, 0.004, 0.076, 0.019],
        [-0.052, -0.042, 0.086, 0.021],
      ] as const) {
        lock(k, { at: [s * (0.116 + y * 0.35), y, z], out: [s, 0, 0.1] }, {
          long,
          w,
          flow: [s * 0.14, -0.78, -0.78],
          lift: 0.16,
          ridge: 0.16,
          flat: true,
          colour: y > 0 ? FUR : tone(FUR, DARK, 0.3),
          tip: tone(FUR, GRIZZLE, 0.52),
        });
      }

      curvedPoint(k, [s * 0.03, -0.036, 0.138], [s * 0.03, -0.058, 0.141], [s * 0.029, -0.078, 0.138], 0.009, 0xd8c8a8, CLAW, 6);
      for (const [pz, h] of [[0.112, 0.018], [0.09, 0.02], [0.068, 0.016]] as const) {
        curvedPoint(k, [s * 0.038, -0.034, pz], [s * 0.038, -0.034 - h * 0.5, pz], [s * 0.038, -0.034 - h, pz], 0.0065, 0xd8c8a8, CLAW, 5);
      }
    });
    for (const ix of [-0.015, -0.005, 0.005, 0.015]) {
      curvedPoint(k, [ix, -0.034, 0.146], [ix, -0.043, 0.148], [ix, -0.051, 0.147], 0.0042, 0xd8c8a8, CLAW, 4);
    }

    k.part("jaw", [0, -0.035, 0.03], () => {
      k.group({ rx: 0.2, y: -0.012 }, () => {
        k.add(sweep(smooth([
          { at: [0, -0.045, 0.02], w: 0.056, h: 0.027 },
          { at: [0, -0.04, 0.09], w: 0.044, h: 0.021 },
          { at: [0, -0.034, 0.134], w: 0.031, h: 0.0155 },
        ], 9), { sides: 14, ends: [0.01, 0.01] }), shade(MUZZLE, 0.88));
        k.add(sweep(smooth([
          { at: [0, -0.026, 0.03], w: 0.036, h: 0.01 },
          { at: [0, -0.022, 0.075], w: 0.032, h: 0.009 },
          { at: [0, -0.025, 0.118], w: 0.024, h: 0.007 },
        ], 7), { sides: 10, ends: [0, 0.006] }), (_x, _y, z) => (z > 0.095 ? 0xc8605e : 0xa84644));
        both((s) => {
          curvedPoint(k, [s * 0.022, -0.03, 0.118], [s * 0.022, -0.014, 0.121], [s * 0.022, 0.002, 0.119], 0.008, 0xd8c8a8, CLAW, 6);
          curvedPoint(k, [s * 0.032, -0.03, 0.09], [s * 0.032, -0.021, 0.091], [s * 0.032, -0.013, 0.09], 0.006, 0xd8c8a8, CLAW, 5);
        });
        for (const ix of [-0.012, -0.004, 0.004, 0.012]) {
          curvedPoint(k, [ix, -0.028, 0.124], [ix, -0.02, 0.126], [ix, -0.013, 0.125], 0.0038, 0xd8c8a8, CLAW, 4);
        }
        for (const cx of [-0.024, 0, 0.024]) {
          lock(k, { at: [cx, -0.056, 0.06], out: [cx * 4, -1, 0.1] }, {
            long: 0.052,
            w: 0.016,
            flow: [0, -0.6, -0.8],
            lift: 0.16,
            ridge: 0.15,
            flat: true,
            colour: shade(FUR, 0.85),
            tip: MUZZLE,
          });
        }
      });
    });
  }));
}

function buildBear(k: Kit): void {
  const trunk = [
    { at: [0, 0.4, -0.49] as V3, w: 0.07, h: 0.08 },
    { at: [0, 0.4, -0.43], w: 0.155, h: 0.16 },
    { at: [0, 0.4, -0.29], w: 0.2, h: 0.19 },
    { at: [0, 0.4, -0.1], w: 0.19, h: 0.175 },
    { at: [0, 0.45, 0.06], w: 0.2, h: 0.225 },
    { at: [0, 0.47, 0.17], w: 0.185, h: 0.21 },
    { at: [0, 0.47, 0.27], w: 0.13, h: 0.145 },
  ] as { at: V3; w: number; h: number }[];
  const smoothTrunk = smooth(trunk, 24);
  k.add(sweep(smoothTrunk, { sides: 28, ends: [0.02, 0.02] }), coat);

  // Shaggy organic grizzly coat: varied lengths, natural gravity/wind flow, smooth colour gradient without scale-dots.
  pelt(
    k,
    smoothTrunk,
    [
      { t: 0.94, from: -0.15, to: 3.29, n: 15 },
      { t: 0.87, from: -0.35, to: 3.49, n: 21 },
      { t: 0.8, from: -0.55, to: 3.69, n: 24 },
      { t: 0.73, from: -0.7, to: 3.84, n: 27 },
      { t: 0.66, from: -0.8, to: 3.94, n: 28 },
      { t: 0.59, from: -0.84, to: 3.98, n: 29 },
      { t: 0.52, from: -0.84, to: 3.98, n: 29 },
      { t: 0.45, from: -0.82, to: 3.96, n: 28 },
      { t: 0.38, from: -0.78, to: 3.92, n: 27 },
      { t: 0.31, from: -0.72, to: 3.86, n: 25 },
      { t: 0.24, from: -0.6, to: 3.74, n: 23 },
      { t: 0.17, from: -0.48, to: 3.62, n: 20 },
      { t: 0.1, from: -0.3, to: 3.44, n: 16 },
    ],
    (t, turn, i) => {
      const top = Math.max(0, Math.sin(turn));
      const low = Math.max(0, -Math.sin(turn));
      const own = grain(i, t, 1);
      const sw = grain(i, t, 9);
      const base = tone(FUR, DARK, own * 0.28 + (1 - top) * 0.28);
      const highlight = t > 0.48 ? top * 0.48 : top * 0.18;
      return {
        long: 0.085 + top * (t > 0.5 ? 0.055 : 0.025) + own * 0.042,
        w: 0.017 + sw * 0.008,
        flow: [Math.cos(turn) * 0.25 + (sw - 0.5) * 0.55, -0.82 * (1 - top) - 0.1, -1],
        lift: 0.04 + own * 0.06 + (t > 0.55 ? top * 0.12 : 0) + low * 0.18,
        ridge: 0.14,
        flat: true,
        colour: base,
        tip: tone(tone(FUR, DARK, 0.24 * (1 - top)), GRIZZLE, highlight + own * 0.14),
      };
    },
  );

  // Fluffy stubby bear tail.
  k.part("tail", [0, 0.46, -0.48], () => {
    k.add(new SphereGeometry(0.05, 10, 8), DARK, { y: 0.45, z: -0.5, s: [0.9, 1.1, 0.8] });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      lock(k, { at: [Math.cos(a) * 0.032, 0.45 + Math.sin(a) * 0.032, -0.51], out: [Math.cos(a), Math.sin(a), -0.8] }, {
        long: 0.048,
        w: 0.016,
        flow: [Math.cos(a) * 0.28, -0.5, -1],
        lift: 0.14,
        ridge: 0.15,
        flat: true,
        colour: DARK,
        tip: FUR,
      });
    }
  });

  // Thick muscled neck + dense layered shaggy ruff behind the head.
  k.part("neck", [0, 0.47, 0.2], () => {
    k.soft((_x, _y, z) => (z - 0.14) / 0.12, () => {
      k.add(sweep(smooth([
        { at: [0, 0.475, 0.14], w: 0.165, h: 0.175 },
        { at: [0, 0.48, 0.24], w: 0.145, h: 0.145 },
        { at: [0, 0.488, 0.31], w: 0.118, h: 0.115 },
      ], 10), { sides: 18, ends: ["open", 0.01] }), coat);
    });
    const throat: readonly Ring[] = [
      { at: [0, 0.48, 0.2], w: 0.15, h: 0.155 },
      { at: [0, 0.488, 0.31], w: 0.12, h: 0.118 },
    ];
    for (const [t, n] of [[0.35, 19], [0.65, 21]] as const) {
      for (let i = 0; i < n; i++) {
        const j = grain(i, t, 5);
        lock(k, spot(throat, t, -0.95 + ((i + (j - 0.5) * 0.4) / (n - 1)) * (Math.PI + 1.9)), {
          long: 0.095 + j * 0.032,
          w: 0.024 + j * 0.008,
          flow: [(j - 0.5) * 0.35, -0.35, -1],
          lift: 0.15 + j * 0.06,
          ridge: 0.15,
          flat: true,
          colour: i % 2 ? FUR : tone(FUR, DARK, 0.25),
          tip: tone(FUR, GRIZZLE, 0.45),
        });
      }
    }
    buildHead(k);
  });

  both((s) => {
    buildLeg(k, s, true);
    buildLeg(k, s, false);
  });
}

export const battleBears: Finished = {
  gait: ORDINARY.gait,
  plain: ORDINARY.plain,
  wide: ORDINARY.wide,
  lift: ORDINARY.lift,
  ghost: ORDINARY.ghost,
  whole: ORDINARY.whole,
  build: (k) => buildBear(k),
};

// Very-high-detail Dire Riders: great grey wolf with high-subdivision musculature, shaggy 6-tier layered
// pelt and lush 6-tier neck ruff, cheek whiskers, snarling jaws, bushy fluted tail, 4-toed clawed paws,
// 28x32 pleated banner blanket, stitched saddle with stirrups and studded breast-strap; hunched spotted gnasher
// rider with sculpted hyena face, 3D layered mane locks, 2-tier spiked bone-and-iron pauldron, muscled spotted
// limbs with leather wraps, articulated clawed hands, and tattered banner-pennoned war spear.
import { BufferGeometry, SphereGeometry, TorusGeometry } from "three";
import { finished } from "..";
import { type Kit } from "../../kit";
import { elbow, lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { bareFoot, inHead, tunic } from "../body";
import type { Finished } from "../finished";
import { GNASHERS } from "../gnashers";
import { grain } from "../nature";
import { lock, pelt, tone } from "../pelt";
import { CAVALRY } from "../sets";
import { both, DARK_LEATHER, type Dress, LEATHER, type Measures, pennon, shade, STEEL } from "../soldier";

const ORDINARY = finished("dire-riders")!;
const GREY = 0x8b929d;
const DARK = 0x596070;
const PALE = 0xd9dbe0;
const PALE_GREY = 0xaab0ba;
const NOSE = 0x2b2826;

const GNASHER_FUR = 0xe0b878;
const GNASHER_DARK = 0x5c4330;
const GNASHER_PALE = 0xe9d3a4;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const spotted = (x: number, y: number, z: number): number =>
  Math.sin(x * 95 + 1) * Math.sin(y * 80) * Math.sin(z * 90 + 2) > 0.12 ? shade(GNASHER_FUR, 0.5) : GNASHER_FUR;

function claw(k: Kit, base: V3, tip: V3, w: number, col = 0xffffff, sides = 12): void {
  const mid = lerp(base, tip, 0.55);
  k.add(sweep(smooth([
    { at: base, w },
    { at: [mid[0], mid[1], mid[2] + 0.001], w: w * 0.65 },
    { at: tip, w: w * 0.08 },
  ], 6), { sides, ends: ["open", 0.001], side: [1, 0, 0] }), col, { shine: 0.3 });
}

function wolfLeg(k: Kit, s: 1 | -1, front: boolean): void {
  const top: V3 = front ? [s * 0.06, 0.29, 0.12] : [s * 0.055, 0.3, -0.17];
  const knee: V3 = front ? [s * 0.068, 0.15, 0.115] : [s * 0.07, 0.14, -0.235];
  const paw: V3 = front ? [s * 0.07, 0.03, 0.14 + s * 0.02] : [s * 0.072, 0.03, -0.195 - s * 0.02];
  const names = front
    ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const)
    : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], top, () => {
    const upper = front
      ? smooth([
          { at: top, w: 0.044, h: 0.062 },
          { at: [s * 0.067, 0.22, 0.112], w: 0.04, h: 0.048 },
          { at: knee, w: 0.026, h: 0.029 },
        ], 24)
      : smooth([
          { at: top, w: 0.045, h: 0.075 },
          { at: [s * 0.07, 0.235, -0.145], w: 0.045, h: 0.062 },
          { at: [s * 0.071, 0.18, -0.195], w: 0.029, h: 0.034 },
          { at: knee, w: 0.022, h: 0.024 },
        ], 26);
    k.add(sweep(upper, { sides: 34, ends: ["open", 0.01] }), (_x, y) => tone(GREY, DARK, Math.max(0, (y - 0.24) * 3)));
    k.add(new SphereGeometry(front ? 0.026 : 0.023, 20, 14), GREY, { x: knee[0], y: knee[1], z: knee[2] });

    for (const [dy, dz, l] of [[0.074, -0.028, 0.066], [0.056, -0.027, 0.062], [0.04, -0.025, 0.056], [0.024, -0.023, 0.05], [0.012, -0.02, 0.044]] as const) {
      lock(k, { at: [knee[0], knee[1] + dy, knee[2] + dz], out: [s * 0.2, -0.2, -1] }, {
        long: l,
        w: 0.015,
        flow: [0, -1, -0.35],
        lift: 0.22,
        ridge: 0.18,
        flat: true,
        colour: front ? DARK : GREY,
        tip: PALE,
      });
    }

    k.part(names[1], knee, () => {
      const lower = smooth([
        { at: knee, w: front ? 0.026 : 0.022, h: front ? 0.028 : 0.024 },
        { at: [paw[0], (knee[1] + 0.045) * 0.5, (knee[2] + paw[2]) * 0.5], w: 0.021, h: 0.023 },
        { at: [paw[0], 0.045, paw[2]], w: 0.023 },
      ], 20);
      k.add(sweep(lower, { sides: 30, ends: ["open", "open"] }), (_x, y) => tone(PALE, GREY, Math.max(0, (y - 0.06) * 8)));

      k.add(sweep(smooth([
        { at: [paw[0], 0.026, paw[2] - 0.028], w: 0.025, h: 0.022 },
        { at: [paw[0], 0.03, paw[2] + 0.004], w: 0.036, h: 0.029 },
        { at: [paw[0], 0.02, paw[2] + 0.044], w: 0.033, h: 0.018 },
      ], 16), { sides: 28, ends: [0.006, 0.01], square: 2.5 }), PALE);

      for (const i of [-1.5, -0.5, 0.5, 1.5]) {
        const tx = paw[0] + i * 0.0155;
        const tz = paw[2] + 0.044 - Math.abs(i) * 0.003;
        k.add(sweep(smooth([
          { at: [tx * 0.96 + paw[0] * 0.04, 0.022, paw[2] + 0.02], w: 0.0085, h: 0.01 },
          { at: [tx, 0.018, tz + 0.012], w: 0.009, h: 0.01 },
          { at: [tx, 0.013, tz + 0.02], w: 0.006, h: 0.007 },
        ], 6), { sides: 16, ends: ["open", 0.004] }), PALE);
        claw(k, [tx, 0.014, tz + 0.016], [tx, 0.005, tz + 0.036], 0.0052, NOSE, 10);
      }
    });
  });
}

function buildWolf(k: Kit, banner: number): void {
  const fur = (_x: number, y: number, z: number): number =>
    y > 0.345 ? DARK : y < 0.245 && z < 0.2 ? PALE : GREY;
  const trunkRings = smooth([
    { at: [0, 0.305, -0.235] as V3, w: 0.045, h: 0.048 },
    { at: [0, 0.3, -0.18], w: 0.082, h: 0.084 },
    { at: [0, 0.3, -0.07], w: 0.074, h: 0.072 },
    { at: [0, 0.296, 0.04], w: 0.092, h: 0.096 },
    { at: [0, 0.31, 0.13], w: 0.096, h: 0.108 },
    { at: [0, 0.33, 0.19], w: 0.07, h: 0.08 },
  ], 52);
  k.add(sweep(trunkRings, { sides: 64, ends: [0.02, 0.03] }), fur);

  // Shaggy wolf fur coat over shoulders, flanks, back and rump (leaving saddle/blanket area clean).
  pelt(
    k,
    trunkRings,
    [
      { t: 0.92, from: -0.4, to: 3.54, n: 22 },
      { t: 0.83, from: -0.5, to: 3.64, n: 24 },
      { t: 0.74, from: -0.6, to: 3.74, n: 24 },
      { t: 0.32, from: -0.6, to: 3.74, n: 24 },
      { t: 0.24, from: -0.5, to: 3.64, n: 22 },
      { t: 0.16, from: -0.4, to: 3.54, n: 20 },
    ],
    (t, turn, i) => {
      const top = Math.max(0, Math.sin(turn));
      const low = Math.max(0, -Math.sin(turn));
      const own = grain(i, t, 4);
      return {
        long: 0.068 + top * 0.022 + own * 0.024,
        w: 0.017 + own * 0.006,
        flow: [Math.cos(turn) * 0.22 + (own - 0.5) * 0.3, -0.78 * (1 - top) - 0.1, -1],
        lift: 0.06 + own * 0.05 + low * 0.16,
        ridge: 0.16,
        flat: true,
        colour: top > 0.5 ? DARK : low > 0.3 ? PALE : GREY,
        tip: top > 0.6 ? PALE_GREY : low > 0.3 ? PALE : PALE_GREY,
      };
    },
  );

  // Bristling dorsal hackles & chest/belly ruff.
  for (const [y, z, l, w] of [
    [0.398, 0.135, 0.088, 0.022],
    [0.4, 0.115, 0.085, 0.021],
    [0.402, 0.095, 0.082, 0.021],
    [0.378, -0.125, 0.078, 0.02],
    [0.378, -0.148, 0.082, 0.02],
    [0.378, -0.17, 0.085, 0.021],
    [0.372, -0.192, 0.084, 0.02],
    [0.365, -0.215, 0.082, 0.02],
    [0.342, -0.25, 0.074, 0.018],
  ] as const) {
    lock(k, { at: [0, y - 0.012, z], out: [0, 1, -0.1] }, {
      long: l,
      w,
      flow: [0, 0.35, -1],
      lift: 0.3,
      ridge: 0.24,
      flat: true,
      colour: DARK,
      tip: PALE_GREY,
    });
  }
  for (const [y, z, l] of [[0.21, 0.175, 0.082], [0.206, 0.15, 0.079], [0.202, 0.125, 0.076], [0.208, 0.098, 0.072], [0.214, 0.07, 0.068]] as const) {
    lock(k, { at: [0, y, z], out: [0, -1, 0.2] }, {
      long: l,
      w: 0.024,
      flow: [0, -0.35, -1],
      lift: 0.28,
      ridge: 0.2,
      flat: true,
      colour: PALE,
      tip: PALE_GREY,
    });
  }
  both((s) => {
    for (const [z, y, l] of [[0.08, 0.26, 0.078], [0.06, 0.255, 0.074], [0.04, 0.25, 0.07], [-0.19, 0.26, 0.078], [-0.205, 0.255, 0.074], [-0.22, 0.25, 0.07]] as const) {
      lock(k, { at: [s * 0.084, y, z], out: [s, -0.2, 0] }, {
        long: l,
        w: 0.019,
        flow: [s * 0.15, -0.8, -0.6],
        lift: 0.22,
        ridge: 0.18,
        flat: true,
        colour: GREY,
        tip: PALE,
      });
    }
  });

  both((s) => {
    wolfLeg(k, s, true);
    wolfLeg(k, s, false);
  });

  // Neck + lush 6-tier wolf ruff + snarling lupine head.
  k.part("neck", [0, 0.33, 0.14], () => {
    k.soft((_x, y, z) => (y + z - 0.42) / 0.14, () => {
      k.add(sweep(smooth([
        { at: [0, 0.32, 0.12], w: 0.092, h: 0.1 },
        { at: [0, 0.39, 0.2], w: 0.075, h: 0.08 },
        { at: [0, 0.44, 0.27], w: 0.06, h: 0.062 },
      ], 24), { sides: 40, ends: ["open", 0.01] }), (_x, y) => (y > 0.42 ? DARK : GREY));

      // 6-tier lush wolf ruff encircling the neck and blending smoothly into the shoulders.
      for (const [y, z, w, h, n, col, tipCol] of [
        [0.332, 0.135, 0.104, 0.11, 30, DARK, GREY],
        [0.352, 0.158, 0.098, 0.105, 28, DARK, GREY],
        [0.375, 0.184, 0.091, 0.097, 28, DARK, GREY],
        [0.4, 0.214, 0.084, 0.09, 26, GREY, PALE_GREY],
        [0.422, 0.238, 0.076, 0.081, 24, GREY, PALE_GREY],
        [0.442, 0.26, 0.068, 0.072, 22, PALE_GREY, PALE],
      ] as const) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const j = grain(i, y, 2);
          lock(k, { at: [Math.cos(a) * w * 0.9, y + Math.sin(a) * h * 0.65, z - Math.sin(a) * h * 0.55], out: [Math.cos(a), Math.sin(a) * 0.6, -0.6] }, {
            long: 0.09 + j * 0.028,
            w: 0.025,
            flow: [Math.cos(a) * 0.35, -0.3 + Math.sin(a) * 0.3, -1],
            lift: 0.28,
            ridge: 0.18,
            flat: true,
            colour: col,
            tip: tipCol,
          });
        }
      }
    });

    k.part("head", [0, 0.44, 0.26], () => {
      k.group({ y: 0.465, z: 0.29, rx: 0.16, s: 1.28 }, () => {
        k.add(sweep(smooth([
          { at: [0, -0.006, -0.045], w: 0.04, h: 0.042 },
          { at: [0, 0.004, -0.008], w: 0.059, h: 0.051 },
          { at: [0, 0.002, 0.03], w: 0.047, h: 0.042 },
          { at: [0, -0.006, 0.062], w: 0.028, h: 0.026 },
          { at: [0, -0.008, 0.12], w: 0.021, h: 0.019 },
        ], 34), { sides: 46, ends: [0.01, 0.008], square: 2.3 }), (_x, y, z) => (y > 0.03 || (z > 0.05 && y > 0) ? DARK : GREY));

        k.add(sweep(smooth([
          { at: [0, 0.003, 0.12], w: 0.014, h: 0.01 },
          { at: [0, 0.004, 0.132], w: 0.012, h: 0.009 },
        ], 8), { sides: 24, ends: [0.004, 0.004] }), NOSE, { shine: 0.45 });
        both((s) => k.add(new SphereGeometry(0.0035, 10, 7), 0x100c0a, { x: s * 0.0065, y: 0.004, z: 0.136 }));

        k.add(sweep(smooth([
          { at: [0, -0.018, 0.035], w: 0.02, h: 0.008 },
          { at: [0, -0.018, 0.105], w: 0.013, h: 0.006 },
        ], 8), { sides: 14, ends: ["open", 0.003] }), 0x381d1c);

        k.part("jaw", [0, -0.024, 0.02], () => k.group({ y: -0.024, z: 0.02, rx: 0.2 }, () => {
          k.add(sweep(smooth([
            { at: [0, -0.008, -0.012], w: 0.034, h: 0.016 },
            { at: [0, -0.008, 0.045], w: 0.022, h: 0.011 },
            { at: [0, -0.004, 0.088], w: 0.015, h: 0.008 },
          ], 18), { sides: 28, ends: [0.004, 0.006] }), PALE);
          k.add(sweep(smooth([
            { at: [0, 0.002, 0.01], w: 0.014, h: 0.005 },
            { at: [0, 0.002, 0.075], w: 0.01, h: 0.004 },
          ], 8), { sides: 16, ends: [0, 0.003] }), 0xb54b4a);
          both((s) => {
            claw(k, [s * 0.013, -0.001, 0.08], [s * 0.013, 0.022, 0.083], 0.0048);
            claw(k, [s * 0.017, -0.002, 0.056], [s * 0.017, 0.01, 0.057], 0.0038);
          });
          for (const ix of [-0.006, 0, 0.006]) claw(k, [ix, -0.001, 0.084], [ix, 0.008, 0.086], 0.0025);
        }));

        both((s) => {
          claw(k, [s * 0.017, -0.018, 0.11], [s * 0.017, -0.044, 0.114], 0.0052);
          claw(k, [s * 0.022, -0.018, 0.084], [s * 0.022, -0.032, 0.086], 0.004);
          k.add(new SphereGeometry(0.013, 20, 14), 0xffd23c, { x: s * 0.034, y: 0.016, z: 0.038, s: [0.7, 0.8, 1], rz: s * 0.4, glow: true });
          k.add(new SphereGeometry(0.0072, 12, 8), 0x17130f, { x: s * 0.039, y: 0.016, z: 0.046, s: [0.7, 1.3, 0.6] });
          k.add(sweep(smooth([
            { at: [s * 0.018, 0.028, 0.048], w: 0.006, h: 0.005 },
            { at: [s * 0.04, 0.032, 0.034], w: 0.007, h: 0.006 },
          ], 8), { sides: 12, ends: [0.002, 0.003], side: [0, 1, 0] }), DARK);

          k.add(sweep(smooth([
            { at: [s * 0.034, 0.032, -0.014], w: 0.024, h: 0.013 },
            { at: [s * 0.043, 0.072, -0.02], w: 0.017, h: 0.009 },
            { at: [s * 0.048, 0.114, -0.03], w: 0.002, h: 0.002 },
          ], 14), { sides: 24, ends: ["open", 0.001], side: [1, 0, 0] }), (_x, _y, z) => (z > -0.012 ? PALE : DARK));

          for (const [dy, dz, l] of [[-0.002, -0.002, 0.068], [-0.01, -0.007, 0.066], [-0.018, -0.012, 0.064], [-0.026, -0.016, 0.06], [-0.034, -0.02, 0.056]] as const) {
            lock(k, { at: [s * 0.052, dy, dz], out: [s, -0.2, 0] }, {
              long: l,
              w: 0.017,
              flow: [s * 0.45, -0.45, -0.8],
              lift: 0.24,
              ridge: 0.16,
              flat: true,
              colour: PALE,
              tip: GREY,
            });
          }
        });
        for (const ix of [-0.007, 0, 0.007]) claw(k, [ix, -0.018, 0.116], [ix, -0.028, 0.118], 0.0026);
      });
    });
  });

  // Bushy fluted wolf tail.
  k.part("tail", [0, 0.33, -0.23], () => k.soft((_x, _y, z) => (-0.21 - z) / 0.07, () => {
    const tRings = smooth([
      { at: [0, 0.325, -0.215] as V3, w: 0.022 },
      { at: [0, 0.32, -0.29], w: 0.044 },
      { at: [0, 0.28, -0.37], w: 0.054 },
      { at: [0, 0.235, -0.43], w: 0.036 },
      { at: [0, 0.205, -0.478], w: 0.003 },
    ], 44);
    const tg: BufferGeometry = sweep(tRings, { sides: 48, ends: ["open", 0.002] });
    const tp = tg.getAttribute("position");
    for (let j = 1; j < tRings.length - 1; j++) {
      const { at: [cx, cy, cz] } = tRings[j]!;
      for (let i = 0; i < 48; i++) {
        const idx = j * 48 + i;
        const f = i % 2 ? 0.85 : 1.08;
        tp.setXYZ(idx, cx + (tp.getX(idx) - cx) * f, cy + (tp.getY(idx) - cy) * f, cz + (tp.getZ(idx) - cz) * f);
      }
    }
    tg.computeVertexNormals();
    k.add(tg, (_x, _y, z) => (z < -0.4 ? PALE : z < -0.3 ? DARK : GREY));
  }));

  // Draped pleated banner-coloured wolf blanket with jagged leather trim.
  const [by, bz, bHalf, bHigh, bDrop, bLong] = [0.305, -0.03, 0.092, 0.09, 0.085, 0.205];
  const zSteps = Array.from({ length: 45 }, (_, i) => -1 + (2 * i) / 44);
  const aSteps = Array.from({ length: 49 }, (_, i) => 1 - (2 * i) / 48);
  const bRows = zSteps.map((e, iz) =>
    aSteps.map((a): V3 => {
      const t = Math.abs(a);
      const cut = t > 0.84 && iz % 6 === 0 ? 0.025 : 0;
      const pleat = Math.sin(e * Math.PI * 3) * 0.004 * Math.max(0, (t - 0.5) / 0.5);
      if (t > 0.74) return [Math.sign(a) * (bHalf * 1.02 + pleat), by - ((t - 0.74) / 0.26) * bDrop + cut, bz + (e * bLong) / 2];
      const turn = (a / 0.74) * (Math.PI / 2);
      return [Math.sin(turn) * bHalf, by + Math.cos(turn) * bHigh, bz + (e * bLong) / 2];
    }),
  );
  k.add(sheet(bRows, 0.004), (x, py) => (py < by - bDrop + 0.032 ? 0x7a5232 : shade(banner, 1 + Math.sin(x * 55) * 0.06)), { crisp: true });

  // Stitched leather saddle + stirrup straps and iron rings.
  k.add(sweep(smooth([
    { at: [0, 0.4, -0.1], w: 0.06, h: 0.023 },
    { at: [0, 0.388, -0.03], w: 0.066, h: 0.02 },
    { at: [0, 0.4, 0.04], w: 0.052, h: 0.023 },
  ], 22), { sides: 32, ends: [0.012, 0.012] }), (_x, y) => (y > 0.396 ? DARK_LEATHER : 0x9a7048), { crisp: true });
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.084, 0.38, 0.0], w: 0.006, h: 0.003 },
      { at: [s * 0.112, 0.3, 0.014], w: 0.006, h: 0.003 },
      { at: [s * 0.122, 0.235, 0.028], w: 0.006, h: 0.003 },
    ], 10), { sides: 10, ends: ["open", "open"] }), DARK_LEATHER);
    k.add(new TorusGeometry(0.014, 0.0032, 12, 32), 0x8a7d6c, { x: s * 0.122, y: 0.22, z: 0.028, ry: Math.PI / 2, shine: 0.55 });
  });

  // Studded leather breast-strap & central metal/bone medallion.
  const strapTurns = Array.from({ length: 19 }, (_, i) => -1.6 + (i / 18) * 3.2);
  const atStrap = (a: number, dy: number): V3 => [Math.sin(a) * 0.1, 0.27 + dy + Math.abs(a) * 0.02, 0.12 + Math.cos(a) * 0.122];
  k.add(sheet([-0.015, 0, 0.015].map((dy) => strapTurns.map((a) => atStrap(a, dy))), 0.004), shade(0x7a5232, 1.1));
  k.add(new SphereGeometry(0.018, 20, 14), 0xb8a690, { y: 0.27, z: 0.246, s: [1, 1, 0.6], shine: 0.7 });
  for (const a of [-1.2, -0.65, 0.65, 1.2]) {
    const p = atStrap(a, 0);
    k.add(new SphereGeometry(0.011, 12, 8), 0xb8a690, { x: p[0] * 1.02, y: p[1], z: p[2] + 0.004, shine: 0.7 });
  }
}

function buildGnasherHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    k.add(sweep(smooth([
      { at: [0, -0.064, -0.006], w: 0.038, h: 0.04 },
      { at: [0, -0.024, 0], w: 0.061, h: 0.059 },
      { at: [0, 0.02, 0], w: 0.064, h: 0.063 },
      { at: [0, 0.054, -0.004], w: 0.048, h: 0.05 },
    ], 36), { sides: 54, ends: [0.004, 0.012] }), (x, y, z) => spotted(x, y, z));
    k.group({ rx: 0.4 }, () => k.add(sweep(smooth([
      { at: [0, -0.12, -0.01], w: 0.05 },
      { at: [0, -0.05, -0.004], w: 0.046 },
    ], 10), { sides: 28, ends: ["open", "open"] }), shade(GNASHER_FUR, 0.86)));

    k.add(sweep(smooth([
      { at: [0, -0.018, 0.034], w: 0.046, h: 0.042 },
      { at: [0, -0.03, 0.084], w: 0.034, h: 0.032 },
      { at: [0, -0.033, 0.12], w: 0.029, h: 0.026 },
    ], 20), { sides: 34, ends: ["open", 0.008], square: 2.4 }), GNASHER_DARK);
    k.add(new SphereGeometry(0.015, 18, 12), 0x241a16, { y: -0.014, z: 0.13, s: [1.2, 0.8, 0.8], shine: 0.4 });

    both((s) => {
      k.add(new SphereGeometry(0.004, 10, 7), 0x100b09, { x: s * 0.007, y: -0.014, z: 0.14 });
      k.add(new SphereGeometry(0.013, 18, 12), 0xf0b030, { x: s * 0.04, y: 0.016, z: 0.049, s: [0.85, 1.2, 0.65], glow: true });
      k.add(new SphereGeometry(0.0072, 12, 8), 0x1c1512, { x: s * 0.043, y: 0.016, z: 0.057, s: [0.8, 1.5, 0.6] });
      k.add(sweep(smooth([
        { at: [s * 0.02, 0.028, 0.058], w: 0.006, h: 0.005 },
        { at: [s * 0.046, 0.033, 0.042], w: 0.007, h: 0.006 },
      ], 8), { sides: 12, ends: [0.002, 0.003], side: [0, 1, 0] }), GNASHER_DARK);
      claw(k, [s * 0.019, -0.042, 0.11], [s * 0.019, -0.066, 0.113], 0.007, 0xf7efdc, 12);
      claw(k, [s * 0.025, -0.042, 0.085], [s * 0.025, -0.054, 0.087], 0.005, 0xf7efdc, 10);
      k.add(sweep(smooth([
        { at: [s * 0.046, 0.03, -0.014], w: 0.024, h: 0.01 },
        { at: [s * 0.074, 0.07, -0.02], w: 0.034, h: 0.01 },
        { at: [s * 0.094, 0.104, -0.024], w: 0.022, h: 0.007 },
      ], 14), { sides: 24, ends: ["open", 0.006], side: [1, -0.6, 0] }), (_x, y, z) => (y > 0.09 ? GNASHER_DARK : z > -0.018 ? shade(GNASHER_FUR, 0.72) : GNASHER_FUR));
    });

    // Dense 3D layered shaggy hyena mane crest down the head & neck.
    for (const [y, z, l, tilt] of [
      [0.056, 0.026, 0.086, 0.32],
      [0.063, 0.015, 0.092, 0.24],
      [0.066, 0.004, 0.098, 0.16],
      [0.065, -0.009, 0.101, 0.03],
      [0.064, -0.022, 0.104, -0.1],
      [0.05, -0.044, 0.106, -0.35],
      [0.024, -0.058, 0.1, -0.6],
      [-0.006, -0.062, 0.092, -0.8],
    ] as const) {
      for (const xo of [-0.018, -0.012, -0.006, 0, 0.006, 0.012, 0.018]) {
        lock(k, { at: [xo, y, z], out: [xo * 10, Math.cos(tilt), Math.sin(tilt)] }, {
          long: l * (1 - Math.abs(xo) * 14),
          w: 0.024,
          flow: [xo * 6, 0.15, -1],
          lift: 0.3,
          ridge: 0.24,
          flat: true,
          colour: GNASHER_DARK,
          tip: shade(GNASHER_DARK, 1.32),
        });
      }
    }
  });
}

function buildGnasherHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.029 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 18, 12), GNASHER_DARK, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(sweep(smooth([0, 0.35, 0.7, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) };
      }), 8), { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] }), (_x, _y, z) => (z < -0.4 ? GNASHER_PALE : GNASHER_DARK));
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.14, 0.85, 0.24));
    finger(0.54, -0.4, -2.05, 0.9, 0.24, 0.14);
  });
}

/** Very-high-detail mounted gnasher rider replicating `soldier()`'s exact joint hierarchy and pivots. */
function buildRider(k: Kit, banner: number): void {
  const m = GNASHERS.m;
  const seat = { y: 0.462, z: -0.045, spread: 0.135 };
  const dress: Dress = {
    tunic: banner,
    sleeve: GNASHER_FUR,
    cuff: GNASHER_FUR,
    ...GNASHERS.cloth,
  };
  const reach = m.upper + m.fore;
  const stance = { ...CAVALRY.stance, handR: [-0.5, -0.35, 0.5] as V3, handL: [-0.1, -0.7, 0.55] as V3 };
  const twist = stance.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, stance.handR), L: target(1, stance.handL) };
  const hintR = turned(stance.elbowR, -twist);
  const hintL = turned(stance.elbowL, -twist);
  const held = (hand: V3): { x: number; y: number; z: number; ry: number; s: number } => ({
    x: hand[0],
    y: hand[1],
    z: hand[2],
    ry: -twist,
    s: m.unit,
  });

  const gear = GNASHERS.gear ?? {};
  const steelCol = gear.steel ?? STEEL;
  const darkSteelCol = gear.darkSteel ?? 0x75604e;

  k.group({ y: seat.y - m.hip.y, z: seat.z }, () => {
    k.part("rider", [0, m.hip.y, 0], () => {
      // Smooth muscled spotted thighs + shin wraps + 3-toed clawed gnasher feet.
      both((side) => {
        const hip: V3 = [side * m.hip.x, m.hip.y + 0.01, 0];
        const { mid, end } = elbow(hip, [side * seat.spread, m.hip.y - (m.thigh + m.shin) * 0.72, 0.03], m.thigh, m.shin, [side * 0.5, 0.2, 1]);
        k.add(sweep(smooth([
          { at: lerp(hip, mid, -0.08), w: 0.043 * m.leg },
          { at: lerp(hip, mid, 0.45), w: 0.041 * m.leg },
          { at: lerp(hip, mid, 1.05), w: 0.034 * m.leg },
        ], 18), { sides: 32, ends: ["open", 0.014] }), spotted);
        k.add(new SphereGeometry(0.034 * m.leg, 18, 12), spotted, { x: mid[0], y: mid[1], z: mid[2] });
        bareFoot(k, m, end, mid, (x, y, z) => (y === 0 ? GNASHER_DARK : y < end[1] + 0.02 ? GNASHER_DARK : spotted(x, y, z)), { claw: GNASHER_PALE, wide: 1.05 });
      });

      k.part("chest", [0, m.waist.y, 0], () => {
        // Trunk & tattered banner tunic + 3D shaggy hyena dorsal mane.
        k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => {
          tunic(k, m, dress, true, { drop: 0.074, trim: 0x7a5232, buckle: GNASHER_PALE, torn: 0.02, neck: 0.05, sides: 64 });
          const [sy, sz] = [m.shoulder.y, -m.chest.h + 0.03];
          for (const [y, z, l] of [
            [sy + 0.048, 0.015, 0.095],
            [sy + 0.036, 0.0, 0.102],
            [sy + 0.026, -0.014, 0.108],
            [sy + 0.012, sz + 0.014, 0.111],
            [sy + 0.0, sz + 0.006, 0.114],
            [m.chest.y + 0.016, sz, 0.108],
            [m.chest.y - 0.012, sz + 0.002, 0.098],
            [m.waist.y + 0.024, sz + 0.012, 0.074],
          ] as const) {
            for (const xo of [-0.018, -0.012, -0.006, 0, 0.006, 0.012, 0.018]) {
              lock(k, { at: [xo, y, z], out: [xo * 8, 0.25, -1] }, {
                long: l * (1 - Math.abs(xo) * 12),
                w: 0.025,
                flow: [xo * 5, -0.82, -0.58],
                lift: 0.3,
                ridge: 0.24,
                flat: true,
                colour: GNASHER_DARK,
                tip: shade(GNASHER_DARK, 1.3),
              });
            }
          }
        }));

        k.group({ ry: twist }, () => {
          // 2-tier layered rough iron shoulder pauldron with rivets, leather baldric, and lashed bone spikes.
          k.group({ x: -m.shoulder.x * 1.08, y: m.shoulder.y + 0.012, rz: 0.4 }, () => {
            k.add(sweep(smooth([
              { at: [0, -0.028, 0], w: 0.069 },
              { at: [0, -0.008, 0], w: 0.072 },
              { at: [0, 0.014, 0], w: 0.062 },
            ], 8), { sides: 32, ends: ["open", "open"] }), (_x, y) => (y < -0.012 ? darkSteelCol : steelCol), { facet: true, shine: 0.55, crisp: true });
            k.add(sweep(smooth([
              { at: [0, 0.006, 0], w: 0.058 },
              { at: [0, 0.024, 0], w: 0.054 },
              { at: [0, 0.044, 0], w: 0.036 },
            ], 8), { sides: 32, ends: ["open", 0.012] }), steelCol, { facet: true, shine: 0.58 });
            for (let i = 0; i < 10; i++) {
              const a = (i / 10) * Math.PI * 2;
              k.add(new SphereGeometry(0.005, 10, 7), darkSteelCol, { x: Math.cos(a) * 0.071, y: -0.016, z: Math.sin(a) * 0.071, shine: 0.5 });
            }
          });
          for (const [a, h] of [[0.25, 0.078], [0.78, 0.066], [1.22, 0.052]] as const) {
            k.add(sweep(smooth([
              { at: [-m.shoulder.x * 1.08 - Math.sin(a) * 0.048, m.shoulder.y + 0.012 + Math.cos(a) * 0.048, 0], w: 0.016 },
              { at: [-m.shoulder.x * 1.08 - Math.sin(a) * (0.048 + h * 0.55), m.shoulder.y + 0.012 + Math.cos(a) * (0.048 + h * 0.55), 0.005], w: 0.01 },
              { at: [-m.shoulder.x * 1.08 - Math.sin(a) * (0.048 + h), m.shoulder.y + 0.012 + Math.cos(a) * (0.048 + h), 0.008], w: 0.002 },
            ], 10), { sides: 16, ends: ["open", 0.001], side: [0, 0, 1] }), (_x, y) => (y > m.shoulder.y + 0.06 ? GNASHER_PALE : 0xc2ab80));
          }
          // Crossed leather chest harness with iron studs & waist trophy pouch.
          k.add(sweep(smooth([
            { at: [-m.shoulder.x * 0.85, m.shoulder.y + 0.025, 0.01], w: 0.013, h: 0.006 },
            { at: [0, m.chest.y - 0.01, m.chest.h * 1.07], w: 0.013, h: 0.006 },
            { at: [m.waist.w * 0.9, m.waist.y, m.waist.h * 1.03], w: 0.013, h: 0.006 },
          ], 14), { sides: 14, ends: ["open", "open"] }), LEATHER);
          k.add(sweep(smooth([
            { at: [m.shoulder.x * 0.72, m.shoulder.y + 0.022, 0.01], w: 0.011, h: 0.005 },
            { at: [0, m.chest.y - 0.01, m.chest.h * 1.08], w: 0.011, h: 0.005 },
            { at: [-m.waist.w * 0.88, m.waist.y, m.waist.h * 1.03], w: 0.011, h: 0.005 },
          ], 14), { sides: 14, ends: ["open", "open"] }), DARK_LEATHER);
          k.add(new SphereGeometry(0.014, 18, 12), steelCol, { x: 0, y: m.chest.y - 0.01, z: m.chest.h * 1.12, s: [1, 1, 0.5], shine: 0.6 });
          k.add(new SphereGeometry(0.016, 16, 12), DARK_LEATHER, { x: m.waist.w * 0.95, y: m.waist.y - 0.025, z: m.waist.h * 0.65, s: [0.9, 1.1, 0.7], ry: 0.7 });

          // Head (facing +z).
          k.group({ ry: -twist }, () => buildGnasherHead(k, m));

          // Smooth muscled spotted arms with soft elbows, leather wrist bracers, and clawed gnasher hands.
          const buildArm = (side: 1 | -1, targetHand: V3, hint: V3, hold: (hand: V3) => void): void => {
            const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
            const { mid, end } = elbow(shoulder, targetHand, m.upper, m.fore, hint);
            const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
            const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });
            const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
            const size = Math.hypot(...way) || 1;
            const bent = (x: number, y: number, z: number): number =>
              0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);

            k.part(side > 0 ? "armL" : "armR", shoulder, () => {
              k.part(side > 0 ? "foreL" : "foreR", mid, () => {
                k.soft(bent, () => {
                  k.add(sweep(smooth([
                    up(-0.12, 0.036),
                    up(0.25, 0.039),
                    up(0.84, 0.032),
                    down(0.16, 0.031),
                    down(0.55, 0.029),
                    down(0.82, 0.024),
                  ], 32), { sides: 32, ends: [0.015 * m.arm, "open"] }), spotted);
                  // Leather wrist bracer & upper-arm leather band with metal studs.
                  k.add(sweep(smooth([down(0.42, 0.033), down(0.62, 0.0305), down(0.8, 0.027)], 8), { sides: 24, ends: ["open", "open"] }), DARK_LEATHER);
                  if (side > 0) k.add(sweep(smooth([up(0.28, 0.041), up(0.48, 0.039)], 6), { sides: 24, ends: ["open", "open"] }), DARK_LEATHER);
                });
                buildGnasherHand(k, m, end, mid);
                hold(end);
              });
            });
          };

          buildArm(-1, hands.R, hintR, (hand) => {
            k.part("weapon", hand, () => k.group(held(hand), () => {
              // Knotted wooden spear with leather grip, iron collar, bevelled spearhead & tattered banner pennon.
              k.group({ rx: 0.12, rz: 0.06 }, () => {
                k.add(sweep(smooth([
                  { at: [0, -0.22 / m.unit, 0], w: 0.0145 },
                  { at: [0, 0.15, 0], w: 0.013 },
                  { at: [0, 0.42, 0], w: 0.0115 },
                ], 24), { sides: 28, ends: [0, "open"] }), 0x8f6034);
                k.add(lathe([[0.021, 0.398], [0.018, 0.432]], 24, { ends: ["open", "open"] }), DARK_LEATHER);
                k.add(new TorusGeometry(0.018, 0.004, 12, 32), GNASHER_PALE, { y: 0.422, rx: Math.PI / 2 });
                k.add(sweep(smooth([
                  { at: [0, 0.42, 0], w: 0.017, h: 0.011 },
                  { at: [0, 0.48, 0], w: 0.049, h: 0.015 },
                  { at: [0, 0.54, 0], w: 0.028, h: 0.01 },
                  { at: [0, 0.615, 0], w: 0.003, h: 0.003 },
                ], 10), { sides: 12, ends: ["open", 0.002] }), (x, y) => (Math.abs(x) > 0.02 && y > 0.46 ? 0xcad0d8 : steelCol), { facet: true, shine: 0.55, crisp: true });
                pennon(k, 0.39, 0.27, 0.135, banner, 12);
              });
            }));
          });
          buildArm(1, hands.L, hintL, () => {});
        });
      });
    });
  });
}

export const direRiders: Finished = {
  gait: ORDINARY.gait,
  plain: ORDINARY.plain,
  wide: ORDINARY.wide,
  lift: ORDINARY.lift,
  ghost: ORDINARY.ghost,
  whole: ORDINARY.whole,
  build(k, banner) {
    k.group({ s: 1.14 }, () => buildWolf(k, banner));
    buildRider(k, banner);
  },
};

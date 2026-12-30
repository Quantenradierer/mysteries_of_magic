// High-detail Chimeras (docs/art/high-detail.md): muscular lion body with sculpted chest ruff and spine fur,
// detailed lion/goat/dragon heads with teeth, ridged horns, layered mane and bright glowing eyes, muscled legs
// with seamless joints and 4-toed clawed paws, veined bat-dragon wings with shoulder membrane and finger claws,
// and a scaled serpent tail ending in a fanged viper head.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { TAU } from "../../motion";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { mix, ring, spike } from "../chaos";
import { CHIMERA_GAIT } from "../chimeras";
import type { Finished } from "../finished";
import { followsFinger, hide, lock, nearBone, pelt, tone } from "../pelt";
import { both, shade } from "../soldier";

const COAT = 0xd09a4c;
const COAT_DARK = 0xa8702f;
const PALE = 0xe9c98c;
const MANE = 0x9c4a22;
const MANE_DEEP = 0x6e2e18;
const MANE_TIP = 0xd4853b;
const GOAT = 0xd8d2c6;
const GOAT_DARK = 0x9b9288;
const GOAT_HORN = 0x9e8c72;
const GOAT_HORN_DARK = 0x665846;
const SCALE = 0x4f9a52;
const SCALE_DARK = 0x2f6a3e;
const BELLY = 0xd8d08a;
const HORN = 0xeadcbc;
const IVORY = 0xf7efdc;
const CLAW_DARK = 0x463529;
const FLAME_CORE = 0xffefa0;
const FLAME_MID = 0xff9620;
const WING_BONE = 0xa8352c;
const WING_ROOT = 0x8c2a2a;
const WING_EDGE = 0xe07444;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const coat = hide(COAT_DARK, COAT, PALE);

/** A curved, ridged horn along `pts` with annular growth rings. */
function ridgedHorn(k: Kit, pts: readonly { at: V3; w: number }[], ridges: number, sides: number, baseCol: number, tipCol: number): void {
  const rings = smooth(pts, ridges).map((r, i, all) => {
    const t = i / (all.length - 1);
    const bulge = i > 0 && i < all.length - 1 ? (i % 2 ? 1.14 : 0.86) : 1;
    return { at: r.at, w: r.w * bulge, h: (r.h ?? r.w) * bulge * (1 - t * 0.08) };
  });
  const start = pts[0]!.at;
  const end = pts[pts.length - 1]!.at;
  const len = Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]) || 1;
  k.add(sweep(rings, { sides, ends: ["open", 0.002], side: [0, 1, 0] }), (x, y, z) => {
    const t = Math.hypot(x - start[0], y - start[1], z - start[2]) / len;
    const ridge = Math.sin(t * ridges * Math.PI) > 0 ? 1.07 : 0.85;
    return shade(tone(baseCol, tipCol, t), ridge);
  }, { shine: 0.25 });
}

/** Glowing eye kept large and vivid, with dark pupil slit when needed. */
function beastEye(k: Kit, at: V3, r: number, glowCol: number, side: number, slit = true): void {
  k.add(new SphereGeometry(r, 9, 6), glowCol, { x: at[0], y: at[1], z: at[2], s: [0.74, 0.94, 1.12], glow: true });
  if (slit) k.add(shape.gem(r * 0.48), 0x1a0b08, { x: at[0] + side * r * 0.48, y: at[1], z: at[2] + r * 0.62, s: [0.58, 1.35, 0.58] });
}

/** Builds a sculpted, ridged lion mane lock curving outward and back. */
function maneLock(k: Kit, a: number, r0: number, len: number, z0: number, w: number, h: number, baseCol: number, tipCol: number): void {
  const out = (r: number, z: number): V3 => [Math.cos(a) * r, 0.545 + Math.sin(a) * r * 1.02 - z * 0.25, 0.27 + z];
  const p0 = out(r0 - 0.018, z0);
  const p1 = out(r0 + len * 0.36, z0 - 0.008);
  const p2 = out(r0 + len * 0.72, z0 - 0.028);
  const p3 = out(r0 + len, z0 - 0.052);
  const g = sweep([
    { at: p0, w: w * 0.95, h: h * 0.85 },
    { at: p1, w, h },
    { at: p2, w: w * 0.65, h: h * 0.65 },
    { at: p3, w: 0.002, h: 0.002 },
  ], { sides: 6, ends: ["open", 0.001], side: [-Math.sin(a), Math.cos(a), 0] });
  const pos = g.getAttribute("position") as BufferAttribute;
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 6; i++) {
      if (i % 2 === 1) {
        const idx = j * 6 + i;
        pos.setXYZ(idx, pos.getX(idx) * 0.97 + p0[0] * 0.03, pos.getY(idx) * 0.97 + p0[1] * 0.03, pos.getZ(idx) - 0.003);
      }
    }
  }
  g.computeVertexNormals();
  k.add(g, (x, y) => {
    const t = Math.min(1, Math.max(0, (Math.hypot(x, y - 0.545) - r0 + 0.01) / (len * 0.9)));
    return tone(baseCol, tipCol, t);
  });
}

function lion(k: Kit): void {
  k.part("neck", [0, 0.48, 0.17], () => {
    // Inner neck core inside the mane.
    k.add(sweep(smooth([
      ring(0, 0.455, 0.145, 0.118, 0.128),
      ring(0, 0.495, 0.19, 0.126, 0.134),
      ring(0, 0.53, 0.23, 0.122, 0.128),
      ring(0, 0.555, 0.265, 0.095, 0.1),
    ], 6), { sides: 10, ends: ["open", 0.01] }), (_x, y) => tone(MANE_DEEP, MANE, (y - 0.46) * 8));

    // Three overlapping tiers of sculpted mane locks framing the lion face and throat.
    const tiers: readonly [n: number, r: number, len: number, z: number, w: number, h: number, base: number, tip: number][] = [
      [16, 0.078, 0.07, 0.022, 0.028, 0.018, MANE, MANE_TIP],
      [14, 0.088, 0.094, -0.022, 0.035, 0.022, MANE_DEEP, MANE],
      [11, 0.094, 0.11, -0.072, 0.038, 0.024, shade(MANE_DEEP, 0.85), MANE],
    ];
    tiers.forEach(([n, r, len, z, w, h, base, tip], tIdx) => {
      for (let i = 0; i < n; i++) {
        const a = ((i + (tIdx % 2 ? 0.5 : 0)) / n) * TAU + Math.PI / 2;
        maneLock(k, a, r, len, z, w, h, base, tip);
      }
    });

    // Chest ruff locks cascading down the brisket to blend the mane smoothly into the lion torso.
    for (const [cx, cy, cz, len] of [
      [-0.048, 0.44, 0.23, 0.072],
      [-0.018, 0.43, 0.245, 0.084],
      [0.018, 0.43, 0.245, 0.084],
      [0.048, 0.44, 0.23, 0.072],
    ] as const) {
      lock(k, { at: [cx, cy, cz], out: [cx * 2, -0.25, 1] }, { long: len, w: 0.024, flow: [cx * 0.4, -1, -0.15], lift: 0.26, colour: MANE, tip: MANE_TIP });
    }

    k.part("head", [0, 0.55, 0.26], () => {
      k.group({ y: 0.56, z: 0.3 }, () => {
        // Sculpted lion skull and broad muzzle with cheeks and brow bridge.
        k.add(sweep(smooth([
          ring(0, 0.01, -0.042, 0.07, 0.066),
          ring(0, 0.014, 0.004, 0.084, 0.078),
          ring(0, 0.008, 0.042, 0.072, 0.062),
          ring(0, -0.004, 0.076, 0.056, 0.044),
          ring(0, -0.013, 0.108, 0.045, 0.034),
        ], 10), { sides: 16, ends: ["open", 0.012], square: 2.3 }), (_x, y, z) => (z > 0.045 && y < 0.01 ? tone(COAT, PALE, (z - 0.045) * 16) : coat(_x, y, z, { y: y > 0.02 ? 0.7 : 0, z: 0 } as never)));

        // Sculpted nasal bridge, broad feline nose leather, and nostril pads.
        k.add(sweep([
          ring(0, 0.028, 0.04, 0.024, 0.014),
          ring(0, 0.02, 0.085, 0.022, 0.012),
          ring(0, 0.012, 0.114, 0.023, 0.013),
        ], { sides: 8, ends: ["open", 0.006] }), (_x, _y, z) => (z > 0.102 ? 0x4a2620 : shade(COAT, 0.94)));
        both((s) => k.add(new SphereGeometry(0.0155, 7, 5), PALE, { x: s * 0.02, y: -0.018, z: 0.104, s: [1.15, 0.85, 0.9] }));

        // Dark mouth roof and sculpted tongue inside.
        k.add(sweep([ring(0, -0.04, 0.028, 0.038, 0.014), ring(0, -0.042, 0.098, 0.028, 0.009)], { sides: 8 }), 0x6e1a18);
        k.add(sweep([ring(0, -0.048, 0.035, 0.024, 0.007), ring(0, -0.052, 0.086, 0.018, 0.005)], { sides: 6, ends: [0.004, 0.005] }), 0xb84644);

        // Upper incisors.
        for (const x of [-0.015, -0.005, 0.005, 0.015]) {
          spike(k, [x, -0.032, 0.106], [x, -0.048, 0.109], 0.0038, IVORY, 4);
        }
        both((s) => {
          beastEye(k, [s * 0.045, 0.038, 0.06], 0.0185, 0xffd84a, s, true);
          // Furred brow ridge raised cleanly above the glowing eye.
          k.add(sweep(smooth([
            { at: [s * 0.012, 0.052, 0.07], w: 0.009, h: 0.007 },
            { at: [s * 0.042, 0.062, 0.06], w: 0.011, h: 0.008 },
            { at: [s * 0.074, 0.068, 0.034], w: 0.009, h: 0.007 },
          ], 6), { sides: 6, ends: [0.004, 0.005], side: [0, 1, 0] }), 0x7d3a20);
          // Sculpted round lion ear with dark inner hollow.
          k.group({ x: s * 0.066, y: 0.072, z: -0.004, rz: -s * 0.35, ry: s * 0.25 }, () => {
            k.add(sweep([
              { at: [0, -0.014, 0], w: 0.022, h: 0.012 },
              { at: [0, 0.008, 0], w: 0.027, h: 0.013 },
              { at: [0, 0.024, 0], w: 0.016, h: 0.009 },
            ], { sides: 8, ends: [0.004, 0.006] }), (_x, _y, z) => (z > 0.004 ? 0x5c3622 : COAT));
          });
          // Long curved upper canine + cheek teeth.
          spike(k, [s * 0.027, -0.028, 0.098], [s * 0.028, -0.072, 0.104], 0.009, IVORY, 5);
          spike(k, [s * 0.03, -0.03, 0.072], [s * 0.03, -0.05, 0.074], 0.0055, IVORY, 4);
        });

        k.part("jaw", [0, -0.04, 0.02], () => {
          k.group({ y: -0.043, z: 0.01, rx: 0.36 }, () => {
            k.add(sweep(smooth([
              ring(0, -0.01, -0.004, 0.044, 0.019),
              ring(0, -0.012, 0.042, 0.038, 0.016),
              ring(0, -0.011, 0.086, 0.03, 0.014),
            ], 6), { sides: 10, ends: [0.01, 0.01] }), (_x, y) => (y > -0.004 ? 0x6e1a18 : PALE));
            both((s) => spike(k, [s * 0.022, -0.006, 0.074], [s * 0.023, 0.022, 0.08], 0.007, IVORY, 4));
            // Layered chin beard tapering to one clean shaggy point.
            for (const [bx, w, drop] of [[-0.012, 0.011, 0.052], [0, 0.016, 0.068], [0.012, 0.011, 0.052]] as const) {
              k.add(sweep([
                { at: [bx, -0.018, 0.075], w, h: 0.009 },
                { at: [bx * 0.5, -0.018 - drop * 0.5, 0.079], w: w * 0.72, h: 0.007 },
                { at: [0, -0.018 - drop, 0.083], w: 0.002, h: 0.002 },
              ], { sides: 5, ends: ["open", "open"] }), (_x, y) => (y < -0.048 ? MANE_TIP : MANE));
            }
          });
        });
      });
    });
  });
}

/** A neck rising from the shoulder to the side, soft-weighted at its root. */
function sideNeck(k: Kit, rings: Ring[], sides: number, colour: Paint): void {
  const [a, b] = [rings[0]!.at, rings[1]!.at];
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d);
  k.soft((x, y, z) => ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (len * len) + 0.1, () => k.add(sweep(rings, { sides, ends: ["open", 0.01] }), colour));
}

function goat(k: Kit): void {
  k.part("x1", [0.085, 0.49, 0.13], () => {
    const neckLine = smooth([
      ring(0.07, 0.46, 0.12, 0.072, 0.08),
      ring(0.105, 0.53, 0.134, 0.058, 0.068),
      ring(0.14, 0.6, 0.15, 0.048, 0.058),
      ring(0.17, 0.665, 0.165, 0.043, 0.05),
    ], 10);
    sideNeck(k, neckLine, 12, (_x, _y, _z, n) => mix(GOAT, GOAT_DARK, -n.z * 0.9));
    // Dorsal goat mane locks running down the back of the neck.
    for (let i = 1; i < 8; i++) {
      const r = neckLine[i]!;
      lock(k, { at: [r.at[0], r.at[1], r.at[2] - r.h! * 0.85], out: [0.2, 0.1, -1] }, { long: 0.058, w: 0.019, flow: [0.15, -1, -0.35], lift: 0.22, colour: GOAT_DARK, tip: GOAT });
    }
    k.part("x2", [0.17, 0.665, 0.165], () => {
      k.group({ x: 0.178, y: 0.7, z: 0.185, ry: 0.42, rx: 0.3 }, () => {
        // Sculpted caprine skull and long angular snout.
        k.add(sweep(smooth([
          ring(0, 0, -0.045, 0.045, 0.047),
          ring(0, 0.006, 0.006, 0.054, 0.054),
          ring(0, 0.002, 0.054, 0.04, 0.039),
          ring(0, -0.006, 0.09, 0.034, 0.031),
          ring(0, -0.012, 0.118, 0.029, 0.024),
        ], 9), { sides: 14, ends: [0.01, 0.012], square: 2.2 }), (_x, y, z) => (z > 0.088 ? GOAT_DARK : y > 0.025 ? shade(GOAT, 1.04) : GOAT));

        // Dark nostrils and mouth crease.
        k.add(shape.box(0.032, 0.004, 0.022), 0x453d38, { y: -0.02, z: 0.106 });
        both((s) => k.add(shape.gem(0.0055), 0x3b322d, { x: s * 0.014, y: -0.004, z: 0.12 }));

        // Cohesive tapered shaggy goat beard (layered locks converging to a point).
        k.add(sweep([
          { at: [0, -0.02, 0.082], w: 0.022, h: 0.016 },
          { at: [0, -0.054, 0.086], w: 0.018, h: 0.013 },
          { at: [0, -0.092, 0.082], w: 0.007, h: 0.006 },
          { at: [0, -0.114, 0.078], w: 0.001, h: 0.001 },
        ], { sides: 7, ends: ["open", "open"] }), (_x, y) => (y < -0.075 ? 0xf6f2e9 : GOAT));
        both((s) => lock(k, { at: [s * 0.012, -0.03, 0.086], out: [s * 0.5, -0.2, 1] }, { long: 0.068, w: 0.016, flow: [-s * 0.25, -1, -0.1], lift: 0.14, colour: GOAT, tip: 0xf6f2e9 }));

        both((s) => {
          // Ridged sweeping goat horns.
          ridgedHorn(k, [
            { at: [s * 0.022, 0.038, 0.0], w: 0.0185 },
            { at: [s * 0.036, 0.098, -0.024], w: 0.0165 },
            { at: [s * 0.054, 0.136, -0.078], w: 0.011 },
            { at: [s * 0.066, 0.115, -0.132], w: 0.002 },
          ], 16, 10, GOAT_HORN_DARK, GOAT_HORN);
          // Drooping sculpted goat ears with inner ear hollow.
          k.add(sweep([
            { at: [s * 0.048, 0.018, -0.014], w: 0.012, h: 0.007 },
            { at: [s * 0.078, 0.008, -0.02], w: 0.016, h: 0.008 },
            { at: [s * 0.105, -0.018, -0.028], w: 0.003, h: 0.003 },
          ], { sides: 6, ends: ["open", 0.002], side: [0, 0, 1] }), (_x, _y, z) => (z > -0.016 ? GOAT_DARK : GOAT));
          // Bright glowing crimson-red eye kept large and clear.
          beastEye(k, [s * 0.045, 0.019, 0.034], 0.0155, 0xe83c2c, s, false);
        });
      });
    });
  });
}

function dragon(k: Kit): void {
  k.part("x3", [-0.085, 0.49, 0.13], () => {
    const neckLine = smooth([
      ring(-0.07, 0.46, 0.12, 0.072, 0.08),
      ring(-0.115, 0.535, 0.13, 0.056, 0.062),
      ring(-0.155, 0.62, 0.142, 0.044, 0.05),
      ring(-0.176, 0.688, 0.162, 0.038, 0.044),
      ring(-0.18, 0.735, 0.185, 0.037, 0.04),
    ], 11);
    sideNeck(k, neckLine, 12, (_x, _y, z, n) => {
      if (n.z > 0.5) return Math.floor(z * 55 + 20) % 2 ? BELLY : shade(BELLY, 0.88);
      return mix(SCALE, SCALE_DARK, -n.z * 1.1);
    });
    // Graduated dorsal spines seated directly into the back of the dragon neck.
    for (let i = 2; i < neckLine.length - 1; i++) {
      const r = neckLine[i]!;
      const sz = 0.022 + (i % 2) * 0.01;
      const rootZ = r.at[2] - r.h! * 0.7;
      k.add(sweep([
        { at: [r.at[0], r.at[1], rootZ + 0.008], w: 0.011, h: 0.006 },
        { at: [r.at[0] - 0.004, r.at[1] + sz * 0.6, rootZ - sz * 0.9], w: 0.007, h: 0.004 },
        { at: [r.at[0] - 0.008, r.at[1] + sz * 0.9, rootZ - sz * 1.6], w: 0.001, h: 0.001 },
      ], { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), (_x, _y, z) => (z < rootZ - sz * 0.6 ? HORN : SCALE_DARK));
    }
    k.part("x4", [-0.18, 0.735, 0.18], () => {
      k.group({ x: -0.186, y: 0.76, z: 0.2, ry: -0.42, rx: 0.16 }, () => {
        // Sculpted angular dragon skull with armored snout and flared nostrils.
        k.add(sweep(smooth([
          ring(0, 0, -0.042, 0.036, 0.035),
          ring(0, 0.012, 0.006, 0.054, 0.045),
          ring(0, 0.005, 0.055, 0.038, 0.03),
          ring(0, 0.002, 0.095, 0.034, 0.025),
          ring(0, 0.002, 0.132, 0.028, 0.021),
        ], 9), { sides: 12, ends: [0.01, 0.01], square: 2.5 }), (_x, y, z) => (y > 0.022 ? SCALE_DARK : Math.floor(z * 60 + 20) % 2 ? SCALE : shade(SCALE, 1.08)));

        // Glowing fiery mouth interior and flame tongue.
        k.add(sweep([ring(0, -0.028, 0.0, 0.03, 0.012), ring(0, -0.028, 0.108, 0.022, 0.008)], { sides: 7 }), FLAME_MID, { glow: true });
        k.add(sweep([ring(0, -0.031, 0.02, 0.014, 0.006), ring(0, -0.033, 0.098, 0.009, 0.004)], { sides: 5 }), FLAME_CORE, { glow: true });

        // Lower jaw with chin spikes and lower teeth.
        k.group({ y: -0.032, rx: 0.3 }, () => {
          k.add(sweep(smooth([
            ring(0, -0.012, -0.01, 0.036, 0.015),
            ring(0, -0.013, 0.055, 0.03, 0.013),
            ring(0, -0.012, 0.116, 0.022, 0.01),
          ], 6), { sides: 10, ends: [0.01, 0.01] }), (_x, y) => (y < -0.016 ? BELLY : SCALE_DARK));
          both((s) => {
            spike(k, [s * 0.017, -0.005, 0.098], [s * 0.017, 0.017, 0.102], 0.005, IVORY, 4);
            spike(k, [s * 0.02, -0.005, 0.068], [s * 0.02, 0.014, 0.072], 0.0045, IVORY, 4);
          });
        });

        both((s) => {
          // Glowing golden dragon eye kept large and vivid.
          beastEye(k, [s * 0.043, 0.026, 0.034], 0.016, 0xffd23a, s, true);
          // Armored supraorbital brow crest + cheek spike.
          k.add(sweep([
            { at: [s * 0.016, 0.038, 0.045], w: 0.008, h: 0.006 },
            { at: [s * 0.045, 0.046, 0.025], w: 0.01, h: 0.007 },
            { at: [s * 0.048, 0.038, -0.01], w: 0.008, h: 0.006 },
          ], { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] }), SCALE_DARK);
          spike(k, [s * 0.042, -0.002, -0.01], [s * 0.068, -0.006, -0.045], 0.008, HORN, 4);
          // Ridged sweeping dragon horns kept bright ivory/horn from base to tip so silhouette pops.
          ridgedHorn(k, [
            { at: [s * 0.026, 0.034, -0.01], w: 0.0165 },
            { at: [s * 0.046, 0.068, -0.06], w: 0.013 },
            { at: [s * 0.055, 0.105, -0.12], w: 0.002 },
          ], 10, 8, shade(HORN, 0.85), IVORY);
          // Upper dragon fangs + nostril ridge.
          spike(k, [s * 0.022, -0.01, 0.118], [s * 0.022, -0.045, 0.122], 0.0075, IVORY, 4);
          spike(k, [s * 0.024, -0.01, 0.086], [s * 0.024, -0.034, 0.09], 0.0055, IVORY, 4);
          k.add(shape.gem(0.005), SCALE_DARK, { x: s * 0.014, y: 0.018, z: 0.12 });
        });
      });
    });
  });
}

/** High-detail feline beast leg with seamless knee/stifle joints, dewclaw, 4 articulated toes and curved claws. */
function fineBeastLeg(k: Kit, s: 1 | -1, front: boolean): void {
  const top: V3 = front ? [s * 0.09, 0.4, 0.15] : [s * 0.075, 0.385, -0.19];
  const knee: V3 = front ? [s * 0.105, 0.225, 0.13] : [s * 0.105, 0.24, -0.115];
  const hock: V3 | undefined = front ? undefined : [s * 0.1, 0.13, -0.235];
  const paw: V3 = front ? [s * 0.107, 0.035, 0.175] : [s * 0.105, 0.033, -0.18];
  const [a, b, c] = front ? [0.06, 0.044, 0.036] : [0.073, 0.045, 0.031];
  const f = front ? 0.05 : 0.047;
  const sock: Paint = (_x, y) => mix(PALE, COAT, (y - 0.06) * 14);
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], top, () => {
    const mid = lerp(top, knee, 0.56);
    const back = front ? 0 : a * 0.12;
    // Rounded ball overlap at the knee/stifle prevents any seam when the lower leg bends.
    const upperEnd = lerp(knee, paw, 0.04);
    const upperRings = smooth([
      { at: [top[0] - s * a * 0.2, top[1] + a * 0.95, top[2] - back] as V3, w: a * 0.42, h: a * 0.72 },
      { at: [top[0], top[1] + a * 0.15, top[2] - back * 0.5] as V3, w: a * 0.95, h: a * (front ? 1.24 : 1.52) },
      { at: mid, w: b * 1.15, h: b * (front ? 1.35 : 1.72) },
      { at: lerp(mid, knee, 0.68), w: b * 0.96, h: b * (front ? 1.1 : 1.26) },
      { at: knee, w: b * 0.86, h: b * 0.96 },
      { at: upperEnd, w: b * 0.72, h: b * 0.78 },
    ], 10);
    k.add(sweep(upperRings, { sides: 12, ends: [a * 0.2, b * 0.24] }), coat);
    // Fur tufts on the elbow/haunch and rear leg edge.
    lock(k, { at: [knee[0] + s * b * 0.55, knee[1] + 0.028, knee[2] - 0.022], out: [s * 0.4, -0.2, -1] }, { long: 0.058, w: 0.019, flow: [0, -1, -0.4], lift: 0.24, colour: COAT_DARK, tip: COAT });
    lock(k, { at: [mid[0] + s * b * 0.5, mid[1], mid[2] - b * 0.7], out: [s * 0.35, 0, -1] }, { long: 0.054, w: 0.018, flow: [0, -1, -0.35], lift: 0.22, colour: COAT_DARK, tip: COAT });

    k.part(names[1], knee, () => {
      const ankle: V3 = [paw[0], paw[1] + f * 0.75, paw[2] - f * 0.35];
      // Lower leg starts slightly above the joint pivot with matching width so it blends cleanly.
      const lowerStart = lerp(knee, top, 0.08);
      const lowerRings = smooth([
        { at: lowerStart, w: b * 0.82, h: b * 0.92 },
        { at: knee, w: b * 0.88, h: b * 1.0 },
        ...(hock
          ? [
              { at: lerp(knee, hock, 0.4), w: b * 0.8, h: b * 1.14 },
              { at: lerp(knee, hock, 0.78), w: c * 0.86, h: c * 1.22 },
              { at: hock, w: c * 0.74, h: c * 1.18 },
            ]
          : [
              { at: lerp(knee, ankle, 0.28), w: b * 0.88, h: b * 1.08 },
              { at: lerp(knee, ankle, 0.68), w: c * 0.8, h: c * 0.9 },
            ]),
        { at: ankle, w: c * 0.98 },
      ], 10);
      k.add(sweep(lowerRings, { sides: 11, ends: [b * 0.25, "open"] }), sock);

      // Dewclaw at the inner wrist (front legs).
      if (front) {
        spike(k, [ankle[0] - s * c * 0.78, ankle[1] + 0.018, ankle[2] + 0.005], [ankle[0] - s * c * 1.15, ankle[1] + 0.004, ankle[2] + 0.022], 0.006, CLAW_DARK, 4);
      }

      // Sculpted paw bridge + 4 articulated toes with knuckle ridges and bold curved claws.
      k.add(sweep([
        { at: [paw[0], paw[1] + f * 0.12, paw[2] - f * 0.72], w: f * 0.64, h: f * 0.56 },
        { at: [paw[0], paw[1] + f * 0.14, paw[2] + f * 0.15], w: f * 0.94, h: f * 0.68 },
        { at: [paw[0], paw[1] + f * 0.02, paw[2] + f * 0.56], w: f * 0.88, h: f * 0.52 },
      ], { sides: 8, ends: [f * 0.2, f * 0.12], square: 2.5 }), sock);

      for (const [tx, len] of [[-0.62, 0.95], [-0.21, 1.08], [0.21, 1.08], [0.62, 0.95]] as const) {
        const toeStart: V3 = [paw[0] + tx * f, paw[1] + f * 0.08, paw[2] + f * 0.48];
        const toeKnuckle: V3 = [paw[0] + tx * f * 1.06, paw[1] + f * 0.13, paw[2] + f * (0.48 + 0.34 * len)];
        const toeTip: V3 = [paw[0] + tx * f * 1.1, paw[1] - f * 0.07, paw[2] + f * (0.48 + 0.68 * len)];
        k.add(sweep([
          { at: toeStart, w: f * 0.24, h: f * 0.3 },
          { at: toeKnuckle, w: f * 0.28, h: f * 0.34 },
          { at: toeTip, w: f * 0.2, h: f * 0.24 },
        ], { sides: 6, ends: ["open", f * 0.1] }), sock);
        k.add(sweep([
          { at: toeTip, w: f * 0.17, h: f * 0.2 },
          { at: [toeTip[0], toeTip[1] - f * 0.05, toeTip[2] + f * 0.25], w: f * 0.11, h: f * 0.14 },
          { at: [toeTip[0], toeTip[1] - f * 0.36, toeTip[2] + f * 0.44], w: 0.001, h: 0.001 },
        ], { sides: 5, ends: ["open", "open"] }), (_x, _y, z) => (z > toeTip[2] + f * 0.22 ? CLAW_DARK : IVORY), { shine: 0.35 });
      }
    });
  });
}

/** High-detail bat-dragon wing with propatagium flap, jointed fingers with tip claws, and veined scalloped web. */
function fineWing(k: Kit, s: 1 | -1): void {
  const m = ([x, y, z]: V3): V3 => [s * x, y, z];
  const root = m([0.075, 0.5, -0.02]);
  const elbow = m([0.24, 0.7, -0.14]);
  const wrist = m([0.38, 0.9, -0.08]);
  const foot = m([0.06, 0.46, -0.18]);
  const tips = ([
    [0.74, 0.86, -0.2],
    [0.68, 0.6, -0.31],
    [0.42, 0.43, -0.36],
  ] as const).map(m);
  const arm = 0.036;
  const cut = 0.22;
  const reach = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));
  const finger = (i: number, t: number): V3 => {
    const p = lerp(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * 0.045;
    return [p[0] + s * b * 0.3, p[1] + b, p[2]];
  };
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], reach * 0.16);
  const colour: Paint = (x, y, z) => {
    const far = Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach;
    const vein = Math.pow(Math.abs(Math.sin(far * 24 + (x - wrist[0]) * 18)), 8) * 0.15;
    return mix(mix(WING_ROOT, WING_EDGE, far + vein), mix(WING_BONE, WING_ROOT, 0.45), near(x, y, z) * 0.82);
  };
  const rows = 8;
  const cols = 10;
  const steps = (n: number): number[] => Array.from({ length: n }, (_, i) => i / (n - 1));
  const put = (all: V3[][], turn: boolean): void => {
    if (turn) for (const r of all) r.reverse();
    k.add(sheet(all, 0.004), colour, { thin: 0.45 });
  };

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    // Upper arm and forearm with elbow joint muscle taper.
    k.add(sweep(smooth([
      { at: root, w: arm * 1.18 },
      { at: lerp(root, elbow, 0.45), w: arm * 0.92 },
      { at: elbow, w: arm * 0.64 },
    ], 6), { sides: 10, ends: [arm * 0.3, arm * 0.3], side: [0, 0, 1] }), WING_BONE);
    k.add(sweep(smooth([
      { at: elbow, w: arm * 0.64 },
      { at: lerp(elbow, wrist, 0.45), w: arm * 0.58 },
      { at: wrist, w: arm * 0.52 },
    ], 6), { sides: 10, ends: [arm * 0.2, arm * 0.3], side: [0, 0, 1] }), WING_BONE);
    // Leading-edge propatagium membrane between shoulder and wrist.
    const prop = [0, 0.33, 0.67, 1].map((t) => [0, 0.5, 1].map((u): V3 => {
      const top = lerp(root, wrist, u);
      const mid = u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1);
      return lerp(mid, [top[0], top[1] + 0.015 * Math.sin(u * Math.PI), top[2] + 0.025 * Math.sin(u * Math.PI)], t);
    }));
    put(prop, s < 0);
    // Elbow spur.
    spike(k, elbow, [elbow[0] - s * 0.02, elbow[1] - 0.025, elbow[2] - 0.048], arm * 0.42, WING_BONE, 5);

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      // Articulated finger bones with subtle knuckle swells and small curved tip claws.
      tips.forEach((tip, i) => {
        const fingerRings = [0, 0.16, 0.34, 0.52, 0.68, 0.85, 1].map((t) => {
          const knuckle = Math.abs(t - 0.34) < 0.05 || Math.abs(t - 0.68) < 0.05 ? 1.26 : 1;
          return { at: finger(i, t), w: arm * 0.42 * (1 - t * 0.7) * knuckle };
        });
        k.add(sweep(fingerRings, { sides: 6, ends: ["open", 0.01], side: [0, 0, 1] }), WING_BONE);
        spike(k, tip, [tip[0] + s * 0.016, tip[1] - 0.012, tip[2] - 0.016], arm * 0.2, IVORY, 4);
      });

      // Curved wrist thumb claw with bone sheath.
      k.add(sweep([
        { at: wrist, w: arm * 0.36 },
        { at: [wrist[0], wrist[1] + 0.044, wrist[2] + 0.032], w: arm * 0.24 },
        { at: [wrist[0] - s * 0.012, wrist[1] + 0.074, wrist[2] + 0.07], w: 0.002 },
      ], { sides: 6, ends: ["open", "open"] }), (_x, y) => (y > wrist[1] + 0.034 ? IVORY : WING_BONE), { shine: 0.3 });

      // Finely subdivided scalloped membranes between the fingers.
      for (let i = 0; i + 1 < tips.length; i++) {
        const p = (t: number, u: number): V3 => {
          const arc = Math.sin(u * Math.PI);
          const [a, b, c] = [finger(i, t * (1 - cut * arc)), finger(i + 1, t * (1 - cut * arc)), 0.048 * arc * t];
          const mPt = lerp(a, b, u);
          return [mPt[0], mPt[1] - c * 0.4, mPt[2] - c];
        };
        put(steps(rows).map((t) => steps(cols).map((u) => p(t, u))), s < 0);
      }

      // Inner membrane from last finger to arm & flank.
      const last = tips.length - 1;
      k.soft(followsFinger([foot, root, elbow, wrist], (t) => finger(last, t)), () => {
        const armLine = (u: number): V3 => (u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1));
        const p = (t: number, u: number): V3 => {
          if (u > 0.999) return finger(last, t);
          const arc = Math.sin(u * Math.PI);
          const d = lerp(armLine(u), lerp(foot, tips[last]!, u), t * (1 - cut * arc));
          return [d[0], d[1], d[2] - 0.032 * arc * t];
        };
        put(steps(rows).map((t) => steps(cols).map((u) => p(t, u))), s > 0);
      });
    });
  });
}

function serpentTail(k: Kit): void {
  k.part("tail", [0, 0.43, -0.27], () => {
    const raw: Ring[] = [
      ring(0, 0.42, -0.25, 0.034),
      ring(0, 0.42, -0.35, 0.031),
      ring(0.01, 0.51, -0.42, 0.029),
      ring(0.015, 0.62, -0.4, 0.027),
      ring(0.01, 0.69, -0.33, 0.027),
      ring(0.005, 0.72, -0.29, 0.03),
    ];
    const path = smooth(raw, 20);
    k.add(sweep(path, { sides: 12, ends: ["open", 0.01] }), (_x, y, z, n) => {
      if (y < 0.445) return tone(COAT, SCALE_DARK, (y - 0.41) * 28);
      if (n.y < -0.5) return BELLY;
      const diamond = (Math.floor((y + z) * 44 + 40) + Math.floor(n.x * 3)) % 2;
      return diamond ? SCALE : SCALE_DARK;
    }, { shine: 0.22 });

    // Dorsal scale ridge seated flush along the outer curve of the serpent spine.
    for (let i = 4; i < path.length - 2; i += 2) {
      const prev = path[i - 1]!.at;
      const curr = path[i]!;
      const next = path[i + 1]!.at;
      const dy = next[1] - prev[1];
      const dz = next[2] - prev[2];
      const len = Math.hypot(dy, dz) || 1;
      // Pick the perpendicular normal pointing away from the loop center (0, 0.56, -0.31).
      const ny = dz / len;
      const nz = -dy / len;
      const outward = ny * (curr.at[1] - 0.56) + nz * (curr.at[2] + 0.31) >= 0 ? 1 : -1;
      const oy = ny * outward;
      const oz = nz * outward;
      k.add(sweep([
        { at: [curr.at[0], curr.at[1] + oy * curr.w * 0.78, curr.at[2] + oz * curr.w * 0.78], w: 0.007, h: 0.005 },
        { at: [curr.at[0], curr.at[1] + oy * (curr.w + 0.018), curr.at[2] + oz * (curr.w + 0.018)], w: 0.001, h: 0.001 },
      ], { sides: 4, ends: ["open", "open"], side: [1, 0, 0] }), SCALE_DARK);
    }

    // Sculpted viper head at the tip of the tail.
    k.group({ x: 0.005, y: 0.72, z: -0.275, rx: 0.35 }, () => {
      k.add(sweep(smooth([
        ring(0, 0, -0.02, 0.03, 0.026),
        ring(0, 0.004, 0.018, 0.044, 0.028),
        ring(0, 0.001, 0.052, 0.03, 0.02),
        ring(0, -0.004, 0.076, 0.02, 0.013),
      ], 8), { sides: 10, ends: [0.01, 0.008], square: 2.3 }), (_x, y) => (y < -0.008 ? BELLY : SCALE), { shine: 0.2 });
      k.add(sweep([ring(0, -0.014, 0.01, 0.028, 0.01), ring(0, -0.018, 0.072, 0.015, 0.007)], { sides: 7, ends: [0.006, 0.006] }), BELLY);
      both((s) => {
        beastEye(k, [s * 0.033, 0.017, 0.036], 0.013, 0xffd23a, s, true);
        // Supraocular viper brow horn scale.
        k.add(sweep([
          { at: [s * 0.022, 0.024, 0.022], w: 0.007, h: 0.005 },
          { at: [s * 0.036, 0.027, 0.042], w: 0.004, h: 0.003 },
        ], { sides: 4, ends: ["open", 0.002] }), SCALE_DARK);
        spike(k, [s * 0.012, -0.004, 0.068], [s * 0.012, -0.022, 0.07], 0.0045, IVORY, 4);
      });
      // Forked crimson tongue.
      both((s) => k.add(sweep([
        { at: [0, -0.008, 0.072], w: 0.003 },
        { at: [0, -0.012, 0.102], w: 0.0025 },
        { at: [s * 0.012, -0.016, 0.128], w: 0.0012 },
      ], { sides: 4, ends: ["open", 0.001] }), 0xc8302a));
    });
  });
}

function build(k: Kit): void {
  const trunkRings = smooth([
    ring(0, 0.4, -0.27, 0.062, 0.065),
    ring(0, 0.405, -0.2, 0.102, 0.102),
    ring(0, 0.405, -0.07, 0.09, 0.085),
    ring(0, 0.41, 0.06, 0.114, 0.112),
    ring(0, 0.425, 0.17, 0.126, 0.126),
    ring(0, 0.45, 0.225, 0.095, 0.1),
  ], 18);
  k.add(sweep(trunkRings, { sides: 22, ends: [0.025, 0.02] }), coat);

  // Dorsal spine fur ridge & shoulder/haunch fur tufts on upper body where the camera sees them.
  pelt(k, trunkRings, [
    { t: 0.16, from: -2.3, to: -0.85, n: 6 },
    { t: 0.32, from: -2.4, to: -0.75, n: 7 },
    { t: 0.48, from: -2.5, to: -0.65, n: 8 },
    { t: 0.65, from: -2.55, to: -0.6, n: 8 },
    { t: 0.82, from: -2.5, to: -0.65, n: 7 },
  ], (_t, turn) => ({
    long: 0.062,
    w: 0.02,
    flow: [0, -0.25, -1],
    lift: 0.26,
    colour: Math.sin(turn) < -0.5 ? COAT_DARK : COAT,
    tip: shade(COAT, 1.08),
    flat: true,
  }));

  both((s) => {
    fineBeastLeg(k, s, true);
    fineBeastLeg(k, s, false);
    fineWing(k, s);
  });
  lion(k);
  goat(k);
  dragon(k);
  serpentTail(k);
}

export const chimeras: Finished = {
  gait: CHIMERA_GAIT,
  build,
  plain: true,
  wide: true,
  lift: 0.14,
};

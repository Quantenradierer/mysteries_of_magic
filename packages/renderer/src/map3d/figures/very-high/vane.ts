// Very-high-detail Vane, the warlock: hunched violet warlock with deeply hooded high-subdivision
// sculpted scowling face, large glowing fiery eyes, combed wispy beard with gold ring, heavily ridged
// 108-ring spiral ram horns with flush gold bands; tattered owner-colour double mantle with riveted iron
// shoulder plates and curved spikes; emerald brooch, studded belt with detailed trophy skull, glowing
// potion flask and spell scroll; tattered claw-crested cloak, embroidered front stole and richly pleated
// 44-col green-trimmed robes; ringed clawed hands, gnarled rooted staff with bone charm and iron-clawed
// brazier cradling layered chaos fire.
import { SphereGeometry, Vector3 } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, ragged } from "../body";
import type { Finished } from "../finished";
import { byCell, combed, CREST } from "../hero-form";
import { along, band, cloak, HALF, strand, trunkOf } from "../heroes-16";
import { tone } from "../pelt";
import { both, DARK_LEATHER, GOLD, LEATHER, type Measures, shade } from "../soldier";
import { vane as ordinary } from "../vane";

const SKIN = 0x8a6cb4;
const ROBE = 0x675c92;
const DARK = 0x4a4268;
const GREEN = 0x43b583;
const HORN = 0xd8c7a0;
const IRON = 0x6a6478;
const BEARD = 0xc9c2d6;
const BONE = 0xe9dfc8;

const M: Measures = {
  unit: 1.18,
  hip: { x: 0.052, y: 0.225 },
  thigh: 0.095,
  shin: 0.086,
  shoulder: { x: 0.112, y: 0.418, z: 0.052 },
  upper: 0.11,
  fore: 0.108,
  head: { y: 0.5, z: 0.105, r: 0.074 },
  chest: { y: 0.365, w: 0.104, h: 0.08 },
  waist: { y: 0.28, w: 0.084, h: 0.07 },
  arm: 1.05,
  leg: 1.1,
  lean: 0.052,
};

const STANCE = {
  twist: -0.15,
  handR: [-0.42, -0.3, 0.62] as V3,
  handL: [0.46, 0.02, 0.66] as V3,
  elbowR: [-1, -0.6, -0.4] as V3,
  elbowL: [1, -0.9, -0.2] as V3,
  feet: { left: 0.03, right: -0.02 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function buildHead(k: Kit): void {
  inHead(k, M, () => {
    // Gaunt sculpted skull & neck with hollow cheeks and cheekbone ridges.
    k.add(sweep(smooth([
      { at: [0, -0.084, 0.018], w: 0.017, h: 0.018 },
      { at: [0, -0.064, 0.01], w: 0.036, h: 0.042 },
      { at: [0, -0.024, 0.004], w: 0.059, h: 0.062 },
      { at: [0, 0.024, 0], w: 0.065, h: 0.066 },
      { at: [0, 0.058, -0.004], w: 0.05, h: 0.052 },
    ], 34), { sides: 56, ends: [0.004, 0.014] }), (_x, y, z) => (y < -0.02 && z > 0.02 ? shade(SKIN, 0.88) : SKIN));
    k.add(sweep([
      { at: [0, -0.135, -0.012], w: 0.037, h: 0.035 },
      { at: [0, -0.05, -0.004], w: 0.03, h: 0.03 },
    ], { sides: 32, ends: ["open", "open"] }), shade(SKIN, 0.86));

    // Crooked hawkish nose with bridge & nostril wings.
    k.add(sweep(smooth([
      { at: [0, 0.012, 0.062], w: 0.007, h: 0.006 },
      { at: [0, -0.012, 0.079], w: 0.0125, h: 0.012 },
      { at: [0, -0.028, 0.072], w: 0.011, h: 0.007 },
    ], 18), { sides: 22, ends: ["open", 0.003] }), shade(SKIN, 0.95));

    // Grimacing dark-violet lips.
    k.add(sweep(smooth([
      { at: [-0.018, -0.046, 0.054], w: 0.0032 },
      { at: [0, -0.045, 0.061], w: 0.0062, h: 0.0048 },
      { at: [0.018, -0.046, 0.054], w: 0.0032 },
    ], 10), { sides: 18, ends: [0.002, 0.002], side: [0, 1, 0] }), 0x4a2f5c);

    // Sunken sockets, large glowing fiery eyes with bright hot core, and furrowed scowling brows.
    both((s) => {
      k.add(new SphereGeometry(0.0155, 22, 16), 0x241a32, { x: s * 0.027, y: 0.002, z: 0.053, s: [1.1, 0.95, 0.5] });
      k.add(new SphereGeometry(0.0122, 22, 16), 0xff5a3c, { x: s * 0.027, y: 0.002, z: 0.0605, s: [1.16, 0.82, 0.6], rz: s * 0.25, glow: true });
      k.add(new SphereGeometry(0.0056, 12, 8), 0xffd07a, { x: s * 0.027, y: 0.0025, z: 0.0645, s: [1, 0.8, 0.5], glow: true });
      k.add(sweep(smooth([
        { at: [s * 0.01, 0.008, 0.067], w: 0.005 },
        { at: [s * 0.03, 0.026, 0.063], w: 0.0065 },
        { at: [s * 0.05, 0.038, 0.048], w: 0.0025 },
      ], 12), { sides: 16, ends: [0.002, 0.002], side: [0, 1, 0] }), 0x2b2438);
    });

    // Combed tapered warlock beard with side-wisps and tiny gold beard clasp.
    k.add(combed(sweep(smooth([
      { at: [0, -0.175, 0.046], w: 0.003, h: 0.0025 },
      { at: [0, -0.125, 0.054], w: 0.019, h: 0.012 },
      { at: [0, -0.074, 0.039], w: 0.02, h: 0.013 },
    ], 26), { sides: 36, ends: [0.002, 0.004] }), 36, 26, 0.14), byCell(36, (_j, i) => (i % 4 < 2 ? BEARD : shade(BEARD, 0.85))));
    both((s) => strand(k, [[s * 0.014, -0.074, 0.042], [s * 0.02, -0.115, 0.049], [s * 0.012, -0.155, 0.043]], 0.007, shade(BEARD, 0.92), { flat: 0.65, sides: 16 }));
    k.add(lathe([[0.01, -0.005], [0.011, 0.005]], 24), GOLD, { y: -0.132, z: 0.053, shine: 0.8 });

    // Deep folded warlock cowl with green embroidered border, dark inner shadow lining, and long pointed hood tail.
    const rim = (r: number, z: number, wide = 1, foldAmp = 0): V3[] => Array.from({ length: 145 }, (_, i) => {
      const a = -2.5 + (i / 144) * 5;
      const wave = foldAmp * Math.sin(a * 5);
      return [Math.sin(a) * (r + wave) * wide, 0.002 + Math.cos(a) * (r + wave) * 1.08 - 0.004, z - (1 - Math.cos(a)) * 0.012];
    });
    k.add(sheet([
      rim(0.078, 0.066, 1, 0.001),
      rim(0.082, 0.0625, 1, 0.0012),
      rim(0.085, 0.059, 1, 0.0015),
      rim(0.088, 0.051, 1, 0.0018),
      rim(0.09, 0.044, 1, 0.002),
      rim(0.091, 0.034, 1, 0.0025),
      rim(0.092, 0.024, 1, 0.003),
      rim(0.0925, 0.013, 1, 0.0031),
      rim(0.093, 0.002, 1, 0.0032),
      rim(0.092, -0.009, 1, 0.0029),
      rim(0.091, -0.02, 1, 0.0025),
      rim(0.088, -0.032, 1, 0.002),
      rim(0.086, -0.045, 1, 0.0015),
      rim(0.07, -0.066, 1.02, 0.0008),
      rim(0.054, -0.088, 1.05, 0),
      rim(0.033, -0.103, 1.02, 0),
      rim(0.012, -0.118, 1, 0),
    ], 0.007), (_x, _y, z) => (z > 0.052 ? GREEN : z < -0.07 ? DARK : ROBE), { crisp: true });
    k.add(sweep(rim(0.08, 0.065).map((at) => ({ at, w: 0.004 })), { sides: 16, ends: [0.002, 0.002], side: [0, 0, 1] }), GREEN);
    strand(k, [[0, 0.03, -0.075], [0, 0.04, -0.12], [0.004, 0.005, -0.168], [0, -0.054, -0.172]], 0.034, ROBE, { flat: 0.8, sides: 32, root: 1.1 });
    k.add(new SphereGeometry(0.008, 12, 8), GOLD, { y: -0.054, z: -0.172, shine: 0.85 });

    // Great spiral ram's horns: 108 rings with smooth sinusoidal ridges + flush gold collars wrapping the horn curve.
    both((s) => {
      const hornAt = (t: number): V3 => {
        const a = 1.75 - t * 5.1;
        const r = 0.064 - t * 0.026;
        return [s * (0.07 + t * 0.075 + Math.sin(t * Math.PI) * 0.018), 0.052 + Math.sin(a) * r, -0.026 + Math.cos(a) * r];
      };
      const rings: Ring[] = Array.from({ length: 160 }, (_, i) => {
        const t = i / 159;
        const ridge = 1 + 0.09 * Math.sin(t * Math.PI * 24);
        return { at: hornAt(t), w: 0.0278 * (1 - t ** 1.6 * 0.93) * ridge };
      });
      k.add(sweep(rings, { sides: 52, ends: [0.004, 0.004], side: [1, 0, 0] }), (x, y, z) => {
        if (Math.abs(x) > 0.12 && y < 0.06) return shade(HORN, 0.72);
        return y > 0.1 || z < -0.07 ? HORN : shade(HORN, 0.88);
      }, { shine: 0.18 });
      // Flush embossed gold horn bands following the exact horn path.
      for (const [t0, t1, wScale] of [[0.13, 0.21, 1.12], [0.5, 0.56, 1.14]] as const) {
        const bandRings = Array.from({ length: 10 }, (_, j) => {
          const u = j / 9;
          const t = t0 + (t1 - t0) * u;
          const bulge = u === 0 || u === 1 ? 0.98 : 1.06;
          return { at: hornAt(t), w: 0.028 * (1 - t ** 1.6 * 0.93) * wScale * bulge };
        });
        k.add(sweep(bandRings, { sides: 38, ends: ["open", "open"], side: [1, 0, 0] }), GOLD, { shine: 0.85 });
      }
    });
  });
}

function buildTrunk(k: Kit): void {
  const { waist: w, chest: c, shoulder: s } = M;
  const l = M.lean!;
  trunkOf(k, [
    [w.y - 0.03, w.w * 1.1, w.h * 1.1],
    [w.y + 0.006, w.w, w.h, 0.004],
    [c.y - 0.01, c.w * 0.98, c.h, l * 0.6],
    [c.y + 0.03, c.w * 1.02, c.h * 1.04, l * 0.85],
    [s.y + 0.01, c.w * 0.96, c.h * 0.92, l],
    [s.y + 0.045, 0.05, 0.05, l * 1.4],
  ], ROBE, { sides: 64 });
  band(k, w.y, [w.w * 1.08, w.h * 1.1], 0.016, GREEN, 0, 64);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    k.add(new SphereGeometry(0.0045, 10, 7), GOLD, { x: Math.sin(a) * w.w * 1.13, y: w.y, z: Math.cos(a) * w.h * 1.15, shine: 0.82 });
  }
}

function buildChestGear(k: Kit, banner: number): void {
  const { waist: w, chest: c, shoulder: s } = M;
  cloak(k, M, {
    colour: ROBE,
    trim: GREEN,
    edge: 0.07,
    lining: DARK,
    wide: [0.115, 0.205],
    top: s.y - 0.05,
    long: s.y - 0.09,
    back: [0.114, 0.235],
    fold: 0.019,
    folds: 24,
    torn: 0.048,
    crest: { outline: CREST.claw, colour: GREEN, at: 0.62, size: 0.056 },
  });

  // Double-layered tattered owner-colour mantle with jagged hem and gold-trimmed shoulder seams.
  for (const [drop, wide, colour, sides] of [
    [0.105, 1.6, shade(banner, 0.78), 112],
    [0.06, 1.42, banner, 112],
  ] as const) {
    k.add(ragged(sweep(smooth([
      { at: [0, s.y - drop, 0], w: c.w * wide, h: c.h * (wide + 0.05) },
      { at: [0, s.y - drop * 0.45, 0.004], w: c.w * (wide - 0.08), h: c.h * (wide - 0.05) },
      { at: [0, s.y + 0.012, 0], w: c.w * (wide - 0.22), h: c.h * 1.18 },
      { at: [0, s.y + 0.05, 0.014], w: 0.066, h: 0.064 },
    ], 12), { sides, ends: ["open", "open"] }), sides, 0.036), (_x, y) => (y < s.y - drop + 0.018 ? shade(colour, 0.85) : colour));
  }

  // Layered forged-iron shoulder armor plates with gold rims, rivets & curved iron spikes.
  both((e) => {
    k.group({ x: e * 0.1, y: s.y + 0.016, z: -0.004, rz: -e * 0.48 }, () => {
      k.add(lathe([[0.048, -0.01], [0.051, 0.004], [0.034, 0.018]], 40), (_x, y) => (y < -0.004 ? GOLD : IRON), { shine: 0.72, crisp: true });
      for (let r = 0; r < 12; r++) {
        const a = (r / 12) * Math.PI * 2;
        k.add(new SphereGeometry(0.0038, 10, 7), GOLD, { x: Math.cos(a) * 0.049, y: 0.002, z: Math.sin(a) * 0.049, shine: 0.85 });
      }
    });
    for (const [x, y, z, a] of [[0.08, 0.034, -0.01, 0.35], [0.118, 0.012, -0.004, 0.8]] as const) {
      k.group({ x: e * x, y: s.y + y, z, rz: -e * a }, () => {
        k.add(sweep(smooth([
          { at: [0, 0, 0], w: 0.0175 },
          { at: [0, 0.035, 0.002], w: 0.011 },
          { at: [0, 0.078, -0.012], w: 0.0012 },
        ], 24), { sides: 28, ends: ["open", 0.001] }), IRON, { shine: 0.7 });
        k.add(lathe([[0.019, -0.003], [0.02, 0.005]], 28), GOLD, { shine: 0.85 });
      });
    }
  });

  // Ornate gold & glowing-emerald chest brooch.
  k.add(lathe([[0.026, 0], [0.026, 0.008], [0.015, 0.015]], 40), GOLD, { y: s.y - 0.002, z: c.h * 1.24, rx: HALF, shine: 0.88 });
  k.add(new SphereGeometry(0.0125, 26, 18), 0x8dffc0, { y: s.y - 0.002, z: c.h * 1.24 + 0.0135, s: [1, 1, 0.6], glow: true });

  // Detailed trophy skull, glowing potion flask & rolled spell scroll at the belt.
  const zHip = w.h * 0.8 - M.lean! + 0.026;
  k.group({ x: 0.062, y: w.y - 0.034, z: zHip }, () => {
    k.add(new SphereGeometry(0.022, 28, 20), BONE, { s: [1, 1.05, 1] });
    k.add(shape.box(0.02, 0.014, 0.016), BONE, { y: -0.02 });
    both((e) => {
      k.add(new SphereGeometry(0.0064, 10, 7), 0x241e2a, { x: e * 0.009, y: 0.001, z: 0.019 });
      k.add(shape.box(0.005, 0.004, 0.006), 0xfff8e4, { x: e * 0.0045, y: -0.016, z: 0.016 });
    });
    k.add(new SphereGeometry(0.0042, 8, 6), 0x241e2a, { y: -0.008, z: 0.021 });
  });
  k.group({ x: -0.064, y: w.y - 0.042, z: zHip + 0.004, rz: -0.15 }, () => {
    k.add(lathe([[0.01, -0.022], [0.016, -0.008], [0.015, 0.008], [0.006, 0.018], [0.007, 0.026]], 32), (_x, y) => (y < 0.004 ? GREEN : 0xcce8df), { shine: 0.5 });
    k.add(lathe([[0.0075, 0.015], [0.008, 0.021]], 24), GOLD, { shine: 0.8 });
    k.add(new SphereGeometry(0.0075, 18, 12), 0x8dffc0, { y: -0.008, z: 0.01, glow: true });
    k.add(shape.cylinder(0.006, 0.005, 0.01, 20), LEATHER, { y: 0.03 });
  });
  // Rolled spell scroll tucked on the side.
  k.group({ x: -0.088, y: w.y - 0.026, z: 0.01, rx: 0.5, rz: 0.25 }, () => {
    k.add(lathe([[0.01, -0.045], [0.011, 0.045]], 28), BONE);
    k.add(lathe([[0.012, -0.005], [0.012, 0.005]], 28), banner);
  });
}

function buildHandAndSleeve(k: Kit, at: V3, from: V3): void {
  const side: 1 | -1 = at[0] > 0 ? 1 : -1;
  const on = along(at, from);

  // Wide tattered warlock sleeve flaring at the wrist with green inner cuff & gold border trim.
  k.add(sweep(smooth([
    { at: on(0.9), w: 0.035 * M.arm },
    { at: on(0.55), w: 0.048 * M.arm },
    { at: on(0.24), w: 0.064 * M.arm },
  ], 24), { sides: 48, ends: ["open", -0.05] }), ROBE);
  k.add(sweep([
    { at: on(0.32), w: 0.062 * M.arm },
    { at: on(0.21), w: 0.067 * M.arm },
  ], { sides: 48, ends: ["open", "open"] }), (_x, y) => (y < at[1] - 0.01 ? GOLD : GREEN));

  if (side > 0) {
    // Open gnarled casting hand with 5 articulated clawed fingers & occult ring.
    const size = 0.036;
    const f = new Vector3(...at).sub(new Vector3(...from)).normalize();
    const palm: V3 = [-0.35, 0.9, -0.2];
    const n = new Vector3(...palm).addScaledVector(f, -f.dot(new Vector3(...palm))).normalize();
    const s = new Vector3().crossVectors(f, n);
    const p = (a: number, b: number, c: number): V3 => {
      const v = new Vector3(...at).addScaledVector(f, a * size).addScaledVector(s, b * size).addScaledVector(n, c * size);
      return [v.x, v.y, v.z];
    };
    const across = s.toArray() as unknown as V3;
    k.add(sweep(smooth([
      { at: p(-0.8, 0, 0), w: size * 0.55, h: size * 0.45 },
      { at: p(0, 0, 0), w: size * 0.88, h: size * 0.44 },
      { at: p(0.8, 0, 0.03), w: size * 0.84, h: size * 0.33 },
    ], 10), { sides: 26, ends: [size * 0.2, size * 0.12], side: across }), SKIN);
    for (const i of [-1.5, -0.5, 0.5, 1.5]) {
      const long = Math.abs(i) > 1 ? 0.86 : 1;
      const tip = p(0.75 + 1.3 * long, i * 0.55, 1.32);
      k.add(sweep(smooth([
        { at: p(0.7, i * 0.44, 0), w: size * 0.23 },
        { at: p(0.75 + 0.75 * long, i * 0.52, 0.56), w: size * 0.21 },
        { at: tip, w: size * 0.12 },
      ], 10), { sides: 18, ends: ["open", size * 0.07], side: across }), (_x, _y, z) => (z > at[2] + 0.04 ? 0x261e30 : SKIN));
    }
    const ringAt = p(1.05, 0.26, 0.22);
    k.add(new SphereGeometry(0.005, 10, 7), GOLD, { x: ringAt[0], y: ringAt[1], z: ringAt[2], shine: 0.85 });
    k.add(sweep(smooth([
      { at: p(-0.3, -0.6, 0.05), w: size * 0.27 },
      { at: p(0.35, -1.2, 0.35), w: size * 0.23 },
      { at: p(0.85, -1.35, 0.65), w: size * 0.15 },
    ], 10), { sides: 18, ends: ["open", size * 0.07], side: across }), SKIN);
  } else {
    const size = 0.034;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.84, 24, 16), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.08, 1] });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
        const pts = smooth([0, 0.28, 0.6, 0.85, 1].map((t): Ring => {
          const e = wrist + a + (b - a) * t;
          return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
        }), 10);
        k.add(sweep(pts, { sides: 18, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.04));
      };
      [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.14, 0.86, 0.23));
      finger(0.54, -0.35, -2.05, 0.9, 0.24, 0.15);
    });
  }
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const at = (t: number, back = 0): V3 => [
    ankle[0] + (knee[0] - ankle[0]) * t,
    ankle[1] + (knee[1] - ankle[1]) * t,
    ankle[2] + (knee[2] - ankle[2]) * t - back,
  ];
  const w = 0.027 * M.leg;
  k.add(sweep([
    { at: at(-0.15), w: w * 0.95 },
    { at: at(0.12), w },
    { at: at(0.55, 0.005), w: w * 1.32 },
    { at: at(0.9), w: w * 1.34 },
  ], { sides: 36, ends: ["open", 0] }), DARK);

  k.group({ x: ankle[0], y: 0, z: ankle[2], ry: Math.sign(ankle[0]) * 0.26, s: M.unit }, () => {
    const shoe = smooth([
      { at: [0, 0.022, -0.034], w: 0.022, h: 0.021 },
      { at: [0, 0.028, 0.004], w: 0.029, h: 0.028 },
      { at: [0, 0.019, 0.044], w: 0.028, h: 0.019 },
      { at: [0, 0.025, 0.08], w: 0.015, h: 0.011 },
    ], 22);
    k.add(sweep(shoe, { sides: 36, ends: [0.008, 0.008], square: 2.6 }), shade(DARK, 0.88));
    k.add(shape.box(0.034, 0.014, 0.022), shade(DARK, 0.7), { y: 0.008, z: -0.03 });
  });
}

function buildRobeSkirt(k: Kit, side: 1 | -1): void {
  const { waist } = M;
  const top = waist.y;
  const hem = 0.012;
  const long = top - hem;
  const folds = 36;
  const n = Math.round(folds * 2) * 2;
  const at = (t: number, i: number): V3 => {
    const a = (Math.PI * i) / n;
    const grow = t ** 0.8;
    const ends = i === 0 || i === n;
    const r = 1 - Math.sin((i * Math.PI) / 4) * 1.3 * 0.075 * t;
    const drop = ends ? 0.5 : (1 - Math.sin((i * Math.PI) / 4)) / 2;
    return [
      side * Math.sin(a) ** 0.95 * (waist.w + (0.155 - waist.w) * grow) * r,
      top - t * long + (t === 1 ? (1 - drop) * 0.026 : 0),
      Math.cos(a) * (waist.h + (0.15 - waist.h) * grow) * r,
    ];
  };
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85, () => {
    const tSteps = Array.from({ length: 29 }, (_, j) => 1 - j / 28);
    const rows = tSteps.map((t) => Array.from({ length: n + 1 }, (_, i) => at(t, i)));
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), (_x, y) => (y < 0.044 ? GREEN : shade(ROBE, 0.9)), { crisp: true });
  });
  if (side > 0) {
    // Front embroidered stole panel with gold rune diamonds & border trim.
    k.soft(() => 0, () => {
      const tSteps = Array.from({ length: 16 }, (_, j) => 1 - j / 15);
      const sSteps = Array.from({ length: 11 }, (_, i) => -1 + (i / 10) * 2);
      const rows = tSteps.map((t): V3[] => sSteps.map((s) => {
        const z = waist.h + (0.15 - waist.h) * t ** 0.8 + 0.01 - s * s * 0.004;
        return [s * 0.024 * (1 + t * 0.3), top - t * (top - 0.02), z];
      }));
      k.add(sheet(rows, 0.004), (_x, y) => (y < 0.05 ? GOLD : GREEN), { crisp: true });
      for (const yRune of [0.22, 0.16, 0.1]) {
        const t = (top - yRune) / (top - 0.02);
        const zRune = waist.h + (0.15 - waist.h) * t ** 0.8 + 0.014;
        k.add(plate([[0, -0.012], [0.009, 0], [0, 0.012], [-0.009, 0]], 0.004), GOLD, { y: yRune, z: zRune, shine: 0.8 });
      }
    });
  }
}

function buildWeapon(k: Kit, handR: V3): void {
  const foot = -handR[1] / M.unit + 0.012;
  const pts: V3[] = [
    [0.006, foot, 0.004],
    [-0.009, foot * 0.55, 0],
    [0, 0, 0],
    [0.012, 0.14, -0.006],
    [-0.004, 0.26, 0],
    [0, 0.33, 0],
  ];
  k.add(sweep(smooth(pts.map((at, i) => ({
    at,
    w: [0.011, 0.014, 0.0135, 0.0145, 0.0135, 0.017][i]!,
  })), 48), { sides: 36, ends: [0.003, 0] }), (_x, y) => (Math.sin(y * 95) > 0.45 ? shade(0x7d5a4a, 0.8) : 0x7d5a4a));
  for (let i = -4; i <= 4; i++) {
    const y = i * 0.008;
    k.add(lathe([[0.0145, y - 0.003], [0.0155, y], [0.0145, y + 0.003]], 28, { ends: ["open", "open"] }), i % 2 ? DARK_LEATHER : LEATHER);
  }
  k.add(lathe([[0.012, foot], [0.013, foot + 0.03]], 28), IRON, { shine: 0.65 });

  // Bone charm & green cord dangling cleanly on the outer side of the staff head.
  k.add(sweep([{ at: [-0.012, 0.305, 0], w: 0.004 }, { at: [-0.032, 0.262, 0.016], w: 0.0032 }], { sides: 14, ends: ["open", "open"] }), GREEN);
  k.add(new SphereGeometry(0.012, 14, 10), BONE, { x: -0.032, y: 0.252, z: 0.016, s: [0.7, 1.35, 0.7] });

  k.group({ y: 0.33 }, () => {
    k.add(lathe([[0.02, -0.022], [0.026, -0.01], [0.022, 0.008]], 40), GOLD, { shine: 0.88 });
    for (let i = 0; i < 4; i++) {
      k.group({ ry: i * HALF + 0.78 }, () => {
        k.add(sweep(smooth([
          { at: [0, -0.004, 0.01], w: 0.0115 },
          { at: [0, 0.03, 0.052], w: 0.0128 },
          { at: [0, 0.085, 0.06], w: 0.0094 },
          { at: [0, 0.128, 0.034], w: 0.0018 },
        ], 32), { sides: 28, ends: ["open", 0.001] }), IRON, { shine: 0.72 });
      });
    }
    k.part("spark", [0, 0.055, 0], () => {
      k.add(sweep(smooth([
        { at: [0, 0.018, 0], w: 0.018 },
        { at: [0, 0.05, 0], w: 0.035 },
        { at: [0.004, 0.09, 0], w: 0.022 },
        { at: [-0.002, 0.142, 0], w: 0.002 },
      ], 24), { sides: 32, ends: [0.01, 0] }), 0xffe27a, { glow: true });
      for (let i = 0; i < 14; i++) {
        k.group({ ry: (i * Math.PI * 2) / 14 }, () => {
          strand(k, [
            [0, 0.02, 0.016],
            [0.008, 0.058, 0.041],
            [-0.006, 0.1, 0.03 + (i % 2) * 0.012],
            [0.008, 0.132 + (i % 2 ? 0.044 : 0), 0.022],
          ], 0.017, (_x, y) => (y > 0.105 ? 0xff3d2a : tone(0xffb830, 0xff5a2a, (y - 0.02) / 0.09)), { flat: 0.72, sides: 18, glow: true });
        });
      }
    });
  });
}

function buildVane(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);

  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      buildRobeSkirt(k, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k)));
    k.group({ ry: twist }, () => {
      k.group({ z: M.lean }, () => buildChestGear(k, banner));
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              k.add(sweep(smooth([
                up(-0.16, 0.029),
                up(0.2, 0.0385),
                up(0.86, 0.03),
                down(0.15, 0.0305),
                down(0.42, 0.0315),
                down(0.82, 0.024),
              ], 36), { sides: 44, ends: [0.014 * M.arm, "open"] }), ROBE);
            });
            buildHandAndSleeve(k, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildWeapon(k, hands.R)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });
}

export const vane: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildVane(k, banner),
};

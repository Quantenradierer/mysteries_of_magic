// Very-high-detail Skeletons: sculpted cranium with temporal hollows, brow scowl,
// cranial sutures and 16 sculpted teeth; individual ribs with costal curvature,
// detailed vertebrae with spinous and transverse processes, clavicles and scapulae;
// paired forearm and shin bones; articulated bony fingers and toes; bevelled notched
// rusty sword with cord-bound grip; and high-res planked battle-broken shield.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, oval, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import type { Finished } from "../finished";
import { tone } from "../pelt";
import { strapped } from "../sets";
import { BONES, KIT } from "../skeletons";
import { both, DARK_LEATHER, type Dress, type Fit, LEATHER, type Measures, shade, WOOD } from "../soldier";

const BONE = 0xf3ead0;
const OLD = 0xc9b48a;
const HOLLOW = 0x453a30;
const SOCKET = 0x2c2520;
const RUST = 0xb8693a;
const IRON = 0x626b75;
const STEEL_WORN = 0xc8d0d8;
const EYE_GLOW = 0x7dffb0;
const EYE_CORE = 0xdcffea;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function longBone(
  k: Kit,
  a: V3,
  b: V3,
  { shaft, endA, endB, sides = 24, bow = [0, 0, 0] as V3, ends = ["open", "open"] as readonly [number | "open", number | "open"], paint }: {
    shaft: number;
    endA: number;
    endB: number;
    sides?: number;
    bow?: V3;
    ends?: readonly [number | "open", number | "open"];
    paint?: Paint;
  },
): void {
  const at = (t: number): V3 => {
    const p = lerp(a, b, t);
    const arc = Math.sin(t * Math.PI);
    return [p[0] + bow[0] * arc, p[1] + bow[1] * arc, p[2] + bow[2] * arc];
  };
  const rings: Ring[] = smooth([
    { at: at(0), w: endA, h: endA * 0.92 },
    { at: at(0.14), w: shaft * 1.18 },
    { at: at(0.5), w: shaft },
    { at: at(0.86), w: shaft * 1.15 },
    { at: at(1), w: endB, h: endB * 0.9 },
  ], 24);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  const colour: Paint = paint ?? ((x, y, z) => {
    const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / (len * len);
    const edge = Math.min(Math.max(0, t), Math.max(0, 1 - t));
    return tone(OLD, BONE, Math.min(1, edge * 4.5));
  });
  k.add(sweep(rings, { sides, ends }), colour);
}

function vertebra(k: Kit, at: V3, r: number, h: number, tilt = -0.35, transverse = true): void {
  k.group({ x: at[0], y: at[1], z: at[2] }, () => {
    k.add(lathe([[r * 0.84, -h * 0.48], [r, 0], [r * 0.84, h * 0.48]], 26, { ends: ["open", "open"] }), (_x, y) => (y < 0 ? OLD : BONE));
    k.add(sweep([
      { at: [0, 0, -r * 0.55], w: r * 0.34, h: h * 0.5 },
      { at: [0, tilt * r * 0.95, -r * 1.8], w: r * 0.14, h: h * 0.25 },
    ], { sides: 14, ends: ["open", 0.002], side: [1, 0, 0] }), tone(BONE, OLD, 0.32));
    if (transverse) both((s) => k.add(sweep([
      { at: [s * r * 0.55, 0, -r * 0.3], w: r * 0.24, h: h * 0.28 },
      { at: [s * r * 1.35, -0.1, -r * 0.7], w: r * 0.12, h: h * 0.16 },
    ], { sides: 12, ends: ["open", 0.001], side: [0, 1, 0] }), OLD));
  });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    const cranium = sweep(smooth([
      { at: [0, -0.032, 0.008], w: 0.045, h: 0.049 },
      { at: [0, -0.01, 0.004], w: 0.064, h: 0.063 },
      { at: [0, 0.018, -0.002], w: 0.071, h: 0.072 },
      { at: [0, 0.048, -0.006], w: 0.064, h: 0.066 },
      { at: [0, 0.07, -0.008], w: 0.042, h: 0.046 },
    ], 34), { sides: 64, ends: ["open", 0.016] });
    const cp = cranium.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      let [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
      if (z > 0.004 && y > -0.016 && y < 0.036) {
        const temple = Math.max(0, 1 - Math.abs(y - 0.01) / 0.026) * Math.max(0, 1 - Math.abs(z - 0.026) / 0.026) * Math.max(0, (Math.abs(x) - 0.042) / 0.028);
        x *= 1 - temple * 0.18;
      }
      if (z < -0.048 && y < -0.005) z += 0.006;
      const coronal = Math.abs(z - 0.01 + y * 0.28) < 0.004 && y > 0.018;
      const lambdoid = z < -0.01 && Math.abs(y - 0.022 + Math.abs(x) * 0.5) < 0.0035;
      if (coronal || lambdoid) {
        x *= 0.985;
        y -= 0.001;
        z *= 0.985;
      }
      cp.setXYZ(i, x, y, z);
    }
    cranium.computeVertexNormals();
    k.add(cranium, (x, y, z) => {
      const coronal = Math.abs(z - 0.01 + y * 0.28) < 0.007 && y > 0.015 ? 0.45 : 0;
      const lambdoid = z < -0.01 && Math.abs(y - 0.022 + Math.abs(x) * 0.5) < 0.007 ? 0.5 : 0;
      const sagittal = z < 0.01 && y > 0.03 && Math.abs(x + Math.sin(z * 110) * 0.002) < 0.006 ? 0.42 : 0;
      const crack = x > 0.014 && x < 0.044 && Math.abs(y - 0.046 - (x - 0.016) * 0.55) < 0.0045 && z > 0.022 ? 0.8 : 0;
      return tone(BONE, OLD, Math.max((-0.004 - y) * 18 + (Math.abs(x) > 0.046 && y < 0.03 ? 0.55 : 0) - z * 2.8, coronal, lambdoid, sagittal, crack));
    });

    k.add(sweep([
      { at: [0, -0.056, 0.032], w: 0.038, h: 0.026 },
      { at: [0, -0.022, 0.026], w: 0.042, h: 0.034 },
    ], { sides: 24, ends: ["open", "open"], square: 2.5 }), SOCKET);

    k.add(sweep(smooth([
      { at: [-0.044, -0.028, 0.012], w: 0.009, h: 0.016 },
      { at: [-0.034, -0.031, 0.048], w: 0.009, h: 0.015 },
      { at: [0, -0.031, 0.066], w: 0.01, h: 0.015 },
      { at: [0.034, -0.031, 0.048], w: 0.009, h: 0.015 },
      { at: [0.044, -0.028, 0.012], w: 0.009, h: 0.016 },
    ], 30), { sides: 20, ends: ["open", "open"], side: [0, 1, 0] }), (_x, y) => (y < -0.034 ? shade(BONE, 0.96) : tone(BONE, OLD, 0.2)));

    k.add(sweep(smooth([
      { at: [-0.046, -0.018, 0.006], w: 0.0065, h: 0.009 },
      { at: [-0.044, -0.065, 0.014], w: 0.009, h: 0.011 },
      { at: [-0.026, -0.074, 0.047], w: 0.0095, h: 0.012 },
      { at: [0, -0.077, 0.061], w: 0.0115, h: 0.014 },
      { at: [0.026, -0.074, 0.047], w: 0.0095, h: 0.012 },
      { at: [0.044, -0.065, 0.014], w: 0.009, h: 0.011 },
      { at: [0.046, -0.018, 0.006], w: 0.0065, h: 0.009 },
    ], 40), { sides: 22, ends: ["open", "open"], side: [0, 1, 0] }), (_x, y) => (y < -0.074 ? OLD : shade(BONE, 0.94)));

    const toothPositions = [-0.036, -0.027, -0.017, -0.006, 0.006, 0.017, 0.027, 0.036] as const;
    toothPositions.forEach((x, idx) => {
      const sideTooth = idx === 0 || idx === 7;
      const canine = idx === 2 || idx === 5;
      const z = sideTooth ? 0.045 : 0.068 - x * x * 14.5;
      const hUp = canine ? 0.0145 : sideTooth ? 0.01 : 0.012;
      const tilt = idx % 2 ? 0.035 : -0.035;
      k.add(sweep([
        { at: [x, -0.035, z], w: sideTooth ? 0.0042 : 0.005, h: 0.0042 },
        { at: [x + tilt * 0.01, -0.035 - hUp, z + 0.001], w: canine ? 0.0022 : 0.0042, h: 0.0028 },
      ], { sides: 14, ends: ["open", 0.0015] }), (_x, y) => (y > -0.039 ? OLD : 0xfff8e4));
      k.add(sweep([
        { at: [x, -0.064, z - 0.002], w: sideTooth ? 0.004 : 0.0046, h: 0.0038 },
        { at: [x - tilt * 0.01, -0.064 + (canine ? 0.0135 : 0.011), z - 0.001], w: canine ? 0.002 : 0.0038, h: 0.0025 },
      ], { sides: 14, ends: ["open", 0.0015] }), (_x, y) => (y < -0.06 ? OLD : 0xf7efd8));
    });

    k.add(sweep([
      { at: [0, 0.02, 0.067], w: 0.0075, h: 0.0055 },
      { at: [0, 0.002, 0.072], w: 0.0065, h: 0.005 },
      { at: [0, -0.009, 0.071], w: 0.0042, h: 0.004 },
    ], { sides: 16, ends: ["open", 0.002] }), BONE);
    k.add(sweep([
      { at: [0, -0.025, 0.065], w: 0.0105, h: 0.0065 },
      { at: [0, -0.01, 0.066], w: 0.0042, h: 0.005 },
    ], { sides: 12, ends: ["open", 0.001] }), SOCKET);
    k.add(shape.box(0.0025, 0.014, 0.007), OLD, { y: -0.018, z: 0.067 });

    both((s) => {
      k.add(new SphereGeometry(0.0235, 24, 16), SOCKET, { x: s * 0.029, y: 0.005, z: 0.052, s: [0.98, 1.05, 0.62] });
      k.add(new SphereGeometry(0.0148, 24, 16), EYE_GLOW, { x: s * 0.029, y: 0.004, z: 0.0635, s: [1.05, 1.0, 0.62], glow: true });
      k.add(shape.gem(0.0065), EYE_CORE, { x: s * 0.029, y: 0.0045, z: 0.069, s: [0.95, 0.9, 0.5], glow: true });
      k.add(sweep(smooth([
        { at: [s * 0.004, 0.012, 0.072], w: 0.0065, h: 0.006 },
        { at: [s * 0.028, 0.028, 0.069], w: 0.0085, h: 0.0065 },
        { at: [s * 0.052, 0.027, 0.049], w: 0.0074, h: 0.006 },
        { at: [s * 0.058, 0.006, 0.044], w: 0.005, h: 0.0045 },
      ], 24), { sides: 20, ends: ["open", "open"], side: [0, 1, 0] }), (_x, y) => (y < 0.011 ? OLD : BONE));
      k.add(sweep(smooth([
        { at: [s * 0.018, -0.022, 0.063], w: 0.0085, h: 0.0095 },
        { at: [s * 0.048, -0.017, 0.048], w: 0.0085, h: 0.009 },
        { at: [s * 0.065, -0.013, 0.021], w: 0.0048, h: 0.006 },
        { at: [s * 0.062, -0.007, -0.004], w: 0.0052, h: 0.006 },
      ], 24), { sides: 20, ends: ["open", "open"], side: [0, 1, 0] }), tone(BONE, OLD, 0.22));
    });

    for (let i = 0; i < 5; i++) vertebra(k, [0, -0.128 + i * 0.021, -0.015 + i * 0.001], 0.016 - i * 0.0008, 0.016, -0.35, true);
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  k.add(sweep([
    { at: [0, 0.276, 0.004], w: 0.028, h: 0.022 },
    { at: [0, 0.312, 0.006], w: 0.052, h: 0.03 },
    { at: [0, 0.36, 0.006], w: 0.05, h: 0.028 },
  ], { sides: 28, ends: [0.004, 0.006] }), HOLLOW);

  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const y = 0.214 + t * 0.186;
    const z = -0.014 - Math.sin(t * Math.PI) * 0.024;
    vertebra(k, [0, y, z], 0.0165 - t * 0.0025, 0.016, -0.45, true);
  }

  const ribLevels: readonly [y: number, w: number, h: number, front: boolean][] = [
    [0.372, 0.071, 0.054, true],
    [0.356, 0.083, 0.061, true],
    [0.339, 0.088, 0.066, true],
    [0.322, 0.087, 0.066, true],
    [0.305, 0.081, 0.061, true],
    [0.289, 0.072, 0.054, false],
    [0.274, 0.06, 0.045, false],
  ];
  ribLevels.forEach(([y, w, h, meetsSternum], rIdx) => {
    const zSpine = -0.014 - Math.sin(((y - 0.214) / 0.186) * Math.PI) * 0.024;
    both((s) => {
      const pts: V3[] = meetsSternum
        ? [
            [s * 0.013, y + 0.009, zSpine],
            [s * w * 0.72, y + 0.005, zSpine * 0.55],
            [s * w, y - 0.002, 0.006],
            [s * w * 0.68, y - 0.007, h * 0.85],
            [s * 0.015, y - 0.003, h * 0.96],
          ]
        : [
            [s * 0.013, y + 0.009, zSpine],
            [s * w * 0.76, y + 0.004, zSpine * 0.55],
            [s * w, y - 0.004, 0.005],
            [s * w * 0.56, y - 0.002, h * 0.78],
          ];
      k.add(sweep(smooth(pts.map((at) => ({ at, w: 0.0046, h: 0.0062 })), 28), {
        sides: 22,
        ends: ["open", meetsSternum ? "open" : 0.002],
        side: [0, 1, 0],
      }), (x, _py, z) => tone(BONE, OLD, (z < 0 ? 0.38 : 0.12) + rIdx * 0.04 + (Math.abs(x) < 0.022 ? 0.25 : 0)));
    });
  });

  k.add(sweep(smooth([
    { at: [0, 0.294, 0.052], w: 0.006, h: 0.004 },
    { at: [0, 0.324, 0.064], w: 0.011, h: 0.006 },
    { at: [0, 0.362, 0.058], w: 0.012, h: 0.0065 },
    { at: [0, 0.379, 0.048], w: 0.018, h: 0.007 },
  ], 20), { sides: 22, ends: [0.002, 0.003] }), (_x, y) => tone(BONE, OLD, y < 0.31 ? 0.4 : 0.1));

  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.015, 0.382, 0.046], w: 0.009, h: 0.008 },
      { at: [s * 0.052, 0.387, 0.036], w: 0.007, h: 0.007 },
      { at: [s * 0.088, 0.385, 0.012], w: 0.007, h: 0.007 },
      { at: [s * m.shoulder.x * 1.03, 0.383, -0.002], w: 0.011, h: 0.009 },
    ], 22), { sides: 20, ends: ["open", 0.004], side: [0, 1, 0] }), BONE);

    k.group({ x: s * 0.054, y: 0.344, z: -0.042, ry: -s * 0.36, rx: 0.1 }, () => {
      k.add(sheet([
        [[0, 0.034, 0], [s * 0.016, 0.034, 0.001], [s * 0.032, 0.034, 0.003], [s * 0.048, 0.034, 0.004]],
        [[-s * 0.005, 0.02, 0.001], [s * 0.012, 0.021, 0.002], [s * 0.028, 0.022, 0.003], [s * 0.042, 0.023, 0.003]],
        [[-s * 0.01, 0.006, 0.002], [s * 0.006, 0.008, 0.002], [s * 0.022, 0.01, 0.002], [s * 0.036, 0.012, 0.002]],
        [[-s * 0.005, -0.014, 0.001], [s * 0.004, -0.013, 0.001], [s * 0.014, -0.011, 0.001], [s * 0.024, -0.01, 0.001]],
        [[0, -0.034, 0], [s * 0.004, -0.033, 0], [s * 0.008, -0.033, 0], [s * 0.012, -0.032, 0]],
      ], 0.0065), tone(BONE, OLD, 0.28));
      k.add(sweep([
        { at: [-s * 0.006, 0.018, -0.005], w: 0.0055, h: 0.005 },
        { at: [s * 0.05, 0.036, -0.004], w: 0.008, h: 0.0065 },
      ], { sides: 16, ends: [0.002, 0.003], side: [0, 1, 0] }), BONE);
    });
  });

  k.add(sweep([
    { at: [0, 0.188, -0.022], w: 0.014, h: 0.01 },
    { at: [0, 0.214, -0.02], w: 0.028, h: 0.014 },
    { at: [0, 0.232, -0.016], w: 0.034, h: 0.016 },
  ], { sides: 24, ends: [0.003, "open"] }), OLD);
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.022, 0.214, -0.018], w: 0.012, h: 0.02 },
      { at: [s * 0.058, 0.228, -0.004], w: 0.011, h: 0.026 },
      { at: [s * 0.066, 0.226, 0.022], w: 0.01, h: 0.022 },
      { at: [s * 0.048, 0.204, 0.026], w: 0.011, h: 0.014 },
    ], 24), { sides: 24, ends: ["open", 0.004], side: [0, 1, 0] }), (_x, y) => tone(OLD, BONE, (y - 0.195) * 18));
    k.add(sweep([
      { at: [s * 0.046, 0.198, 0.012], w: 0.008 },
      { at: [s * 0.018, 0.192, 0.026], w: 0.008 },
      { at: [0, 0.194, 0.028], w: 0.009 },
    ], { sides: 18, ends: ["open", "open"], side: [0, 1, 0] }), OLD);
  });
}

function buildBeltAndRag(k: Kit, m: Measures, banner: number): void {
  const beltY = m.waist.y - 0.012;
  const s: V3 = [0.068, 1, 0.049];
  k.add(lathe([[0.96, -0.014], [1.04, -0.011], [1.04, 0.011], [0.96, 0.014]], 56, { square: 2.3, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.009 ? shade(DARK_LEATHER, 0.8) : DARK_LEATHER), { y: beltY, s, ry: 0.08 });
  const frontZ = s[2] * 1.05;
  for (const [w, h, x, y] of [[0.032, 0.0055, 0, 0.014], [0.032, 0.0055, 0, -0.014], [0.0055, 0.028, 0.014, 0], [0.0055, 0.028, -0.014, 0], [0.016, 0.0035, 0.005, 0]] as const) {
    k.add(shape.box(w, h, 0.006), IRON, { x, y: beltY + y, z: frontZ, shine: 0.55 });
  }
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    if (d > 0.85 && Math.abs(c) < 0.35) continue;
    k.add(shape.gem(0.0038), IRON, { x: c * s[0] * 1.05, y: beltY, z: d * s[2] * 1.05, shine: 0.5 });
  }
  k.add(sheet([
    [[0.022, beltY + 0.004, frontZ - 0.002], [0.028, beltY + 0.004, frontZ - 0.003], [0.035, beltY + 0.004, frontZ - 0.004]],
    [[0.024, beltY - 0.014, frontZ + 0.001], [0.03, beltY - 0.013, frontZ], [0.037, beltY - 0.013, frontZ - 0.001]],
    [[0.026, beltY - 0.032, frontZ + 0.004], [0.032, beltY - 0.031, frontZ + 0.002], [0.038, beltY - 0.03, frontZ + 0.001]],
    [[0.028, beltY - 0.06, frontZ + 0.012], [0.033, beltY - 0.058, frontZ + 0.011], [0.037, beltY - 0.056, frontZ + 0.01]],
  ], 0.0035), LEATHER);

  const clothColour = (x: number, y: number): number => {
    const dirty = Math.max(0, 1 - (y - 0.1) / 0.065) * 0.48;
    const fold = Math.sin(x * 85) * 0.1;
    return shade(tone(banner, 0x7a6b4f, dirty), 1 + fold);
  };
  const strip = (legName: "legL" | "legR", x0: number, x1: number, drop0: number, drop1: number, zOff: number): void => {
    const cols = Array.from({ length: 9 }, (_, i) => x0 + (x1 - x0) * (i / 8));
    const rows: V3[][] = Array.from({ length: 9 }, (_, j) => {
      const t = j / 8;
      return cols.map((x, i) => {
        const u = i / 8;
        const drop = drop0 * (1 - u) + drop1 * u - Math.sin(u * Math.PI) * 0.016;
        const y = beltY - 0.002 - t * drop;
        const z = 0.049 - Math.abs(x) * 0.12 + t * (0.018 + zOff) + Math.sin(u * Math.PI * 3) * 0.004 * t;
        return [x * (1 + t * 0.08), y, z] as V3;
      });
    });
    k.follow(legName, (_x, y) => Math.min(1, Math.max(0, (beltY - y) / 0.09)) * 0.65, () => {
      k.add(sheet(rows.reverse() as V3[][], 0.0035), clothColour);
    });
  };
  strip("legR", -0.041, 0.01, 0.128, 0.104, 0.003);
  strip("legL", -0.006, 0.042, 0.096, 0.132, 0.0005);
  const backCols = Array.from({ length: 7 }, (_, i) => -0.028 + 0.056 * (i / 6));
  const backRows: V3[][] = Array.from({ length: 6 }, (_, j) => {
    const t = j / 5;
    return backCols.map((x, i) => [x * (1 + t * 0.05), beltY - 0.004 - t * (0.088 - Math.sin((i / 6) * Math.PI) * 0.018), -0.046 - t * 0.012 - (1 - Math.abs(x) / 0.028) * 0.004] as V3);
  });
  k.add(sheet(backRows, 0.0035), clothColour);
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.026 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(sweep([
      { at: [c * 0.48, -0.15, d * 0.48], w: 0.46, h: 0.34 },
      { at: [c * 0.16, 0, d * 0.16], w: 0.68, h: 0.38 },
    ], { sides: 18, ends: [0.14, 0.1], side: [0, 1, 0] }), OLD);

    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1].map((t, idx): Ring => {
        const e = wrist + a + (b - a) * t;
        const knuckle = idx === 2 || idx === 4 ? 1.24 : 0.9;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) * knuckle };
      });
      k.add(sweep(pts, { sides: 16, ends: ["open", w * 0.42], side: [0, 1, 0] }), (_x, _y, z) => (z > 0.15 ? BONE : OLD));
    };
    [-0.68, -0.24, 0.2, 0.62].forEach((y, i) => finger(y, 0.62, 3.9 - Math.abs(i - 1.5) * 0.14, 0.86, 0.19));
    finger(0.56, -0.35, -2.05, 0.92, 0.2, 0.14);
  });
}

function buildFoot(k: Kit, _m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  const tibA: V3 = [knee[0] - side * 0.004, knee[1], knee[2] + 0.002];
  const tibB: V3 = [x - side * 0.003, y - 0.012, z + 0.002];
  longBone(k, tibA, tibB, { shaft: 0.0095, endA: 0.0175, endB: 0.013, sides: 24, bow: [0, 0, 0.004] });

  const fibA: V3 = [knee[0] + side * 0.013, knee[1] - 0.01, knee[2] - 0.005];
  const fibB: V3 = [x + side * 0.011, y - 0.01, z - 0.004];
  longBone(k, fibA, fibB, { shaft: 0.0048, endA: 0.0075, endB: 0.0075, sides: 18, bow: [side * 0.002, 0, -0.002] });

  k.group({ x, z, ry: side * 0.25 }, () => {
    k.add(sweep([
      { at: [0, 0.016, -0.032], w: 0.014, h: 0.015 },
      { at: [0, 0.022, -0.004], w: 0.018, h: 0.016 },
      { at: [0, 0.017, 0.02], w: 0.022, h: 0.012 },
    ], { sides: 22, ends: [0.005, 0.004] }), OLD);
    for (let i = -2; i <= 2; i++) {
      const tx = i * 0.0095;
      const len = 0.068 - Math.abs(i) * 0.0045;
      k.add(sweep([
        { at: [tx * 0.65, 0.014, 0.014], w: 0.0045, h: 0.0042 },
        { at: [tx * 0.78, 0.0115, 0.028], w: 0.0048, h: 0.0042 },
        { at: [tx * 0.88, 0.0095, 0.042], w: 0.0048, h: 0.0042 },
        { at: [tx * 0.95, 0.0075, 0.055], w: 0.0042, h: 0.0038 },
        { at: [tx, 0.0055, len], w: 0.0036, h: 0.0034 },
      ], { sides: 16, ends: ["open", 0.0025] }), (_px, _py, pz) => (pz > 0.04 ? BONE : OLD));
    }
  });
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.3, rz: 0.16 }, () => {
    const rings: readonly [y: number, halfW: number, halfThick: number, offX: number][] = [
      [0.04, 0.024, 0.0068, 0],
      [0.075, 0.0245, 0.0068, 0],
      [0.114, 0.025, 0.0068, 0],
      [0.132, 0.0155, 0.0055, -0.007],
      [0.15, 0.0255, 0.0068, 0],
      [0.174, 0.026, 0.0068, 0],
      [0.19, 0.0155, 0.0055, 0.007],
      [0.208, 0.026, 0.0068, 0],
      [0.238, 0.0265, 0.0064, 0],
      [0.252, 0.016, 0.0052, -0.007],
      [0.268, 0.0255, 0.0062, 0],
      [0.295, 0.024, 0.0056, -0.001],
      [0.322, 0.016, 0.0046, -0.006],
      [0.345, 0.003, 0.002, -0.004],
    ];
    const bladeRings: Ring[] = rings.map(([y, w, h, ox]) => ({ at: [ox, y, 0], w, h }));
    const blade = sweep(bladeRings, { sides: 8, ends: ["open", 0.002], turn: 0 });
    const bp = blade.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < rings.length - 1; j++) {
      const y = rings[j]![0];
      const inFuller = y > 0.06 && y < 0.27;
      for (const idx of [2, 6]) {
        const kIdx = j * 8 + idx;
        bp.setZ(kIdx, bp.getZ(kIdx) * (inFuller ? 0.55 : 0.92));
      }
      for (const idx of [1, 3, 5, 7]) {
        const kIdx = j * 8 + idx;
        bp.setX(kIdx, rings[j]![3] + (bp.getX(kIdx) - rings[j]![3]) * 0.65);
        bp.setZ(kIdx, bp.getZ(kIdx) * 1.15);
      }
    }
    blade.computeVertexNormals();
    k.add(blade, (x, y) => {
      const nearNotch = Math.abs(y - 0.132) < 0.0085 || Math.abs(y - 0.19) < 0.0085 || Math.abs(y - 0.252) < 0.0085;
      const onNotchSide = (y < 0.16 && x > 0.006) || (y >= 0.16 && y < 0.22 && x < -0.006) || (y >= 0.22 && x > 0.006);
      const nearHilt = y < 0.056 && Math.abs(x) < 0.013;
      if ((nearNotch && onNotchSide) || nearHilt) return RUST;
      const edge = Math.abs(x) > 0.0125;
      if (!edge && y < 0.265) return Math.sin(y * 65 + x * 40) > 0.72 ? RUST : 0x7e8894;
      return Math.sin(y * 85 - x * 60) > 0.86 ? RUST : STEEL_WORN;
    }, { shine: 0.78, facet: true });

    k.add(sweep(smooth([
      { at: [-0.054, 0.031, 0], w: 0.0085, h: 0.009 },
      { at: [-0.025, 0.037, 0], w: 0.0095, h: 0.01 },
      { at: [0, 0.04, 0], w: 0.013, h: 0.012 },
      { at: [0.025, 0.037, 0], w: 0.0095, h: 0.01 },
      { at: [0.054, 0.043, 0], w: 0.0085, h: 0.009 },
    ], 16), { sides: 18, ends: [0.003, 0.003], side: [0, 0, 1] }), (_x, y) => (y > 0.039 ? RUST : IRON), { shine: 0.6 });

    k.add(lathe(Array.from({ length: 16 }, (_, i) => [i % 2 ? 0.013 : 0.0105, -0.04 + i * 0.005] as const), 24, { ends: ["open", "open"] }), (_x, y) => (Math.round((y + 0.04) / 0.005) % 2 ? DARK_LEATHER : LEATHER));
    k.add(lathe([[0.008, -0.008], [0.018, -0.004], [0.018, 0.004], [0.008, 0.008]], 28), IRON, { y: -0.048, rx: Math.PI / 2, shine: 0.6 });
    k.add(shape.gem(0.006), STEEL_WORN, { y: -0.058, shine: 0.65 });
  });
}

function buildShield(k: Kit, f: Fit): void {
  strapped(k, f, 0.42, -0.3, () => {
    const bite: Record<number, number> = { 1: 0.8, 2: 0.42, 3: 0.62, 4: 0.36, 5: 0.86 };
    const count = 90;
    const edge = oval(0.118, 0.118, count).map(([x, y], i): [number, number] => {
      const idx = i / 6;
      const a = Math.floor(idx);
      const b = (a + 1) % 15;
      const frac = idx - a;
      const r = (bite[a] ?? 1) * (1 - frac) + (bite[b] ?? 1) * frac;
      return [x * r, y * r];
    });
    const bulge = (x: number, y: number): number => 0.035 * (1 - (x * x + y * y) / (0.118 * 0.118));
    const frontShells = [1, 0.9, 0.8, 0.68, 0.54, 0.38, 0.2, 0.02].map((s) => [...edge, edge[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) + 0.006]));
    const backShells = [0.02, 0.28, 0.52, 0.72, 0.88, 0.99].map((s) => [...edge, edge[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) - 0.004]));

    k.add(sheet(frontShells, 0.004), (x, y) => {
      const plank = Math.floor(x / 0.032 + 5) % 2 ? 0.96 : 1.1;
      const nearBite = x > 0.024 && y > 0.024 && Math.hypot(x, y) > 0.052;
      if (nearBite && Math.sin(x * 160 + y * 90) > 0.35) return shade(WOOD, plank);
      return shade(f.banner, plank);
    }, { crisp: true });
    k.add(sheet(backShells.reverse(), 0), (x, y) => {
      const plank = Math.floor(x / 0.032 + 5) % 2 ? 0.9 : 1.05;
      if (Math.hypot(x, y) > 0.068) return shade(f.banner, plank * 0.95);
      return shade(WOOD, plank);
    }, { crisp: true });

    for (const [bx, by, w, len] of [[0.034, 0.056, 0.009, 0.013], [0.056, 0.043, 0.008, 0.011], [0.075, 0.032, 0.007, 0.009]] as const) {
      k.add(sheet([
        [[bx - w, by, bulge(bx - w, by) + 0.003], [bx + w, by, bulge(bx + w, by) + 0.003]],
        [[bx - w * 0.4, by + len * 0.65, bulge(bx, by + len) + 0.001], [bx + w * 0.5, by + len * 0.55, bulge(bx, by + len) + 0.001]],
        [[bx, by + len, bulge(bx, by + len)], [bx + w * 0.15, by + len * 0.95, bulge(bx, by + len)]],
      ], 0.004), shade(WOOD, 1.05));
    }

    const intactStart = 36;
    const intactCount = 63;
    const rimPts = Array.from({ length: intactCount }, (_, i) => edge[(intactStart + i) % count]!);
    k.add(sweep(rimPts.map(([x, y]) => ({ at: [x * 1.01, y * 1.01, bulge(x, y) + 0.001] as V3, w: 0.0048, h: 0.006 })), { sides: 16, ends: [0, 0], side: [0, 0, 1] }), RUST, { shine: 0.35 });
    rimPts.forEach(([x, y], i) => {
      if (i % 5 === 2) k.add(new SphereGeometry(0.004, 12, 8), shade(RUST, 0.78), { x: x * 0.95, y: y * 0.95, z: bulge(x, y) + 0.0085, shine: 0.42 });
    });

    k.add(lathe([[0.041, 0], [0.039, 0.005], [0.03, 0.009], [0.022, 0.02], [0.006, 0.025]], 36, { ends: ["open", 0.004] }), (_x, y) => (y > 0.014 ? STEEL_WORN : RUST), { z: 0.024, rx: Math.PI / 2, shine: 0.45 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.add(shape.gem(0.0034), shade(RUST, 0.7), { x: Math.cos(a) * 0.035, y: Math.sin(a) * 0.035, z: 0.028, shine: 0.4 });
    }
    k.add(shape.box(0.012, 0.11, 0.007), WOOD, { x: -0.052, y: -0.02, z: 0.018, rz: 0.1 });
    k.add(sweep([
      { at: [0, -0.036, 0.01], w: 0.006, h: 0.004 },
      { at: [0, 0, -0.008], w: 0.006, h: 0.004 },
      { at: [0, 0.036, 0.01], w: 0.006, h: 0.004 },
    ], { sides: 14, ends: ["open", "open"] }), DARK_LEATHER);
  });
}

function buildSkeleton(k: Kit, banner: number): void {
  const { m } = BONES;
  const dress: Dress = { tunic: banner, sleeve: BONE, cuff: BONE, ...BONES.cloth, ...BONES.wears };
  const reach = m.upper + m.fore;
  const twist = KIT.stance.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, KIT.stance.handR), L: target(1, KIT.stance.handL) };
  const hintR = turned(KIT.stance.elbowR, -twist);
  const hintL = turned(KIT.stance.elbowL, -twist);
  const left = elbow([m.shoulder.x, m.shoulder.y, 0], hands.L, m.upper, m.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  const fit: Fit = { m, banner, handR: hands.R, handL: hands.L, dress, skin: BONES.skin, foreL: seen(left.end, left.mid), shaft: seen(hands.R, hands.L), trunk: -twist * 0.3, twoHands: false };

  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? KIT.stance.feet.left : KIT.stance.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(new SphereGeometry(0.0155, 20, 14), OLD, { x: hip[0], y: hip[1], z: hip[2] });
      longBone(k, [hip[0] + side * 0.008, hip[1] - 0.003, hip[2]], mid, { shaft: 0.0115, endA: 0.0155, endB: 0.0185, sides: 26, bow: [0, 0, 0.005] });
      k.part(side > 0 ? "shinL" : "shinR", mid, () => {
        k.add(new SphereGeometry(0.0125, 20, 14), BONE, { x: mid[0], y: mid[1] + 0.002, z: mid[2] + 0.013, s: [0.95, 1.05, 0.65] });
        buildFoot(k, m, end, mid);
      });
    });
  });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: twist }, () => {
      buildBeltAndRag(k, m, banner);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.add(new SphereGeometry(0.0155, 20, 14), OLD, { x: shoulder[0], y: shoulder[1], z: shoulder[2] });
          longBone(k, shoulder, mid, { shaft: 0.0095, endA: 0.0145, endB: 0.015, sides: 26, bow: [0, 0, -0.003] });
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.add(new SphereGeometry(0.012, 18, 12), OLD, { x: mid[0], y: mid[1], z: mid[2] - 0.004 });
            longBone(k, [mid[0] - side * 0.004, mid[1], mid[2]], [end[0] - side * 0.004, end[1], end[2]], { shaft: 0.0058, endA: 0.0095, endB: 0.0085, sides: 18 });
            longBone(k, [mid[0] + side * 0.0055, mid[1], mid[2] + 0.002], [end[0] + side * 0.0055, end[1], end[2] + 0.002], { shaft: 0.0052, endA: 0.0072, endB: 0.01, sides: 18, bow: [side * 0.0025, 0, 0.002] });
            buildHand(k, m, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: m.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -twist, s: m.unit }, () => buildShield(k, fit));
      });
    });
  });
}

export const skeletons: Finished = {
  gait: KIT.gait,
  build: (k, banner) => buildSkeleton(k, banner),
};

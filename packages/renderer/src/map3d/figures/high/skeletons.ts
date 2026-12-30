// High-detail Skeletons (docs/art/high-detail.md): sculpted skull with brow scowl, sutures and molars; individual
// ribs, costal joints, spine processes and scapulae; paired forearm and shin bones; bony fingers and toes;
// bevelled notched rusty sword; and planked battle-broken shield.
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

/** A weathered long bone from `a` to `b` with flared joint condyles and a slim shaft. */
function longBone(
  k: Kit,
  a: V3,
  b: V3,
  { shaft, endA, endB, sides = 10, bow = [0, 0, 0] as V3, ends = ["open", "open"] as readonly [number | "open", number | "open"], paint }: {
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
  ], 9);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  const colour: Paint = paint ?? ((x, y, z) => {
    const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / (len * len);
    const edge = Math.min(Math.max(0, t), Math.max(0, 1 - t));
    return tone(OLD, BONE, Math.min(1, edge * 4.5));
  });
  k.add(sweep(rings, { sides, ends }), colour);
}

/** A vertebra with centrum, rear spinous process and lateral transverse processes. */
function vertebra(k: Kit, at: V3, r: number, h: number, tilt = -0.35, transverse = true): void {
  k.group({ x: at[0], y: at[1], z: at[2] }, () => {
    k.add(lathe([[r * 0.84, -h * 0.48], [r, 0], [r * 0.84, h * 0.48]], 10, { ends: ["open", "open"] }), (_x, y) => (y < 0 ? OLD : BONE));
    // Rear spinous process pointing back and slightly down.
    k.add(sweep([
      { at: [0, 0, -r * 0.55], w: r * 0.34, h: h * 0.5 },
      { at: [0, tilt * r * 0.95, -r * 1.8], w: r * 0.14, h: h * 0.25 },
    ], { sides: 5, ends: ["open", 0.002], side: [1, 0, 0] }), tone(BONE, OLD, 0.32));
    if (transverse) both((s) => k.add(sweep([
      { at: [s * r * 0.55, 0, -r * 0.3], w: r * 0.24, h: h * 0.28 },
      { at: [s * r * 1.35, -r * 0.1, -r * 0.7], w: r * 0.12, h: h * 0.16 },
    ], { sides: 4, ends: ["open", 0.001], side: [0, 1, 0] }), OLD));
  });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sculpted cranium with temporal hollows, brow curvature and cranial sutures/cracks.
    const cranium = sweep(smooth([
      { at: [0, -0.032, 0.008], w: 0.045, h: 0.049 },
      { at: [0, -0.01, 0.004], w: 0.064, h: 0.063 },
      { at: [0, 0.018, -0.002], w: 0.071, h: 0.072 },
      { at: [0, 0.048, -0.006], w: 0.064, h: 0.066 },
      { at: [0, 0.07, -0.008], w: 0.042, h: 0.046 },
    ], 12), { sides: 22, ends: ["open", 0.016] });
    const cp = cranium.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      let [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
      // Carve concave temples above the cheekbones and behind the eye orbits.
      if (z > 0.004 && y > -0.016 && y < 0.036) {
        const temple = Math.max(0, 1 - Math.abs(y - 0.01) / 0.026) * Math.max(0, 1 - Math.abs(z - 0.026) / 0.026) * Math.max(0, (Math.abs(x) - 0.042) / 0.028);
        x *= 1 - temple * 0.18;
      }
      // Subtle occipital curve at lower back of cranium.
      if (z < -0.048 && y < -0.005) z += 0.006;
      // Incise subtle coronal suture across top/sides and sagittal/lambdoid sutures at the back.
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

    // Recessed dark mouth/nasal backing inside the upper jaw.
    k.add(sweep([
      { at: [0, -0.056, 0.032], w: 0.038, h: 0.026 },
      { at: [0, -0.022, 0.026], w: 0.042, h: 0.034 },
    ], { sides: 10, ends: ["open", "open"], square: 2.5 }), SOCKET);

    // Upper jaw (maxilla) blending seamlessly up to cheek/nasal sides and arching forward to the teeth.
    k.add(sweep(smooth([
      { at: [-0.044, -0.028, 0.012], w: 0.009, h: 0.016 },
      { at: [-0.034, -0.031, 0.048], w: 0.009, h: 0.015 },
      { at: [0, -0.031, 0.066], w: 0.01, h: 0.015 },
      { at: [0.034, -0.031, 0.048], w: 0.009, h: 0.015 },
      { at: [0.044, -0.028, 0.012], w: 0.009, h: 0.016 },
    ], 11), { sides: 7, ends: ["open", "open"], side: [0, 1, 0] }), (_x, y) => (y < -0.034 ? shade(BONE, 0.96) : tone(BONE, OLD, 0.2)));

    // Sturdy mandible: angular chin, gonial jaw corners and ascending rami tucking under zygomatic arches.
    k.add(sweep(smooth([
      { at: [-0.046, -0.018, 0.006], w: 0.0065, h: 0.009 },
      { at: [-0.044, -0.065, 0.014], w: 0.009, h: 0.011 },
      { at: [-0.026, -0.074, 0.047], w: 0.0095, h: 0.012 },
      { at: [0, -0.077, 0.061], w: 0.0115, h: 0.014 },
      { at: [0.026, -0.074, 0.047], w: 0.0095, h: 0.012 },
      { at: [0.044, -0.065, 0.014], w: 0.009, h: 0.011 },
      { at: [0.046, -0.018, 0.006], w: 0.0065, h: 0.009 },
    ], 15), { sides: 8, ends: ["open", "open"], side: [0, 1, 0] }), (_x, y) => (y < -0.074 ? OLD : shade(BONE, 0.94)));

    // Sculpted upper & lower teeth (16 teeth total: chunkier incisors, pointed canines, plus molars on the sides).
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
      ], { sides: 5, ends: ["open", 0.0015] }), (_x, y) => (y > -0.039 ? OLD : 0xfff8e4));
      k.add(sweep([
        { at: [x, -0.064, z - 0.002], w: sideTooth ? 0.004 : 0.0046, h: 0.0038 },
        { at: [x - tilt * 0.01, -0.064 + (canine ? 0.0135 : 0.011), z - 0.001], w: canine ? 0.002 : 0.0038, h: 0.0025 },
      ], { sides: 5, ends: ["open", 0.0015] }), (_x, y) => (y < -0.06 ? OLD : 0xf7efd8));
    });

    // Nasal bridge and dark recessed piriform aperture with bony septum.
    k.add(sweep([
      { at: [0, 0.02, 0.067], w: 0.0075, h: 0.0055 },
      { at: [0, 0.002, 0.072], w: 0.0065, h: 0.005 },
      { at: [0, -0.009, 0.071], w: 0.0042, h: 0.004 },
    ], { sides: 6, ends: ["open", 0.002] }), BONE);
    k.add(sweep([
      { at: [0, -0.025, 0.065], w: 0.0105, h: 0.0065 },
      { at: [0, -0.01, 0.066], w: 0.0042, h: 0.005 },
    ], { sides: 4, ends: ["open", 0.001] }), SOCKET);
    k.add(shape.box(0.0025, 0.014, 0.007), OLD, { y: -0.018, z: 0.067 });

    // Both sides: deep orbital sockets, fierce angry V-shaped brow scowl, cheekbones and glowing undead eyes.
    both((s) => {
      // Deep dark eye socket cavity.
      k.add(new SphereGeometry(0.0235, 9, 6), SOCKET, { x: s * 0.029, y: 0.005, z: 0.052, s: [0.98, 1.05, 0.62] });
      // Glowing mint-green eye, larger and clearly readable from battle zoom.
      k.add(new SphereGeometry(0.0148, 9, 6), EYE_GLOW, { x: s * 0.029, y: 0.004, z: 0.0635, s: [1.05, 1.0, 0.62], glow: true });
      k.add(shape.gem(0.0065), EYE_CORE, { x: s * 0.029, y: 0.0045, z: 0.069, s: [0.95, 0.9, 0.5], glow: true });
      // Heavy fierce supraorbital brow ridge drawn low at the nasal bridge without hiding the glowing eyes.
      k.add(sweep(smooth([
        { at: [s * 0.004, 0.012, 0.072], w: 0.0065, h: 0.006 },
        { at: [s * 0.028, 0.028, 0.069], w: 0.0085, h: 0.0065 },
        { at: [s * 0.052, 0.027, 0.049], w: 0.0074, h: 0.006 },
        { at: [s * 0.058, 0.006, 0.044], w: 0.005, h: 0.0045 },
      ], 8), { sides: 7, ends: ["open", "open"], side: [0, 1, 0] }), (_x, y) => (y < 0.011 ? OLD : BONE));
      // Sculpted cheekbone (malar) and free-standing zygomatic arch back to the temporal bone.
      k.add(sweep(smooth([
        { at: [s * 0.018, -0.022, 0.063], w: 0.0085, h: 0.0095 },
        { at: [s * 0.048, -0.017, 0.048], w: 0.0085, h: 0.009 },
        { at: [s * 0.065, -0.013, 0.021], w: 0.0048, h: 0.006 },
        { at: [s * 0.062, -0.007, -0.004], w: 0.0052, h: 0.006 },
      ], 8), { sides: 7, ends: ["open", "open"], side: [0, 1, 0] }), tone(BONE, OLD, 0.22));
    });

    // Cervical vertebrae down the neck.
    for (let i = 0; i < 5; i++) vertebra(k, [0, -0.128 + i * 0.021, -0.015 + i * 0.001], 0.016 - i * 0.0008, 0.016, -0.35, true);
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  // Inner shadow cavity strictly INSIDE the ribcage (z <= 0.036, back >= -0.024) so it never pokes behind the spine/back ribs!
  k.add(sweep([
    { at: [0, 0.276, 0.004], w: 0.028, h: 0.022 },
    { at: [0, 0.312, 0.006], w: 0.052, h: 0.03 },
    { at: [0, 0.36, 0.006], w: 0.05, h: 0.028 },
  ], { sides: 10, ends: [0.004, 0.006] }), HOLLOW);

  // Thoracic & lumbar spine: 10 sculpted vertebrae from pelvis to base of neck.
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const y = 0.214 + t * 0.186;
    const z = -0.014 - Math.sin(t * Math.PI) * 0.024;
    vertebra(k, [0, y, z], 0.0165 - t * 0.0025, 0.016, -0.45, true);
  }

  // Seven pairs of smooth curved ribs wrapping cleanly from spine around the hollow core to the sternum.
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
      k.add(sweep(smooth(pts.map((at) => ({ at, w: 0.0046, h: 0.0062 })), 10), {
        sides: 8,
        ends: ["open", meetsSternum ? "open" : 0.002],
        side: [0, 1, 0],
      }), (x, _py, z) => tone(BONE, OLD, (z < 0 ? 0.38 : 0.12) + rIdx * 0.04 + (Math.abs(x) < 0.022 ? 0.25 : 0)));
    });
  });

  // Sculpted sternum (manubrium + gladiolus + xiphoid tip).
  k.add(sweep(smooth([
    { at: [0, 0.294, 0.052], w: 0.006, h: 0.004 },
    { at: [0, 0.324, 0.064], w: 0.011, h: 0.006 },
    { at: [0, 0.362, 0.058], w: 0.012, h: 0.0065 },
    { at: [0, 0.379, 0.048], w: 0.018, h: 0.007 },
  ], 7), { sides: 8, ends: [0.002, 0.003] }), (_x, y) => tone(BONE, OLD, y < 0.31 ? 0.4 : 0.1));

  // S-curved collarbones (clavicles) and sculpted shoulder blades (scapulae) on the back.
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.015, 0.382, 0.046], w: 0.009, h: 0.008 },
      { at: [s * 0.052, 0.387, 0.036], w: 0.007, h: 0.007 },
      { at: [s * 0.088, 0.385, 0.012], w: 0.007, h: 0.007 },
      { at: [s * m.shoulder.x * 1.03, 0.383, -0.002], w: 0.011, h: 0.009 },
    ], 8), { sides: 7, ends: ["open", 0.004], side: [0, 1, 0] }), BONE);

    // Scapula blade + raised spine ridge arching cleanly into the acromion at the shoulder.
    k.group({ x: s * 0.054, y: 0.344, z: -0.042, ry: -s * 0.36, rx: 0.1 }, () => {
      k.add(sheet([
        [[0, 0.034, 0], [s * 0.048, 0.034, 0.004]],
        [[-s * 0.01, 0.006, 0.002], [s * 0.036, 0.012, 0.002]],
        [[0, -0.034, 0], [s * 0.012, -0.032, 0]],
      ], 0.0065), tone(BONE, OLD, 0.28));
      k.add(sweep([
        { at: [-s * 0.006, 0.018, -0.005], w: 0.0055, h: 0.005 },
        { at: [s * 0.05, 0.036, -0.004], w: 0.008, h: 0.0065 },
      ], { sides: 6, ends: [0.002, 0.003], side: [0, 1, 0] }), BONE);
    });
  });

  // Sculpted pelvis: sacrum at the back, flared iliac hip blades on each side, and pubic arch in front.
  k.add(sweep([
    { at: [0, 0.188, -0.022], w: 0.014, h: 0.01 },
    { at: [0, 0.214, -0.02], w: 0.028, h: 0.014 },
    { at: [0, 0.232, -0.016], w: 0.034, h: 0.016 },
  ], { sides: 8, ends: [0.003, "open"] }), OLD);
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.022, 0.214, -0.018], w: 0.012, h: 0.02 },
      { at: [s * 0.058, 0.228, -0.004], w: 0.011, h: 0.026 },
      { at: [s * 0.066, 0.226, 0.022], w: 0.01, h: 0.022 },
      { at: [s * 0.048, 0.204, 0.026], w: 0.011, h: 0.014 },
    ], 8), { sides: 8, ends: ["open", 0.004], side: [0, 1, 0] }), (_x, y) => tone(OLD, BONE, (y - 0.195) * 18));
    k.add(sweep([
      { at: [s * 0.046, 0.198, 0.012], w: 0.008 },
      { at: [s * 0.018, 0.192, 0.026], w: 0.008 },
      { at: [0, 0.194, 0.028], w: 0.009 },
    ], { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), OLD);
  });
}

function buildBeltAndRag(k: Kit, m: Measures, banner: number): void {
  const beltY = m.waist.y - 0.012;
  const s: V3 = [0.068, 1, 0.049];
  // Leather belt with bevelled edges.
  k.add(lathe([[0.96, -0.014], [1.04, -0.011], [1.04, 0.011], [0.96, 0.014]], 20, { square: 2.3, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.009 ? shade(DARK_LEATHER, 0.8) : DARK_LEATHER), { y: beltY, s, ry: 0.08 });
  // Worn iron open-frame belt buckle + studs.
  const frontZ = s[2] * 1.05;
  for (const [w, h, x, y] of [[0.032, 0.0055, 0, 0.014], [0.032, 0.0055, 0, -0.014], [0.0055, 0.028, 0.014, 0], [0.0055, 0.028, -0.014, 0], [0.016, 0.0035, 0.005, 0]] as const) {
    k.add(shape.box(w, h, 0.006), IRON, { x, y: beltY + y, z: frontZ, shine: 0.55 });
  }
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    if (d > 0.85 && Math.abs(c) < 0.35) continue;
    k.add(shape.gem(0.004), IRON, { x: c * s[0] * 1.05, y: beltY, z: d * s[2] * 1.05, shine: 0.5 });
  }
  // Loose frayed belt strap hanging at the hip.
  k.add(sheet([
    [[0.022, beltY + 0.004, frontZ - 0.002], [0.035, beltY + 0.004, frontZ - 0.004]],
    [[0.026, beltY - 0.032, frontZ + 0.004], [0.038, beltY - 0.03, frontZ + 0.001]],
    [[0.028, beltY - 0.06, frontZ + 0.012], [0.037, beltY - 0.056, frontZ + 0.01]],
  ], 0.0035), LEATHER);

  // Tattered layered burial rag in weathered owner's banner colour, darker/dirtied toward frayed hem.
  const clothColour = (x: number, y: number): number => {
    const dirty = Math.max(0, 1 - (y - 0.1) / 0.065) * 0.48;
    const fold = Math.sin(x * 85) * 0.1;
    return shade(tone(banner, 0x7a6b4f, dirty), 1 + fold);
  };
  const strip = (legName: "legL" | "legR", x0: number, x1: number, drop0: number, drop1: number, zOff: number): void => {
    const cols = [x0, (x0 + x1) * 0.5, x1];
    const rows: V3[][] = [
      cols.map((x, i) => [x, beltY - 0.002, 0.049 - Math.abs(x) * 0.12 + (i === 1 ? 0.004 : 0)] as V3),
      cols.map((x, i) => [x * 1.08, beltY - 0.045, 0.059 + zOff + (i === 1 ? 0.007 : 0)] as V3),
      cols.map((x, i) => [x * 1.12, beltY - 0.086, 0.064 + zOff + (i === 1 ? 0.008 : -0.002)] as V3),
      cols.map((x, i) => [x * 1.06, beltY - (i === 0 ? drop0 : i === 2 ? drop1 : (drop0 + drop1) * 0.42), 0.066 + zOff + (i === 1 ? 0.006 : 0)] as V3),
    ];
    k.follow(legName, (_x, y) => Math.min(1, Math.max(0, (beltY - y) / 0.09)) * 0.65, () => {
      k.add(sheet(rows.reverse() as V3[][], 0.0035), clothColour);
    });
  };
  strip("legR", -0.041, 0.01, 0.128, 0.104, 0.003);
  strip("legL", -0.006, 0.042, 0.096, 0.132, 0.0005);
  // Smaller back tatter.
  k.add(sheet([
    [[-0.028, beltY - 0.004, -0.046], [0, beltY - 0.004, -0.05], [0.028, beltY - 0.004, -0.046]],
    [[-0.032, beltY - 0.045, -0.052], [0, beltY - 0.045, -0.057], [0.032, beltY - 0.045, -0.052]],
    [[-0.024, beltY - 0.09, -0.056], [0.002, beltY - 0.072, -0.06], [0.026, beltY - 0.096, -0.056]],
  ], 0.0035), clothColour);
}

/** Skeletal hand: carpals, 4 dorsal metacarpal bones, 4 articulated bony fingers with knuckles and thumb. */
function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.026 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    // Wrist carpals.
    k.add(sweep([
      { at: [c * 0.48, -0.15, d * 0.48], w: 0.46, h: 0.34 },
      { at: [c * 0.16, 0, d * 0.16], w: 0.68, h: 0.38 },
    ], { sides: 7, ends: [0.14, 0.1], side: [0, 1, 0] }), OLD);

    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.28, 0.62, 1].map((t, idx): Ring => {
        const e = wrist + a + (b - a) * t;
        const knuckle = idx === 1 || idx === 2 ? 1.24 : 0.9;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) * knuckle };
      });
      k.add(sweep(pts, { sides: 6, ends: ["open", w * 0.42], side: [0, 1, 0] }), (_x, _y, z) => (z > 0.15 ? BONE : OLD));
    };
    [-0.68, -0.24, 0.2, 0.62].forEach((y, i) => finger(y, 0.62, 3.9 - Math.abs(i - 1.5) * 0.14, 0.86, 0.19));
    finger(0.56, -0.35, -2.05, 0.92, 0.2, 0.14);
  });
}

/** Skeletal shin (tibia + fibula) and skeletal foot with calcaneus and 5 bony toes. */
function buildFoot(k: Kit, _m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  // Tibia (stout inner shinbone) and Fibula (slender outer bone) with a clear gap between them.
  const tibA: V3 = [knee[0] - side * 0.004, knee[1], knee[2] + 0.002];
  const tibB: V3 = [x - side * 0.003, y - 0.012, z + 0.002];
  longBone(k, tibA, tibB, { shaft: 0.0095, endA: 0.0175, endB: 0.013, sides: 9, bow: [0, 0, 0.004] });

  const fibA: V3 = [knee[0] + side * 0.013, knee[1] - 0.01, knee[2] - 0.005];
  const fibB: V3 = [x + side * 0.011, y - 0.01, z - 0.004];
  longBone(k, fibA, fibB, { shaft: 0.0048, endA: 0.0075, endB: 0.0075, sides: 7, bow: [side * 0.002, 0, -0.002] });

  // Tarsals, heel bone (calcaneus) and 5 bony toes resting at y = 0.
  k.group({ x, z, ry: side * 0.25 }, () => {
    k.add(sweep([
      { at: [0, 0.016, -0.032], w: 0.014, h: 0.015 },
      { at: [0, 0.022, -0.004], w: 0.018, h: 0.016 },
      { at: [0, 0.017, 0.02], w: 0.022, h: 0.012 },
    ], { sides: 8, ends: [0.005, 0.004] }), OLD);
    for (let i = -2; i <= 2; i++) {
      const tx = i * 0.0095;
      const len = 0.068 - Math.abs(i) * 0.0045;
      k.add(sweep([
        { at: [tx * 0.65, 0.014, 0.014], w: 0.0045, h: 0.0042 },
        { at: [tx * 0.88, 0.0095, 0.042], w: 0.0048, h: 0.0042 },
        { at: [tx, 0.0055, len], w: 0.0036, h: 0.0034 },
      ], { sides: 6, ends: ["open", 0.0025] }), (_px, _py, pz) => (pz > 0.04 ? BONE : OLD));
    }
  });
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.3, rz: 0.16 }, () => {
    // Double-edged bevelled blade with central fuller groove, crisp battle notches and broken slanted tip.
    const rings: readonly [y: number, halfW: number, halfThick: number, offX: number][] = [
      [0.04, 0.024, 0.0068, 0],
      [0.114, 0.025, 0.0068, 0],
      [0.132, 0.0155, 0.0055, -0.007], // notch on +x edge
      [0.15, 0.0255, 0.0068, 0],
      [0.174, 0.026, 0.0068, 0],
      [0.19, 0.0155, 0.0055, 0.007], // notch on -x edge
      [0.208, 0.026, 0.0068, 0],
      [0.238, 0.0265, 0.0064, 0],
      [0.252, 0.016, 0.0052, -0.007], // second notch on +x edge
      [0.268, 0.0255, 0.0062, 0],
      [0.295, 0.024, 0.0056, -0.001],
      [0.322, 0.016, 0.0046, -0.006],
      [0.345, 0.003, 0.002, -0.004], // broken slanted tip
    ];
    // Build 8-sided blade with recessed central fuller groove (i=2,6), raised fuller shoulders (i=1,3,5,7), and sharp edges (i=0,4).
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
      // Bare grey steel blade with darker fuller groove and rust spots only inside notches and near the guard.
      const nearNotch = Math.abs(y - 0.132) < 0.0085 || Math.abs(y - 0.19) < 0.0085 || Math.abs(y - 0.252) < 0.0085;
      const onNotchSide = (y < 0.16 && x > 0.006) || (y >= 0.16 && y < 0.22 && x < -0.006) || (y >= 0.22 && x > 0.006);
      const nearHilt = y < 0.056 && Math.abs(x) < 0.013;
      if ((nearNotch && onNotchSide) || nearHilt) return RUST;
      const edge = Math.abs(x) > 0.0125;
      if (!edge && y < 0.265) return Math.sin(y * 65 + x * 40) > 0.72 ? RUST : 0x7e8894;
      return Math.sin(y * 85 - x * 60) > 0.86 ? RUST : STEEL_WORN;
    }, { shine: 0.78, facet: true });

    // Forged worn-iron crossguard with drooped tips and fuller collar.
    k.add(sweep([
      { at: [-0.054, 0.031, 0], w: 0.0085, h: 0.009 },
      { at: [-0.025, 0.037, 0], w: 0.0095, h: 0.01 },
      { at: [0, 0.04, 0], w: 0.013, h: 0.012 },
      { at: [0.025, 0.037, 0], w: 0.0095, h: 0.01 },
      { at: [0.054, 0.043, 0], w: 0.0085, h: 0.009 },
    ], { sides: 6, ends: [0.003, 0.003], side: [0, 0, 1] }), (_x, y) => (y > 0.039 ? RUST : IRON), { shine: 0.6 });

    // Cord-bound worn leather grip and worn iron faceted pommel.
    k.add(lathe(Array.from({ length: 8 }, (_, i) => [i % 2 ? 0.013 : 0.0105, -0.04 + i * 0.01] as const), 8, { ends: ["open", "open"] }), (_x, y) => (Math.round((y + 0.04) / 0.01) % 2 ? DARK_LEATHER : LEATHER));
    k.add(lathe([[0.008, -0.008], [0.018, -0.004], [0.018, 0.004], [0.008, 0.008]], 8), IRON, { y: -0.048, rx: Math.PI / 2, shine: 0.6 });
    k.add(shape.gem(0.006), STEEL_WORN, { y: -0.058, shine: 0.65 });
  });
}

function buildShield(k: Kit, f: Fit): void {
  strapped(k, f, 0.42, -0.3, () => {
    const bite: Record<number, number> = { 1: 0.8, 2: 0.42, 3: 0.62, 4: 0.36, 5: 0.86 };
    const count = 30;
    const edge = oval(0.118, 0.118, count).map(([x, y], i): [number, number] => {
      const idx = i / 2;
      const a = Math.floor(idx);
      const b = (a + 1) % 15;
      const frac = idx - a;
      const r = (bite[a] ?? 1) * (1 - frac) + (bite[b] ?? 1) * frac;
      return [x * r, y * r];
    });
    const bulge = (x: number, y: number): number => 0.035 * (1 - (x * x + y * y) / (0.118 * 0.118));
    const frontShells = [1, 0.82, 0.54, 0.02].map((s) => [...edge, edge[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) + 0.006]));
    const backShells = [0.02, 0.52, 0.7, 0.99].map((s) => [...edge, edge[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) - 0.004]));

    // Painted front planks in bright owner banner colour (chipped near broken bite) and wooden inner planks with wide owner-colour inner rim.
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

    // Flat splintered plank ends along the broken edge (subtle, pale wood, flush with shield curve).
    for (const [bx, by, w, len] of [[0.034, 0.056, 0.009, 0.013], [0.056, 0.043, 0.008, 0.011], [0.075, 0.032, 0.007, 0.009]] as const) {
      k.add(sheet([
        [[bx - w, by, bulge(bx - w, by) + 0.003], [bx + w, by, bulge(bx + w, by) + 0.003]],
        [[bx - w * 0.4, by + len * 0.65, bulge(bx, by + len) + 0.001], [bx + w * 0.5, by + len * 0.55, bulge(bx, by + len) + 0.001]],
        [[bx, by + len, bulge(bx, by + len)], [bx + w * 0.15, by + len * 0.95, bulge(bx, by + len)]],
      ], 0.004), shade(WOOD, 1.05));
    }

    // Slimmer rusted iron rim along the intact arc + dome rivets, leaving the painted shield rim visible.
    const intactStart = 12;
    const intactCount = 21;
    const rimPts = Array.from({ length: intactCount }, (_, i) => edge[(intactStart + i) % count]!);
    k.add(sweep(rimPts.map(([x, y]) => ({ at: [x * 1.01, y * 1.01, bulge(x, y) + 0.001] as V3, w: 0.0048, h: 0.006 })), { sides: 6, ends: [0, 0], side: [0, 0, 1] }), RUST, { shine: 0.35 });
    rimPts.forEach(([x, y], i) => {
      if (i % 2 === 1) k.add(new SphereGeometry(0.004, 6, 4), shade(RUST, 0.78), { x: x * 0.95, y: y * 0.95, z: bulge(x, y) + 0.0085, shine: 0.42 });
    });

    // Dented rusted central boss with rivets around its flange.
    k.add(lathe([[0.041, 0], [0.039, 0.005], [0.03, 0.009], [0.022, 0.02], [0.006, 0.025]], 12, { ends: ["open", 0.004] }), (_x, y) => (y > 0.014 ? STEEL_WORN : RUST), { z: 0.024, rx: Math.PI / 2, shine: 0.45 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.add(shape.gem(0.0038), shade(RUST, 0.7), { x: Math.cos(a) * 0.035, y: Math.sin(a) * 0.035, z: 0.028, shine: 0.4 });
    }
    // Wooden cross-brace and inner leather handle grip.
    k.add(shape.box(0.012, 0.11, 0.007), WOOD, { x: -0.052, y: -0.02, z: 0.018, rz: 0.1 });
    k.add(sweep([
      { at: [0, -0.036, 0.01], w: 0.006, h: 0.004 },
      { at: [0, 0, -0.008], w: 0.006, h: 0.004 },
      { at: [0, 0.036, 0.01], w: 0.006, h: 0.004 },
    ], { sides: 5, ends: ["open", "open"] }), DARK_LEATHER);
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

  // Legs first (right then left, matching soldier.ts `both((side) => leg(...))`).
  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? KIT.stance.feet.left : KIT.stance.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(new SphereGeometry(0.0155, 8, 6), OLD, { x: hip[0], y: hip[1], z: hip[2] });
      longBone(k, [hip[0] + side * 0.008, hip[1] - 0.003, hip[2]], mid, { shaft: 0.0115, endA: 0.0155, endB: 0.0185, sides: 10, bow: [0, 0, 0.005] });
      k.part(side > 0 ? "shinL" : "shinR", mid, () => {
        k.add(new SphereGeometry(0.0125, 8, 6), BONE, { x: mid[0], y: mid[1] + 0.002, z: mid[2] + 0.013, s: [0.95, 1.05, 0.65] });
        buildFoot(k, m, end, mid);
      });
    });
  });

  // Upper body: chest -> head, armR -> foreR -> weapon, armL -> foreL.
  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: twist }, () => {
      buildBeltAndRag(k, m, banner);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.add(new SphereGeometry(0.0155, 8, 6), OLD, { x: shoulder[0], y: shoulder[1], z: shoulder[2] });
          longBone(k, shoulder, mid, { shaft: 0.0095, endA: 0.0145, endB: 0.015, sides: 10, bow: [0, 0, -0.003] });
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.add(new SphereGeometry(0.012, 7, 5), OLD, { x: mid[0], y: mid[1], z: mid[2] - 0.004 });
            longBone(k, [mid[0] - side * 0.004, mid[1], mid[2]], [end[0] - side * 0.004, end[1], end[2]], { shaft: 0.0058, endA: 0.0095, endB: 0.0085, sides: 7 });
            longBone(k, [mid[0] + side * 0.0055, mid[1], mid[2] + 0.002], [end[0] + side * 0.0055, end[1], end[2] + 0.002], { shaft: 0.0052, endA: 0.0072, endB: 0.01, sides: 7, bow: [side * 0.0025, 0, 0.002] });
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

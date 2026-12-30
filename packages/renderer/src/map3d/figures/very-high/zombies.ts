// Very-high-detail Zombies: gaunt corpse with tilted head, high-subdivision exposed skull patch,
// hanging open jaw and crooked teeth, large uneven glowing eyes, stringy curved hair strands, folded
// 68-col tattered banner tunic with gaping ribcage wound and flush back spine tear, attached ragged sleeves with
// exposed forearm sinew/bone, mismatched split-toe boot and bare 5-toed foot, and jointed decaying hands.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { inHead, mix, neck } from "../body";
import { tint } from "../fiends";
import type { Finished } from "../finished";
import { tone } from "../pelt";
import { both, type Measures, shade, withLeg } from "../soldier";

const SKIN = 0xa3c281;
const SORE = 0x6d8a5c;
const WOUND = 0x5c2428;
const BONE = 0xeee3c4;
const HAIR = 0x6b5d4c;
const TROUSERS = 0xa08a66;
const BELT = 0x5d4a3a;
const BOOT = 0x98795a;

const M: Measures = {
  unit: 1.04,
  hip: { x: 0.052, y: 0.205 },
  thigh: 0.09,
  shin: 0.083,
  shoulder: { x: 0.112, y: 0.368, z: 0.022 },
  upper: 0.1,
  fore: 0.104,
  head: { y: 0.462, z: 0.056, r: 0.08 },
  chest: { y: 0.32, w: 0.098, h: 0.074 },
  waist: { y: 0.238, w: 0.08, h: 0.062 },
  arm: 1,
  leg: 1,
  lean: 0.022,
};

const STANCE = {
  handR: [0.02, -0.22, 0.94] as V3,
  handL: [0.02, 0.04, 0.96] as V3,
  elbowR: [-0.6, -1, 0] as V3,
  elbowL: [0.6, -1, 0] as V3,
  feet: { left: 0.05, right: -0.055 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function folds(g: ReturnType<typeof sweep>, n: number, deep: (y: number) => number) {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.6) - 0.3);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

function halves(g: ReturnType<typeof sweep>): readonly [ReturnType<typeof sweep>, ReturnType<typeof sweep>] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1) => {
    const [pts, nms]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        pts.push(p.getX(j), p.getY(j), p.getZ(j));
        nms.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new (g.constructor as typeof import("three").BufferGeometry)()
      .setAttribute("position", new BufferAttribute(new Float32Array(pts), 3))
      .setAttribute("normal", new BufferAttribute(new Float32Array(nms), 3));
  };
  const out = [half(1), half(-1)] as const;
  flat.dispose();
  return out;
}

function buildHead(k: Kit): void {
  inHead(k, M, () => {
    k.group({ rx: 0.35, y: -0.01 }, () => {
      neck(k, SKIN, 0.03);
      both((s) => k.add(sweep([
        { at: [s * 0.016, -0.11, 0.004], w: 0.0055 },
        { at: [s * 0.024, -0.05, 0.002], w: 0.0048 },
      ], { sides: 14, ends: ["open", "open"] }), SORE));
      k.add(sweep([
        { at: [0, -0.115, -0.018], w: 0.008 },
        { at: [0, -0.05, -0.014], w: 0.007 },
      ], { sides: 14, ends: ["open", "open"] }), BONE);
    });

    k.group({ rz: -0.3, rx: 0.12, ry: 0.1 }, () => {
      // High-detail decaying skull with sunken cheeks and exposed skull patch on left temple.
      const cranium = sweep(smooth([
        { at: [0, -0.082, 0.016], w: 0.024, h: 0.02 },
        { at: [0, -0.064, 0.01], w: 0.046, h: 0.044 },
        { at: [0, -0.026, 0.004], w: 0.062, h: 0.062 },
        { at: [0, 0.02, 0], w: 0.067, h: 0.066 },
        { at: [0, 0.058, -0.004], w: 0.052, h: 0.054 },
      ], 64), { sides: 84, ends: [0.006, 0.016] });
      const cp = cranium.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
        if (z > 0.015 && y < -0.01 && y > -0.055 && Math.abs(x) > 0.03) cp.setX(i, x * 0.87);
        if (x > 0.014 && x < 0.048 && y > 0.028 && y < 0.06 && z > 0.015) {
          cp.setXYZ(i, x * 0.96, y, z * 0.96);
        }
      }
      cranium.computeVertexNormals();
      k.add(cranium, (x, y, z) => {
        const patch = x > 0.016 && x < 0.048 && y > 0.028 && y < 0.06 && z > 0.022;
        if (patch) return Math.hypot(x - 0.032, y - 0.044) < 0.013 ? BONE : WOUND;
        return tint(y > 0.025 && x > 0.01 && z < 0.05 ? SORE : SKIN, SORE, Math.sin(x * 70 + 1) * Math.cos(y * 55 + z * 40) * 0.8 - (y + 0.03) * 3);
      });

      // Open jaw, bruised gums, protruding tongue and 10 crooked teeth.
      k.add(sweep(smooth([
        { at: [0, -0.072, 0.05], w: 0.027, h: 0.015 },
        { at: [0, -0.035, 0.054], w: 0.03, h: 0.015 },
      ], 8), { sides: 28, ends: [0.004, 0.004] }), 0x3a1a1c);
      k.add(sweep(smooth([
        { at: [0, -0.094, 0.046], w: 0.023, h: 0.018 },
        { at: [0, -0.074, 0.048], w: 0.035, h: 0.027 },
      ], 8), { sides: 28, ends: [0.005, 0] }), shade(SKIN, 0.92));
      k.add(sweep(smooth([
        { at: [0.002, -0.068, 0.05], w: 0.014, h: 0.005 },
        { at: [0.004, -0.074, 0.07], w: 0.011, h: 0.004 },
      ], 6), { sides: 16, ends: ["open", 0.003] }), 0x9c4c52);
      for (const [x, y, h, w, up] of [
        [-0.022, -0.039, 0.01, 0.0042, -1],
        [-0.012, -0.038, 0.012, 0.0046, -1],
        [-0.001, -0.039, 0.013, 0.0048, -1],
        [0.011, -0.037, 0.01, 0.0042, -1],
        [0.021, -0.039, 0.012, 0.0046, -1],
        [-0.018, -0.07, 0.01, 0.0042, 1],
        [-0.006, -0.071, 0.009, 0.004, 1],
        [0.006, -0.07, 0.011, 0.0044, 1],
        [0.018, -0.071, 0.01, 0.004, 1],
      ] as const) {
        k.add(sweep([
          { at: [x, y, 0.068 - x * x * 12], w, h: w * 0.8 },
          { at: [x * 1.04, y + up * h, 0.068 - x * x * 12], w: w * 0.65, h: w * 0.55 },
        ], { sides: 14, ends: ["open", 0.0015] }), 0xf0e8c8);
      }

      // Crooked decayed nose with exposed nostrils.
      k.add(sweep(smooth([
        { at: [0, 0.006, 0.066], w: 0.0085, h: 0.0065 },
        { at: [0.002, -0.018, 0.074], w: 0.0125, h: 0.0085 },
      ], 8), { sides: 18, ends: ["open", 0.003] }), shade(SKIN, 0.86));
      both((s) => k.add(new SphereGeometry(0.004, 10, 7), 0x2c221e, { x: s * 0.006, y: -0.022, z: 0.075 }));

      // Dark sunken eye rings, large uneven glowing eyes and asymmetric ears.
      both((s) => {
        k.add(new SphereGeometry(0.0245, 22, 16), 0x4c5f48, { x: s * 0.029, y: 0.01, z: 0.054, s: [1.02, 1.02, 0.52] });
        const eyeR = s > 0 ? 0.0168 : 0.0128;
        k.add(new SphereGeometry(eyeR, 20, 14), 0xf7ffc4, { x: s * 0.029, y: 0.01, z: 0.0625, s: [1, 1, 0.65], glow: true });
        k.add(new SphereGeometry(0.0054, 10, 7), 0x3b4a36, { x: s * 0.029 + 0.002, y: 0.007, z: s > 0 ? 0.073 : 0.0705 });
        k.add(sweep(smooth([
          { at: [s * 0.012, 0.025, 0.066], w: 0.006 },
          { at: [s * 0.032, 0.027 + (s > 0 ? 0.003 : -0.001), 0.064], w: 0.007 },
          { at: [s * 0.05, 0.018, 0.05], w: 0.005 },
        ], 8), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), SORE);
        k.add(new SphereGeometry(0.0165, 18, 12), shade(SKIN, 0.88), { x: s * 0.066, y: -0.002, z: -0.004, s: [0.48, s > 0 ? 0.82 : 1.05, 0.8] });
      });

      // Matted hair cap on the right side with fluted ridges and flat hugging locks.
      const hairCap = sweep(smooth([
        { at: [-0.016, 0.002, -0.034], w: 0.064, h: 0.044 },
        { at: [-0.014, 0.05, -0.016], w: 0.064, h: 0.057 },
        { at: [-0.018, 0.076, -0.006], w: 0.037, h: 0.041 },
      ], 24), { sides: 48, ends: [0.012, 0.012] });
      const hp = hairCap.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < 48 * 24; i++) {
        const f = i % 2 ? 0.93 : 1.04;
        hp.setXYZ(i, hp.getX(i) * f, hp.getY(i), hp.getZ(i) * f);
      }
      hairCap.computeVertexNormals();
      k.add(hairCap, (_x, y) => (y < 0.025 ? shade(HAIR, 0.84) : HAIR));
      for (const [x, y, z, dx, dy, dz, w] of [
        [-0.062, 0.036, 0.022, -0.006, -0.078, 0.012, 0.011],
        [-0.068, 0.034, 0.002, -0.008, -0.086, 0.002, 0.012],
        [-0.067, 0.03, -0.02, -0.006, -0.088, -0.01, 0.012],
        [-0.058, 0.028, -0.042, -0.004, -0.085, -0.016, 0.012],
        [-0.044, 0.026, -0.058, -0.002, -0.082, -0.018, 0.012],
        [-0.024, 0.026, -0.068, 0, -0.086, -0.016, 0.013],
        [-0.004, 0.026, -0.07, 0.002, -0.08, -0.014, 0.012],
        [0.014, 0.028, -0.066, 0.005, -0.072, -0.012, 0.011],
        [-0.046, 0.054, 0.036, -0.006, -0.06, 0.018, 0.01],
        [-0.026, 0.06, 0.046, -0.002, -0.055, 0.02, 0.01],
        [-0.006, 0.06, 0.05, 0.004, -0.05, 0.018, 0.009],
      ] as const) {
        const len = Math.hypot(x, z) || 1;
        k.add(sweep(smooth([
          { at: [x, y, z], w, h: 0.0038 },
          { at: [x + dx * 0.55, y + dy * 0.5, z + dz * 0.55], w: w * 0.88, h: 0.0032 },
          { at: [x + dx, y + dy, z + dz], w: 0.002, h: 0.002 },
        ], 16), { sides: 14, ends: ["open", "open"], side: [-z / len, 0, x / len] }), (_px, py) => (py < y + dy * 0.5 ? HAIR : shade(HAIR, 0.82)));
      }
    });
  });
}

function buildTrunk(k: Kit, dress: { tunic: number; belt: number }, banner: number): void {
  const { waist, chest, shoulder, unit, lean = 0 } = M;
  const drop = 0.085;
  const torn = 0.032;
  const hem = waist.y - drop * unit;
  const deep = 0;
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.16, h: waist.h * 1.16 };
  const trim = shade(dress.tunic, 0.78);
  const trimmed = hem + 0.015 * unit * 0.5 + (torn * unit * 2) / 3;
  const colour: Paint = (_x, y) => (y < trimmed ? trim : dress.tunic);

  // Upper tattered tunic with high-res smooth rings + torn open collar.
  k.add(sweep(smooth([
    middle,
    { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.044 * unit, h: 0.04 * unit },
  ], 52), { sides: 80, ends: ["open", "open"], square: 2.3 }), colour, { crisp: true });

  // Fluted tattered skirt split cleanly per leg with k.follow so knees never clip.
  const g = folds(sweep(smooth([
    { at: [0, hem, 0], w: waist.w * 1.4, h: waist.h * (1.45 + deep) },
    { at: [0, hem + 0.015 * unit + torn * unit, 0], w: waist.w * 1.37, h: waist.h * (1.41 + deep) },
    { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
    { ...middle, at: [0, waist.y - 0.012 * unit, 0] },
  ], 20), { sides: 96, ends: ["open", "open"], square: 2.3 }), 8, (y) => 0.1 * Math.min(1, Math.max(0, (waist.y - 0.012 * unit - y) / (waist.y - hem))));
  const gp = g.getAttribute("position");
  for (let i = 1; i < 96; i += 2) gp.setY(i, gp.getY(i) + torn * unit);
  g.computeVertexNormals();
  halves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(M), () => k.add(half, colour, { crisp: true })));

  // Stitched leather belt with open-frame buckle, rivets and hanging loose strap.
  k.add(lathe([[1, -0.014 * unit], [1.06, -0.011 * unit], [1.06, 0.011 * unit], [1, 0.014 * unit]], 56, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] });
  const frontZ = waist.h * 1.13;
  for (const [w, h, x, y] of [[0.032, 0.0055, 0, 0.014], [0.032, 0.0055, 0, -0.014], [0.0055, 0.028, 0.014, 0], [0.0055, 0.028, -0.014, 0]] as const) {
    k.add(shape.box(w, h, 0.006), 0x8c7b5c, { x, y: waist.y + y, z: frontZ, shine: 0.45 });
  }
  k.add(sheet([
    [[0.02, waist.y + 0.003, waist.h * 1.08], [0.026, waist.y + 0.003, waist.h * 1.07], [0.032, waist.y + 0.003, waist.h * 1.06]],
    [[0.022, waist.y - 0.014, waist.h * 1.12], [0.028, waist.y - 0.014, waist.h * 1.11], [0.034, waist.y - 0.013, waist.h * 1.1]],
    [[0.024, waist.y - 0.03, waist.h * 1.15], [0.03, waist.y - 0.029, waist.h * 1.14], [0.036, waist.y - 0.028, waist.h * 1.13]],
  ], 0.003), shade(dress.belt, 1.15));

  // Gaping ribcage wound on the front-left chest.
  k.group({ x: 0.04, y: 0.306, z: chest.h + 0.013, ry: 0.4, rx: -0.12 }, () => {
    k.add(sheet([
      [[-0.032, -0.03, 0], [-0.013, -0.036, 0.001], [0.006, -0.042, 0.002], [0.019, -0.032, -0.001], [0.032, -0.022, -0.004]],
      [[-0.034, -0.008, 0], [-0.016, -0.006, 0.002], [0.003, -0.005, 0.0025], [0.018, -0.003, -0.001], [0.033, -0.001, -0.004]],
      [[-0.036, 0.014, 0], [-0.018, 0.023, 0.002], [0, 0.032, 0.003], [0.017, 0.026, -0.001], [0.034, 0.02, -0.004]],
    ], 0), (_x, y) => (Math.abs(y) < 0.02 ? WOUND : SORE));
    for (const [ry, broken] of [[-0.02, false], [-0.004, true], [0.012, false]] as const) {
      k.add(sweep(smooth([
        { at: [-0.026, ry - 0.002, 0.001], w: 0.0042 },
        { at: [0, ry + 0.001, 0.005], w: 0.0045 },
        { at: [broken ? 0.014 : 0.026, ry + 0.003, 0.001], w: broken ? 0.002 : 0.004 },
      ], 10), { sides: 18, ends: ["open", 0.002] }), BONE);
    }
  });

  // Flush organic back tear seated proud on the leaned back surface exposing 4 dorsal vertebrae.
  k.group({ x: -0.004, y: 0.324, z: -chest.h * 1.02 + lean, ry: Math.PI, rx: -0.08 }, () => {
    k.add(sheet([
      [[-0.018, -0.032, 0], [-0.009, -0.034, 0.001], [0, -0.036, 0.002], [0.009, -0.033, 0.001], [0.018, -0.03, 0]],
      [[-0.022, 0, 0.002], [-0.011, 0, 0.003], [0, 0, 0.004], [0.011, 0, 0.003], [0.022, 0, 0.002]],
      [[-0.016, 0.032, 0], [-0.008, 0.0335, 0.001], [0, 0.035, 0.002], [0.008, 0.0325, 0.001], [0.016, 0.03, 0]],
    ], 0), (_x, y) => (Math.abs(y) < 0.022 ? WOUND : SORE));
    for (const vy of [-0.021, -0.007, 0.007, 0.021]) {
      k.add(new SphereGeometry(0.0062, 16, 12), BONE, { y: vy, z: 0.005, s: [1.1, 0.85, 0.7] });
    }
  });

  // Torn collar trim around neck.
  k.add(lathe([[0.052, -0.007], [0.061, 0.005], [0.048, 0.014]], 32, { ends: ["open", "open"] }), shade(tint(banner, 0x8a7a5e, 0.3), 0.84), { y: shoulder.y + 0.026, z: lean * 1.15 });
}

function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.031 * M.unit;
  const s = at[0] > 0 ? 1 : -1;
  const dx = at[0] - from[0];
  const dy = at[1] - from[1];
  const dz = at[2] - from[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const [ux, uy, uz] = [dx / len, dy / len, dz / len];
  const nx = uz;
  const nz = -ux;
  const nLen = Math.hypot(nx, nz) || 1;
  const [sx, sz] = [nx / nLen, nz / nLen];
  const ax = uy * sz;
  const ay = uz * sx - ux * sz;
  const az = -uy * sx;

  k.add(sweep(smooth([
    { at: [at[0] - ux * size * 0.25, at[1] - uy * size * 0.25, at[2] - uz * size * 0.25], w: size * 0.42, h: size * 0.36 },
    { at: [at[0] + ux * size * 0.3, at[1] + uy * size * 0.3, at[2] + uz * size * 0.3], w: size * 0.68, h: size * 0.4 },
    { at: [at[0] + ux * size * 0.8, at[1] + uy * size * 0.8, at[2] + uz * size * 0.8], w: size * 0.62, h: size * 0.3 },
  ], 10), { sides: 24, ends: ["open", size * 0.12], side: [ax, ay, az] }), (px, py) => tone(SKIN, SORE, Math.max(0, ((at[1] - py) / size) * 0.4 + Math.sin(px * 90) * 0.2)));

  const finger = (rx: number, ry: number, rz: number, wx: number, wy: number, wz: number, l: number, w: number): void => {
    const k1: V3 = [rx + wx * l * 0.32, ry + wy * l * 0.32 - l * 0.08, rz + wz * l * 0.32];
    const mid: V3 = [rx + wx * l * 0.6, ry + wy * l * 0.6 - l * 0.24, rz + wz * l * 0.6];
    const tip: V3 = [mid[0] + wx * l * 0.36, mid[1] + wy * l * 0.36 - l * 0.4, mid[2] + wz * l * 0.36];
    k.add(sweep(smooth([{ at: [rx, ry, rz], w }, { at: k1, w: w * 1.05 }, { at: mid, w: w * 0.96 }, { at: tip, w: w * 0.62 }], 8), { sides: 18, ends: ["open", w * 0.35] }), (_x, y) => (y < mid[1] ? SORE : SKIN));
    k.add(shape.cone(w * 0.65, l * 0.22, 12), shade(SORE, 0.72), { x: tip[0], y: tip[1] - l * 0.08, z: tip[2], rx: 2.4 });
  };
  for (let i = 0; i < 4; i++) {
    const t = (i / 3) * 2 - 1;
    finger(
      at[0] + ux * size * 0.7 + ax * t * size * 0.46,
      at[1] + uy * size * 0.7 + ay * t * size * 0.46,
      at[2] + uz * size * 0.7 + az * t * size * 0.46,
      ux + ax * t * 0.35, uy + ay * t * 0.35, uz + az * t * 0.35,
      size * 1.55 * (1 - Math.abs(t) * 0.12), size * 0.19,
    );
  }
  finger(
    at[0] + ux * size * 0.22 - ax * s * size * 0.45,
    at[1] + uy * size * 0.22 - ay * s * size * 0.45,
    at[2] + uz * size * 0.22 - az * s * size * 0.45,
    ux - ax * s * 0.95, uy - ay * s * 0.95, uz - az * s * 0.95,
    size * 1.1, size * 0.19,
  );
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  if (x > 0) {
    // Mismatched slouched leather boot on left leg with folded cuff, stitched seams, laces and split toe.
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    const on = (t: number, w: number, back = 0): Ring => ({ at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back], w: w * M.leg });
    k.add(sweep(smooth([on(-0.15, 0.027), on(0.03, 0.029), on(0.14, 0.0265), on(0.24, 0.03), on(0.55, 0.0335, 0.004), on(0.75, 0.035, 0.002)], 20), { sides: 36, ends: ["open", "open"] }), BOOT);
    k.add(sweep(smooth([on(0.68, 0.038, 0.002), on(0.74, 0.041, 0.001), on(0.96, 0.041), on(1, 0.037)], 14), { sides: 36, ends: ["open", "open"] }), shade(BOOT, 1.18));
    k.group({ x, y: y - 0.04 * M.unit, z, ry: 0.22, s: M.unit }, () => {
      const shoe = smooth([
        { at: [0, 0.023, -0.03], w: 0.021, h: 0.019 },
        { at: [0, 0.026, 0.004], w: 0.0275, h: 0.024 },
        { at: [0, 0.017, 0.05], w: 0.0265, h: 0.016 },
      ], 18);
      k.add(sweep(shoe, { sides: 28, ends: [0.008, 0.012], square: 2.5 }), shade(BOOT, 0.88));
      // Green big toe peeking out of split boot toe!
      k.add(new SphereGeometry(0.0085, 14, 10), SKIN, { x: -0.01, y: 0.014, z: 0.054, s: [0.85, 0.7, 1.2] });
      k.add(sweep([{ at: [0, 0.0045, -0.032], w: 0.022, h: 0.0045 }, { at: [0, 0.0045, 0.052], w: 0.027, h: 0.0045 }], { sides: 10, turn: Math.PI / 4, ends: [0.006, 0.012] }), 0x3a2a20);
    });
  } else {
    // Bare rotting right leg & foot with shredded trouser cuff, exposed shin bone and 5 toes.
    const cut = knee[1] - 0.03;
    k.add(sweep(smooth([
      { at: [x, y - 0.014 * M.unit, z], w: 0.021 * M.leg },
      { at: [mix(ankle, knee, 0.6)[0], mix(ankle, knee, 0.6)[1], mix(ankle, knee, 0.6)[2] - 0.004 * M.unit], w: 0.034 * M.leg },
      { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.0315 * M.leg },
    ], 18), { sides: 36, ends: ["open", 0.015 * M.leg] }), (px, py, pz) => {
      if (py > cut) return TROUSERS;
      if (pz > z + 0.015 && py < cut - 0.008 && py > y + 0.015 && Math.abs(px - x) < 0.007) return BONE;
      return tone(SKIN, SORE, 0.25);
    });
    k.add(sweep([
      { at: [mix(ankle, knee, 0.56)[0], cut - 0.014, mix(ankle, knee, 0.56)[2]], w: 0.041 * M.leg },
      { at: [mix(ankle, knee, 0.72)[0], cut + 0.008, mix(ankle, knee, 0.72)[2]], w: 0.035 * M.leg },
    ], { sides: 28, ends: ["open", "open"] }), shade(TROUSERS, 0.88), { facet: true });
    k.group({ x, y: y - 0.04 * M.unit, z, ry: -0.22, s: M.unit }, () => {
      k.add(sweep(smooth([
        { at: [0, 0.022, -0.028], w: 0.018, h: 0.018 },
        { at: [0, 0.023, 0.004], w: 0.026, h: 0.022 },
        { at: [0, 0.013, 0.034], w: 0.033, h: 0.012 },
      ], 10), { sides: 24, ends: [0.008, 0.006], square: 2.5 }), SKIN);
      for (let i = -2; i <= 2; i++) {
        const tx = i * 0.011;
        const len = 0.064 - Math.abs(i) * 0.004;
        k.add(sweep([{ at: [tx * 0.7, 0.012, 0.03], w: 0.005 }, { at: [tx, 0.007, len], w: 0.0042 }], { sides: 14, ends: ["open", 0.002] }), SKIN);
        k.add(shape.cone(0.004, 0.012, 10), shade(SORE, 0.75), { x: tx, y: 0.007, z: len + 0.005, rx: Math.PI / 2 + 0.15 });
      }
    });
  }
}

function buildZombie(k: Kit, banner: number): void {
  const cloth = tint(banner, 0x8a7a5e, 0.22);
  const ragCloth = tint(banner, 0x8a7a5e, 0.35);
  const dress = { tunic: cloth, belt: BELT };
  const reach = M.upper + M.fore;

  // Legs first (right then left, matching soldier.ts).
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.1), w: 0.036 * M.leg },
        { at: lerp(hip, mid, 0.45), w: 0.038 * M.leg },
        { at: lerp(hip, mid, 0.8), w: 0.033 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
      ], 40), { sides: 60, ends: ["open", 0.014 * M.leg] }), TROUSERS);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  // Chest -> head, armR -> foreR, armL -> foreL.
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => buildTrunk(k, dress, banner));
    k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k));

    const buildArm = (side: 1 | -1, h: V3, hint: V3): void => {
      const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
      const target: V3 = [shoulder[0] + h[0] * reach, shoulder[1] + h[1] * reach, shoulder[2] + h[2] * reach];
      const { mid, end } = elbow(shoulder, target, M.upper, M.fore, hint);
      const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
      const size = Math.hypot(...way) || 1;
      const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
      const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (M.fore * M.fore);

      k.part(side > 0 ? "armL" : "armR", shoulder, () => {
        k.part(side > 0 ? "foreL" : "foreR", mid, () => {
          const rings: Ring[] = smooth([
            { at: lerp(shoulder, mid, -0.16), w: 0.029 * M.arm },
            { at: lerp(shoulder, mid, 0.2), w: 0.0385 * M.arm },
            { at: lerp(shoulder, mid, 0.86), w: 0.03 * M.arm },
            { at: lerp(mid, end, 0.15), w: 0.0305 * M.arm },
            { at: lerp(mid, end, 0.42), w: 0.0315 * M.arm },
            { at: lerp(mid, end, 0.82), w: 0.024 * M.arm },
          ], 64);
          k.soft(bent, () => {
            k.add(sweep(rings, { sides: 64, ends: [0.014 * M.arm, "open"] }), (x, y, z) => {
              const p = past(x, y, z);
              if (p > 0.145) {
                if (side < 0 && p > 0.28 && p < 0.72 && y > end[1] + 0.005) return BONE;
                return SKIN;
              }
              return cloth;
            }, { crisp: true });
            // Attached ragged sleeve cuff on the moving arm itself.
            if (side < 0) {
              k.add(sweep([
                { at: lerp(mid, end, 0.12), w: 0.036 },
                { at: lerp(mid, end, 0.26), w: 0.043 },
              ], { sides: 24, ends: ["open", "open"] }), ragCloth, { facet: true });
            } else {
              k.add(sweep([
                { at: lerp(mid, end, 0.14), w: 0.035 },
                { at: lerp(mid, end, 0.25), w: 0.04 },
              ], { sides: 24, ends: ["open", "open"] }), ragCloth, { facet: true });
            }
          });
          buildHand(k, end, mid);
        });
      });
    };

    buildArm(-1, STANCE.handR, STANCE.elbowR);
    buildArm(1, STANCE.handL, STANCE.elbowL);
  });
}

export const zombies: Finished = { gait: finished("zombies")!.gait, build: buildZombie };

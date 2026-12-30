// High-detail Giant Spiders (docs/art/high-detail.md): sculpted chitinous cephalothorax with fovea depression,
// radial coxal ridges and hip collars; high-resolution swollen abdomen with razor-clean crimson widow hourglass,
// dorsal muscle-attachment sigilla pits, sleek dark directional spider hairs and 4 segmented spinnerets; sculpted head
// with 8 glowing fiery eyes under brow ridges, 4-segment pedipalps with tip claws, muscular chelicerae with denticles
// and curved ivory venom fangs; and 8 multi-jointed legs with ridged femurs, patella knee caps, amber chitin joint
// bands, sleek sensory bristles and twin tarsal claws.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import type { PartName } from "../../rig";
import { type Ring, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { GIANT_SPIDERS } from "../giant-spiders";
import { between, grain } from "../nature";
import { flesh, lock, tone } from "../pelt";
import { both, shade } from "../soldier";

const HIDE = 0x665a68;
const HIDE_LIGHT = 0x8a7680;
const DARK = 0x453d4c;
const DARK_HAIR = 0x352e3a;
const HAIR_TIP = 0x73636e;
const JOINT = 0xb8703f;
const JOINT_LIGHT = 0xd68f56;
const RED = 0xe0412c;
const RED_BRIGHT = 0xf04d35;
const RED_DARK = 0x8f1e14;
const FANG = 0xf4ead2;
const FANG_TIP = 0xfff8e6;

const PAIRS = [
  { z: 0.2, way: 0.52, reach: 0.38 },
  { z: 0.14, way: 1.2, reach: 0.33 },
  { z: 0.08, way: 1.85, reach: 0.34 },
  { z: 0.02, way: 2.55, reach: 0.47 },
] as const;
const upper = (pair: number, s: 1 | -1): PartName => `x${pair * 2 + (s > 0 ? 1 : 2)}` as PartName;
const lower = (pair: number, s: 1 | -1): PartName => `x${pair * 2 + (s > 0 ? 9 : 10)}` as PartName;

/** A sleek curved chitin spine or bristle along a leg segment. */
function legSpine(k: Kit, root: V3, tip: V3, w: number, colour: number): void {
  const mid = between(root, tip, 0.5);
  k.add(sweep([
    { at: root, w },
    { at: [mid[0], mid[1] + w * 0.55, mid[2]], w: w * 0.56 },
    { at: tip, w: 0.001 },
  ], { sides: 5, ends: ["open", 0.001], side: [0, 1, 0] }), colour, { shine: 0.22 });
}

function buildLeg(k: Kit, pair: number, s: 1 | -1): void {
  const { z, way, reach } = PAIRS[pair]!;
  const at = (t: number, y: number): V3 => [s * (0.085 + Math.sin(way) * reach * t), y, z + Math.cos(way) * reach * t];
  const [hip, trochanter, thigh, high, knee] = [
    at(-0.02, 0.31),
    at(0.05, 0.365),
    at(0.16, 0.45),
    at(0.35, 0.548),
    at(0.54, 0.565),
  ];
  const [patellaEnd, shank, metaStart, ankle, toe, foot] = [
    at(0.62, 0.548),
    at(0.76, 0.475),
    at(0.84, 0.39),
    at(0.925, 0.285),
    at(0.975, 0.14),
    at(1, 0.004),
  ];
  const dx = s * Math.sin(way);
  const dz = Math.cos(way);

  k.part(upper(pair, s), hip, () => {
    // Coxa/trochanter collar, muscular arched femur with dorsal chitin ridge, and patella joint.
    const femurRings = smooth([
      { at: hip, w: 0.027, h: 0.025 },
      { at: trochanter, w: 0.032, h: 0.029 },
      { at: thigh, w: 0.045, h: 0.042 },
      { at: high, w: 0.037, h: 0.035 },
      { at: knee, w: 0.027, h: 0.026 },
    ], 13);
    const femurGeo = sweep(femurRings, { sides: 14, ends: [0.01, 0.02], side: [0, 1, 0] });
    const fp = femurGeo.getAttribute("position") as BufferAttribute;
    for (let j = 2; j < femurRings.length - 1; j++) {
      const c = femurRings[j]!.at;
      for (let i = 0; i < 14; i++) {
        const idx = j * 14 + i;
        const py = fp.getY(idx);
        if (py > c[1] + 0.015) fp.setY(idx, py + 0.0045);
      }
    }
    femurGeo.computeVertexNormals();
    k.add(femurGeo, (x, y, pz) => {
      const dHip = Math.hypot(x - hip[0], y - hip[1], pz - hip[2]);
      const dKnee = Math.hypot(x - knee[0], y - knee[1], pz - knee[2]);
      if (dHip < 0.048 || dKnee < 0.042) return JOINT;
      return tone(DARK, HIDE, (y - 0.35) * 3.5);
    }, { shine: 0.22 });

    // Sculpted patella knee-cap with amber-brown chitin plating.
    k.add(new SphereGeometry(0.035, 12, 9), (_x, y) => (y > knee[1] ? JOINT_LIGHT : JOINT), {
      x: knee[0],
      y: knee[1],
      z: knee[2],
      s: [1.05, 0.92, 1.05],
      shine: 0.3,
    });

    // Sleek dark arachnid bristles & fine combed hairs along the femur.
    for (const [t, len, w] of [[0.2, 0.064, 0.0078], [0.42, 0.074, 0.0082], [0.66, 0.068, 0.0076], [0.88, 0.056, 0.0068]] as const) {
      const p = between(thigh, knee, t);
      legSpine(k, [p[0], p[1] + 0.02, p[2]], [p[0] - dx * 0.032, p[1] + len, p[2] - dz * 0.032], w, t > 0.6 ? HIDE : DARK);
      lock(k, { at: [p[0], p[1] + 0.017, p[2]], out: [-dx * 0.2, 0.98, -dz * 0.2] }, {
        long: len * 0.72,
        w: 0.008,
        flow: [dx, 0.32, dz],
        lift: 0.18,
        colour: DARK_HAIR,
        tip: HAIR_TIP,
        ridge: 0.25,
        flat: true,
      });
    }

    k.part(lower(pair, s), knee, () => {
      // Articulated tibia -> metatarsus -> tapered tarsus with amber chitin bands at every joint.
      k.add(flesh([
        { at: knee, w: 0.025, h: 0.024 },
        { at: patellaEnd, w: 0.032, h: 0.031 },
        { at: shank, w: 0.034, h: 0.033 },
        { at: metaStart, w: 0.024, h: 0.023 },
        { at: ankle, w: 0.022, h: 0.021 },
        { at: toe, w: 0.016, h: 0.015 },
        { at: foot, w: 0.004, h: 0.004 },
      ], 16, { sides: 12, ends: [0.01, 0.002], side: [0, 0, 1] }), (_x, y) => {
        if (Math.abs(y - 0.54) < 0.024 || Math.abs(y - 0.39) < 0.026 || Math.abs(y - 0.285) < 0.024 || Math.abs(y - 0.13) < 0.02) {
          return JOINT;
        }
        return y > 0.3 ? HIDE : DARK;
      }, { shine: 0.22 });

      // Sleek swept chitin spines & sensory bristles along tibia and metatarsus.
      for (const [a, b, t, len] of [
        [knee, ankle, 0.24, 0.064],
        [knee, ankle, 0.5, 0.06],
        [knee, ankle, 0.76, 0.052],
        [ankle, toe, 0.42, 0.04],
      ] as const) {
        const p = between(a, b, t);
        legSpine(k, [p[0] + dx * 0.014, p[1] + 0.008, p[2] + dz * 0.014], [p[0] + dx * len, p[1] + 0.026, p[2] + dz * len], 0.0068, DARK);
        legSpine(k, [p[0] - dx * 0.012, p[1] - 0.004, p[2] - dz * 0.012], [p[0] + dx * (len * 0.45), p[1] - len * 0.7, p[2] + dz * (len * 0.45)], 0.0055, HIDE);
      }

      // Twin curved tarsal claws + central claw tip at the foot.
      for (const sideOff of [-0.012, 0.012]) {
        const perpX = -dz * sideOff;
        const perpZ = dx * sideOff;
        k.add(sweep([
          { at: [toe[0] * 0.4 + foot[0] * 0.6 + perpX * 0.4, 0.036, toe[2] * 0.4 + foot[2] * 0.6 + perpZ * 0.4], w: 0.0062 },
          { at: [foot[0] + dx * 0.012 + perpX, 0.02, foot[2] + dz * 0.012 + perpZ], w: 0.0048 },
          { at: [foot[0] + dx * 0.022 + perpX * 1.15, 0.002, foot[2] + dz * 0.022 + perpZ * 1.15], w: 0.001 },
        ], { sides: 6, ends: ["open", 0.001], side: [0, 1, 0] }), JOINT_LIGHT, { shine: 0.38 });
      }
    });
  });
}

function buildCarapace(k: Kit): void {
  const carapaceRings = smooth([
    { at: [0, 0.32, -0.065], w: 0.056, h: 0.048 },
    { at: [0, 0.322, -0.025], w: 0.092, h: 0.068 },
    { at: [0, 0.324, 0.02], w: 0.124, h: 0.086 },
    { at: [0, 0.328, 0.085], w: 0.138, h: 0.094 },
    { at: [0, 0.325, 0.145], w: 0.124, h: 0.088 },
    { at: [0, 0.32, 0.185], w: 0.102, h: 0.078 },
  ], 18);

  const carapace = sweep(carapaceRings, { sides: 32, ends: [0.01, 0.02] });
  const cp = carapace.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    let [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    if (y > 0.325) {
      // Depressed central fovea pit + sharp radial carapace grooves toward the 4 leg pairs.
      const fovea = Math.exp(-(((x / 0.034) ** 2) + (((z - 0.065) / 0.026) ** 2))) * 0.024;
      const angle = Math.atan2(Math.abs(x), z - 0.065);
      const radial = Math.max(0, Math.sin(angle * 4.5)) * Math.min(1, Math.hypot(x, z - 0.065) * 9.5) * 0.011;
      y -= fovea + radial;
    }
    cp.setXYZ(i, x, y, z);
  }
  carapace.computeVertexNormals();

  k.add(carapace, (x, y, z, n) => {
    const foveaDist = Math.hypot(x / 0.034, (z - 0.065) / 0.026);
    if (y > 0.34 && foveaDist < 1.1) return DARK;
    const base = tone(DARK, HIDE, n.y * 0.8 + 0.52);
    const angle = Math.atan2(Math.abs(x), z - 0.065);
    const stripe = n.y > 0.4 && Math.abs(Math.sin(angle * 4.5)) > 0.65 ? 0.55 : 0;
    return tone(base, HIDE_LIGHT, stripe);
  }, { shine: 0.26 });

  both((s) => {
    for (const { z, way } of PAIRS) {
      const sx = s * (0.088 + Math.sin(way) * 0.015);
      const sz = z + Math.cos(way) * 0.015;
      k.add(new SphereGeometry(0.032, 10, 8), JOINT, { x: sx, y: 0.312, z: sz, s: [0.95, 0.88, 1.05], shine: 0.24 });
    }
    // Sleek dark hair tufts framing the carapace rim.
    for (const [z, long, w] of [[0.0, 0.062, 0.012], [0.045, 0.068, 0.013], [0.095, 0.07, 0.013], [0.145, 0.064, 0.012], [0.18, 0.052, 0.011]] as const) {
      lock(k, { at: [s * 0.118, 0.345, z], out: [s, 0.52, 0] }, {
        long,
        w,
        flow: [s * 0.9, 0.35, -0.75],
        lift: 0.24,
        colour: DARK_HAIR,
        tip: HAIR_TIP,
        ridge: 0.3,
        flat: true,
      });
    }
  });
}

function buildAbdomen(k: Kit): void {
  k.part("tail", [0, 0.34, -0.06], () => {
    // Narrow chitin pedicel waist connecting cephalothorax to abdomen cleanly.
    k.add(sweep([
      { at: [0, 0.33, -0.055], w: 0.046, h: 0.038 },
      { at: [0, 0.348, -0.09], w: 0.042, h: 0.035 },
      { at: [0, 0.365, -0.125], w: 0.062, h: 0.052 },
    ], { sides: 12, ends: ["open", "open"] }), DARK, { shine: 0.22 });

    k.group({ y: 0.43, z: -0.27, rx: 0.28 }, () => {
      // Smooth high-resolution widow hourglass dorsal mark (non-crisp smooth vertex gradient or high-res mesh).
      const markVal = (x: number, y: number, z: number): number => {
        const l = Math.abs(z + 0.015);
        if (y <= 0.02 || l >= 0.132) return 0;
        const angle = Math.abs(Math.atan2(x / 0.185, y / 0.175));
        const halfAngle = l > 0.05 ? 0.53 : 0.26;
        if (angle < halfAngle - 0.03) return 2;
        if (angle < halfAngle + 0.04) return 1;
        return 0;
      };

      const abd = shape.ball(1, 44).rotateX(Math.PI / 2).scale(0.185, 0.175, 0.225);
      const ap = abd.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < ap.count; i++) {
        let [x, y, z] = [ap.getX(i), ap.getY(i), ap.getZ(i)];
        // Sculpted paired dorsal sigilla dimples (spider muscle attachments) along the back!
        if (y > 0.04) {
          for (const sz of [-0.07, 0.02, 0.09]) {
            const d = Math.hypot((Math.abs(x) - 0.065) / 0.02, (z - sz) / 0.02);
            if (d < 1.3) y -= (1.3 - d) * 0.0055;
          }
        }
        if (z < -0.16) {
          x *= 0.92;
          y *= 0.92;
        }
        ap.setXYZ(i, x, y, z);
      }
      abd.computeVertexNormals();

      k.add(abd, (x, y, z) => {
        const m = markVal(x, y, z);
        if (m === 2) return Math.abs(x) < 0.03 && Math.abs(z + 0.015) < 0.06 ? RED_BRIGHT : RED;
        if (m === 1) return RED_DARK;
        return tone(DARK, HIDE, (y + 0.08) * 9);
      }, { shine: 0.2 });

      // Sleek dark arachnid hairs hugging the abdomen flanks and lower curvature (no pale scaly bumps!).
      for (let i = 0; i < 64; i++) {
        const a = i * 2.39996;
        const h = 0.84 - (i / 64) * 1.28;
        const r = Math.sqrt(Math.max(0, 1 - h * h));
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const [px, py, pz] = [x * 0.185, h * 0.175, z * 0.225];
        if (z > 0.62 || markVal(px, py, pz) > 0) continue;
        // Keep the top dorsal area clean so the widow hourglass and sigilla dimples shine clearly.
        if (py > 0.085 && Math.abs(px) < 0.115) continue;
        const long = 0.056 + grain(x, h, z) * 0.022;
        lock(k, { at: [px * 0.97, py * 0.97, pz * 0.97], out: [x, h, z] }, {
          long,
          w: 0.0085,
          flow: [x * 0.4, -0.3 + h * 0.2, -0.92],
          lift: 0.16,
          colour: DARK_HAIR,
          tip: shade(HIDE, 0.88),
          ridge: 0.22,
          flat: true,
        });
      }

      // Detailed segmented spinneret cluster at the abdomen tip (pair of outer 2-segment + pair of inner spinnerets).
      both((s) => {
        k.add(sweep([
          { at: [s * 0.028, -0.024, -0.21], w: 0.022 },
          { at: [s * 0.036, -0.034, -0.245], w: 0.017 },
          { at: [s * 0.04, -0.044, -0.275], w: 0.008 },
        ], { sides: 8, ends: ["open", 0.004] }), (_x, _y, z) => (z < -0.245 ? JOINT : DARK), { shine: 0.22 });
        k.add(sweep([
          { at: [s * 0.012, -0.042, -0.215], w: 0.014 },
          { at: [s * 0.015, -0.052, -0.252], w: 0.007 },
        ], { sides: 7, ends: ["open", 0.003] }), DARK);
      });
    });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.31, 0.17], () => {
    const headRings = smooth([
      { at: [0, 0.315, 0.16], w: 0.092, h: 0.072 },
      { at: [0, 0.322, 0.205], w: 0.092, h: 0.076 },
      { at: [0, 0.316, 0.242], w: 0.084, h: 0.072 },
      { at: [0, 0.302, 0.272], w: 0.062, h: 0.052 },
    ], 11);
    k.add(sweep(headRings, { sides: 22, ends: [0.01, 0.01] }), (_x, _y, _z, n) => tone(DARK, HIDE, n.y + 0.44), { shine: 0.22 });

    both((s) => {
      // Sculpted chitinous brow ridge over the glowing eyes.
      k.add(sweep(smooth([
        { at: [s * 0.008, 0.362, 0.268], w: 0.011, h: 0.009 },
        { at: [s * 0.045, 0.376, 0.258], w: 0.013, h: 0.01 },
        { at: [s * 0.078, 0.368, 0.236], w: 0.01, h: 0.008 },
      ], 7), { sides: 7, ends: [0.004, 0.004], side: [0, 1, 0] }), DARK, { shine: 0.26 });

      // 4 pairs = 8 glowing fiery eyes with crisp specular catchlights.
      k.add(new SphereGeometry(0.027, 12, 9), 0xff4a38, { x: s * 0.03, y: 0.345, z: 0.268, glow: true });
      k.add(new SphereGeometry(0.018, 9, 7), 0xff4a38, { x: s * 0.068, y: 0.352, z: 0.242, glow: true });
      k.add(new SphereGeometry(0.014, 9, 7), 0xff4a38, { x: s * 0.042, y: 0.386, z: 0.23, glow: true });
      k.add(new SphereGeometry(0.0105, 7, 5), 0xff5a42, { x: s * 0.08, y: 0.342, z: 0.214, glow: true });
      k.add(shape.gem(0.0075), 0xfff0d0, { x: s * 0.034, y: 0.355, z: 0.293, glow: true });
      k.add(shape.gem(0.0045), 0xfff0d0, { x: s * 0.071, y: 0.359, z: 0.258, glow: true });

      // 4-segmented jointed pedipalps with amber joint collars, bristles, and small tip claw.
      const palpPts = smooth([
        { at: [s * 0.06, 0.282, 0.248], w: 0.019, h: 0.018 },
        { at: [s * 0.095, 0.292, 0.305], w: 0.021, h: 0.02 },
        { at: [s * 0.104, 0.284, 0.34], w: 0.019, h: 0.018 },
        { at: [s * 0.094, 0.23, 0.378], w: 0.016, h: 0.015 },
        { at: [s * 0.084, 0.192, 0.394], w: 0.011, h: 0.011 },
      ], 12);
      k.add(sweep(palpPts, { sides: 10, ends: ["open", 0.008], side: [0, 1, 0] }), (_x, y, z) => {
        if (Math.abs(z - 0.305) < 0.014 || Math.abs(y - 0.23) < 0.014) return HIDE;
        return y < 0.21 ? DARK : JOINT;
      }, { shine: 0.28 });
      for (const [pz, py, len] of [[0.305, 0.302, 0.034], [0.355, 0.26, 0.032]] as const) {
        legSpine(k, [s * 0.105, py, pz], [s * (0.105 + len * 0.8), py + len * 0.4, pz + len * 0.6], 0.005, DARK);
      }
      // Small tarsal palp tip claw.
      k.add(sweep([
        { at: [s * 0.084, 0.192, 0.394], w: 0.0055 },
        { at: [s * 0.076, 0.172, 0.402], w: 0.001 },
      ], { sides: 5, ends: ["open", 0.001] }), JOINT_LIGHT, { shine: 0.35 });
    });

    k.part("jaw", [0, 0.29, 0.26], () => both((s) => {
      // Sculpted basal chelicera bulb with chitin collar at claw hinge.
      k.add(sweep(smooth([
        { at: [s * 0.032, 0.3, 0.254], w: 0.032, h: 0.03 },
        { at: [s * 0.038, 0.272, 0.278], w: 0.036, h: 0.032 },
        { at: [s * 0.04, 0.242, 0.294], w: 0.033, h: 0.029 },
        { at: [s * 0.04, 0.214, 0.302], w: 0.024, h: 0.022 },
      ], 11), { sides: 14, ends: [0.01, 0.006] }), (_x, y) => (y < 0.222 ? JOINT_LIGHT : tone(JOINT, DARK, (y - 0.225) * 22)), { shine: 0.3 });

      // Inner cheliceral denticle teeth + fine dark sensory hairs.
      for (const ty of [0.228, 0.248, 0.268]) {
        k.add(shape.cone(0.0045, 0.014, 5), FANG, { x: s * 0.018, y: ty, z: 0.29, rz: s * 1.4, shine: 0.45 });
      }
      lock(k, { at: [s * 0.056, 0.268, 0.292], out: [s * 0.7, 0.3, 0.65] }, {
        long: 0.044,
        w: 0.0085,
        flow: [s * 0.4, -0.8, 0.35],
        lift: 0.2,
        colour: DARK_HAIR,
        tip: HAIR_TIP,
        ridge: 0.25,
        flat: true,
      });

      // Gleaming curved venom claw with sharp tip.
      k.add(sweep(smooth([
        { at: [s * 0.042, 0.222, 0.302], w: 0.019, h: 0.017 },
        { at: [s * 0.045, 0.188, 0.318], w: 0.016, h: 0.014 },
        { at: [s * 0.04, 0.148, 0.322], w: 0.01, h: 0.009 },
        { at: [s * 0.021, 0.108, 0.304], w: 0.0015, h: 0.0015 },
      ], 12), { sides: 12, ends: ["open", 0.001] }), (_x, y) => (y < 0.14 ? FANG_TIP : FANG), { shine: 0.58 });
    }));
  });
}

export const giantSpiders: Finished = {
  ...GIANT_SPIDERS,
  build(k) {
    buildCarapace(k);
    buildAbdomen(k);
    buildHead(k);
    both((s) => PAIRS.forEach((_, pair) => buildLeg(k, pair, s)));
  },
};

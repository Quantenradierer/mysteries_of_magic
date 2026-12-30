// Very-high-detail Giant Spiders: high-subdivision chitinous cephalothorax with deep fovea depression,
// radial coxal ridges and hip collars; 128-seg swollen abdomen with razor-clean crimson widow hourglass,
// 3 pairs of dorsal sigilla pits, dense sleek directional spider hairs and 6 segmented spinnerets; sculpted head
// with 8 high-subdivision glowing fiery eyes under chitinous brow ridges, 4-segment pedipalps with joint collars
// and tip claws, muscular chelicerae with 5 denticles per side and curved ivory venom fangs; and 8 multi-jointed
// legs with ridged femurs, patella knee caps, amber chitin joint bands, sensory bristles and triple tarsal claws.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import type { PartName } from "../../rig";
import { smooth, sweep, type V3 } from "../../shapes";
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
  k.add(
    sweep(
      smooth(
        [
          { at: root, w },
          { at: [mid[0], mid[1] + w * 0.55, mid[2]], w: w * 0.56 },
          { at: tip, w: 0.001 },
        ],
        7,
      ),
      { sides: 10, ends: ["open", 0.001], side: [0, 1, 0] },
    ),
    colour,
    { shine: 0.22 },
  );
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
    const femurRings = smooth(
      [
        { at: hip, w: 0.027, h: 0.025 },
        { at: trochanter, w: 0.032, h: 0.029 },
        { at: thigh, w: 0.045, h: 0.042 },
        { at: high, w: 0.037, h: 0.035 },
        { at: knee, w: 0.027, h: 0.026 },
      ],
      32,
    );
    const femurGeo = sweep(femurRings, { sides: 32, ends: [0.01, 0.02], side: [0, 1, 0] });
    const fp = femurGeo.getAttribute("position") as BufferAttribute;
    for (let j = 2; j < femurRings.length - 1; j++) {
      const c = femurRings[j]!.at;
      for (let i = 0; i < 32; i++) {
        const idx = j * 32 + i;
        const py = fp.getY(idx);
        if (py > c[1] + 0.015) fp.setY(idx, py + 0.0045);
      }
    }
    femurGeo.computeVertexNormals();
    k.add(
      femurGeo,
      (x, y, pz) => {
        const dHip = Math.hypot(x - hip[0], y - hip[1], pz - hip[2]);
        const dKnee = Math.hypot(x - knee[0], y - knee[1], pz - knee[2]);
        if (dHip < 0.048 || dKnee < 0.042) return JOINT;
        return tone(DARK, HIDE, (y - 0.35) * 3.5);
      },
      { shine: 0.22 },
    );

    // Trochanter chitin ring collar.
    k.add(new TorusGeometry(0.03, 0.0055, 10, 22), JOINT_LIGHT, {
      x: trochanter[0],
      y: trochanter[1],
      z: trochanter[2],
      ry: -way * s,
      rx: Math.PI / 2 - 0.4,
      shine: 0.3,
    });

    // Sculpted patella knee-cap with amber-brown chitin plating.
    k.add(new SphereGeometry(0.035, 28, 20), (_x, y) => (y > knee[1] ? JOINT_LIGHT : JOINT), {
      x: knee[0],
      y: knee[1],
      z: knee[2],
      s: [1.05, 0.92, 1.05],
      shine: 0.3,
    });

    // Sleek dark arachnid bristles & fine combed hairs along the femur.
    for (const [t, len, w] of [
      [0.14, 0.056, 0.007],
      [0.28, 0.068, 0.0078],
      [0.44, 0.074, 0.0082],
      [0.6, 0.07, 0.0078],
      [0.76, 0.064, 0.0072],
      [0.9, 0.054, 0.0066],
    ] as const) {
      const p = between(thigh, knee, t);
      legSpine(k, [p[0], p[1] + 0.02, p[2]], [p[0] - dx * 0.032, p[1] + len, p[2] - dz * 0.032], w, t > 0.6 ? HIDE : DARK);
      lock(
        k,
        { at: [p[0], p[1] + 0.017, p[2]], out: [-dx * 0.2, 0.98, -dz * 0.2] },
        {
          long: len * 0.72,
          w: 0.008,
          flow: [dx, 0.32, dz],
          lift: 0.18,
          colour: DARK_HAIR,
          tip: HAIR_TIP,
          ridge: 0.25,
          flat: true,
        },
      );
    }

    k.part(lower(pair, s), knee, () => {
      // Articulated tibia -> metatarsus -> tapered tarsus with amber chitin bands at every joint.
      k.add(
        flesh(
          [
            { at: knee, w: 0.025, h: 0.024 },
            { at: patellaEnd, w: 0.032, h: 0.031 },
            { at: shank, w: 0.034, h: 0.033 },
            { at: metaStart, w: 0.024, h: 0.023 },
            { at: ankle, w: 0.022, h: 0.021 },
            { at: toe, w: 0.016, h: 0.015 },
            { at: foot, w: 0.004, h: 0.004 },
          ],
          42,
          { sides: 28, ends: [0.01, 0.002], side: [0, 0, 1] },
        ),
        (_x, y) => {
          if (Math.abs(y - 0.54) < 0.024 || Math.abs(y - 0.39) < 0.026 || Math.abs(y - 0.285) < 0.024 || Math.abs(y - 0.13) < 0.02) {
            return JOINT;
          }
          return y > 0.3 ? HIDE : DARK;
        },
        { shine: 0.22 },
      );

      // Joint chitin collars on tibia-metatarsus and ankle.
      k.add(new SphereGeometry(0.025, 20, 14), JOINT_LIGHT, {
        x: metaStart[0],
        y: metaStart[1],
        z: metaStart[2],
        shine: 0.3,
      });
      k.add(new SphereGeometry(0.022, 18, 12), JOINT_LIGHT, {
        x: ankle[0],
        y: ankle[1],
        z: ankle[2],
        shine: 0.3,
      });

      // Sleek swept chitin spines & sensory bristles along tibia and metatarsus.
      for (const [a, b, t, len] of [
        [knee, ankle, 0.18, 0.062],
        [knee, ankle, 0.36, 0.066],
        [knee, ankle, 0.54, 0.062],
        [knee, ankle, 0.72, 0.056],
        [knee, ankle, 0.88, 0.048],
        [ankle, toe, 0.32, 0.042],
        [ankle, toe, 0.65, 0.036],
      ] as const) {
        const p = between(a, b, t);
        legSpine(k, [p[0] + dx * 0.014, p[1] + 0.008, p[2] + dz * 0.014], [p[0] + dx * len, p[1] + 0.026, p[2] + dz * len], 0.0068, DARK);
        legSpine(k, [p[0] - dx * 0.012, p[1] - 0.004, p[2] - dz * 0.012], [p[0] + dx * (len * 0.45), p[1] - len * 0.7, p[2] + dz * (len * 0.45)], 0.0055, HIDE);
      }

      // Twin curved tarsal claws + central median claw at the foot.
      for (const sideOff of [-0.012, 0, 0.012]) {
        const perpX = -dz * sideOff;
        const perpZ = dx * sideOff;
        const isCenter = sideOff === 0;
        k.add(
          sweep(
            smooth(
              [
                { at: [toe[0] * 0.4 + foot[0] * 0.6 + perpX * 0.4, 0.036, toe[2] * 0.4 + foot[2] * 0.6 + perpZ * 0.4], w: isCenter ? 0.0048 : 0.0062 },
                { at: [foot[0] + dx * 0.012 + perpX, isCenter ? 0.016 : 0.02, foot[2] + dz * 0.012 + perpZ], w: isCenter ? 0.0036 : 0.0048 },
                { at: [foot[0] + dx * (isCenter ? 0.016 : 0.022) + perpX * 1.15, 0.002, foot[2] + dz * (isCenter ? 0.016 : 0.022) + perpZ * 1.15], w: 0.001 },
              ],
              6,
            ),
            { sides: 10, ends: ["open", 0.001], side: [0, 1, 0] },
          ),
          JOINT_LIGHT,
          { shine: 0.38 },
        );
      }
    });
  });
}

function buildCarapace(k: Kit): void {
  const carapaceRings = smooth(
    [
      { at: [0, 0.32, -0.065], w: 0.056, h: 0.048 },
      { at: [0, 0.322, -0.025], w: 0.092, h: 0.068 },
      { at: [0, 0.324, 0.02], w: 0.124, h: 0.086 },
      { at: [0, 0.328, 0.085], w: 0.138, h: 0.094 },
      { at: [0, 0.325, 0.145], w: 0.124, h: 0.088 },
      { at: [0, 0.32, 0.185], w: 0.102, h: 0.078 },
    ],
    44,
  );

  const carapace = sweep(carapaceRings, { sides: 72, ends: [0.01, 0.02] });
  const cp = carapace.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    let [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    if (y > 0.325) {
      // Depressed central fovea pit + sharp radial carapace grooves toward the 4 leg pairs.
      const fovea = Math.exp(-((x / 0.034) ** 2 + ((z - 0.065) / 0.026) ** 2)) * 0.024;
      const angle = Math.atan2(Math.abs(x), z - 0.065);
      const radial = Math.max(0, Math.sin(angle * 4.5)) * Math.min(1, Math.hypot(x, z - 0.065) * 9.5) * 0.011;
      y -= fovea + radial;
    }
    cp.setXYZ(i, x, y, z);
  }
  carapace.computeVertexNormals();

  k.add(
    carapace,
    (x, y, z, n) => {
      const foveaDist = Math.hypot(x / 0.034, (z - 0.065) / 0.026);
      if (y > 0.34 && foveaDist < 1.1) return DARK;
      const base = tone(DARK, HIDE, n.y * 0.8 + 0.52);
      const angle = Math.atan2(Math.abs(x), z - 0.065);
      const stripe = n.y > 0.4 && Math.abs(Math.sin(angle * 4.5)) > 0.65 ? 0.55 : 0;
      return tone(base, HIDE_LIGHT, stripe);
    },
    { shine: 0.26 },
  );

  both((s) => {
    for (const { z, way } of PAIRS) {
      const sx = s * (0.088 + Math.sin(way) * 0.015);
      const sz = z + Math.cos(way) * 0.015;
      k.add(new SphereGeometry(0.032, 22, 16), JOINT, { x: sx, y: 0.312, z: sz, s: [0.95, 0.88, 1.05], shine: 0.24 });
      k.add(new TorusGeometry(0.029, 0.005, 8, 18), DARK, { x: sx, y: 0.312, z: sz, ry: -way * s, rx: Math.PI / 2, shine: 0.22 });
    }
    // Sleek dark hair tufts framing the carapace rim.
    for (const [z, long, w] of [
      [-0.02, 0.056, 0.011],
      [0.01, 0.062, 0.012],
      [0.045, 0.068, 0.013],
      [0.072, 0.07, 0.013],
      [0.098, 0.07, 0.013],
      [0.125, 0.066, 0.012],
      [0.15, 0.062, 0.012],
      [0.18, 0.052, 0.011],
    ] as const) {
      lock(
        k,
        { at: [s * 0.118, 0.345, z], out: [s, 0.52, 0] },
        {
          long,
          w,
          flow: [s * 0.9, 0.35, -0.75],
          lift: 0.24,
          colour: DARK_HAIR,
          tip: HAIR_TIP,
          ridge: 0.3,
          flat: true,
        },
      );
    }
  });
}

function buildAbdomen(k: Kit): void {
  k.part("tail", [0, 0.34, -0.06], () => {
    // Narrow chitin pedicel waist connecting cephalothorax to abdomen cleanly.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.33, -0.055], w: 0.046, h: 0.038 },
            { at: [0, 0.348, -0.09], w: 0.042, h: 0.035 },
            { at: [0, 0.365, -0.125], w: 0.062, h: 0.052 },
          ],
          12,
        ),
        { sides: 28, ends: ["open", "open"] },
      ),
      DARK,
      { shine: 0.22 },
    );

    k.group({ y: 0.43, z: -0.27, rx: 0.28 }, () => {
      // Smooth high-resolution widow hourglass dorsal mark.
      const markVal = (x: number, y: number, z: number): number => {
        const l = Math.abs(z + 0.015);
        if (y <= 0.02 || l >= 0.132) return 0;
        const angle = Math.abs(Math.atan2(x / 0.185, y / 0.175));
        const halfAngle = l > 0.05 ? 0.53 : 0.26;
        if (angle < halfAngle - 0.03) return 2;
        if (angle < halfAngle + 0.04) return 1;
        return 0;
      };

      const abd = shape.ball(1, 120).rotateX(Math.PI / 2).scale(0.185, 0.175, 0.225);
      const ap = abd.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < ap.count; i++) {
        let [x, y, z] = [ap.getX(i), ap.getY(i), ap.getZ(i)];
        // Sculpted paired dorsal sigilla dimples (spider muscle attachments) along the back.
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

      k.add(
        abd,
        (x, y, z) => {
          const m = markVal(x, y, z);
          if (m === 2) return Math.abs(x) < 0.03 && Math.abs(z + 0.015) < 0.06 ? RED_BRIGHT : RED;
          if (m === 1) return RED_DARK;
          return tone(DARK, HIDE, (y + 0.08) * 9);
        },
        { shine: 0.2 },
      );

      // Sleek dark arachnid hairs hugging the abdomen flanks and lower curvature.
      for (let i = 0; i < 96; i++) {
        const a = i * 2.39996;
        const h = 0.84 - (i / 96) * 1.28;
        const r = Math.sqrt(Math.max(0, 1 - h * h));
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const [px, py, pz] = [x * 0.185, h * 0.175, z * 0.225];
        if (z > 0.62 || markVal(px, py, pz) > 0) continue;
        // Keep the top dorsal area clean so the widow hourglass and sigilla dimples shine clearly.
        if (py > 0.085 && Math.abs(px) < 0.115) continue;
        const long = 0.056 + grain(x, h, z) * 0.022;
        lock(
          k,
          { at: [px * 0.97, py * 0.97, pz * 0.97], out: [x, h, z] },
          {
            long,
            w: 0.0085,
            flow: [x * 0.4, -0.3 + h * 0.2, -0.92],
            lift: 0.16,
            colour: DARK_HAIR,
            tip: shade(HIDE, 0.88),
            ridge: 0.22,
            flat: true,
          },
        );
      }

      // Detailed segmented spinneret cluster at the abdomen tip (outer 2-segment + inner + median spinnerets).
      both((s) => {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.028, -0.024, -0.21], w: 0.022 },
                { at: [s * 0.036, -0.034, -0.245], w: 0.017 },
                { at: [s * 0.04, -0.044, -0.275], w: 0.008 },
              ],
              10,
            ),
            { sides: 20, ends: ["open", 0.004] },
          ),
          (_x, _y, z) => (z < -0.245 ? JOINT : DARK),
          { shine: 0.22 },
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.012, -0.042, -0.215], w: 0.014 },
                { at: [s * 0.015, -0.052, -0.252], w: 0.007 },
              ],
              8,
            ),
            { sides: 16, ends: ["open", 0.003] },
          ),
          DARK,
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.006, -0.026, -0.218], w: 0.009 },
                { at: [s * 0.007, -0.032, -0.242], w: 0.0045 },
              ],
              6,
            ),
            { sides: 12, ends: ["open", 0.002] },
          ),
          JOINT,
        );
      });
    });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.31, 0.17], () => {
    const headRings = smooth(
      [
        { at: [0, 0.315, 0.16], w: 0.092, h: 0.072 },
        { at: [0, 0.322, 0.205], w: 0.092, h: 0.076 },
        { at: [0, 0.316, 0.242], w: 0.084, h: 0.072 },
        { at: [0, 0.302, 0.272], w: 0.062, h: 0.052 },
      ],
      28,
    );
    k.add(sweep(headRings, { sides: 52, ends: [0.01, 0.01] }), (_x, _y, _z, n) => tone(DARK, HIDE, n.y + 0.44), { shine: 0.22 });

    both((s) => {
      // Sculpted chitinous brow ridge over the glowing eyes.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.008, 0.362, 0.268], w: 0.011, h: 0.009 },
              { at: [s * 0.045, 0.376, 0.258], w: 0.013, h: 0.01 },
              { at: [s * 0.078, 0.368, 0.236], w: 0.01, h: 0.008 },
            ],
            18,
          ),
          { sides: 16, ends: [0.004, 0.004], side: [0, 1, 0] },
        ),
        DARK,
        { shine: 0.26 },
      );

      // 4 pairs = 8 glowing fiery eyes with crisp specular catchlights.
      k.add(new SphereGeometry(0.027, 26, 20), 0xff4a38, { x: s * 0.03, y: 0.345, z: 0.268, glow: true });
      k.add(new SphereGeometry(0.018, 20, 16), 0xff4a38, { x: s * 0.068, y: 0.352, z: 0.242, glow: true });
      k.add(new SphereGeometry(0.014, 18, 14), 0xff4a38, { x: s * 0.042, y: 0.386, z: 0.23, glow: true });
      k.add(new SphereGeometry(0.0105, 16, 12), 0xff5a42, { x: s * 0.08, y: 0.342, z: 0.214, glow: true });
      k.add(new SphereGeometry(0.0075, 14, 10), 0xfff0d0, { x: s * 0.034, y: 0.355, z: 0.293, glow: true });
      k.add(new SphereGeometry(0.0045, 12, 8), 0xfff0d0, { x: s * 0.071, y: 0.359, z: 0.258, glow: true });

      // 4-segmented jointed pedipalps with amber joint collars, bristles, and small tip claw.
      const palpPts = smooth(
        [
          { at: [s * 0.06, 0.282, 0.248], w: 0.019, h: 0.018 },
          { at: [s * 0.095, 0.292, 0.305], w: 0.021, h: 0.02 },
          { at: [s * 0.104, 0.284, 0.34], w: 0.019, h: 0.018 },
          { at: [s * 0.094, 0.23, 0.378], w: 0.016, h: 0.015 },
          { at: [s * 0.084, 0.192, 0.394], w: 0.011, h: 0.011 },
        ],
        30,
      );
      k.add(
        sweep(palpPts, { sides: 24, ends: ["open", 0.008], side: [0, 1, 0] }),
        (_x, y, z) => {
          if (Math.abs(z - 0.305) < 0.014 || Math.abs(y - 0.23) < 0.014) return HIDE;
          return y < 0.21 ? DARK : JOINT;
        },
        { shine: 0.28 },
      );
      for (const [pz, py, len] of [
        [0.305, 0.302, 0.034],
        [0.33, 0.288, 0.03],
        [0.355, 0.26, 0.032],
      ] as const) {
        legSpine(k, [s * 0.105, py, pz], [s * (0.105 + len * 0.8), py + len * 0.4, pz + len * 0.6], 0.005, DARK);
      }
      // Small tarsal palp tip claw.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.084, 0.192, 0.394], w: 0.0055 },
              { at: [s * 0.076, 0.172, 0.402], w: 0.001 },
            ],
            5,
          ),
          { sides: 10, ends: ["open", 0.001] },
        ),
        JOINT_LIGHT,
        { shine: 0.35 },
      );
    });

    k.part("jaw", [0, 0.29, 0.26], () =>
      both((s) => {
        // Sculpted basal chelicera bulb with chitin collar at claw hinge.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.032, 0.3, 0.254], w: 0.032, h: 0.03 },
                { at: [s * 0.038, 0.272, 0.278], w: 0.036, h: 0.032 },
                { at: [s * 0.04, 0.242, 0.294], w: 0.033, h: 0.029 },
                { at: [s * 0.04, 0.214, 0.302], w: 0.024, h: 0.022 },
              ],
              28,
            ),
            { sides: 32, ends: [0.01, 0.006] },
          ),
          (_x, y) => (y < 0.222 ? JOINT_LIGHT : tone(JOINT, DARK, (y - 0.225) * 22)),
          { shine: 0.3 },
        );

        // Inner cheliceral denticle teeth + fine dark sensory hairs.
        for (const ty of [0.224, 0.236, 0.248, 0.26, 0.272]) {
          k.add(shape.cone(0.0045, 0.014, 12), FANG, { x: s * 0.018, y: ty, z: 0.29, rz: s * 1.4, shine: 0.45 });
        }
        lock(
          k,
          { at: [s * 0.056, 0.268, 0.292], out: [s * 0.7, 0.3, 0.65] },
          {
            long: 0.044,
            w: 0.0085,
            flow: [s * 0.4, -0.8, 0.35],
            lift: 0.2,
            colour: DARK_HAIR,
            tip: HAIR_TIP,
            ridge: 0.25,
            flat: true,
          },
        );

        // Gleaming curved venom claw with sharp tip.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.042, 0.222, 0.302], w: 0.019, h: 0.017 },
                { at: [s * 0.045, 0.188, 0.318], w: 0.016, h: 0.014 },
                { at: [s * 0.04, 0.148, 0.322], w: 0.01, h: 0.009 },
                { at: [s * 0.021, 0.108, 0.304], w: 0.0015, h: 0.0015 },
              ],
              30,
            ),
            { sides: 28, ends: ["open", 0.001] },
          ),
          (_x, y) => (y < 0.14 ? FANG_TIP : FANG),
          { shine: 0.58 },
        );
      }),
    );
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

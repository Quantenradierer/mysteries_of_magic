// High-detail Sprites (docs/art/high-detail.md): double-layered pointed blossom flower hat with green calyx sepals
// and leafy curling stem, expressive fairy face with iris/catchlight eyes, pointed sculpted ears, styled bangs
// and back hair bun with leafy ribbon, layered midrib leaf bodice and double-tiered leaf-petal skirt with vine
// waist belt, smooth articulated limbs with curled-toe leaf slippers and cupped fingers, and finely veined
// iridescent insect wings.
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { between } from "../nature";
import { tone } from "../pelt";
import { both, shade } from "../soldier";
import { SPRITES } from "../sprites";

const SKIN = 0xf3d9b4;
const LEAF = 0x5fb53c;
const LEAF_DARK = 0x3f8426;
const LEAF_TIP = 0xc7e07a;
const PETAL = 0xf08fbc;
const PETAL_TIP = 0xfbd0e2;
const WING = 0xe6fbfb;
const VEIN = 0x74d2dc;
const BLOOM = 0xc9a8f0;
const LIGHT = 0xeaffa0;
const HAIR = 0xd9803a;
const HAIR_DARK = 0xa4541c;
const HAIR_TIP = 0xf29f54;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A sculpted curved leaf or cupped flower petal from `from` to `to`, with central midrib and pointed tip. */
function finePetal(k: Kit, from: V3, to: V3, w: number, out: V3, baseCol: number, tipCol: number, cup = 0.25, sharp = 0.45): void {
  const d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const long = Math.hypot(...d) || 1;
  const fwd: V3 = [d[0] / long, d[1] / long, d[2] / long];
  const outLen = Math.hypot(...out) || 1;
  const up: V3 = [out[0] / outLen, out[1] / outLen, out[2] / outLen];
  const sx = fwd[1] * up[2] - fwd[2] * up[1];
  const sy = fwd[2] * up[0] - fwd[0] * up[2];
  const sz = fwd[0] * up[1] - fwd[1] * up[0];
  const sLen = Math.hypot(sx, sy, sz) || 1;
  const side: V3 = [sx / sLen, sy / sLen, sz / sLen];
  const nUp: V3 = [
    side[1] * fwd[2] - side[2] * fwd[1],
    side[2] * fwd[0] - side[0] * fwd[2],
    side[0] * fwd[1] - side[1] * fwd[0],
  ];

  const tSteps = [0, 0.2, 0.42, 0.64, 0.84, 1];
  const uSteps = [-1, -0.5, 0, 0.5, 1];
  const rows: V3[][] = tSteps.map((t) => {
    const widthProfile = Math.sin(Math.pow(t, 0.7) * Math.PI) * w * (1 - t * sharp) + (1 - t) * w * 0.28;
    const arch = Math.sin(t * Math.PI) * long * 0.14;
    return uSteps.map((u): V3 => {
      const curl = (u * u - 0.35) * w * cup * Math.sin(t * Math.PI);
      // Subtle central midrib ridge along u = 0.
      const rib = (1 - Math.min(1, Math.abs(u) * 3)) * 0.0022 * Math.sin(t * Math.PI);
      return [
        from[0] + d[0] * t + side[0] * u * widthProfile + nUp[0] * (arch + curl + rib),
        from[1] + d[1] * t + side[1] * u * widthProfile + nUp[1] * (arch + curl + rib),
        from[2] + d[2] * t + side[2] * u * widthProfile + nUp[2] * (arch + curl + rib),
      ];
    });
  });

  k.add(sheet(rows, 0.003), (x, y, z) => {
    const t = Math.hypot(x - from[0], y - from[1], z - from[2]) / long;
    return tone(baseCol, tipCol, Math.max(0, (t - 0.2) * 1.25));
  }, { thin: 0.3 });
}

/** A sculpted flowing hair strand with smooth curve, oriented around the head's outward normal. */
function hairStrand(k: Kit, points: readonly V3[], w: number, h: number, side: V3, baseCol = HAIR, tipCol = HAIR_TIP): void {
  const rings = smooth(points.map((at, i, all) => {
    const t = i / (all.length - 1);
    const scale = i === all.length - 1 ? 0.08 : 1 - t * 0.3;
    return { at, w: w * scale, h: h * scale };
  }), 7);
  const start = points[0]!;
  const end = points[points.length - 1]!;
  const len = Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]) || 1;
  k.add(sweep(rings, { sides: 6, ends: ["open", 0.001], side }), (x, y, z) => {
    const t = Math.hypot(x - start[0], y - start[1], z - start[2]) / len;
    return t < 0.25 ? tone(HAIR_DARK, baseCol, t * 4) : tone(baseCol, tipCol, (t - 0.25) * 1.2);
  });
}

/** One delicate iridescent insect wing with symmetric branching physical veins and fine membrane. */
function fineWing(k: Kit, root: V3, middle: V3, w: number, h: number, tilt: number): void {
  const n = 30;
  const edge = Array.from({ length: n }, (_, i): V3 => {
    const a = (i / (n - 1)) * TAU;
    const [x, y] = [Math.cos(a) * w, Math.sin(a) * h];
    return [
      middle[0] + x * Math.cos(tilt) - y * Math.sin(tilt),
      middle[1] + x * Math.sin(tilt) + y * Math.cos(tilt),
      middle[2] - Math.abs(y) * 0.12 - Math.cos(a * 2) * 0.004,
    ];
  });
  const longOf = (p: V3): number => Math.hypot(p[0] - root[0], p[1] - root[1], p[2] - root[2]);
  const ringFracs = [0.03, 0.22, 0.44, 0.66, 0.85, 1];
  const rows = ringFracs.map((f) => edge.map((p) => between(root, p, f)));
  k.add(sheet(rows, 0.003), (x, y, z) => {
    const d = Math.hypot(x - root[0], y - root[1], z - root[2]);
    const off = edge.map((p) => {
      const q = between(root, p, Math.min(1, d / longOf(p)));
      return Math.hypot(x - q[0], y - q[1], z - q[2]);
    });
    const i = off.indexOf(Math.min(...off));
    const t = d / longOf(edge[i]!);
    const veinTone = i % 3 === 0 ? tone(WING, VEIN, 0.45) : WING;
    return tone(veinTone, i > n / 2 ? VEIN : BLOOM, (t - 0.68) * 2.8);
  }, { thin: 0.55, shine: 0.35 });

  // Symmetric 3D physical veins centered inside the membrane so both front and back show crisp vein ribs.
  const veinIndices = [4, 8, 12, 17, 22, 27];
  const veinLines: V3[][] = [];
  for (const idx of veinIndices) {
    const target = edge[idx]!;
    const far = idx === 8 || idx === 17 ? 0.96 : 0.85;
    const pts = [0.03, 0.34, 0.66, far].map((t) => between(root, target, t));
    veinLines.push(pts);
    k.add(sweep(pts.map((at, j) => ({ at, w: 0.0038 * (1 - j * 0.22) })), { sides: 5, ends: ["open", 0.001] }), tone(VEIN, WING, 0.25), { shine: 0.45 });
  }
  // Delicate dragonfly-like cross-veins connecting adjacent primary veins near mid-wing.
  for (let kIdx = 0; kIdx < veinLines.length - 1; kIdx++) {
    for (const seg of [1, 2]) {
      const a = veinLines[kIdx]![seg]!;
      const b = veinLines[kIdx + 1]![seg]!;
      k.add(sweep([{ at: a, w: 0.0022 }, { at: b, w: 0.0022 }], { sides: 4, ends: ["open", "open"] }), tone(VEIN, WING, 0.4), { shine: 0.4 });
    }
  }
}

function sprite(k: Kit): void {
  // Sculpted leaf-wrapped bodice with waist vine belt and dewdrop bud.
  k.add(sweep(smooth([
    { at: [0, 0.178, 0], w: 0.052, h: 0.046 },
    { at: [0, 0.215, 0], w: 0.044, h: 0.038 },
    { at: [0, 0.242, 0], w: 0.035, h: 0.031 },
    { at: [0, 0.278, 0], w: 0.046, h: 0.037 },
    { at: [0, 0.302, 0], w: 0.036, h: 0.03 },
    { at: [0, 0.318, 0], w: 0.022, h: 0.02 },
  ], 10), { sides: 18 }), (_x, y) => (y < 0.205 ? LEAF_DARK : LEAF));

  // Vine waist sash + glowing dewdrop clasp.
  const beltPts = Array.from({ length: 15 }, (_, i) => {
    const a = (i / 14) * TAU;
    return { at: [Math.sin(a) * 0.037, 0.238 + Math.sin(a * 2) * 0.004, Math.cos(a) * 0.033] as V3, w: 0.0048 };
  });
  k.add(sweep(beltPts, { sides: 6, ends: ["open", "open"] }), LEAF_DARK);
  k.add(shape.gem(0.0068), LIGHT, { y: 0.238, z: 0.036, glow: true });

  // Double-tiered sculpted leaf skirt (9 lower leaves + 7 staggered upper peplum leaves).
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    finePetal(k, [x * 0.032, 0.228, z * 0.028], [x * 0.098, 0.105, z * 0.09], 0.038, [x, 0.3, z], i % 2 ? LEAF : shade(LEAF, 1.18), LEAF_TIP, 0.28, 0.55);
  }
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * TAU;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    finePetal(k, [x * 0.034, 0.238, z * 0.03], [x * 0.072, 0.158, z * 0.066], 0.03, [x, 0.35, z], LEAF_DARK, shade(LEAF, 1.25), 0.25, 0.55);
  }
  // Leaf shoulder collar.
  both((s) => {
    finePetal(k, [s * 0.014, 0.318, 0.012], [s * 0.066, 0.286, 0.012], 0.025, [0, 1, 0.3], shade(LEAF, 1.2), LEAF_TIP, 0.22, 0.5);
    finePetal(k, [s * 0.012, 0.316, -0.008], [s * 0.056, 0.29, -0.032], 0.022, [0, 1, -0.3], LEAF, LEAF_TIP, 0.22, 0.5);
  });

  k.part("head", [0, 0.32, 0], () => {
    // Smooth sculpted fairy head and chin.
    k.add(sweep(smooth([
      { at: [0, 0.324, 0.006], w: 0.036, h: 0.038 },
      { at: [0, 0.355, 0.008], w: 0.078, h: 0.074 },
      { at: [0, 0.398, 0.004], w: 0.094, h: 0.088 },
      { at: [0, 0.442, -0.001], w: 0.084, h: 0.08 },
      { at: [0, 0.468, -0.003], w: 0.058, h: 0.058 },
    ], 12), { sides: 22, ends: [0.008, 0.02] }), (_x, y) => (y > 0.447 ? HAIR : SKIN), { crisp: true });

    // Full sculpted auburn hair volume covering crown, nape, and back of head cleanly.
    k.add(sweep(smooth([
      { at: [0, 0.338, -0.028], w: 0.066, h: 0.056 },
      { at: [0, 0.372, -0.026], w: 0.086, h: 0.072 },
      { at: [0, 0.412, -0.02], w: 0.1, h: 0.082 },
      { at: [0, 0.46, -0.01], w: 0.088, h: 0.082 },
    ], 9), { sides: 18, ends: [0.014, 0.02] }), (_x, y) => (y < 0.355 ? HAIR_DARK : HAIR));

    // Styled wavy back hair locks hugging the hair volume + a cute low braided bun tied with a leaf ribbon!
    for (const a of [2.05, 2.55, 3.14, 3.73, 4.23]) {
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      hairStrand(k, [
        [sx * 0.074, 0.44, -0.016 + cz * 0.064],
        [sx * 0.088, 0.39, -0.022 + cz * 0.074],
        [sx * 0.052, 0.348, -0.022 + cz * 0.052],
      ], 0.024, 0.012, [cz, 0, -sx]);
    }
    // Back hair bun and green leaf ribbon tie.
    k.add(new SphereGeometry(0.032, 10, 7), HAIR_DARK, { y: 0.348, z: -0.088, s: [1.1, 0.9, 0.8] });
    k.add(sweep([
      { at: [-0.024, 0.362, -0.078], w: 0.005 },
      { at: [0, 0.37, -0.088], w: 0.006 },
      { at: [0.024, 0.362, -0.078], w: 0.005 },
    ], { sides: 5, ends: [0.002, 0.002] }), LEAF);
    both((s) => finePetal(k, [0, 0.365, -0.09], [s * 0.038, 0.336, -0.104], 0.014, [s * 0.2, 0.3, -1], LEAF, LEAF_TIP, 0.2, 0.5));

    // Richer bangs and cheek-framing sidelocks with radial tangent orientation.
    for (const [a, yTop, drop, w] of [
      [-1.12, 0.446, 0.092, 0.02],
      [-0.78, 0.458, 0.066, 0.022],
      [-0.44, 0.466, 0.048, 0.022],
      [-0.12, 0.47, 0.04, 0.021],
      [0.18, 0.47, 0.042, 0.021],
      [0.48, 0.466, 0.05, 0.022],
      [0.82, 0.458, 0.068, 0.022],
      [1.14, 0.446, 0.094, 0.02],
    ] as const) {
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      hairStrand(k, [
        [sx * 0.07, yTop + 0.01, cz * 0.068],
        [sx * 0.091, yTop - drop * 0.45, cz * 0.086],
        [sx * 0.088, yTop - drop, cz * 0.078],
      ], w, w * 0.55, [cz, 0, -sx]);
    }

    both((s) => {
      // Expressive large fairy eyes: dark lash rim, forest-green iris, dark pupil & bright catchlight.
      k.add(new SphereGeometry(0.02, 10, 7), 0x1e281d, { x: s * 0.037, y: 0.4, z: 0.081, s: [0.92, 1.38, 0.48] });
      k.add(new SphereGeometry(0.016, 9, 6), 0x3b7a4c, { x: s * 0.037, y: 0.399, z: 0.0835, s: [0.85, 1.25, 0.48] });
      k.add(new SphereGeometry(0.01, 7, 5), 0x141b14, { x: s * 0.037, y: 0.399, z: 0.086, s: [0.82, 1.15, 0.48] });
      k.add(shape.gem(0.0068), 0xffffff, { x: s * 0.033, y: 0.41, z: 0.093 });
      // Delicate arched brows & rosy cheeks.
      k.add(sweep([
        { at: [s * 0.02, 0.427, 0.084], w: 0.0032 },
        { at: [s * 0.038, 0.432, 0.078], w: 0.0034 },
        { at: [s * 0.056, 0.426, 0.068], w: 0.0022 },
      ], { sides: 4, ends: ["open", "open"] }), HAIR_DARK);
      k.add(new SphereGeometry(0.015, 7, 5), 0xf2ad94, { x: s * 0.058, y: 0.366, z: 0.066, ry: s * 0.7, s: [1, 0.72, 0.35] });

      // Sculpted long pointed fairy ears with inner ear hollow.
      k.add(sweep(smooth([
        { at: [s * 0.078, 0.4, 0], w: 0.02, h: 0.011 },
        { at: [s * 0.112, 0.418, -0.008], w: 0.018, h: 0.009 },
        { at: [s * 0.145, 0.442, -0.02], w: 0.011, h: 0.006 },
        { at: [s * 0.168, 0.464, -0.032], w: 0.001, h: 0.001 },
      ], 7), { sides: 8, ends: ["open", "open"], side: [0, 1, 0] }), (_px, _py, pz) => (pz > -0.008 ? shade(SKIN, 0.9) : SKIN));
    });

    // Dainty nose & smiling lips.
    k.add(sweep([{ at: [0, 0.394, 0.084], w: 0.006 }, { at: [0, 0.38, 0.091], w: 0.008 }], { sides: 6, ends: [0.002, 0.003] }), 0xe8b890);
    k.add(new SphereGeometry(0.0115, 8, 5), 0xc9655c, { y: 0.355, z: 0.077, s: [1.25, 0.5, 0.42] });

    // Double-layered pointed blossom flower hat (6 outer cupped star-pointed petals + 6 inner staggered petals + green calyx).
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * TAU;
      const [x, z] = [Math.sin(a), Math.cos(a)];
      finePetal(k, [x * 0.014, 0.515, z * 0.014 - 0.012], [x * 0.132, 0.46, z * 0.124 - 0.012], 0.058, [x * 0.4, 1, z * 0.4], i % 2 ? PETAL : shade(PETAL, 1.12), PETAL_TIP, 0.32, 0.68);
      finePetal(k, [x * 0.012, 0.522, z * 0.012 - 0.012], [x * 0.068, 0.504, z * 0.064 - 0.012], 0.02, [x * 0.3, 1, z * 0.3], LEAF_DARK, LEAF, 0.2, 0.65);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const [x, z] = [Math.sin(a), Math.cos(a)];
      finePetal(k, [x * 0.012, 0.505, z * 0.012 - 0.012], [x * 0.104, 0.454, z * 0.098 - 0.012], 0.045, [x * 0.35, 1, z * 0.35], shade(PETAL, 0.94), PETAL, 0.28, 0.68);
    }
    // Curved green flower stem + bud leaf.
    k.add(sweep(smooth([
      { at: [0, 0.51, -0.012], w: 0.026 },
      { at: [0, 0.532, -0.014], w: 0.014 },
      { at: [0.006, 0.562, -0.018], w: 0.009 },
      { at: [0.014, 0.588, -0.022], w: 0.005 },
    ], 8), { sides: 10, ends: ["open", 0.004] }), LEAF);
    finePetal(k, [0.006, 0.558, -0.018], [-0.032, 0.576, -0.008], 0.015, [0, 1, 0.2], LEAF, LEAF_TIP, 0.25, 0.55);
  });

  both((s) => {
    const shoulder: V3 = [s * 0.043, 0.292, 0.002];
    const elbow: V3 = [s * 0.092, 0.247, 0.03];
    const hand: V3 = [s * 0.12, 0.262, 0.098];
    k.part(s > 0 ? "armL" : "armR", shoulder, () => {
      const upperEnd = lerp(elbow, hand, 0.05);
      k.add(sweep(smooth([
        { at: shoulder, w: 0.0165 },
        { at: lerp(shoulder, elbow, 0.5), w: 0.0145 },
        { at: elbow, w: 0.0135 },
        { at: upperEnd, w: 0.0105 },
      ], 7), { sides: 12, ends: [0.006, "open"], side: [0, 0, 1] }), SKIN);
      k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
        const lowerStart = lerp(elbow, shoulder, 0.06);
        k.add(sweep(smooth([
          { at: lowerStart, w: 0.0125 },
          { at: elbow, w: 0.014 },
          { at: lerp(elbow, hand, 0.55), w: 0.0125 },
          { at: hand, w: 0.0135 },
        ], 7), { sides: 12, ends: ["open", 0.009] }), SKIN);
        for (const [fx, fz] of [[-0.009, 0.008], [-0.003, 0.012], [0.003, 0.012], [0.009, 0.008]] as const) {
          k.add(sweep([
            { at: [hand[0] + fx, hand[1] + 0.002, hand[2] + fz * 0.4], w: 0.0034 },
            { at: [hand[0] + fx * 1.1, hand[1] + 0.012, hand[2] + fz * 1.1], w: 0.0024 },
          ], { sides: 5, ends: ["open", 0.0015] }), SKIN);
        }
        k.part(s > 0 ? "x1" : "spark", hand, () => {
          k.add(new SphereGeometry(0.034, 14, 10), LIGHT, { x: hand[0], y: hand[1] + 0.02, z: hand[2] + 0.012, glow: true });
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU + 0.4;
            k.add(shape.gem(0.011), 0xffffff, {
              x: hand[0] + Math.cos(a) * 0.045,
              y: hand[1] + 0.02 + Math.sin(a) * 0.045,
              z: hand[2] + 0.016,
              glow: true,
              s: [0.55, 1.05, 0.55],
            });
          }
        });
      });
    });

    const [hip, knee, foot]: [V3, V3, V3] = [[s * 0.024, 0.18, 0], [s * 0.032, 0.105, 0.012], [s * 0.034, 0.045, -0.012]];
    k.part(s > 0 ? "legL" : "legR", hip, () => {
      k.add(sweep(smooth([
        { at: hip, w: 0.02 },
        { at: lerp(hip, knee, 0.45), w: 0.018 },
        { at: knee, w: 0.0155 },
        { at: lerp(knee, foot, 0.5), w: 0.014 },
        { at: foot, w: 0.012 },
      ], 10), { sides: 14, ends: [0, 0.006] }), SKIN);
      k.add(sweep(smooth([
        { at: [foot[0], 0.056, foot[2] - 0.015], w: 0.0185, h: 0.0185 },
        { at: [foot[0], 0.038, foot[2] + 0.012], w: 0.021, h: 0.016 },
        { at: [foot[0], 0.034, foot[2] + 0.04], w: 0.015, h: 0.011 },
        { at: [foot[0], 0.045, foot[2] + 0.064], w: 0.003, h: 0.003 },
      ], 8), { sides: 12, ends: [0.006, 0.002] }), (_x, y) => (y > 0.048 ? LEAF : shade(LEAF, 0.8)));
    });

    const root: V3 = [s * 0.014, 0.275, -0.05];
    k.part(s > 0 ? "wingL" : "wingR", root, () => {
      fineWing(k, root, [s * 0.19, 0.43, -0.165], 0.1, 0.19, -s * 0.72);
      k.part(s > 0 ? "tipL" : "tipR", root, () => fineWing(k, root, [s * 0.14, 0.2, -0.07], 0.068, 0.125, -s * 2.0));
    });
  });
}

export const sprites: Finished = {
  ...SPRITES,
  build: sprite,
};

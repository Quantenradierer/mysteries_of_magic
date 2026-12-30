// High-detail Efreet (docs/art/high-detail.md): sculpted muscular crimson torso with anatomical chest, abs, serratus
// and back scapulae; ornate hammered gold collar with pendants; detailed genie face with brow ridges, large glowing eyes,
// layered curled moustache, ringed beard, pointed ears with hoop earrings, diagonal-fold turban with jewelled filigree brooch
// and flame plume; articulated hands, fuller-grooved bevelled scimitar curving backward, multi-tongue spell vortex,
// vivid pleated silk sash in owner's colour, and swirling fluted lower flame with glowing volcanic cinders.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { TAU } from "../../motion";
import type { PartName } from "../../rig";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { eye, lerp, mix, ring, spike, tongue } from "../chaos";
import { EFREET_GAIT } from "../efreet";
import type { Finished } from "../finished";
import { tone } from "../pelt";
import { both, GOLD, shade } from "../soldier";

const SKIN = 0xc9492f;
const SKIN_LIGHT = 0xde623c;
const SKIN_DARK = 0x942b20;
const BEARD = 0x3a2020;
const BEARD_DARK = 0x241212;
const BLADE = 0xdfe6ee;
const BLADE_EDGE = 0xf4f8fc;
const FULLER = 0x8a96a3;
const HALF = Math.PI / 2;

/** Red skin lit from the fire below and shaded cleanly along crevices and the back. */
const hide = (_x: number, y: number, _z: number, n: { y: number; z: number }): number => {
  const glowUp = Math.max(0, (0.56 - y) * 3.5);
  const lit = mix(SKIN, 0xf07222, glowUp);
  const backShade = Math.max(0, -n.z * 0.65 - 0.1);
  const topHighlight = Math.max(0, n.y * 0.28);
  return mix(mix(lit, SKIN_LIGHT, topHighlight), SKIN_DARK, backShade);
};

const TRUNK: readonly Ring[] = smooth([
  ring(0, 0.4, 0, 0.098, 0.082),
  ring(0, 0.46, 0.002, 0.104, 0.084),
  ring(0, 0.535, 0.008, 0.135, 0.098),
  ring(0, 0.62, 0.012, 0.166, 0.112),
  ring(0, 0.685, 0.004, 0.134, 0.09),
  ring(0, 0.735, 0.005, 0.058, 0.055),
], 22);

const TAIL_BASE: readonly Ring[] = [
  ring(0, 0.42, 0, 0.1, 0.085),
  ring(0.005, 0.35, 0.002, 0.128, 0.112),
  ring(0.02, 0.27, 0.004, 0.128, 0.115),
  ring(0.03, 0.19, -0.01, 0.1, 0.092),
  ring(0.0, 0.12, -0.04, 0.072, 0.066),
  ring(-0.06, 0.075, -0.07, 0.049, 0.045),
  ring(-0.115, 0.07, -0.13, 0.03, 0.028),
  ring(-0.12, 0.11, -0.2, 0.012, 0.012),
];

const LICKS: readonly PartName[] = ["x3", "x4", "x5", "x6", "x7", "x8"];

/** Adds sculpted spiral flame ribs to a swept flame column without changing its bounds. */
function flutedFlame(
  rings: readonly Ring[],
  sides: number,
  lobes: number,
  twist: number,
  depth: number,
  ends: readonly [number | "open", number | "open"],
) {
  const g = sweep(rings, { sides, ends });
  const p = g.getAttribute("position") as BufferAttribute;
  const count = rings.length;
  for (let j = 0; j < count; j++) {
    const t = j / Math.max(1, count - 1);
    const [cx, , cz] = rings[j]!.at;
    const amp = depth * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.85);
    for (let i = 0; i < sides; i++) {
      const idx = j * sides + i;
      const a = (i / sides) * TAU + t * twist;
      const f = 1 + Math.sin(a * lobes) * amp;
      p.setX(idx, cx + (p.getX(idx) - cx) * f);
      p.setZ(idx, cz + (p.getZ(idx) - cz) * f);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Hammered gold cuff or bracer ring with raised bevel rims and studs. */
function goldBand(k: Kit, r: number, h: number, sides = 16, studs = 10): void {
  k.add(lathe([
    [r * 0.96, -h * 0.54],
    [r * 1.07, -h * 0.44],
    [r * 1.02, -h * 0.24],
    [r * 1.05, 0],
    [r * 1.02, h * 0.24],
    [r * 1.07, h * 0.44],
    [r * 0.96, h * 0.54],
  ], sides, { ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > h * 0.3 ? shade(GOLD, 1.14) : GOLD), { shine: 0.8, crisp: true });
  for (let i = 0; i < studs; i++) {
    const a = ((i + 0.5) / studs) * TAU;
    k.add(new SphereGeometry(r * 0.105, 5, 4), shade(GOLD, 1.2), { x: Math.cos(a) * r * 1.06, z: Math.sin(a) * r * 1.06, shine: 0.88 });
  }
}

/** Sculpted muscular arm, ornate gold armbands/bracers, backward-curving scimitar in right hand, open spell hand in left. */
function buildArm(k: Kit, s: 1 | -1): void {
  const right = s < 0;
  const shoulder: V3 = [s * 0.172, 0.66, 0];
  const elbow: V3 = right ? [-0.305, 0.58, 0.0] : [0.3, 0.55, 0.02];
  const wrist: V3 = right ? [-0.325, 0.705, 0.115] : [0.315, 0.6, 0.175];

  k.part(right ? "armR" : "armL", shoulder, () => {
    const upperRings = smooth([
      { at: [s * 0.135, 0.672, 0], w: 0.058, h: 0.055 },
      { at: lerp(shoulder, elbow, 0.18), w: 0.065, h: 0.061 },
      { at: lerp(shoulder, elbow, 0.46), w: 0.063, h: 0.059 },
      { at: lerp(shoulder, elbow, 0.76), w: 0.051, h: 0.049 },
      { at: elbow, w: 0.044, h: 0.043 },
    ], 12);
    k.add(sweep(upperRings, { sides: 16, ends: [0.02, 0.02], side: [0, 0, 1] }), hide, { shine: 0.1 });
    k.add(new SphereGeometry(0.06, 12, 9), hide, { x: s * 0.173, y: 0.664, z: 0.002, s: [1.04, 1.02, 0.94], shine: 0.1 });

    // Ornate upper armband with bevelled rims and studs.
    const m = lerp(shoulder, elbow, 0.62);
    k.group({ x: m[0], y: m[1], z: m[2], rz: Math.atan2(elbow[1] - shoulder[1], elbow[0] - shoulder[0]) - HALF }, () => {
      goldBand(k, 0.058, 0.036, 16, 10);
    });

    k.part(right ? "foreR" : "foreL", elbow, () => {
      const foreRings = smooth([
        { at: elbow, w: 0.044, h: 0.043 },
        { at: lerp(elbow, wrist, 0.25), w: 0.053, h: 0.05 },
        { at: lerp(elbow, wrist, 0.55), w: 0.049, h: 0.046 },
        { at: lerp(elbow, wrist, 0.85), w: 0.039, h: 0.037 },
        { at: wrist, w: 0.034, h: 0.032 },
      ], 11);
      k.add(sweep(foreRings, { sides: 16, ends: [0.012, 0.01], side: [1, 0, 0] }), hide, { shine: 0.1 });

      // Ornate gold vambrace with flared elbow lip, trim rings, and raised boss.
      const bracerRings: Ring[] = smooth([
        { at: lerp(elbow, wrist, 0.52), w: 0.055, h: 0.052 },
        { at: lerp(elbow, wrist, 0.6), w: 0.052, h: 0.049 },
        { at: lerp(elbow, wrist, 0.78), w: 0.049, h: 0.046 },
        { at: lerp(elbow, wrist, 0.94), w: 0.047, h: 0.044 },
        { at: lerp(elbow, wrist, 1.0), w: 0.043, h: 0.04 },
      ], 10);
      k.add(sweep(bracerRings, { sides: 16, ends: ["open", "open"], side: [1, 0, 0] }), (x, y, z) => {
        const d = Math.hypot(x - elbow[0], y - elbow[1], z - elbow[2]);
        return d < 0.098 || d > 0.155 ? shade(GOLD, 1.15) : GOLD;
      }, { shine: 0.8, crisp: true });
      const midBrace = lerp(elbow, wrist, 0.76);
      k.add(new SphereGeometry(0.014, 8, 6), shade(GOLD, 1.2), { x: midBrace[0] + s * 0.042, y: midBrace[1], z: midBrace[2], s: [0.45, 0.82, 1.12], shine: 0.88 });

      if (right) {
        k.part("weapon", [wrist[0], wrist[1] + 0.03, wrist[2] + 0.015], () => {
          k.group({ x: wrist[0], y: wrist[1] + 0.03, z: wrist[2] + 0.015, rx: 0.12, rz: 0.28 }, () => {
            // Sculpted closed fist: palm + 4 wrapped fingers + thumb locking round the hilt.
            k.add(sweep([
              { at: [0, -0.034, -0.004], w: 0.038, h: 0.038 },
              { at: [0, 0.034, -0.004], w: 0.038, h: 0.038 },
            ], { sides: 12, ends: [0.01, 0.01], square: 2.5 }), SKIN);
            for (let f = 0; f < 4; f++) {
              const fy = -0.028 + f * 0.019;
              k.add(sweep(smooth([
                { at: [-0.028, fy, -0.006], w: 0.01, h: 0.0095 },
                { at: [-0.024, fy, 0.026], w: 0.0105, h: 0.0095 },
                { at: [0.016, fy, 0.032], w: 0.0095, h: 0.009 },
                { at: [0.028, fy, 0.008], w: 0.008, h: 0.008 },
              ], 8), { sides: 8, ends: ["open", 0.005], side: [0, 1, 0] }), shade(SKIN, 1.04));
            }
            k.add(sweep(smooth([
              { at: [-0.024, 0.028, 0.006], w: 0.011 },
              { at: [0.004, 0.036, 0.024], w: 0.0105 },
              { at: [0.026, 0.018, 0.028], w: 0.0085 },
            ], 7), { sides: 8, ends: ["open", 0.005], side: [0, 1, 0] }), shade(SKIN, 1.06));

            // Cord-bound grip with spiral gold wire ridges and bulbous faceted pommel.
            k.add(lathe(Array.from({ length: 13 }, (_, i) => [i % 2 ? 0.019 : 0.016, -0.07 + i * 0.01] as const), 12, { ends: ["open", "open"] }), (_x, y) => (Math.round((y + 0.07) / 0.01) % 2 ? GOLD : BEARD), { shine: 0.38 });
            k.add(lathe([[0.012, -0.016], [0.026, -0.006], [0.028, 0.004], [0.018, 0.014]], 12, { ends: [0.004, "open"] }), GOLD, { y: -0.082, shine: 0.8 });
            k.add(shape.gem(0.012), 0xe83b28, { y: -0.102, shine: 0.85 });

            // Ornate curved gold crossguard with swept quillons and central collar.
            k.add(sweep(smooth([
              { at: [0, 0.068, -0.074], w: 0.012, h: 0.011 },
              { at: [0, 0.056, -0.044], w: 0.014, h: 0.012 },
              { at: [0, 0.052, 0], w: 0.021, h: 0.016 },
              { at: [0, 0.056, 0.044], w: 0.014, h: 0.012 },
              { at: [0, 0.072, 0.078], w: 0.013, h: 0.012 },
            ], 13), { sides: 8, ends: [0.005, 0.005], side: [1, 0, 0] }), GOLD, { shine: 0.82 });
            k.add(new SphereGeometry(0.016, 8, 6), GOLD, { y: 0.068, z: -0.074, shine: 0.82 });
            k.add(new SphereGeometry(0.016, 8, 6), GOLD, { y: 0.072, z: 0.078, shine: 0.82 });

            // Sculpted bevelled & fuller-grooved curved scimitar curving BACKWARD (-z), matching ordinary efreet silhouette!
            const spineCurve: readonly [y: number, z: number, halfW: number, thick: number][] = [
              [0.06, -0.001, 0.022, 0.0082],
              [0.12, 0.004, 0.026, 0.0082],
              [0.19, -0.004, 0.031, 0.008],
              [0.26, -0.022, 0.037, 0.0078],
              [0.33, -0.058, 0.044, 0.0076],
              [0.385, -0.104, 0.049, 0.007],
              [0.422, -0.152, 0.039, 0.0052],
              [0.435, -0.192, 0.015, 0.003],
              [0.435, -0.206, 0.002, 0.0015],
            ];
            const bladeRings: Ring[] = smooth(spineCurve.map(([y, z, w, h]) => ({ at: [0, y, z], w: h, h: w })), 20);
            const blade = sweep(bladeRings, { sides: 8, ends: ["open", 0.002], side: [1, 0, 0] });
            const bp = blade.getAttribute("position") as BufferAttribute;
            for (let j = 0; j < bladeRings.length; j++) {
              const t = j / (bladeRings.length - 1);
              const inFuller = t > 0.08 && t < 0.72;
              const center = bladeRings[j]!.at;
              for (const idx of [0, 4]) {
                const kIdx = j * 8 + idx;
                bp.setX(kIdx, bp.getX(kIdx) * (inFuller ? 0.5 : 0.92));
              }
              for (const idx of [1, 3, 5, 7]) {
                const kIdx = j * 8 + idx;
                bp.setX(kIdx, bp.getX(kIdx) * 1.12);
                bp.setY(kIdx, center[1] + (bp.getY(kIdx) - center[1]) * 0.58);
                bp.setZ(kIdx, center[2] + (bp.getZ(kIdx) - center[2]) * 0.58);
              }
            }
            blade.computeVertexNormals();
            k.add(blade, (x, y, z) => {
              const distFromMid = Math.abs(x);
              if (y < 0.095 && distFromMid < 0.0055) return GOLD;
              if (distFromMid < 0.0046 && y < 0.36 && z > -0.1) return FULLER;
              return y > 0.33 ? BLADE_EDGE : BLADE;
            }, { shine: 0.9, facet: true });
          });
        });
        return;
      }

      // Open spellcasting left hand with sculpted palm and 5 jointed, tapered fingers.
      k.group({ x: wrist[0], y: wrist[1] + 0.012, z: wrist[2] + 0.035 }, () => {
        k.add(sweep(smooth([
          { at: [0, -0.01, -0.036], w: 0.034, h: 0.022 },
          { at: [0, -0.007, -0.008], w: 0.044, h: 0.021 },
          { at: [0, -0.004, 0.022], w: 0.048, h: 0.019 },
        ], 7), { sides: 12, ends: [0.01, 0.008] }), hide);
        for (const [idx, x] of [-0.035, -0.012, 0.012, 0.035].entries()) {
          const len = idx === 1 || idx === 2 ? 1.06 : 0.92;
          k.add(sweep(smooth([
            { at: [x, -0.005, 0.02], w: 0.0115 },
            { at: [x * 1.15, -0.001, 0.044 * len], w: 0.011 },
            { at: [x * 1.25, 0.009, 0.066 * len], w: 0.0092 },
            { at: [x * 1.32, 0.037 * len, 0.088 * len], w: 0.0062 },
          ], 8), { sides: 8, ends: ["open", 0.004] }), hide);
        }
        k.add(sweep(smooth([
          { at: [-0.036, -0.002, -0.012], w: 0.0135 },
          { at: [-0.054, 0.018, -0.004], w: 0.011 },
          { at: [-0.066, 0.04, 0.002], w: 0.0075 },
        ], 7), { sides: 8, ends: [0.004, 0.005] }), hide);
      });

      // Multi-layered magical flame vortex hovering over open palm.
      k.part("spark", [wrist[0], wrist[1] + 0.085, wrist[2] + 0.05], () => {
        const [x, y, z] = [wrist[0], wrist[1] + 0.06, wrist[2] + 0.05];
        k.add(new SphereGeometry(0.031, 10, 8), 0xfff6be, { x, y: y + 0.038, z, s: [0.9, 1.35, 0.9], glow: true });
        tongue(k, [x, y, z], { height: 0.185, width: 0.055, curl: 0.36, sides: 10, lean: [0.0, -0.03] });
        tongue(k, [x + 0.032, y + 0.005, z - 0.012], { height: 0.12, width: 0.033, curl: 0.35, sides: 7, lean: [0.045, -0.025], from: 0.2 });
        tongue(k, [x - 0.03, y + 0.005, z + 0.012], { height: 0.11, width: 0.032, curl: -0.35, sides: 7, lean: [-0.038, 0.01], from: 0.2 });
        tongue(k, [x + 0.01, y + 0.015, z + 0.028], { height: 0.1, width: 0.025, curl: 0.4, sides: 6, lean: [0.02, 0.03], from: 0.25 });
        tongue(k, [x - 0.012, y + 0.012, z - 0.026], { height: 0.105, width: 0.025, curl: -0.4, sides: 6, lean: [-0.02, -0.03], from: 0.25 });
        for (const [ex, ey, ez, er] of [
          [0.022, 0.145, 0.015, 0.007],
          [-0.025, 0.165, -0.01, 0.006],
          [0.005, 0.19, -0.018, 0.0055],
          [-0.015, 0.135, 0.024, 0.005],
        ] as const) {
          k.add(shape.gem(er), 0xffcf56, { x: x + ex, y: y + ey, z: z + ez, glow: true });
        }
      });
    });
  });
}

/** Detailed Efreet head: sculpted brow, large glowing eyes with eyelids, curled handlebar moustache, ringed beard, pointed ears & crisp-folded turban. */
function buildHead(k: Kit, banner: number): void {
  k.part("head", [0, 0.74, 0.01], () => {
    k.group({ y: 0.835, z: 0.03, s: 1.2 }, () => {
      const faceRings = smooth([
        ring(0, -0.075, 0.018, 0.035, 0.036),
        ring(0, -0.052, 0.014, 0.054, 0.052),
        ring(0, -0.024, 0.01, 0.065, 0.062),
        ring(0, 0.005, 0.004, 0.072, 0.07),
        ring(0, 0.045, -0.002, 0.066, 0.067),
      ], 11);
      const cranium = sweep(faceRings, { sides: 22, ends: [0.01, 0.01] });
      const cp = cranium.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        let [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
        if (z > 0.02 && y > -0.015 && y < 0.03) {
          const dEye = Math.hypot(Math.abs(x) - 0.03, y - 0.006);
          if (dEye < 0.023) z -= (0.023 - dEye) * 0.45;
        }
        if (z > 0.02 && y > -0.035 && y < -0.004 && Math.abs(x) > 0.025) {
          x *= 1.05;
          z += 0.005;
        }
        cp.setXYZ(i, x, y, z);
      }
      cranium.computeVertexNormals();
      k.add(cranium, (x, y, z) => {
        const socket = z > 0.025 && y > -0.012 && y < 0.028 && Math.hypot(Math.abs(x) - 0.03, y - 0.006) < 0.02;
        return socket ? SKIN_DARK : z < -0.02 ? shade(SKIN, 0.88) : SKIN;
      });

      // Hooked genie nose with bridge & nostrils.
      k.add(sweep(smooth([
        ring(0, 0.02, 0.066, 0.009, 0.009),
        ring(0, 0.002, 0.077, 0.011, 0.011),
        ring(0, -0.014, 0.086, 0.0155, 0.0135),
        ring(0, -0.023, 0.073, 0.011, 0.009),
      ], 8), { sides: 10, ends: [0.003, 0.003] }), shade(SKIN, 0.94));
      both((s) => {
        k.add(new SphereGeometry(0.0065, 6, 5), shade(SKIN, 0.9), { x: s * 0.011, y: -0.019, z: 0.074 });
      });

      // Sneering mouth & lips.
      k.add(sweep([-0.022, -0.01, 0, 0.01, 0.022].map((x): Ring => ({
        at: [x, -0.045 + Math.abs(x) * 0.14, 0.064 - x * x * 12],
        w: Math.abs(x) > 0.015 ? 0.0025 : 0.005,
      })), { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), shade(SKIN_DARK, 0.82));

      both((s) => {
        // Large bright glowing golden eyes with dark vertical slit pupil and sculpted lower lid.
        eye(k, [s * 0.029, 0.008, 0.061], 0.0155, 0xfff084, s);
        k.add(sweep([
          { at: [s * 0.014, -0.004, 0.064], w: 0.0035 },
          { at: [s * 0.03, -0.006, 0.065], w: 0.004 },
          { at: [s * 0.045, -0.002, 0.056], w: 0.003 },
        ], { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), shade(SKIN, 0.86));
        // Fierce sweeping dark eyebrows.
        k.add(sweep(smooth([
          { at: [s * 0.006, 0.015, 0.073], w: 0.0085, h: 0.006 },
          { at: [s * 0.028, 0.03, 0.069], w: 0.0098, h: 0.0065 },
          { at: [s * 0.05, 0.04, 0.054], w: 0.0072, h: 0.005 },
          { at: [s * 0.066, 0.044, 0.038], w: 0.002, h: 0.002 },
        ], 8), { sides: 7, ends: [0.003, 0.002], side: [0, 1, 0] }), (_x, y) => (y < 0.024 ? BEARD_DARK : BEARD));

        // Layered curled handlebar moustache + sideburn.
        k.add(sweep(smooth([
          { at: [s * 0.002, -0.032, 0.075], w: 0.0092, h: 0.0075 },
          { at: [s * 0.022, -0.041, 0.072], w: 0.0096, h: 0.008 },
          { at: [s * 0.046, -0.037, 0.062], w: 0.0072, h: 0.0065 },
          { at: [s * 0.063, -0.02, 0.052], w: 0.0042, h: 0.004 },
          { at: [s * 0.068, -0.003, 0.048], w: 0.001, h: 0.001 },
        ], 11), { sides: 8, ends: ["open", 0.001], side: [0, 1, 0] }), (_x, y) => (y < -0.037 ? BEARD_DARK : BEARD));
        k.add(sweep([
          { at: [s * 0.056, 0.015, 0.026], w: 0.008, h: 0.006 },
          { at: [s * 0.054, -0.025, 0.028], w: 0.008, h: 0.006 },
          { at: [s * 0.042, -0.056, 0.032], w: 0.006, h: 0.005 },
        ], { sides: 7, ends: ["open", "open"], side: [0, 0, 1] }), BEARD);

        // Sculpted long pointed genie ears + heavy gold hoop earring with bead drop.
        k.add(sweep(smooth([
          { at: [s * 0.064, -0.006, 0.0], w: 0.018, h: 0.012 },
          { at: [s * 0.084, 0.008, -0.009], w: 0.015, h: 0.01 },
          { at: [s * 0.105, 0.028, -0.018], w: 0.01, h: 0.007 },
          { at: [s * 0.124, 0.056, -0.03], w: 0.0015, h: 0.0015 },
        ], 8), { sides: 8, ends: ["open", 0.001], side: [0, 1, 0] }), (_x, _y, z) => (z > -0.008 ? SKIN : SKIN_DARK));
        k.add(new TorusGeometry(0.018, 0.0055, 8, 18), GOLD, { x: s * 0.077, y: -0.03, z: 0, ry: HALF, shine: 0.8 });
        k.add(new SphereGeometry(0.0065, 6, 5), shade(GOLD, 1.15), { x: s * 0.077, y: -0.05, z: 0, shine: 0.85 });
      });

      // Braided genie beard with fluted hair locks and 2 gold beard bands.
      const beardRings = smooth([
        ring(0, -0.056, 0.048, 0.028, 0.021),
        ring(0, -0.082, 0.057, 0.024, 0.019),
        ring(0, -0.112, 0.067, 0.017, 0.014),
        ring(0, -0.146, 0.079, 0.004, 0.004),
      ], 10);
      const beardGeo = sweep(beardRings, { sides: 12, ends: [0.008, 0.001] });
      const bp = beardGeo.getAttribute("position") as BufferAttribute;
      for (let j = 1; j < beardRings.length - 1; j++) {
        const [cx, , cz] = beardRings[j]!.at;
        for (let i = 0; i < 12; i++) {
          const idx = j * 12 + i;
          const f = i % 2 ? 0.87 : 1.09;
          bp.setX(idx, cx + (bp.getX(idx) - cx) * f);
          bp.setZ(idx, cz + (bp.getZ(idx) - cz) * f);
        }
      }
      beardGeo.computeVertexNormals();
      k.add(beardGeo, (_x, y) => (y < -0.11 ? BEARD_DARK : BEARD));
      for (const [y, z, r] of [[-0.088, 0.059, 0.024], [-0.118, 0.07, 0.016]] as const) {
        k.add(lathe([[r * 0.94, -0.006], [r * 1.08, 0], [r * 0.94, 0.006]], 14, { ends: ["open", "open"] }), GOLD, { y, z, rx: -0.3, shine: 0.8 });
      }

      // Intricate wrapped turban in owner's colour with smooth diagonal overlapping cloth folds visible from above.
      const wrapRing = (y: number, r: number, w: number, tiltX: number, tiltZ: number, bright: number): void => {
        const pts = Array.from({ length: 33 }, (_, i): Ring => {
          const a = (i / 32) * TAU;
          const crease = Math.sin(a * 2 + tiltX * 8) * 0.0014;
          return {
            at: [Math.cos(a) * (r + crease), y + Math.cos(a) * tiltX * 0.09 + Math.sin(a) * tiltZ * 0.06, Math.sin(a) * (r + crease) - 0.002],
            w: w * (1 + Math.sin(a * 3 + tiltZ * 5) * 0.06),
            h: w * 0.78,
          };
        });
        k.add(sweep(pts, { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), (_x, py) => {
          const band = (py - y) / w;
          return shade(banner, bright * (band < -0.45 ? 0.84 : band > 0.4 ? 1.08 : 1.0));
        }, { shine: 0.08 });
      };
      wrapRing(0.044, 0.072, 0.023, 0.11, 0.12, 1.04);
      wrapRing(0.066, 0.069, 0.024, -0.14, 0.08, 0.96);
      wrapRing(0.089, 0.058, 0.023, 0.1, -0.1, 1.06);
      wrapRing(0.108, 0.041, 0.02, -0.07, 0.08, 1.0);

      // Thin gold piping cord along the front/brow edge of the turban.
      k.add(sweep(Array.from({ length: 29 }, (_, i): Ring => {
        const a = (i / 28) * TAU;
        return { at: [Math.cos(a) * 0.076, 0.034 + Math.cos(a) * 0.009 + Math.sin(a) * 0.007, Math.sin(a) * 0.076 - 0.002], w: 0.004, h: 0.0035 };
      }), { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.8 });

      // Smooth crown cap with subtle diagonal cloth fold lines.
      const cap = new SphereGeometry(0.053, 20, 12);
      const capP = cap.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < capP.count; i++) {
        const [x, y, z] = [capP.getX(i), capP.getY(i), capP.getZ(i)];
        const f = 1 + Math.sin(Math.atan2(z, x) * 3 + 0.5) * 0.025;
        capP.setXYZ(i, x * f, y * 0.56, z * f);
      }
      cap.computeVertexNormals();
      k.add(cap, (x, _y, z) => (Math.sin(Math.atan2(z, x) * 3 + 0.5) < -0.55 ? shade(banner, 0.88) : shade(banner, 1.05)), { y: 0.115 });

      // Ornate gold turban brooch with bezel prongs, glowing jewel, and 3-tongue flame plume.
      k.add(lathe([[0.024, -0.004], [0.028, 0.002], [0.022, 0.009], [0.015, 0.012]], 14, { ends: ["open", "open"] }), GOLD, { y: 0.076, z: 0.088, rx: HALF, s: [1, 1.25, 1], shine: 0.85 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        k.add(shape.gem(0.0042), shade(GOLD, 1.2), { x: Math.cos(a) * 0.021, y: 0.076 + Math.sin(a) * 0.026, z: 0.095, shine: 0.9 });
      }
      k.add(shape.rock(0.014, 1), 0xffe88a, { y: 0.076, z: 0.1, s: [0.85, 1.15, 0.65], glow: true });
      tongue(k, [0, 0.1, 0.084], { height: 0.128, width: 0.023, lean: [0, -0.05], curl: 0.25, sides: 8, from: 0.12 });
      tongue(k, [-0.014, 0.098, 0.083], { height: 0.078, width: 0.014, lean: [-0.02, -0.04], curl: -0.3, sides: 6, from: 0.25 });
      tongue(k, [0.014, 0.098, 0.083], { height: 0.075, width: 0.014, lean: [0.02, -0.04], curl: 0.3, sides: 6, from: 0.25 });

      // Braided black plait down the back with gold clasp rings.
      const plaitRings = smooth([
        ring(0, 0.02, -0.066, 0.021, 0.018),
        ring(0, -0.05, -0.102, 0.022, 0.019),
        ring(0, -0.125, -0.116, 0.018, 0.016),
        ring(0, -0.198, -0.1, 0.005, 0.005),
      ], 11);
      k.add(sweep(plaitRings, { sides: 10, ends: ["open", 0.002] }), (_x, y) => (Math.sin(y * 120) > 0 ? BEARD : BEARD_DARK));
      for (const [py, pz, pr] of [[-0.08, -0.11, 0.022], [-0.15, -0.11, 0.016]] as const) {
        k.add(lathe([[pr * 0.95, -0.006], [pr * 1.1, 0], [pr * 0.95, 0.006]], 12, { ends: ["open", "open"] }), GOLD, { y: py, z: pz, rx: 0.25, shine: 0.78 });
      }
    });
  });
}

/** Sculpted Efreet torso with integrated anatomical relief (no blobby back spheres!), ornate gold collar, and vivid flowing silk sash. */
function buildChest(k: Kit, banner: number): void {
  const sides = 28;
  const trunk = sweep(TRUNK, { sides, ends: [0, 0.01] });
  const tp = trunk.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    let [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
    // Sculpted back: smooth spine furrow + subtle scapulae & latissimus ridges integrated cleanly into mesh.
    if (z < -0.015 && y > 0.45 && y < 0.7) {
      const spine = Math.exp(-((x / 0.022) ** 2)) * 0.012 * Math.sin(Math.min(1, Math.max(0, (y - 0.45) / 0.24)) * Math.PI);
      const lat = Math.exp(-(((Math.abs(x) - 0.072) / 0.042) ** 2) - (((y - 0.615) / 0.055) ** 2)) * 0.012;
      z += spine - lat;
    }
    // Sculpted front: broad chest pectoral shelf, sternum dip, and smooth abdominal definition.
    if (z > 0.015) {
      const pec = Math.exp(-(((Math.abs(x) - 0.068) / 0.048) ** 2) - (((y - 0.624) / 0.042) ** 2)) * 0.024;
      const sternum = Math.exp(-((x / 0.016) ** 2) - (((y - 0.618) / 0.042) ** 2)) * 0.012;
      const abRow = Math.max(0, Math.sin((y - 0.46) * 78)) * Math.exp(-(((Math.abs(x) - 0.032) / 0.025) ** 2)) * Math.max(0, 1 - Math.abs(y - 0.525) / 0.062) * 0.012;
      const lineaAlba = Math.exp(-((x / 0.011) ** 2)) * Math.max(0, 1 - Math.abs(y - 0.525) / 0.065) * 0.009;
      const serratus = Math.max(0, Math.sin((y - 0.5) * 95)) * Math.exp(-(((Math.abs(x) - 0.11) / 0.03) ** 2)) * Math.max(0, 1 - Math.abs(y - 0.56) / 0.055) * 0.006;
      z += pec - sternum + abRow - lineaAlba;
      x += Math.sign(x) * serratus;
    }
    tp.setXYZ(i, x, y, z);
  }
  trunk.computeVertexNormals();
  k.add(trunk, (x, y, z, n) => {
    const base = hide(x, y, z, n);
    // Subtle dark crease in spine furrow & sternum/linea alba so muscles pop cleanly without noise.
    const centerCrease = Math.abs(x) < 0.014 && y > 0.47 && y < 0.66 && (z > 0.05 || z < -0.04) ? 0.18 : 0;
    return mix(base, SKIN_DARK, centerCrease);
  }, { shine: 0.12 });

  both((s) => buildArm(k, s));

  // Ornate hammered gold pectoral collar with raised rim and 7 graduated teardrop pendants + front glowing ruby.
  const collarPts = Array.from({ length: 29 }, (_, i): Ring => {
    const a = (i / 28) * TAU;
    return { at: [Math.cos(a) * 0.099, 0.705 - Math.sin(a) * 0.022, Math.sin(a) * 0.083 + 0.008], w: 0.022, h: 0.013 };
  });
  k.add(sweep(collarPts, { sides: 8, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.8 });
  for (let i = -3; i <= 3; i++) {
    const a = HALF + i * 0.36;
    const len = 0.062 - Math.abs(i) * 0.009;
    const bx = Math.cos(a) * 0.104;
    const by = 0.688 - Math.sin(a) * 0.022;
    const bz = Math.sin(a) * 0.088 + 0.008;
    spike(k, [bx, by, bz], [bx * 1.08, by - len, bz + Math.sin(a) * 0.028], i === 0 ? 0.024 : 0.015, GOLD, 6, 0.82);
    k.add(shape.gem(i === 0 ? 0.009 : 0.0055), shade(GOLD, 1.2), { x: bx * 1.04, y: by - 0.006, z: bz + 0.006, shine: 0.88 });
  }
  k.add(shape.rock(0.011, 1), 0xe84228, { y: 0.668, z: 0.103, s: [0.85, 1.2, 0.6], glow: true });

  // Multi-turn pleated silk waist sash in vivid owner's colour with thin gold piping, sculpted knot and flowing tails.
  const sashTurn = (y0: number, y1: number, y2: number, rx0: number, rz0: number, baseCol: number, folds: number): void => {
    const ringAt = (y: number, s: number): Ring => ring(0, y, 0, rx0 * s, rz0 * s);
    const g = sweep(smooth([ringAt(y0, 0.96), ringAt(y1, 1.05), ringAt(y2, 0.95)], 7), { sides: 28, ends: ["open", "open"] });
    const p = g.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const f = 1 + Math.sin(Math.atan2(z, x) * folds + y * 85) * 0.032;
      p.setXYZ(i, x * f, y, z * f);
    }
    g.computeVertexNormals();
    k.add(g, (x, y, z) => {
      const crease = Math.sin(Math.atan2(z, x) * folds + y * 85);
      return shade(baseCol, crease < -0.4 ? 0.86 : crease > 0.4 ? 1.08 : 1.0);
    }, { shine: 0.08 });
  };
  sashTurn(0.384, 0.41, 0.436, 0.118, 0.102, banner, 10);
  sashTurn(0.428, 0.456, 0.484, 0.116, 0.1, shade(banner, 0.9), 11);
  // Thin gold piping cords along the sash edges.
  for (const [py, rx, rz] of [[0.384, 0.114, 0.098], [0.484, 0.111, 0.096]] as const) {
    k.add(sweep(Array.from({ length: 25 }, (_, i): Ring => {
      const a = (i / 24) * TAU;
      return { at: [Math.cos(a) * rx, py, Math.sin(a) * rz], w: 0.0038, h: 0.0038 };
    }), { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.78 });
  }

  // Ornate sash knot + gold clasp ring on left hip.
  k.add(new SphereGeometry(0.036, 12, 9), banner, { x: 0.065, y: 0.425, z: 0.096, s: [1.05, 1.0, 0.82] });
  k.add(new TorusGeometry(0.02, 0.0052, 6, 16), GOLD, { x: 0.066, y: 0.425, z: 0.114, ry: 0.45, shine: 0.82 });

  // Two flowing, rippled sash tails in vivid banner colour with small gold fringe trim at the very hem.
  for (const [xEnd, zOff, cMul, phase] of [[0.03, 0.006, 1.04, 0], [0.115, -0.002, 0.9, 1.4]] as const) {
    const rows = Array.from({ length: 8 }, (_, j) => {
      const t = j / 7;
      const cx = 0.065 + (xEnd - 0.065 + 0.015 * t) * t;
      const cy = 0.415 - t * 0.185;
      const cz = 0.106 + Math.sin(t * 2.1) * 0.045 + zOff;
      const hw = 0.019 + t * 0.025;
      const wave = Math.sin(t * 7 + phase) * 0.011;
      return [-1, -0.5, 0, 0.5, 1].map((u): V3 => [
        cx + u * hw,
        cy + Math.cos(u * 3 + t * 5) * 0.0025,
        cz + wave * (1 - u * u * 0.5) + Math.sin(u * Math.PI) * 0.008,
      ]);
    });
    k.add(sheet(rows, 0.006), (_x, y) => (y < 0.238 ? GOLD : shade(banner, cMul)), { crisp: true, shine: 0.1 });
  }
}

export const efreet: Finished = {
  gait: EFREET_GAIT,
  lift: 0.14,
  build(k, banner) {
    const burn = (y: number): number => (y > 0.32 ? mix(SKIN, 0xe8641e, (0.4 - y) / 0.08) : y > 0.2 ? mix(0xe8641e, 0xffa82a, (0.32 - y) / 0.12) : mix(0xffa82a, 0xffe88a, (0.2 - y) / 0.12));

    k.part("x1", [0, 0.38, 0], () => {
      const upperVortex = smooth(TAIL_BASE.slice(0, 5), 14);
      k.soft((_x, y) => (0.42 - y) / 0.14, () => {
        k.add(flutedFlame(upperVortex, 24, 7, 3.5, 0.085, ["open", "open"]), (_x, y) => burn(y), { glow: true });
      });

      LICKS.forEach((name, i) => {
        const a = ((i + 0.3) / LICKS.length) * TAU;
        const [c, d] = [Math.cos(a), Math.sin(a)];
        const at: V3 = [0.018 + c * 0.093, 0.2 + (i % 2) * 0.045, d * 0.085];
        k.part(name, at, () => {
          tongue(k, at, { height: 0.195 + ((i * 2) % 3) * 0.03, width: 0.052, lean: [c * 0.105, d * 0.095], curl: i % 2 ? 0.38 : -0.38, from: 0.12, sides: 8 });
          tongue(k, [at[0] - c * 0.015, at[1] + 0.02, at[2] - d * 0.015], { height: 0.125, width: 0.028, lean: [c * 0.06, d * 0.05], curl: i % 2 ? -0.32 : 0.32, from: 0.22, sides: 6 });
        });
      });

      k.part("x2", [0, 0.12, -0.04], () => {
        const lowerVortex = smooth(TAIL_BASE.slice(4), 12);
        k.soft((_x, y, z) => (0.17 - y) / 0.09 + Math.max(0, -z - 0.07) * 20, () => {
          k.add(flutedFlame(lowerVortex, 18, 6, 3.8, 0.09, ["open", 0.01]), (_x, y, z) => mix(burn(y), 0xff8a1e, (-z - 0.08) * 7), { glow: true });
        });
        for (const [x, y, z, r] of [
          [0.045, 0.055, -0.03, 0.016],
          [-0.03, 0.04, 0.0, 0.02],
          [-0.13, 0.045, -0.09, 0.015],
          [0.0, 0.05, -0.13, 0.014],
          [-0.075, 0.048, -0.065, 0.012],
        ] as const) {
          k.add(shape.rock(r, 1), (_px, py) => tone(0x3a201c, 0xc94a18, py > 0 ? 0.65 : 0), { x, y, z, rx: x * 40, ry: z * 35, facet: true, crisp: true });
        }
        tongue(k, [-0.03, 0.12, -0.05], { height: 0.135, width: 0.035, lean: [-0.075, -0.055], curl: 0.3, sides: 7, from: 0.08 });
        tongue(k, [-0.1, 0.08, -0.12], { height: 0.115, width: 0.027, lean: [-0.055, -0.055], curl: -0.3, sides: 6, from: 0.14 });
        tongue(k, [-0.065, 0.095, -0.085], { height: 0.095, width: 0.023, lean: [-0.04, -0.06], curl: 0.25, sides: 5, from: 0.2 });
      });
    });

    k.part("chest", [0, 0.42, 0], () => {
      buildChest(k, banner);
      buildHead(k, banner);
    });
  },
};

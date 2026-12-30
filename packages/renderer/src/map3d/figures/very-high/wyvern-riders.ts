// Very-high-detail Wyvern Riders: sculpted cold-green wyvern with high-subdivision ribbed horns, scalloped cheek
// frills, prominent glowing eyes, protruding ventral belly scutes, overlapping dorsal osteoderms and spines, chitinous
// scorpion stinger, 22x26 vein-ribbed leather wings, studded harness with owner-colour caparison, and an orc rider
// in multi-lame spiked pauldrons, cuirass straps, riveted pot helm and a fluted pennon lance.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, point, tunic } from "../body";
import type { Finished } from "../finished";
import { ORCS } from "../orcs";
import { flesh, followsFinger, nearBone, tone } from "../pelt";
import { CAVALRY } from "../sets";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, GOLD, LEATHER, pennon, type Race, shade, soldier, STEEL } from "../soldier";
import { swoop } from "../special-riding";

const GREEN = 0x3f9478;
const BACK = 0x23594f;
const SCALE_DARK = 0x1a443c;
const BELLY = 0xefe3aa;
const BELLY_DARK = 0xcab775;
const HORN = 0xf0e4c4;
const HORN_DARK = 0xb5a480;
const SKIN = 0xd9a648;
const SKIN_DARK = 0x8c6a3c;
const STING = 0xb03a5a;
const STING_TIP = 0x681730;
const TAU = Math.PI * 2;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

type Line = readonly (readonly [y: number, z: number, w: number])[];
const TRUNK: Line = [[0.42, -0.24, 0.088], [0.44, -0.15, 0.116], [0.465, -0.04, 0.13], [0.5, 0.07, 0.132], [0.56, 0.16, 0.11], [0.62, 0.21, 0.086]];
const NECK: Line = [[0.56, 0.16, 0.108], [0.65, 0.22, 0.084], [0.74, 0.245, 0.068], [0.83, 0.265, 0.058], [0.9, 0.31, 0.053], [0.93, 0.36, 0.05]];
const TAIL: Line = [[0.44, -0.15, 0.112], [0.415, -0.26, 0.085], [0.36, -0.37, 0.062], [0.31, -0.48, 0.046]];
const TAIL_END: Line = [[0.31, -0.48, 0.046], [0.3, -0.59, 0.034], [0.35, -0.69, 0.026], [0.45, -0.75, 0.02], [0.55, -0.745, 0.016]];

const rings = (line: Line, narrow = 1, down = 0): Ring[] =>
  line.map(([y, z, w], i) => {
    const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const [dy, dz] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(dy, dz) * (b[1] >= a[1] || dy > 0 ? 1 : -1) || 1;
    return { at: [0, y - (dz / len) * w * down, z + (dy / len) * w * down] as V3, w: w * narrow, h: w * 1.04 * narrow };
  });

const hide: Paint = (x, y, z, n) => {
  if (n.y * 0.75 - n.z * 0.65 < -0.62) return BELLY;
  const scaleBand = Math.sin(z * 115 + Math.abs(x) * 70 + y * 55) * 0.09;
  return tone(GREEN, BACK, (n.y - n.z * 0.7 - 0.42) * 2 + scaleBand);
};

const scaled: Paint = (_x, y, z, n) => tone(GREEN, BACK, (n.y - n.z * 0.7 - 0.3) * 1.6 + Math.sin(y * 95 + z * 80) * 0.09);

/** Prominent overlapping ventral belly scutes along chest and throat. */
function scutes(k: Kit, line: Line, steps: number, wide = 0.72, drop = 0.54): void {
  const fine: [number, number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (line.length - 1);
    const j = Math.min(line.length - 2, Math.floor(t));
    const f = t - j;
    fine.push([0, 1, 2].map((c) => line[j]![c]! * (1 - f) + line[j + 1]![c]! * f) as [number, number, number]);
  }
  const r = rings(fine, wide, drop);
  for (let i = 0; i < steps; i++) {
    const [a, b] = [r[i]!, r[i + 1]!];
    k.add(
      sweep(
        [
          { at: a.at, w: a.w * 0.96, h: a.w * 0.84 },
          { at: lerp(a.at, b.at, 0.95), w: b.w * 1.07, h: b.w * 0.92 },
        ],
        { sides: 22, ends: ["open", 0.004] },
      ),
      i % 2 ? BELLY : BELLY_DARK,
      { shine: 0.16 },
    );
  }
}

/** Overlapping dorsal scale plates (osteoderms) running along a spine line. */
function dorsalPlates(k: Kit, line: Line, steps: number, widthScale = 0.46, raise = 0.62): void {
  const fine: [number, number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (line.length - 1);
    const j = Math.min(line.length - 2, Math.floor(t));
    const f = t - j;
    fine.push([0, 1, 2].map((c) => line[j]![c]! * (1 - f) + line[j + 1]![c]! * f) as [number, number, number]);
  }
  const r = rings(fine, widthScale, -raise);
  for (let i = 0; i < steps; i++) {
    const [a, b] = [r[i]!, r[i + 1]!];
    k.add(
      sweep(
        [
          { at: a.at, w: a.w * 1.05, h: a.w * 0.55 },
          { at: lerp(a.at, b.at, 0.9), w: b.w * 0.95, h: b.w * 0.48 },
        ],
        { sides: 16, ends: [0.003, "open"] },
      ),
      i % 2 ? BACK : SCALE_DARK,
      { shine: 0.22 },
    );
  }
}

/** Sculpted curved dorsal spines along `line`, with horn socket collars. */
function crest(k: Kit, line: Line, sizes: readonly number[], from = 0): void {
  for (let i = from; i < sizes.length; i++) {
    const s = sizes[i]!;
    if (s <= 0) continue;
    const t = ((i + 0.5) / sizes.length) * (line.length - 1);
    const j = Math.min(line.length - 2, Math.floor(t));
    const f = t - j;
    const [y, z, w] = [0, 1, 2].map((c) => line[j]![c]! * (1 - f) + line[j + 1]![c]! * f) as [number, number, number];
    const [dy, dz] = [line[j + 1]![0] - line[j]![0], line[j + 1]![1] - line[j]![1]];
    const slope = dz >= 0 ? Math.atan2(dy, dz) : Math.atan2(-dy, -dz);
    const [up, out] = [Math.cos(slope), -Math.sin(slope)];
    k.group({ y: y + up * w * 0.9, z: z + out * w * 0.9, rx: -slope - 0.36 }, () => {
      k.add(
        sweep(
          smooth([
            { at: [0, -0.005, 0], w: s * 0.36, h: s * 0.68 },
            { at: [0, s * 0.35, -s * 0.04], w: s * 0.28, h: s * 0.54 },
            { at: [0, s * 0.85, -s * 0.22], w: s * 0.16, h: s * 0.34 },
            { at: [0, s * 1.48, -s * 0.48], w: 0.002, h: 0.003 },
          ], 10),
          { sides: 20, ends: ["open", "open"] },
        ),
        (_x, py) => (py < s * 0.22 ? SCALE_DARK : tone(HORN_DARK, HORN, py / (s * 1.3))),
        { shine: 0.28 },
      );
    });
  }
}

/** Wyvern hind leg: muscular thigh, osteoderm knee & shin plates, ankle spur, and 3 articulated talons. */
function leg(k: Kit, s: 1 | -1): void {
  const hip: V3 = [s * 0.085, 0.43, -0.1];
  const knee: V3 = [s * 0.155, 0.27, 0.03];
  const ankle: V3 = [s * 0.15, 0.13, -0.075];
  k.part(s > 0 ? "legBL" : "legBR", hip, () => {
    k.add(
      flesh(
        [
          { at: [s * 0.075, 0.45, -0.12], w: 0.056, h: 0.082 },
          { at: [s * 0.12, 0.38, -0.06], w: 0.066, h: 0.09 },
          { at: [s * 0.15, 0.315, 0], w: 0.047, h: 0.058 },
          { at: knee, w: 0.037, h: 0.039 },
        ],
        34,
        { sides: 42, ends: [0.02, 0.016] },
      ),
      scaled,
    );
    // Lateral thigh ridge scutes.
    for (const [t, r] of [[0.22, 0.017], [0.44, 0.015], [0.66, 0.013], [0.84, 0.011]] as const) {
      const p = lerp([s * 0.13, 0.41, -0.09], knee, t);
      k.add(shape.rock(r, 2), SCALE_DARK, { x: p[0] + s * 0.037, y: p[1], z: p[2], s: [0.55, 0.9, 1.35], facet: true });
    }
    k.part(s > 0 ? "shinBL" : "shinBR", knee, () => {
      // Sculpted knee armor plate + front shin scale-plates.
      k.add(shape.rock(0.025, 2), SCALE_DARK, { x: knee[0] + s * 0.004, y: knee[1] + 0.006, z: knee[2] + 0.026, s: [0.9, 1.15, 0.7] });
      k.add(
        sweep(
          smooth(
            [
              { at: knee, w: 0.036, h: 0.038 },
              { at: lerp(knee, ankle, 0.48), w: 0.032, h: 0.035 },
              { at: ankle, w: 0.023, h: 0.024 },
              { at: [s * 0.15, 0.05, -0.045], w: 0.026, h: 0.027 },
            ],
            30,
          ),
          { sides: 36, ends: ["open", 0.008] },
        ),
        (_x, y, z) => tone(GREEN, BACK, (z > -0.02 ? 0.35 : 0.05) + Math.sin(y * 120) * 0.12),
      );
      // Overlapping shin scutes down the front.
      for (let i = 0; i < 6; i++) {
        const p = lerp(knee, ankle, 0.15 + i * 0.14);
        k.add(shape.box(0.028, 0.018, 0.012), i % 2 ? BACK : SCALE_DARK, { x: p[0], y: p[1], z: p[2] + 0.026, rx: 0.5 });
      }
      // Ankle spur.
      k.add(
        sweep(
          smooth([
            { at: [s * 0.15, 0.135, -0.088], w: 0.011 },
            { at: [s * 0.15, 0.12, -0.128], w: 0.006 },
            { at: [s * 0.15, 0.104, -0.152], w: 0.0015 },
          ], 8),
          { sides: 16, ends: ["open", "open"] },
        ),
        HORN_DARK,
        { shine: 0.25 },
      );
      // Three articulated clawed toes + rear dewclaw.
      k.group({ x: s * 0.15, y: 0.024, z: -0.045, s: 1.3, ry: s * 0.12 }, () => {
        k.add(shape.ball(0.026, 20), GREEN, { y: 0.022, s: [1.1, 0.8, 1.1] });
        for (const a of [-0.55, 0, 0.55]) {
          const [sx, cz] = [Math.sin(a + s * 0.1), Math.cos(a)];
          k.add(
            sweep(
              smooth([
                { at: [0, 0.03, 0], w: 0.018 },
                { at: [sx * 0.042, 0.026, cz * 0.042], w: 0.016 },
                { at: [sx * 0.072, 0.015, cz * 0.072], w: 0.0135 },
                { at: [sx * 0.092, 0.009, cz * 0.092], w: 0.011 },
              ], 12),
              { sides: 22, ends: ["open", 0.004] },
            ),
            (_x, y) => tone(BACK, GREEN, y * 25),
          );
          k.add(
            sweep(
              smooth([
                { at: [sx * 0.088, 0.01, cz * 0.088], w: 0.0105 },
                { at: [sx * 0.118, 0.002, cz * 0.118], w: 0.0065 },
                { at: [sx * 0.14, -0.015, cz * 0.14], w: 0.001 },
              ], 8),
              { sides: 16, ends: ["open", 0.001] },
            ),
            (_x, _y, pz) => tone(HORN_DARK, HORN, pz * 6),
            { shine: 0.35 },
          );
        }
        k.add(
          sweep(
            smooth([
              { at: [0, 0.028, 0], w: 0.014 },
              { at: [0, 0.012, -0.045], w: 0.01 },
              { at: [0, -0.006, -0.07], w: 0.0015 },
            ], 8),
            { sides: 16, ends: ["open", 0.001] },
          ),
          HORN,
          { shine: 0.3 },
        );
      });
    });
  });
}

/** High-detail leather wing with muscled arm, knuckle joints, vein-ribbed 22x26 membranes and ringed wrist claw. */
function wing(k: Kit, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const root = at(0.09, 0.56, 0.02);
  const elbowAt = at(0.27, 0.76, -0.09);
  const wrist = at(0.38, 0.99, 0.0);
  const tips = [at(0.7, 1.16, -0.2), at(0.78, 0.86, -0.4), at(0.56, 0.6, -0.52)];
  const foot = at(0.07, 0.44, -0.24);
  const finger = (i: number, t: number): V3 => {
    const p = lerp(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * [0.06, 0.05, 0.035][i]!;
    return [p[0] + s * b * 0.4, p[1] + b, p[2]];
  };
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbowAt], [elbowAt, wrist]], 0.085);
  const paint: Paint = (x, y, z) => {
    const dist = Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]);
    const vein = Math.max(0, Math.sin(dist * 75) * 0.1);
    return tone(tone(SKIN_DARK, SKIN, (dist - 0.05) * 2.6 + vein), BACK, near(x, y, z) * 0.65);
  };
  const alongT = Array.from({ length: 22 }, (_, i) => i / 21);
  const acrossU = Array.from({ length: 26 }, (_, i) => i / 25);
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    // Wing shoulder & arm musculature.
    k.add(
      sweep(
        smooth(
          [
            { at: at(0.05, 0.52, 0.03), w: 0.062, h: 0.058 },
            { at: at(0.17, 0.655, -0.03), w: 0.044, h: 0.046 },
            { at: elbowAt, w: 0.032, h: 0.033 },
            { at: lerp(elbowAt, wrist, 0.5), w: 0.029, h: 0.029 },
            { at: wrist, w: 0.024, h: 0.024 },
          ],
          36,
        ),
        { sides: 38, ends: ["open", 0.014], side: [0, 0, 1] },
      ),
      (_x, y, _z, n) => tone(GREEN, BACK, n.y * 0.5 + (y - 0.55) * 0.6),
    );
    // Wing-arm leading-edge scales.
    for (let i = 1; i <= 5; i++) {
      const p = lerp(root, elbowAt, i * 0.17);
      k.add(shape.rock(0.013, 2), SCALE_DARK, { x: p[0], y: p[1] + 0.024, z: p[2] + 0.016, s: [0.8, 0.8, 1.3], facet: true });
    }
    // Elbow spur.
    k.add(
      sweep(
        smooth([
          { at: elbowAt, w: 0.016 },
          { at: [elbowAt[0] - s * 0.014, elbowAt[1] + 0.01, elbowAt[2] - 0.046], w: 0.008 },
          { at: [elbowAt[0] - s * 0.018, elbowAt[1] + 0.012, elbowAt[2] - 0.072], w: 0.002 },
        ], 8),
        { sides: 16, ends: ["open", "open"] },
      ),
      HORN_DARK,
      { shine: 0.25 },
    );

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      // Wrist joint bulb.
      k.add(new SphereGeometry(0.025, 22, 16), BACK, { x: wrist[0], y: wrist[1], z: wrist[2] });
      // Wing fingers with intermediate knuckle swellings.
      tips.forEach((_, i) => {
        k.add(
          sweep(
            Array.from({ length: 21 }, (_, j) => {
              const t = j / 20;
              const knuckle = Math.abs(t - 0.34) < 0.03 || Math.abs(t - 0.72) < 0.03 ? 1.22 : 1;
              return { at: finger(i, t), w: 0.0185 * (1 - t * 0.78) * knuckle };
            }),
            { sides: 22, ends: ["open", 0.01], side: [0, 0, 1] },
          ),
          BACK,
        );
      });
      // Two inter-finger leather membranes + raised leather tendon veins across each membrane.
      for (let i = 0; i < 2; i++) {
        const rows = alongT.map((t) =>
          acrossU.map((u) => {
            const arc = Math.sin(u * Math.PI);
            const p = lerp(finger(i, t * (1 - 0.2 * arc)), finger(i + 1, t * (1 - 0.2 * arc)), u);
            return [p[0], p[1] - 0.02 * arc * t, p[2] - 0.04 * arc * t] as V3;
          }),
        );
        if (s < 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.0045), paint, { thin: 0.45 });
        // Subtle 3D vein rib from base of finger to mid-membrane.
        for (const u of [0.35, 0.65]) {
          k.add(
            sweep(
              [0.08, 0.23, 0.38, 0.55, 0.72].map((t) => {
                const arc = Math.sin(u * Math.PI);
                const p = lerp(finger(i, t * (1 - 0.2 * arc)), finger(i + 1, t * (1 - 0.2 * arc)), u);
                return { at: [p[0], p[1] - 0.02 * arc * t + 0.002, p[2] - 0.04 * arc * t] as V3, w: 0.004 * (1 - t * 0.65) };
              }),
              { sides: 12, ends: ["open", "open"], side: [0, 0, 1] },
            ),
            SKIN_DARK,
          );
        }
      }
      // Curved thumb claw at the wrist.
      k.add(
        sweep(
          smooth([
            { at: wrist, w: 0.016 },
            { at: [wrist[0] + s * 0.005, wrist[1] + 0.036, wrist[2] + 0.022], w: 0.012 },
            { at: [wrist[0] + s * 0.008, wrist[1] + 0.068, wrist[2] + 0.042], w: 0.007 },
            { at: [wrist[0] - s * 0.004, wrist[1] + 0.09, wrist[2] + 0.06], w: 0.0015 },
          ], 10),
          { sides: 20, ends: ["open", 0.001] },
        ),
        (_x, y) => tone(HORN_DARK, HORN, (y - wrist[1]) * 12),
        { shine: 0.35 },
      );

      // Flank membrane following last finger and wing arm.
      k.soft(followsFinger([foot, root, elbowAt, wrist], (t) => finger(2, t)), () => {
        const arm = (u: number): V3 => (u < 0.5 ? lerp(root, elbowAt, u * 2) : lerp(elbowAt, wrist, u * 2 - 1));
        const rows = alongT.map((t) =>
          acrossU.map((u) => {
            const arc = Math.sin(u * Math.PI);
            const p = u >= 0.999 ? finger(2, t) : lerp(arm(u), lerp(foot, tips[2]!, u), t * (1 - 0.22 * arc));
            return [p[0], p[1], p[2] - 0.03 * arc * t] as V3;
          }),
        );
        if (s < 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.0045), paint, { thin: 0.45 });
      });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.915, 0.33], () => {
    k.group({ y: 0.945, z: 0.37, rx: 0.3, s: 1.3 }, () => {
      // Sculpted cranium and hooked beak-like upper snout.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.004, -0.045], w: 0.038, h: 0.038 },
              { at: [0, 0.01, 0], w: 0.056, h: 0.046 },
              { at: [0, 0.008, 0.045], w: 0.046, h: 0.037 },
              { at: [0, 0.002, 0.1], w: 0.03, h: 0.027 },
              { at: [0, -0.012, 0.146], w: 0.014, h: 0.018 },
              { at: [0, -0.035, 0.159], w: 0.003, h: 0.004 },
            ],
            40,
          ),
          { sides: 48, ends: [0.01, "open"], square: 2.3 },
        ),
        (x, y, z) => (y > 0.028 ? BACK : tone(GREEN, BACK, Math.sin(z * 130 + Math.abs(x) * 80) * 0.12 + 0.15)),
      );
      // Nasal crest horn & central crown ridge scales.
      k.add(
        sweep(
          smooth([
            { at: [0, 0.016, 0.106], w: 0.0085, h: 0.0065 },
            { at: [0, 0.024, 0.135], w: 0.0065, h: 0.0055 },
            { at: [0, 0.012, 0.156], w: 0.002, h: 0.002 },
          ], 8),
          { sides: 16, ends: ["open", 0.001] },
        ),
        HORN_DARK,
      );
      for (const z of [0.015, 0.045, 0.075]) {
        k.add(shape.rock(0.011, 2), SCALE_DARK, { y: 0.048 - z * 0.14, z, s: [0.65, 0.8, 1.4], facet: true });
      }
      both((s) => {
        // Raised brow ridge & cheekbone + secondary brow horn.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.02, 0.041, 0.072], w: 0.0085 },
                { at: [s * 0.044, 0.048, 0.032], w: 0.014 },
                { at: [s * 0.059, 0.044, -0.014], w: 0.0065 },
              ],
              22,
            ),
            { sides: 22, ends: [0.004, 0.01] },
          ),
          SCALE_DARK,
        );
        k.add(
          sweep(
            smooth([
              { at: [s * 0.045, 0.048, 0.026], w: 0.008 },
              { at: [s * 0.056, 0.062, 0.006], w: 0.005 },
              { at: [s * 0.062, 0.072, -0.014], w: 0.0015 },
            ], 8),
            { sides: 14, ends: ["open", "open"] },
          ),
          HORN_DARK,
        );
        // Nostril pit with rim.
        k.add(new SphereGeometry(0.0065, 16, 10), 0x16241d, { x: s * 0.014, y: 0.004, z: 0.138, s: [0.7, 0.7, 1.2] });
        // Large prominent glowing golden eye + bright core + slit pupil.
        k.add(new SphereGeometry(0.0165, 24, 16), 0xffb52a, { x: s * 0.046, y: 0.026, z: 0.04, s: [0.68, 0.94, 1.24], glow: true });
        k.add(new SphereGeometry(0.01, 18, 12), 0xffe47a, { x: s * 0.049, y: 0.026, z: 0.041, s: [0.58, 0.88, 1.08], glow: true });
        k.add(shape.box(0.0045, 0.02, 0.006), 0x14120a, { x: s * 0.055, y: 0.026, z: 0.044, ry: s * 0.3 });
        // Upper teeth row (6 teeth per side, larger curved fangs in front).
        for (const [z, r, h] of [[0.052, 0.0044, 0.014], [0.07, 0.0064, 0.023], [0.088, 0.005, 0.017], [0.106, 0.007, 0.028], [0.124, 0.0048, 0.016], [0.138, 0.004, 0.013]] as const) {
          const tx = s * (0.032 - (z - 0.052) * 0.22);
          k.add(
            sweep(
              [
                { at: [tx, -0.012, z], w: r },
                { at: [tx * 0.96, -0.012 - h * 0.5, z + 0.001], w: r * 0.65 },
                { at: [tx * 0.9, -0.012 - h, z - 0.002], w: 0.0012 },
              ],
              { sides: 14, ends: ["open", 0.001] },
            ),
            0xfbf4e0,
            { shine: 0.25 },
          );
        }
        // Ribbed swept keratin horns.
        const hornRings = smooth(
          [
            { at: [s * 0.034, 0.034, -0.026], w: 0.0215 },
            { at: [s * 0.052, 0.062, -0.09], w: 0.0155 },
            { at: [s * 0.06, 0.064, -0.17], w: 0.0018 },
          ],
          36,
        ).map((g, idx) => ({ ...g, w: g.w * (idx > 2 && idx < 34 ? 1 + (idx % 2 ? 0.08 : -0.06) : 1) }));
        k.add(sweep(hornRings, { sides: 30, ends: ["open", 0.001] }), (_x, _y, z) => tone(HORN_DARK, HORN, (-z - 0.02) * 7), { shine: 0.35 });
        // Scalloped cheek frill skin with 4 radiating spines.
        const frillU = [0, 0.25, 0.5, 0.75, 1];
        const frillEnds: readonly [V3, V3, V3][] = [
          [[s * 0.05, 0.022, -0.005], [s * 0.082, 0.03, -0.04], [s * 0.106, 0.036, -0.074]],
          [[s * 0.052, 0.004, -0.002], [s * 0.084, 0.007, -0.036], [s * 0.112, 0.008, -0.068]],
          [[s * 0.052, -0.016, 0], [s * 0.084, -0.02, -0.032], [s * 0.112, -0.024, -0.06]],
          [[s * 0.044, -0.036, 0.004], [s * 0.068, -0.05, -0.02], [s * 0.09, -0.064, -0.042]],
        ];
        k.add(
          sheet(
            frillEnds.map((row) =>
              frillU.map((u) => (u < 0.5 ? lerp(row[0], row[1], u * 2) : lerp(row[1], row[2], u * 2 - 1))),
            ),
            0.004,
          ),
          (_x, _y, z) => tone(SKIN, SKIN_DARK, -z * 10),
          { thin: 0.35 },
        );
        for (const [ty, tz] of [[0.036, -0.074], [0.008, -0.068], [-0.024, -0.06], [-0.064, -0.042]] as const) {
          k.add(sweep([{ at: [s * 0.048, ty * 0.4, 0], w: 0.0055 }, { at: [s * 0.108, ty, tz], w: 0.002 }], { sides: 12, ends: ["open", 0.001] }), BACK);
        }
      });
      k.part("jaw", [0, -0.014, 0], () =>
        k.group({ y: -0.018, rx: 0.32 }, () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, -0.006, -0.02], w: 0.041, h: 0.019 },
                  { at: [0, -0.01, 0.045], w: 0.032, h: 0.017 },
                  { at: [0, -0.008, 0.108], w: 0.017, h: 0.011 },
                ],
                24,
              ),
              { sides: 36, ends: [0.01, 0.01] },
            ),
            (_x, _y, _z, n) => (n.y < -0.2 ? BELLY : GREEN),
          );
          // Chin spikes under lower jaw.
          for (const [z, h] of [[0.01, 0.018], [0.048, 0.016], [0.082, 0.013]] as const) {
            k.add(shape.cone(0.0055, h, 12), HORN_DARK, { y: -0.024, z, rx: Math.PI - 0.35 });
          }
          // Muscular tongue.
          k.add(
            sweep(
              smooth([
                { at: [0, 0.005, 0], w: 0.022, h: 0.006 },
                { at: [0, 0.006, 0.06], w: 0.015, h: 0.005 },
                { at: [0, 0.007, 0.095], w: 0.008, h: 0.003 },
              ], 10),
              { sides: 18 },
            ),
            0xd8485a,
          );
          both((s) => {
            for (const [z, r, h] of [[0.055, 0.0042, 0.014], [0.085, 0.0062, 0.025], [0.102, 0.0042, 0.015]] as const) {
              k.add(
                sweep(
                  [
                    { at: [s * (0.02 - (z - 0.055) * 0.12), 0, z], w: r },
                    { at: [s * (0.018 - (z - 0.055) * 0.12), h, z + 0.002], w: 0.001 },
                  ],
                  { sides: 14, ends: ["open", 0.001] },
                ),
                0xfbf4e0,
              );
            }
          });
        }),
      );
    });
  });
}

/** Very-high-detail Orc race for the wyvern rider, keeping identical ORCS.m measures. */
const ORCS_FINE: Race = {
  ...ORCS,
  fine: {
    sides: 24,
    rings: 24,
    relief: 0.032,
    sleeve: (c) => (x, y, z) => shade(c, (Math.floor(y / 0.006) + Math.floor((Math.atan2(z, x) / TAU + 1) * 18)) % 2 ? 0.88 : 1.06),
  },
  head(k, m, covered) {
    inHead(k, m, () => {
      const n = covered === "helmet" ? 36 : 42;
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.08, 0.03], w: 0.038, h: 0.034 },
              { at: [0, -0.056, 0.024], w: 0.064, h: 0.057 },
              { at: [0, -0.022, 0.012], w: 0.067, h: 0.063 },
              { at: [0, 0.022, 0], w: 0.063, h: 0.064 },
              { at: [0, 0.054, -0.006], w: 0.046, h: 0.05 },
            ],
            26,
          ),
          { sides: n, ends: [0.006, 0.012] },
        ),
        (_x, y) => (y < -0.06 ? shade(ORCS.skin, 0.9) : shade(ORCS.skin, 1.05)),
      );
      if (covered !== "helmet") {
        k.add(sweep([{ at: [0, -0.12, -0.03], w: 0.058 }, { at: [0, -0.03, -0.012], w: 0.052 }], { sides: 24, ends: ["open", "open"] }), shade(ORCS.skin, 0.86));
      }
      // Broad upturned snout.
      k.add(
        sweep(
          smooth([
            { at: [0, -0.002, 0.062], w: 0.015, h: 0.012 },
            { at: [0, -0.016, 0.078], w: 0.02, h: 0.014 },
            { at: [0, -0.026, 0.074], w: 0.016, h: 0.01 },
          ], 8),
          { sides: 22, ends: ["open", 0.004] },
        ),
        shade(ORCS.skin, 0.92),
      );
      // Heavy scowling brow ridge.
      k.add(
        sweep(
          smooth(
            [
              { at: [-0.055, 0.016, 0.046], w: 0.0095 },
              { at: [-0.024, 0.021, 0.068], w: 0.011 },
              { at: [0, 0.015, 0.073], w: 0.0115 },
              { at: [0.024, 0.021, 0.068], w: 0.011 },
              { at: [0.055, 0.016, 0.046], w: 0.0095 },
            ],
            22,
          ),
          { sides: 18, side: [0, 1, 0], ends: [0.003, 0.003] },
        ),
        shade(ORCS.skin, 0.78),
      );
      // Snarling mouth.
      k.add(sweep(smooth([{ at: [-0.036, -0.05, 0.072], w: 0.005 }, { at: [0, -0.05, 0.082], w: 0.006 }, { at: [0.036, -0.05, 0.072], w: 0.005 }], 8), { sides: 12, side: [0, 1, 0] }), 0x3b261d);
      both((s) => {
        k.add(new SphereGeometry(0.013, 18, 12), 0xef3b1f, { x: s * 0.028, y: 0.0, z: 0.065, s: [0.88, 1.15, 0.65], glow: true });
        k.add(new SphereGeometry(0.0048, 10, 7), 0x1e0805, { x: s * 0.028, y: 0.0, z: 0.072 });
        k.add(point([s * 0.034, -0.062, 0.074], [s * 0.04, -0.036, 0.092], [s * 0.037, 0.008, 0.094], 0.013, { sides: 18, side: [1, 0, 0], full: 0.9 }), HORN, { shine: 0.35 });
        k.add(shape.cone(0.0042, 0.012, 12), HORN, { x: s * 0.016, y: -0.046, z: 0.081 });
        k.add(point([s * 0.058, -0.012, 0], [s * 0.104, 0.008, -0.02], [s * 0.148, 0.03, -0.044], 0.026, { flat: 0.4, full: 0.75, sides: 16 }), shade(ORCS.skin, 0.94));
        k.add(lathe([[0.009, -0.002], [0.009, 0.002]], 20, { ends: ["open", "open"] }), GOLD, { x: s * 0.106, y: -0.002, z: -0.018, rx: 1.2, shine: 0.7 });
      });
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.078, flare: 1.3, trim: 0x6f4c32, buckle: 0x86807c, torn: 0.022, neck: 0.056, sides: 48 });
    // Studded war belt & orcish back-plate / harness detail.
    const { waist, chest, lean = 0 } = m;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      if (Math.sin(a) > 0.85 && Math.abs(Math.cos(a)) < 0.25) continue;
      k.add(new SphereGeometry(0.0046, 8, 6), GOLD, { x: Math.cos(a) * waist.w * 1.12, y: waist.y, z: Math.sin(a) * waist.h * 1.12, shine: 0.75 });
    }
    // Iron open-frame belt buckle + leather pouch on hip.
    k.add(shape.box(0.028, 0.028, 0.009), DARK_STEEL, { y: waist.y, z: waist.h * 1.14, shine: 0.7 });
    k.group({ x: -waist.w * 0.9, y: waist.y - 0.02, z: waist.h * 0.72, ry: -0.9 }, () => {
      k.add(sweep(smooth([{ at: [0, -0.02, 0], w: 0.018, h: 0.011 }, { at: [0, 0.012, 0], w: 0.016, h: 0.01 }], 6), { sides: 18, square: 3, ends: [0.003, 0.002] }), DARK_LEATHER);
      k.add(new SphereGeometry(0.0045, 8, 6), GOLD, { y: -0.005, z: 0.013, shine: 0.7 });
    });
    // Crossed leather war-harness straps on front and back, meeting at a brass ring.
    k.add(new TorusGeometry(0.018, 0.0045, 14, 28), GOLD, { y: chest.y, z: -chest.h * 1.03 + lean * 0.8, shine: 0.75 });
    both((s) => {
      k.add(
        sweep(
          smooth([
            { at: [s * waist.w * 0.78, waist.y + 0.012, -waist.h * 0.85], w: 0.011, h: 0.004 },
            { at: [0, chest.y, -chest.h * 1.02 + lean * 0.8], w: 0.011, h: 0.004 },
            { at: [-s * chest.w * 0.72, m.shoulder.y + 0.018, lean], w: 0.011, h: 0.004 },
          ], 10),
          { sides: 12, ends: ["open", "open"] },
        ),
        DARK_LEATHER,
      );
    });
  },
  hand(k, m, at, from) {
    const size = 0.032 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.82, 18, 12), ORCS.skin, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
        void k.add(
          sweep(
            smooth([0, 0.32, 0.66, 1].map((t) => {
              const e = wrist + a + (b - a) * t;
              return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r] as V3, w: w * (1 - t * 0.18) };
            }), 8),
            { sides: 14, ends: ["open", w * 0.5], side: [0, 1, 0] },
          ),
          shade(ORCS.skin, 1.02),
        );
      [-0.65, -0.22, 0.22, 0.65].forEach((y, i) => finger(y, 0.7, 4 - Math.abs(i - 1.5) * 0.15, 0.84, 0.26));
      finger(0.55, -0.4, -2.1, 0.9, 0.26, 0.15);
    });
  },
  foot(k, m, ankle, knee, dress) {
    const [x, y, z] = ankle;
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    const lerpV = (t: number): V3 => [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t];
    k.add(
      sweep(
        smooth([
          { at: [x, y - 0.012 * m.unit, z], w: 0.028 * m.leg },
          { at: lerpV(0.35), w: 0.031 * m.leg },
          { at: lerpV(0.68), w: 0.034 * m.leg },
          { at: top, w: 0.041 * m.leg },
        ], 10),
        { sides: 28, ends: ["open", 0] },
      ),
      (_x, py) => (py > y + (top[1] - y) * 0.68 ? DARK_STEEL : dress.boots),
      { crisp: true },
    );
    k.add(
      sweep(
        [
          { at: [x, y + 0.01, z + 0.024], w: 0.02 * m.leg, h: 0.012 },
          { at: [top[0], top[1] - 0.01, top[2] + 0.028], w: 0.024 * m.leg, h: 0.014 },
        ],
        { sides: 16, ends: [0.004, 0.004] },
      ),
      STEEL,
      { shine: 0.7 },
    );
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
      k.add(
        sweep(
          smooth([
            { at: [0, 0.022, -0.03 * m.leg], w: 0.022 * m.leg, h: 0.02 },
            { at: [0, 0.025, 0.004], w: 0.029 * m.leg, h: 0.025 },
            { at: [0, 0.015, 0.052], w: 0.028 * m.leg, h: 0.016 },
          ], 10),
          { sides: 22, ends: [0.008, 0.012], square: 2.6 },
        ),
        shade(dress.boots, 0.85),
      );
    });
  },
};

const SET: EquipmentSet = {
  ...CAVALRY,
  gait: { walk: "fly", strike: "bite", own: { strike: swoop } },
  stance: { ...CAVALRY.stance, handR: [-0.5, -0.45, 0.42], handL: [-0.12, -0.62, 0.62] },
  dress: (banner) => ({ tunic: banner }),
  head(k, f) {
    inHead(k, f.m, () => {
      // Multi-plate riveted iron pot helm with thick brow-band, cheek plates, textured neck aventail and top spike.
      k.add(
        lathe(
          smooth(
            [
              [0.075, 0.016],
              [0.074, 0.034],
              [0.068, 0.055],
              [0.046, 0.08],
              [0.016, 0.092],
              [0.002, 0.155],
            ].map(([w, y]) => ({ at: [0, y, 0] as V3, w })),
            24,
          ).map(({ at, w }) => [w, at[1]] as const),
          44,
          { ends: ["open", 0.002] },
        ),
        (_x, y) => (y > 0.09 ? DARK_STEEL : STEEL),
        { z: -0.004, shine: 0.8 },
      );
      k.add(lathe([[0.076, 0.013], [0.084, 0.021], [0.083, 0.029], [0.075, 0.036]], 44, { ends: ["open", "open"] }), DARK_STEEL, { z: -0.004, shine: 0.72 });
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU;
        k.add(new SphereGeometry(0.0048, 8, 6), GOLD, { x: Math.cos(a) * 0.083, y: 0.023, z: Math.sin(a) * 0.083 - 0.004, shine: 0.85 });
      }
      for (const ry of [0, Math.PI / 2]) {
        k.add(
          sweep(
            smooth([
              { at: [0, 0.025, -0.077], w: 0.01, h: 0.0045 },
              { at: [0, 0.066, -0.058], w: 0.01, h: 0.0045 },
              { at: [0, 0.093, 0], w: 0.01, h: 0.0045 },
              { at: [0, 0.066, 0.058], w: 0.01, h: 0.0045 },
              { at: [0, 0.025, 0.077], w: 0.01, h: 0.0045 },
            ], 12),
            { sides: 12, ends: ["open", "open"] },
          ),
          DARK_STEEL,
          { ry, z: -0.004, shine: 0.75 },
        );
      }
      // Cheek plates & scalloped textured mail neck-guard.
      both((s) => {
        k.add(
          sheet(
            [
              [[s * 0.073, 0.012, 0.028], [s * 0.076, 0.012, -0.012]],
              [[s * 0.06, -0.058, 0.032], [s * 0.068, -0.044, -0.012]],
            ],
            0.006,
          ),
          DARK_STEEL,
          { shine: 0.72 },
        );
      });
      const mail = sweep(
        smooth(
          [
            { at: [0, -0.104, -0.034], w: 0.068, h: 0.04 },
            { at: [0, -0.04, -0.026], w: 0.07, h: 0.049 },
            { at: [0, 0.02, -0.018], w: 0.073, h: 0.057 },
          ],
          24,
        ),
        { sides: 44, ends: ["open", "open"] },
      );
      const mp = mail.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < 44; i++) mp.setY(i, mp.getY(i) + Math.cos((i / 44) * TAU * 9) * 0.007);
      mail.computeVertexNormals();
      k.add(mail, (x, y, z) => shade(DARK_STEEL, (Math.floor(y / 0.006) + Math.floor((Math.atan2(z, x) / TAU + 1) * 20)) % 2 ? 0.85 : 1.12), { shine: 0.45, crisp: true });
    });
  },
  chest(k, f) {
    const { shoulder, chest } = f.m;
    // Leather war-harness boss in front.
    k.add(shape.box(0.03, 0.03, 0.011), DARK_STEEL, { y: chest.y, z: chest.h * 1.05, shine: 0.75 });
    k.add(new SphereGeometry(0.009, 14, 10), GOLD, { y: chest.y, z: chest.h * 1.12, shine: 0.8 });
    both((s) =>
      k.group({ x: s * shoulder.x * 1.04, y: shoulder.y + 0.01, rz: -s * 0.35 }, () => {
        // Two overlapping articulated pauldron lames + gold rivets + socketed horn spike.
        const lame = (y: number, r: number, h: number, goldRim: boolean): void =>
          void k.add(
            sweep(
              [
                { at: [0, y, 0], w: r * 1.04 },
                { at: [0, y + 0.005, 0], w: r * 1.06 },
                { at: [0, y + h, 0], w: r * 0.92 },
              ],
              { sides: 34, ends: ["open", "open"] },
            ),
            (_x, py) => (goldRim && py < y + 0.004 ? DARK_STEEL : STEEL),
            { shine: 0.8, crisp: true },
          );
        lame(-0.036, 0.072, 0.02, true);
        k.add(
          sweep(
            smooth([
              { at: [0, -0.018, 0], w: 0.068 },
              { at: [0, -0.006, 0], w: 0.07 },
              { at: [0, 0.016, 0], w: 0.058 },
              { at: [0, 0.036, 0], w: 0.035 },
            ], 8),
            { sides: 34, ends: ["open", 0.012] },
          ),
          (_x, y) => (y < -0.006 ? DARK_STEEL : STEEL),
          { shine: 0.8, crisp: true },
        );
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          k.add(new SphereGeometry(0.0046, 8, 6), GOLD, { x: Math.cos(a) * 0.074, y: -0.024, z: Math.sin(a) * 0.074, shine: 0.8 });
        }
        k.add(lathe([[0.023, 0.026], [0.02, 0.044]], 24, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.72 });
        k.add(
          sweep(
            smooth([
              { at: [0, 0.036, 0], w: 0.0175 },
              { at: [s * 0.006, 0.074, 0], w: 0.01 },
              { at: [s * 0.012, 0.114, -0.004], w: 0.0015 },
            ], 10),
            { sides: 20, ends: ["open", "open"] },
          ),
          0xf6ecd2,
          { shine: 0.3 },
        );
      }),
    );
  },
  weapon(k, f) {
    // Lance with bevelled leaf blade, cross-lugs, iron butt-spike, leather grip wrap, and large double-tailed owner banner.
    k.group({ rx: 0.12, rz: 0.06 }, () => {
      k.add(sweep([{ at: [0, -0.21, 0], w: 0.015 }, { at: [0, 0.44, 0], w: 0.012 }], { sides: 28, ends: [0, "open"] }), 0x8a5c38);
      k.add(sweep([{ at: [0, -0.21, 0], w: 0.017 }, { at: [0, -0.26, 0], w: 0.004 }], { sides: 18, ends: ["open", 0.002] }), DARK_STEEL, { shine: 0.7 });
      k.add(lathe(Array.from({ length: 13 }, (_, i) => [i % 2 ? 0.0185 : 0.016, -0.06 + i * 0.01] as const), 24, { ends: ["open", "open"] }), DARK_LEATHER);
      k.add(lathe([[0.023, 0.415], [0.021, 0.455]], 28, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.75 });
      k.add(shape.box(0.065, 0.011, 0.011), DARK_STEEL, { y: 0.442, shine: 0.75 });
      // Leaf spearhead with central fuller rib.
      k.add(
        sweep(
          smooth([
            { at: [0, 0.445, 0], w: 0.019, h: 0.012 },
            { at: [0, 0.505, 0], w: 0.054, h: 0.016 },
            { at: [0, 0.655, 0], w: 0.003, h: 0.003 },
          ], 10),
          { sides: 12, ends: ["open", 0.002] },
        ),
        STEEL,
        { facet: true, shine: 0.9 },
      );
      pennon(k, 0.415, 0.28, 0.14, f.banner, 14);
    });
  },
};

function saddleAndTack(k: Kit, banner: number): void {
  // Ornate owner-colour saddle cloth with folded waves, cream/gold border.
  const zVals = Array.from({ length: 13 }, (_, j) => -0.18 + (j / 12) * 0.27);
  const aVals = Array.from({ length: 25 }, (_, i) => 1.8 - (i / 24) * 3.6);
  const cloth = zVals.map((z) => {
    const t = (z + 0.18) / 0.27;
    const w = 0.118 + t * 0.024;
    const y = 0.435 + t * 0.07;
    return aVals.map((a): V3 => {
      const wave = Math.sin(z * 40 + a * 2) * 0.005;
      return [Math.sin(a) * w * 1.04, y + Math.cos(a) * w * 1.09 - (Math.abs(a) > 1.5 ? 0.075 : 0) + wave, z];
    });
  });
  k.add(
    sheet(cloth, 0.004),
    (x, y, z) => {
      if (y < 0.415) return 0xc9a36a;
      if (z < -0.155 || z > 0.068 || Math.abs(x) > 0.125) return shade(banner, 1.25);
      return shade(banner, 1.1);
    },
    { crisp: true },
  );

  // Girth strap wrapping under the chest with brass buckle.
  k.add(
    sweep(
      Array.from({ length: 33 }, (_, i) => {
        const a = (i / 32) * TAU;
        return { at: [Math.sin(a) * 0.134, 0.48 + Math.cos(a) * 0.136, 0.03] as V3, w: 0.014, h: 0.005 };
      }),
      { sides: 8, ends: ["open", "open"], side: [0, 0, 1] },
    ),
    DARK_LEATHER,
  );

  // War saddle with raised pommel, cantle, quilted seat, brass rivets, and stirrups.
  k.group({ y: 0.602, z: -0.03, rx: -0.2 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.018, -0.095], w: 0.072, h: 0.028 },
            { at: [0, -0.005, -0.015], w: 0.075, h: 0.022 },
            { at: [0, 0.02, 0.072], w: 0.056, h: 0.028 },
          ],
          22,
        ),
        { sides: 30, ends: [0.012, 0.012] },
      ),
      (_x, y) => (y > 0.012 ? LEATHER : shade(0x7a5438, 1.1)),
    );
    both((s) => {
      k.add(
        sweep(
          smooth([
            { at: [s * 0.072, -0.005, -0.01], w: 0.008, h: 0.003 },
            { at: [s * 0.148, -0.1, 0.015], w: 0.007, h: 0.003 },
            { at: [s * 0.172, -0.19, 0.032], w: 0.006, h: 0.003 },
          ], 10),
          { sides: 10, ends: ["open", "open"] },
        ),
        DARK_LEATHER,
      );
      k.add(lathe([[0.018, -0.018], [0.022, 0.015]], 20, { ends: ["open", "open"] }), DARK_STEEL, { x: s * 0.172, y: -0.21, z: 0.032, s: [0.6, 1, 1.2], shine: 0.65 });
    });
  });

  // Studded neck collar + chest breastplate strap with owner-colour heraldic pendant.
  k.group({ y: 0.65, z: 0.21, rx: -0.55 }, () => {
    k.add(lathe([[0.092, -0.012], [0.097, 0], [0.092, 0.012]], 38, { ends: ["open", "open"] }), DARK_LEATHER);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      k.add(new SphereGeometry(0.0052, 8, 6), GOLD, { x: Math.cos(a) * 0.098, z: Math.sin(a) * 0.098, shine: 0.8 });
    }
  });
  k.add(
    sheet(
      [
        [[-0.032, 0.56, 0.255], [0, 0.565, 0.264], [0.032, 0.56, 0.255]],
        [[-0.028, 0.505, 0.238], [0, 0.508, 0.246], [0.028, 0.505, 0.238]],
        [[-0.018, 0.458, 0.205], [0, 0.435, 0.208], [0.018, 0.458, 0.205]],
      ],
      0.004,
    ),
    (_x, y) => (y < 0.468 ? GOLD : shade(banner, 1.15)),
    { crisp: true },
  );
}

export const wyvernRiders: Finished = {
  gait: SET.gait,
  wide: true,
  build(k, banner) {
    // Wyvern trunk with smooth contour, ventral scutes, dorsal osteoderm plates and crest spines.
    k.add(sweep(smooth(rings(TRUNK), 45), { sides: 64, ends: ["open", "open"] }), hide, { shine: 0.16 });
    scutes(k, TRUNK, 22, 0.72, 0.54);
    dorsalPlates(k, TRUNK, 16, 0.46, 0.62);
    crest(k, TRUNK, [0.044, 0.052, 0.05], 0);

    k.part("neck", [0, 0.6, 0.18], () => {
      k.soft((_x, y) => (y - 0.57) / 0.14, () => {
        k.add(sweep(smooth(rings(NECK), 45), { sides: 54, ends: ["open", 0.02] }), hide, { shine: 0.15 });
        scutes(k, NECK, 20, 0.7, 0.52);
        dorsalPlates(k, NECK, 18, 0.45, 0.6);
        crest(k, NECK, [0, 0.054, 0.058, 0.056, 0.054, 0.048], 1);
      });
      head(k);
    });

    k.part("tail", [0, 0.42, -0.23], () => {
      k.soft((_x, _y, z) => (-0.2 - z) / 0.14, () => {
        k.add(sweep(smooth(rings(TAIL), 32), { sides: 44, ends: ["open", "open"] }), hide, { shine: 0.14 });
        dorsalPlates(k, TAIL, 14, 0.46, 0.62);
        crest(k, TAIL, [0.052, 0.048, 0.044, 0.04]);
      });
      k.part("tailEnd", [0, 0.31, -0.48], () => {
        k.soft((_x, y, z) => Math.hypot(y - 0.31, z + 0.48) / 0.1, () => {
          k.add(sweep(smooth(rings(TAIL_END), 42), { sides: 38, ends: ["open", 0.004] }), hide, { shine: 0.14 });
          dorsalPlates(k, TAIL_END, 18, 0.46, 0.62);
          crest(k, TAIL_END, [0.038, 0.034, 0.028, 0.022, 0.018]);
        });
        // Detailed segmented scorpion stinger bulb with collar plates and hooked venomous point.
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.53, -0.747], w: 0.018 },
                { at: [0, 0.555, -0.744], w: 0.025 },
                { at: [0, 0.585, -0.735], w: 0.046 },
                { at: [0, 0.625, -0.712], w: 0.042 },
                { at: [0, 0.662, -0.675], w: 0.027 },
                { at: [0, 0.692, -0.628], w: 0.012 },
                { at: [0, 0.684, -0.568], w: 0.0015 },
              ],
              40,
            ),
            { sides: 38, ends: ["open", "open"] },
          ),
          (_x, _y, z) => (z > -0.66 ? STING_TIP : z > -0.695 ? HORN : STING),
          { shine: 0.35 },
        );
        k.add(lathe([[0.026, -0.008], [0.032, 0], [0.025, 0.008]], 32), HORN_DARK, { y: 0.545, z: -0.745, rx: 0.25 });
      });
    });

    both((s) => {
      leg(k, s);
      wing(k, s);
    });

    saddleAndTack(k, banner);
    soldier(k, ORCS_FINE, SET, banner, { y: 0.618, z: -0.035, spread: 0.172 });
  },
};

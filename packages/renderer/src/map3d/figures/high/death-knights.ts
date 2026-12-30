// High-detail Death Knights (docs/art/high-detail.md): anatomical skeletal winged steed with equine vertebrae,
// 7 pairs of curved ribs, jointed long-bone legs, sculpted horse skull with teeth and spectral fire mane,
// tattered skeletal bat wings, and a heavy Gothic death knight in segmented dark-violet plate, horned barbute helm,
// layered spiked pauldrons, fluted lance with flowing pennon, embossed shield, and tattered owner-colour cloak.
import { BufferAttribute } from "three";
import { deathKnights as ordinary } from "../death-knights";
import { type Kit, type Paint, shape } from "../../kit";
import { dome, lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { mix } from "../body";
import { on, type Side, tint } from "../fiends";
import type { Finished } from "../finished";
import { HUMAN } from "../human";
import { SADDLE } from "../horse";
import { followsFinger, nearBone, tone } from "../pelt";
import { onHead, strapped } from "../sets";
import { both, DARK_LEATHER, type EquipmentSet, type Fit, fist, GOLD, LEATHER, type Race, shade, soldier } from "../soldier";

const BONE = 0xebe0c4;
const SHADE = 0xb9ab92;
const HOLLOW = 0x4d4454;
const PLATE = 0x6d6986;
const DARK_PLATE = 0x4d4764;
const TRIM = 0xb685e8;
const COLD = 0xd9a0ff;
const EYE_GLOW = 0xf0c4ff;
const STEEL_EDGE = 0xb8c0ce;

const TAU = Math.PI * 2;
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V3, ...more: readonly (readonly [V3, number])[]): V3 => more.reduce<V3>((p, [v, f]) => [p[0] + v[0] * f, p[1] + v[1] * f, p[2] + v[2] * f], a);

/** Flared weathered bone shaft between two joints. */
function longBone(k: Kit, a: V3, b: V3, shaft: number, endA: number, endB: number, sides = 9, bow: V3 = [0, 0, 0], ends: readonly [number | "open", number | "open"] = ["open", "open"]): void {
  const at = (t: number): V3 => {
    const p = lerp(a, b, t);
    const arc = Math.sin(t * Math.PI);
    return [p[0] + bow[0] * arc, p[1] + bow[1] * arc, p[2] + bow[2] * arc];
  };
  const rings = smooth([
    { at: at(0), w: endA, h: endA * 0.95 },
    { at: at(0.16), w: shaft * 1.18 },
    { at: at(0.5), w: shaft },
    { at: at(0.84), w: shaft * 1.15 },
    { at: at(1), w: endB, h: endB * 0.95 },
  ], 7);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  k.add(sweep(rings, { sides, ends }), (x, y, z) => {
    const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / (len * len);
    const edge = Math.min(Math.max(0, t), Math.max(0, 1 - t));
    return tone(SHADE, BONE, Math.min(1, edge * 4.2));
  });
}

/** Skeletal horse leg with flared joint condyles, paired shin bones, and iron-shod skeletal hoof. */
function boneLeg(k: Kit, s: Side, z: number, front: boolean, step: number): void {
  const top = on(s, [0.054, 0.35, z]);
  const knee = on(s, [0.068, 0.175, z + (front ? 0.014 : -0.036) + step * 0.5]);
  const foot = on(s, [0.07, 0.045, z + (front ? 0 : -0.01) + step]);
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], top, () => {
    longBone(k, top, knee, 0.017, 0.03, 0.024, 9, [0, 0, front ? 0.008 : 0.012], [0.012, 0.01]);
    k.part(names[1], knee, () => {
      // Joint condyle & hock/knee spur.
      k.add(shape.ball(0.021, 7), SHADE, { x: knee[0], y: knee[1], z: knee[2] - (front ? 0.004 : 0.008) });
      // Main cannon bone + slender splint bone.
      longBone(k, knee, foot, 0.012, 0.021, 0.019, 8, [0, 0, 0.002], [0.008, "open"]);
      longBone(k, [knee[0] + s * 0.008, knee[1] - 0.01, knee[2] - 0.008], [foot[0] + s * 0.006, foot[1] + 0.025, foot[2] - 0.006], 0.0045, 0.007, 0.005, 5);
      // Fetlock ring & iron-shod hoof.
      k.add(lathe([[0.034, 0], [0.035, 0.009], [0.028, 0.024], [0.022, 0.048]], 10, { ends: ["open", 0] }), (_x, y) => (y < 0.01 ? DARK_PLATE : 0x7a6f86), { x: foot[0], z: foot[2] + 0.008, shine: 0.45, crisp: true });
    });
  });
}

/** High-detail tattered skeletal bat wing with bone joints, wrist spur, and membrane veins. */
function buildBoneWing(k: Kit, s: Side): void {
  const root: V3 = on(s, [0.065, 0.45, 0.075]);
  const elb: V3 = on(s, [0.17, 0.63, -0.08]);
  const wrist: V3 = on(s, [0.23, 0.79, -0.1]);
  const foot: V3 = on(s, [0.08, 0.43, -0.12]);
  const tips: V3[] = ([[0.38, 0.86, -0.28], [0.4, 0.65, -0.38], [0.31, 0.48, -0.4]] as V3[]).map((p) => on(s, p));

  const inner = 0x7d6a9a;
  const outer = 0xc0a4e4;
  const thick = 0.0165;
  const cut = 0.24;
  const torn = 0.1;
  const reach = Math.hypot(...minus(tips[0]!, wrist));
  const finger = (i: number, t: number): V3 => {
    const p = mix(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * reach * 0.1 * (1 - i * 0.2);
    return [p[0] + s * b * 0.35, p[1] + b, p[2] - b * 0.3];
  };
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elb], [elb, wrist]], reach * 0.16);
  const paint: Paint = (x, y, z) => tint(tint(inner, outer, (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach - 0.2) * 1.25), BONE, near(x, y, z) * 0.55);

  const rows = 6;
  const cols = 8;
  const skin = (edge: (t: number, u: number) => V3): void => {
    const grid = Array.from({ length: rows }, (_, j) =>
      Array.from({ length: cols }, (_, i): V3 => {
        const [t, u] = [j / (rows - 1), i / (cols - 1)];
        const arc = Math.sin(u * Math.PI);
        const rag = j === rows - 1 && i > 0 && i < cols - 1 ? (i % 2 ? torn : -torn * 0.8) : 0;
        const p = edge(t * (1 - cut * arc + rag), u);
        return [p[0], p[1] - arc * t * reach * 0.03, p[2] - arc * t * reach * 0.09];
      }),
    );
    if (s < 0) for (const r of grid) r.reverse();
    k.add(sheet(grid, 0.004), paint);
  };

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    longBone(k, root, elb, thick * 1.15, thick * 1.7, thick * 1.25, 9);
    longBone(k, elb, wrist, thick * 0.95, thick * 1.25, thick * 1.1, 9);
    k.add(shape.ball(thick * 1.35, 7), SHADE, { x: elb[0], y: elb[1], z: elb[2] });

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      k.add(shape.ball(thick * 1.2, 7), BONE, { x: wrist[0], y: wrist[1], z: wrist[2] });
      tips.forEach((_, i) =>
        k.add(sweep([0, 0.25, 0.5, 0.75, 1].map((t): Ring => ({
          at: finger(i, t),
          w: thick * 0.82 * (1 - t * 0.78) * (t === 0.5 ? 1.18 : 1),
        })), { sides: 7, ends: ["open", thick * 0.4], side: [0, 0, 1] }), BONE),
      );
      // Hooked bone thumb spur at wing wrist.
      k.add(sweep([
        { at: wrist, w: thick * 0.55 },
        { at: [wrist[0], wrist[1] + 0.022, wrist[2] + 0.015], w: thick * 0.35 },
        { at: [wrist[0] - s * 0.008, wrist[1] + 0.032, wrist[2] + 0.028], w: 0.001 },
      ], { sides: 6, ends: ["open", "open"] }), BONE);

      for (let i = 0; i + 1 < tips.length; i++) skin((t, u) => mix(finger(i, t), finger(i + 1, t), u));

      const arms = (u: number): V3 => (u < 0.5 ? mix(root, elb, u * 2) : mix(elb, wrist, u * 2 - 1));
      const last = tips.length - 1;
      k.soft(followsFinger([foot, root, elb, wrist], (t) => finger(last, t)), () => {
        skin((t, u) => (u <= 0.001 ? finger(last, t) : mix(arms(1 - u), mix(tips[last]!, foot, u), t)));
      });
    });
  });
}

/** Skeletal winged warhorse with articulated spine, 7 rib pairs, horse skull with teeth, fire mane/tail, and tattered caparison. */
function boneHorse(k: Kit, banner: number): void {
  // Inner shadow cavity strictly inside the ribcage.
  k.add(sweep([
    { at: [0, 0.375, -0.11], w: 0.042, h: 0.042 },
    { at: [0, 0.36, -0.02], w: 0.068, h: 0.072 },
    { at: [0, 0.362, 0.11], w: 0.065, h: 0.078 },
    { at: [0, 0.38, 0.165], w: 0.038, h: 0.046 },
  ], { sides: 10, ends: [0.01, 0.016] }), HOLLOW);

  // 7 pairs of curved equine ribs wrapping from spine down to a sternal keel.
  const ribData: readonly [z: number, w: number, h: number, y: number][] = [
    [-0.088, 0.078, 0.074, 0.37],
    [-0.05, 0.087, 0.084, 0.364],
    [-0.012, 0.092, 0.092, 0.36],
    [0.026, 0.094, 0.096, 0.358],
    [0.064, 0.092, 0.1, 0.359],
    [0.102, 0.086, 0.098, 0.362],
    [0.14, 0.073, 0.086, 0.37],
  ];
  for (const [z, w, h, y] of ribData) {
    both((s) => {
      const pts: V3[] = [
        [s * 0.014, y + h * 0.92, z],
        [s * w * 0.85, y + h * 0.55, z + 0.004],
        [s * w, y - h * 0.1, z + 0.006],
        [s * w * 0.65, y - h * 0.78, z + 0.008],
        [s * 0.014, y - h * 0.95, z + 0.01],
      ];
      k.add(sweep(smooth(pts.map((at) => ({ at, w: 0.0065, h: 0.0085 })), 10), { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), (_x, py) => tone(BONE, SHADE, py < y ? 0.35 : 0.1));
    });
  }
  // Equine sternum keel along chest belly.
  k.add(sweep([
    { at: [0, 0.285, -0.05], w: 0.01, h: 0.012 },
    { at: [0, 0.264, 0.04], w: 0.014, h: 0.015 },
    { at: [0, 0.282, 0.145], w: 0.012, h: 0.014 },
  ], { sides: 7, ends: [0.004, 0.006] }), SHADE);

  // Articulated dorsal vertebrae with tall withers/spinal processes along the back.
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const z = 0.175 - t * 0.405;
    const y = 0.452 + Math.sin(t * Math.PI) * 0.014 - (t > 0.75 ? (t - 0.75) * 0.09 : 0);
    const spineH = 0.02 + (t < 0.35 ? (1 - t / 0.35) * 0.018 : 0);
    k.add(lathe([[0.018, -0.014], [0.023, 0], [0.018, 0.014]], 8, { ends: ["open", "open"] }), SHADE, { y, z, rx: Math.PI / 2 });
    k.add(sweep([
      { at: [0, y + 0.01, z], w: 0.007, h: 0.011 },
      { at: [0, y + 0.01 + spineH, z - 0.012], w: 0.003, h: 0.005 },
    ], { sides: 5, ends: ["open", 0.002], side: [1, 0, 0] }), BONE);
  }

  // Sculpted pelvic hip blades & shoulder scapulae.
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.028, 0.45, -0.15], w: 0.032, h: 0.026 },
      { at: [s * 0.068, 0.4, -0.18], w: 0.034, h: 0.048 },
      { at: [s * 0.056, 0.35, -0.17], w: 0.024, h: 0.034 },
    ], 7), { sides: 9, ends: [0.012, 0.01] }), (_x, y) => tone(SHADE, BONE, (y - 0.35) * 8));
    k.add(sweep(smooth([
      { at: [s * 0.048, 0.455, 0.098], w: 0.014, h: 0.034 },
      { at: [s * 0.088, 0.4, 0.125], w: 0.015, h: 0.038 },
      { at: [s * 0.062, 0.34, 0.14], w: 0.018, h: 0.026 },
    ], 7), { sides: 8, ends: [0.01, 0.008] }), (_x, y) => tone(SHADE, BONE, (y - 0.34) * 7));
  });

  boneLeg(k, 1, 0.135, true, 0.028);
  boneLeg(k, -1, 0.135, true, -0.02);
  boneLeg(k, 1, -0.165, false, -0.03);
  boneLeg(k, -1, -0.165, false, 0.016);

  // Articulated skeletal neck, spectral fire mane, and sculpted horse skull with jaw & teeth.
  k.part("neck", [0, 0.42, 0.16], () => {
    k.soft((_x, y) => (y - 0.38) / 0.1, () => {
      const spine = smooth([
        { at: [0, 0.43, 0.16], w: 0.021 },
        { at: [0, 0.49, 0.2], w: 0.021 },
        { at: [0, 0.55, 0.235], w: 0.021 },
        { at: [0, 0.61, 0.262], w: 0.021 },
        { at: [0, 0.66, 0.28], w: 0.021 },
      ], 11);
      k.add(sweep(spine, { sides: 9, ends: ["open", "open"] }), SHADE);
      // 6 sculpted cervical vertebrae along neck.
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const y = 0.44 + t * 0.2;
        const z = 0.172 + t * 0.098;
        k.add(sweep([
          { at: [0, y - 0.012, z - 0.008], w: 0.032 - t * 0.007, h: 0.024 },
          { at: [0, y + 0.016, z + 0.012], w: 0.036 - t * 0.008, h: 0.026 },
        ], { sides: 8, ends: [0.005, 0.005] }), BONE);
      }
      // Swirling dual-tone spectral fire mane along the neck crest.
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const y = 0.44 + t * 0.215;
        const z = 0.162 + t * 0.112;
        const h = 0.085 + (i % 2) * 0.032;
        k.add(sweep([
          { at: [0, y + 0.01, z - 0.018], w: 0.013, h: 0.02 },
          { at: [0, y + 0.01 + h * 0.45, z - 0.018 - h * 0.45], w: 0.01, h: 0.015 },
          { at: [0, y + 0.01 + h * 0.72, z - 0.018 - h * 0.92], w: 0.001, h: 0.002 },
        ], { sides: 6, ends: [0.004, "open"], side: [1, 0, 0] }), i % 2 ? TRIM : COLD, { glow: true });
      }
    });

    k.part("head", [0, 0.655, 0.285], () => k.group({ y: 0.672, z: 0.292, rx: 0.72, s: 1.14 }, () => {
      // Sculpted horse cranium + slender nasal bridge + flared muzzle.
      const skull = sweep(smooth([
        { at: [0, 0.012, -0.042], w: 0.031, h: 0.032 },
        { at: [0, 0.017, 0.008], w: 0.047, h: 0.04 },
        { at: [0, 0.018, 0.068], w: 0.027, h: 0.024 },
        { at: [0, 0.012, 0.142], w: 0.025, h: 0.021 },
      ], 11), { sides: 14, ends: [0.01, 0.008] });
      k.add(skull, (_x, y, z) => tone(BONE, SHADE, y < 0.005 || z > 0.12 ? 0.3 : 0.05));

      // Upper equine teeth along maxilla & incisors at muzzle.
      for (const tz of [0.042, 0.058, 0.074, 0.09]) {
        both((s) => k.add(shape.box(0.005, 0.01, 0.009), BONE, { x: s * 0.016, y: -0.004, z: tz }));
      }
      for (const tx of [-0.01, 0, 0.01]) {
        k.add(shape.box(0.006, 0.012, 0.006), BONE, { x: tx, y: -0.005, z: 0.142 });
      }

      // Articulated skeletal jaw with lower teeth & gonial angle.
      k.part("jaw", [0, -0.02, -0.02], () => {
        k.add(sweep(smooth([
          { at: [0, -0.034, -0.02], w: 0.032, h: 0.03 },
          { at: [0, -0.03, 0.05], w: 0.02, h: 0.012 },
          { at: [0, -0.022, 0.134], w: 0.017, h: 0.009 },
        ], 8), { sides: 9, ends: [0.006, 0.006] }), SHADE);
        for (const tz of [0.042, 0.058, 0.074, 0.09]) {
          both((s) => k.add(shape.box(0.0045, 0.009, 0.008), BONE, { x: s * 0.014, y: -0.018, z: tz }));
        }
        for (const tx of [-0.008, 0, 0.008]) {
          k.add(shape.box(0.005, 0.01, 0.005), BONE, { x: tx, y: -0.014, z: 0.134 });
        }
      });

      both((s) => {
        // Zygomatic cheek ridge & deep orbital socket + large glowing violet eye.
        k.add(sweep([
          { at: [s * 0.044, 0.004, -0.008], w: 0.006, h: 0.008 },
          { at: [s * 0.04, 0.006, 0.048], w: 0.006, h: 0.007 },
        ], { sides: 6, ends: ["open", "open"] }), BONE);
        k.add(shape.ball(0.021, 8), HOLLOW, { x: s * 0.037, y: 0.026, z: 0.02, s: [0.6, 0.9, 1.1] });
        k.add(shape.ball(0.016, 8), EYE_GLOW, { x: s * 0.045, y: 0.027, z: 0.022, s: [0.7, 1, 1.1], glow: true });
        k.add(shape.gem(0.008), 0xffffff, { x: s * 0.048, y: 0.027, z: 0.023, s: [0.6, 0.85, 0.95], glow: true });
        // Nasal aperture socket.
        k.add(shape.ball(0.0095, 6), HOLLOW, { x: s * 0.014, y: 0.028, z: 0.138, s: [0.7, 0.7, 1.5] });
        // Curved bony skull horns/ears.
        k.add(sweep([
          { at: [s * 0.024, 0.036, -0.014], w: 0.013 },
          { at: [s * 0.028, 0.068, -0.032], w: 0.008 },
          { at: [s * 0.032, 0.092, -0.056], w: 0.0015 },
        ], { sides: 7, ends: ["open", "open"] }), BONE);
      });
    }));
  });

  // Articulated skeletal tail vertebrae + trailing cold-fire wisps.
  k.part("tail", [0, 0.43, -0.23], () => {
    k.add(sweep(smooth([
      { at: [0, 0.43, -0.22], w: 0.018 },
      { at: [0, 0.4, -0.29], w: 0.014 },
      { at: [0, 0.3, -0.33], w: 0.01 },
    ], 7), { sides: 8, ends: ["open", 0.006] }), BONE);
    for (const [y, z, h] of [[0.37, -0.325, 0.11], [0.3, -0.345, 0.13], [0.24, -0.35, 0.13]] as const) {
      k.add(sweep([
        { at: [0, y, z], w: 0.018, h: 0.016 },
        { at: [0, y - h * 0.55, z - h * 0.25], w: 0.012, h: 0.011 },
        { at: [0, y - h, z - h * 0.38], w: 0.001, h: 0.001 },
      ], { sides: 6, ends: [0.004, "open"] }), y > 0.3 ? COLD : TRIM, { glow: true });
    }
  });

  // Rich pleated tattered saddle-cloth in owner's colour with violet-gold border trim + sculpted war-saddle.
  const acrossCols = [1, 0.85, 0.65, 0.4, 0, -0.4, -0.65, -0.85, -1];
  const clothRows = [-0.118, -0.085, -0.05, -0.015, 0.02, 0.052, 0.08].map((z, rIdx) => {
    const rag = rIdx % 2 ? 0.105 : 0.045;
    return acrossCols.map((a, c): V3 => {
      const t = Math.abs(a);
      const fold = (c % 2 ? 0.005 : -0.005) * t;
      if (t > 0.65) {
        const drop = ((t - 0.65) / 0.35) * (0.08 + rag * 0.45);
        return [Math.sign(a) * (0.114 + fold), 0.415 - drop, z];
      }
      const turn = (a / 0.65) * (Math.PI / 2);
      return [Math.sin(turn) * 0.114, 0.415 + Math.cos(turn) * 0.075, z];
    });
  });
  k.add(sheet(clothRows, 0.004), (_x, y) => (y < 0.33 ? shade(TRIM, 0.9) : y < 0.36 ? shade(banner, 0.82) : banner), { crisp: true });

  // Sculpted saddle with high front pommel, deep seat, and high rear cantle.
  k.add(sweep(smooth([
    { at: [0, 0.506, -0.088], w: 0.058, h: 0.028 },
    { at: [0, 0.482, -0.02], w: 0.064, h: 0.016 },
    { at: [0, 0.504, 0.048], w: 0.048, h: 0.028 },
  ], 7), { sides: 10, ends: [0.012, 0.012] }), 0x7a5a6a);

  both((s) => buildBoneWing(k, s));
}

const KNIGHT: Race = {
  ...HUMAN,
  m: { ...HUMAN.m, unit: 1.08, shoulder: { x: 0.112, y: 0.37 }, chest: { y: 0.325, w: 0.1, h: 0.072 }, head: { y: 0.475, z: 0.012, r: 0.073 }, arm: 1.16, leg: 1.12 },
  cloth: { legs: PLATE, boots: shade(PLATE, 0.9), belt: DARK_LEATHER },
  gear: { steel: PLATE, darkSteel: 0x5f5874, mail: 0x6c6684, gold: TRIM, wood: 0x6a5a74, shine: 0.7 },
  fine: {
    sides: 12,
    rings: 15,
    relief: 0.03,
    sleeve: (c) => (x, y, z) => shade(c, (Math.floor(y / 0.0065) + Math.floor((Math.atan2(z, x) / TAU + 1) * 20)) % 2 ? 0.86 : 1.06),
  },
  head(k, m) {
    // Deep shadow void and large fierce glowing violet eyes behind the visor slit.
    k.group({ y: m.head.y, z: m.head.z, s: m.head.r / 0.07 }, () => {
      k.add(sweep([{ at: [0, -0.06, 0.012], w: 0.046, h: 0.046 }, { at: [0, 0.02, 0.006], w: 0.058, h: 0.06 }], { sides: 10, ends: ["open", "open"] }), HOLLOW);
      both((s) => {
        k.add(shape.ball(0.018, 7), EYE_GLOW, { x: s * 0.026, y: -0.002, z: 0.066, s: [1.35, 0.78, 0.6], rz: s * 0.4, glow: true });
        k.add(shape.gem(0.0085), 0xffffff, { x: s * 0.027, y: -0.002, z: 0.071, s: [1.1, 0.65, 0.5], rz: s * 0.4, glow: true });
      });
    });
  },
  trunk(k, m, dress, mounted) {
    const { waist, chest, shoulder } = m;
    const hem = mounted ? waist.y - 0.045 : waist.y - 0.1;
    // Sculpted Gothic plate breastplate over the trunk with bevelled waist faulds & belt.
    const rings = smooth([
      { at: [0, hem, 0], w: waist.w * 1.18, h: waist.h * 1.18 },
      { at: [0, waist.y - 0.02, 0], w: waist.w * 1.08, h: waist.h * 1.1 },
      { at: [0, waist.y, 0], w: waist.w * 1.02, h: waist.h * 1.04 },
      { at: [0, chest.y, 0.005], w: chest.w * 1.06, h: chest.h * 1.1 },
      { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.98, h: chest.h * 0.9 },
      { at: [0, shoulder.y + 0.036, 0], w: 0.045, h: 0.042 },
    ], 11);
    k.add(sweep(rings, { sides: 18, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y < hem + 0.014 ? TRIM : y < waist.y ? DARK_PLATE : PLATE), { shine: 0.75, crisp: true });
    k.add(lathe([[1.02, -0.014], [1.08, 0], [1.02, 0.014]], 16, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s: [waist.w * 1.06, 1, waist.h * 1.08] });
    k.add(shape.box(0.03, 0.03, 0.012), TRIM, { y: waist.y, z: waist.h * 1.12, shine: 0.7 });
  },
  hand(k, m, at) {
    // Articulated plate gauntlet fist.
    fist(k, PLATE, 0.03 * m.unit, at, 9);
  },
  foot(k, m, ankle, knee, dress, mounted) {
    const [x, y, z] = ankle;
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    k.add(sweep([
      { at: [x, y - 0.012, z], w: 0.027 * m.leg },
      ...(mounted ? [] : [{ at: mix(ankle, top, 0.5), w: 0.033 * m.leg }]),
      { at: top, w: 0.039 * m.leg },
    ], { sides: 10, ends: ["open", 0] }), dress.boots, { shine: 0.65 });
    // Knee poleyn plate + pointed Gothic sabaton foot.
    k.add(shape.ball(0.036 * m.leg, 8), PLATE, { x: knee[0], y: knee[1], z: knee[2] + 0.02, s: [1, 1.1, 0.7], shine: 0.75 });
    k.group({ x, y: y - 0.04, z, ry: Math.sign(x) * 0.22 }, () =>
      k.add(sweep([
        { at: [0, 0.022, -0.03], w: 0.022, h: 0.02 },
        { at: [0, 0.025, 0.004], w: 0.028, h: 0.025 },
        { at: [0, 0.016, 0.056], w: 0.018, h: 0.014 },
        { at: [0, 0.014, 0.072], w: 0.004, h: 0.004 },
      ], { sides: 8, ends: [0.008, 0.004], square: 2.5 }), shade(dress.boots, 0.9), { shine: 0.7 }),
    );
  },
};

const ARMS: EquipmentSet = {
  gait: ordinary.gait,
  stance: { handR: [-0.5, -0.56, 0.36], handL: [0.3, -0.55, 0.62], elbowR: [-0.8, -0.3, -0.6], elbowL: [1, -0.3, -0.3], feet: { left: 0, right: 0 } },
  dress: () => ({ tunic: PLATE, sleeve: 0x98a1ac, cuff: 0xaab4bf }),
  covers: "helmet",
  shoulders: true,
  head(k, f) {
    onHead(k, f, () => {
      // Sculpted Gothic closed helm: fluted dome, raised comb, riveted crown band, visor cheeks, and ridged bone horns.
      const n = 24;
      const domeProfile = smooth([[0.076, 0.014], [0.077, 0.04], [0.062, 0.078], [0.022, 0.106]].map(([w, y]) => ({ at: [0, y, 0], w })), 9).map((r) => [r.w, r.at[1]] as const);
      k.add(lathe(domeProfile, n, { ends: ["open", 0.012] }), PLATE, { z: -0.002, shine: 0.75 });
      k.add(lathe([[0.078, 0.008], [0.085, 0.016], [0.085, 0.024], [0.078, 0.032]], n, { ends: ["open", "open"] }), TRIM, { z: -0.002, shine: 0.6 });
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * TAU;
        k.add(shape.gem(0.0042), COLD, { x: Math.cos(a) * 0.085, y: 0.02, z: Math.sin(a) * 0.085 - 0.002, shine: 0.75 });
      }
      // Low flush crest comb hugging the helmet crown.
      k.add(sweep(smooth([
        { at: [0, 0.028, 0.075], w: 0.006, h: 0.006 },
        { at: [0, 0.072, 0.056], w: 0.006, h: 0.008 },
        { at: [0, 0.108, -0.002], w: 0.006, h: 0.009 },
        { at: [0, 0.072, -0.058], w: 0.005, h: 0.007 },
        { at: [0, 0.028, -0.076], w: 0.005, h: 0.005 },
      ], 11), { sides: 6, ends: ["open", "open"] }), DARK_PLATE, { shine: 0.75 });

      // Dark mail aventail draping down the neck and back.
      k.add(sweep(smooth([
        { at: [0, -0.104, -0.012], w: 0.072, h: 0.06 },
        { at: [0, -0.048, -0.022], w: 0.064, h: 0.05 },
        { at: [0, 0.014, -0.014], w: 0.073, h: 0.062 },
      ], 7), { sides: 18, ends: ["open", "open"] }), (x, y, z) => shade(PLATE, (Math.floor(y / 0.009) + Math.floor((Math.atan2(z, x) / TAU + 1) * 18)) % 2 ? 0.78 : 0.94), { shine: 0.5, crisp: true });

      both((s) => {
        // Sloped visor/cheek plates framing the glowing eye slit + nasal ridge.
        k.add(sheet(s > 0
          ? [[[0.011, -0.09, 0.076], [0.066, -0.074, 0.026]], [[0.018, -0.052, 0.08], [0.072, -0.042, 0.026]], [[0.02, -0.018, 0.079], [0.075, -0.012, 0.026]]]
          : [[[-0.066, -0.074, 0.026], [-0.011, -0.09, 0.076]], [[-0.072, -0.042, 0.026], [-0.018, -0.052, 0.08]], [[-0.075, -0.012, 0.026], [-0.02, -0.018, 0.079]]], 0.004), PLATE, { shine: 0.75 });
        // Horn socket collar + annularly ridged curved bone horns.
        k.add(lathe([[0.023, -0.006], [0.025, 0], [0.021, 0.01]], 10, { ends: ["open", "open"] }), TRIM, { x: s * 0.06, y: 0.046, z: 0, rz: -s * 1.15, shine: 0.65 });
        const hornRings = smooth([
          { at: [s * 0.06, 0.046, 0], w: 0.021 },
          { at: [s * 0.12, 0.072, -0.004], w: 0.017 },
          { at: [s * 0.138, 0.15, 0.008], w: 0.0015 },
        ], 15).map((r, i, arr) => (i === 0 || i === arr.length - 1 ? r : { at: r.at, w: r.w * (i % 2 ? 1.09 : 0.91) }));
        k.add(sweep(hornRings, { sides: 10, ends: ["open", "open"] }), BONE, { shine: 0.25, crisp: true });
      });
      k.add(shape.box(0.014, 0.078, 0.013), TRIM, { y: -0.008, z: 0.081, shine: 0.6 });
    });
  },
  chest(k, { m, banner }) {
    // Layered 3-lame Gothic pauldrons with TRIM border & shoulder spikes.
    both((s) => k.group({ x: s * m.shoulder.x * 1.04, y: m.shoulder.y + 0.008, rz: -s * 0.4 }, () => {
      for (const [y, r, h, trimBottom] of [[-0.026, 0.056, 0.018, true], [-0.011, 0.052, 0.018, false]] as const) {
        k.add(sweep([{ at: [0, y, 0], w: r * 1.04 }, { at: [0, y + 0.004, 0], w: r * 1.06 }, { at: [0, y + h, 0], w: r * 0.94 }], { sides: 12, ends: ["open", "open"] }), (_x, py) => (trimBottom && py < y + 0.003 ? TRIM : PLATE), { shine: 0.72, crisp: true });
      }
      k.add(sweep([{ at: [0, 0.003, 0], w: 0.049 }, { at: [0, 0.018, 0], w: 0.042 }, { at: [0, 0.036, 0], w: 0.026 }], { sides: 12, ends: ["open", 0.006] }), PLATE, { shine: 0.75 });
      k.add(lathe([[0.018, 0], [0.019, 0.006], [0.012, 0.012]], 8, { ends: ["open", "open"] }), TRIM, { y: 0.034, shine: 0.6 });
      k.add(sweep([{ at: [0, 0.038, 0], w: 0.015 }, { at: [0, 0.072, 0], w: 0.007 }, { at: [0, 0.098, 0], w: 0.001 }], { sides: 8, ends: ["open", "open"] }), TRIM, { shine: 0.55 });
    }));
    // Chest heraldic crest plate.
    k.add(shape.gem(0.018), TRIM, { y: m.chest.y + 0.008, z: m.chest.h * 1.15, s: [0.85, 1.3, 0.5], shine: 0.7 });

    // Rich 9-column, 6-row pleated tattered owner-colour cloak + shoulder clasps.
    const cols = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
    const row = (t: number): V3[] =>
      cols.map((a, i) => {
        const pleat = (i % 2 ? 0.006 : -0.006) * t;
        const fray = t === 1 && i % 2 ? 0.046 : t > 0.85 && i % 2 ? 0.018 : 0;
        return [a * (0.096 + t * 0.048), m.shoulder.y + 0.03 - t * 0.19 - fray, -0.076 - t * 0.078 + a * a * 0.03 + pleat];
      });
    k.add(sheet([0, 0.25, 0.5, 0.75, 0.9, 1].map(row), 0.005), (_x, y) => (y < m.shoulder.y - 0.145 ? tint(banner, TRIM, 0.35) : banner));
    both((s) => k.add(shape.gem(0.012), TRIM, { x: s * 0.078, y: m.shoulder.y + 0.028, z: -0.01, s: [0.8, 0.8, 0.5], shine: 0.65 }));
  },
  weapon(k, f) {
    k.group({ rx: 0.12, rz: 0.1 }, () => {
      // Fluted dark jousting lance shaft + grip wrap.
      k.add(sweep([
        { at: [0, -0.2, 0], w: 0.0165 },
        { at: [0, 0.06, 0], w: 0.018 },
        { at: [0, 0.28, 0], w: 0.0145 },
        { at: [0, 0.5, 0], w: 0.0108 },
      ], { sides: 10, ends: [0.004, "open"] }), (_x, y) => (y > -0.04 && y < 0.04 ? DARK_LEATHER : 0xb0a2c0));
      // Conical steel vamplate hand-guard with TRIM rim.
      k.add(lathe([[0.048, 0.026], [0.044, 0.033], [0.024, 0.058], [0.015, 0.084]], 14, { ends: [0, "open"] }), (_x, y) => (y < 0.033 ? TRIM : 0xaab4bf), { shine: 0.75, crisp: true });
      // Ridged leaf lance head + socket collar.
      k.group({ y: 0.49, s: 1.15 }, () => {
        k.add(sweep([{ at: [0, 0.018, 0], w: 0.012, h: 0.01 }, { at: [0, 0.052, 0], w: 0.036, h: 0.012 }, { at: [0, 0.15, 0], w: 0.003, h: 0.003 }], { sides: 4, ends: ["open", 0.002] }), STEEL_EDGE, { facet: true, shine: 0.9 });
        k.add(lathe([[0.017, 0], [0.014, 0.026]], 10, { ends: ["open", "open"] }), DARK_PLATE, { shine: 0.65 });
      });
      // Flowing wavy forked pennon in owner's colour.
      const pCols = [0, 0.25, 0.5, 0.75, 1];
      const topRow = pCols.map((t): V3 => [0.004 + Math.sin(t * 4.5) * 0.012, 0.486 - t * 0.032, -0.012 - t * 0.16]);
      const midRow = [0, 0.18, 0.36, 0.54, 0.7].map((t): V3 => [0.004 + Math.sin(t * 4.5) * 0.012, 0.44 - t * 0.008, -0.012 - t * 0.16]);
      const botRow = pCols.map((t): V3 => [0.004 + Math.sin(t * 4.5) * 0.012, 0.395, -0.012 - t * 0.16]);
      k.add(sheet([topRow, midRow, botRow], 0.003), (_x, y, z) => (z < -0.15 || y > 0.478 ? shade(f.banner, 1.2) : f.banner));
    });
  },
  left(k, f) {
    const outline: [number, number][] = [[0, -0.13], [0.04, -0.092], [0.068, -0.05], [0.085, 0.04], [0.09, 0.1], [0.04, 0.084], [0, 0.104], [-0.04, 0.084], [-0.09, 0.1], [-0.085, 0.04], [-0.068, -0.05], [-0.04, -0.092]];
    strapped(k, f, 0.42, 0.1, () => {
      k.add(dome(outline.map(([x, y]) => [x * 1.12, y * 1.1]), 0.03, 0.012, 2), GOLD, { shine: 0.6, z: -0.004 });
      k.add(dome(outline.map(([x, y]) => [x * 0.92, y * 0.92]), 0.032, 0.008, 2), f.banner, { z: 0.006 });
      // Heraldic raised curved cross & central diamond boss hugging the shield bulge.
      const bulge = (x: number, y: number): number => 0.038 - (x * x + y * y) * 1.6;
      const bar = (from: readonly [number, number], to: readonly [number, number], upright: boolean): void => {
        k.add(sweep([0, 0.25, 0.5, 0.75, 1].map((t) => {
          const x = from[0] + (to[0] - from[0]) * t;
          const y = from[1] + (to[1] - from[1]) * t;
          return { at: [x, y, bulge(x, y) + 0.004] as V3, w: 0.007 + Math.abs(t - 0.5) ** 2 * 0.02, h: 0.004 };
        }), { sides: 4, side: upright ? [1, 0, 0] : [0, 1, 0], ends: ["open", "open"] }), GOLD, { shine: 0.65, facet: true });
      };
      bar([0, 0.092], [0, -0.115], true);
      bar([-0.075, 0.032], [0.075, 0.032], false);
      k.add(lathe([[0.022, 0], [0.015, 0.012], [0.004, 0.016]], 12, { ends: ["open", 0.002] }), TRIM, { y: 0.032, z: bulge(0, 0.032) + 0.005, rx: Math.PI / 2, shine: 0.7 });
      // Leather grip strap on inside.
      k.add(shape.box(0.012, 0.075, 0.006), LEATHER, { z: 0.002 });
    });
  },
};

export const deathKnights: Finished = {
  gait: ordinary.gait,
  wide: ordinary.wide,
  build(k, banner) {
    boneHorse(k, banner);
    soldier(k, KNIGHT, ARMS, banner, { ...SADDLE, y: SADDLE.y + 0.016 });
  },
};

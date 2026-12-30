// Very-high-detail Djinn: heroic blue genie with ~8x geometric resolution, sculpted front/back
// musculature (clavicles, pectorals, serratus, six-pack abs, obliques, scapulae, trapezius),
// chased gem-bezelled gold collar with torus bezels, layered scalloped pauldrons, filigree
// armlets/bracers, articulated knuckled hands, pleated banner waist sash with filigree clasp
// and billowing fringed tails, expressive face with eyelids, nostrils, curled moustache,
// fluted beard with gold cuff, hoop-ringed pointed ears, pleated silk turban with beaded
// ruby brooch and egret plume, 3-tiered 128-sided swirling whirlwind with layered wind ribbons
// & motes, and radiant multi-ray arcane spell.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, sheet, smooth, sweep, type V3 } from "../../shapes";
import { djinn as ordinary } from "../djinn";
import type { Finished } from "../finished";
import { byCell } from "../hero-form";
import { both, GOLD, shade } from "../soldier";
import { between, blend, flow, streak, type Whirl, whirl, windy } from "../sorcery";

const SKIN = 0x3f86d6;
const SKIN_LIGHT = 0x5ca0eb;
const DARK = 0x2558a6;
const HAIR = 0x182a52;
const HAIR_LIGHT = 0x294278;
const WIND = 0x4d92dc;
const PALE = 0xd6ecfb;
const SPELL = 0xbdf3ff;

const TWISTS = [
  { part: "x1" as const, x: 0.0, z: -0.01, y: 0.27, r: [0.125, 0.2] as const, high: 0.19 },
  { part: "x2" as const, x: 0.022, z: -0.03, y: 0.13, r: [0.07, 0.155] as const, high: 0.18 },
  { part: "x3" as const, x: -0.012, z: -0.05, y: 0.015, r: [0.016, 0.095] as const, high: 0.15 },
];

const TORSO = flow([
  [0, 0.42, 0, 0.115, 0.095],
  [0, 0.5, 0, 0.11, 0.09],
  [0, 0.6, 0.005, 0.158, 0.118],
  [0, 0.7, 0.0, 0.178, 0.114],
  [0, 0.76, -0.005, 0.11, 0.085],
  [0, 0.82, 0.0, 0.056, 0.056],
], 72);

const skinPaint: Paint = (_x, _y, _z, n) => {
  const up = 0.75 + n.y * 0.3 + n.z * 0.2;
  return up > 1 ? blend(SKIN, SKIN_LIGHT, up - 1) : blend(DARK, SKIN, up);
};

function buildHead(k: Kit): void {
  k.part("head", [0, 0.8, 0.0], () => {
    k.group({ y: 0.885, z: 0.025, s: 1.32 }, () => {
      // Sculpted heroic genie head with jawline, cheekbones & temples.
      const headRings = smooth([
        { at: [0, -0.078, 0.014], w: 0.03, h: 0.026 },
        { at: [0, -0.06, 0.008], w: 0.05, h: 0.048 },
        { at: [0, -0.022, 0.003], w: 0.062, h: 0.062 },
        { at: [0, 0.02, 0], w: 0.066, h: 0.066 },
        { at: [0, 0.05, -0.004], w: 0.055, h: 0.056 },
      ], 36);
      k.add(sweep(headRings, { sides: 72, ends: [0.006, 0.01] }), skinPaint);

      // Aquiline nose with sculpted bridge, tip & nostrils.
      k.add(sweep(smooth([
        { at: [0, 0.016, 0.061], w: 0.007, h: 0.006 },
        { at: [0, 0.0, 0.07], w: 0.01, h: 0.01 },
        { at: [0, -0.013, 0.079], w: 0.014, h: 0.012 },
        { at: [0, -0.021, 0.068], w: 0.012, h: 0.008 },
      ], 22), { sides: 32, ends: [0.003, 0.003] }), shade(SKIN, 0.92));

      both((s) => {
        // Nostrils & cheekbones.
        k.add(new SphereGeometry(0.0052, 16, 10), shade(SKIN, 0.88), { x: s * 0.008, y: -0.018, z: 0.069, s: [0.9, 0.8, 1.1] });
        k.add(new SphereGeometry(0.014, 18, 12), skinPaint, { x: s * 0.036, y: -0.012, z: 0.044, s: [1.1, 0.8, 0.7] });

        // Large luminous glowing white eyes with deep-blue irises, upper/lower eyelids & arched brows.
        k.add(new SphereGeometry(0.0128, 32, 22), 0xffffff, { x: s * 0.028, y: 0.004, z: 0.058, s: [1.2, 0.85, 0.6], glow: true });
        k.add(new SphereGeometry(0.0068, 24, 16), 0x10203a, { x: s * 0.027, y: 0.003, z: 0.0665, s: [0.95, 1.0, 0.5] });
        k.add(sweep(smooth([
          { at: [s * 0.014, 0.011, 0.061], w: 0.0035 },
          { at: [s * 0.028, 0.014, 0.06], w: 0.0038 },
          { at: [s * 0.042, 0.009, 0.054], w: 0.003 },
        ], 14), { sides: 18, ends: ["open", "open"], side: [0, 1, 0] }), DARK);
        k.add(sweep(smooth([
          { at: [s * 0.015, -0.003, 0.06], w: 0.0022 },
          { at: [s * 0.028, -0.005, 0.06], w: 0.0025 },
          { at: [s * 0.041, -0.001, 0.054], w: 0.002 },
        ], 12), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), DARK);
        k.add(sweep(smooth([
          { at: [s * 0.008, 0.017, 0.069], w: 0.0062 },
          { at: [s * 0.032, 0.028, 0.063], w: 0.0085 },
          { at: [s * 0.058, 0.034, 0.042], w: 0.0022 },
        ], 20), { sides: 20, ends: [0.003, 0.001], side: [0, 1, 0] }), HAIR);

        // Pointed genie ears & thick gold hoop earrings.
        k.add(sweep(smooth([
          { at: [s * 0.058, -0.01, 0], w: 0.018, h: 0.009 },
          { at: [s * 0.084, 0.008, -0.008], w: 0.014, h: 0.007 },
          { at: [s * 0.108, 0.036, -0.018], w: 0.0015 },
        ], 24), { sides: 28, ends: [0, 0.001], side: [0, 1, 0] }), (_x, _y, z) => (z > -0.004 ? shade(SKIN, 0.88) : SKIN));
        k.add(new TorusGeometry(0.0145, 0.0045, 22, 48), GOLD, { x: s * 0.072, y: -0.037, z: 0.002, ry: Math.PI / 2, shine: 0.85 });

        // Upturned curled moustache.
        k.add(sweep(flow([
          [0, -0.034, 0.069, 0.008],
          [s * 0.024, -0.041, 0.066, 0.009],
          [s * 0.048, -0.038, 0.054, 0.006],
          [s * 0.064, -0.02, 0.05, 0.0015],
        ], 26), { sides: 22, ends: ["open", 0.001], side: [0, 1, 0] }), HAIR);
      });

      // Combed pointed beard with sculpted hair locks & fluted gold beard-cuff ring.
      const beardSteps = 34;
      const beardSides = 48;
      const beardRings = smooth([
        { at: [0, -0.066, 0.034], w: 0.03, h: 0.022 },
        { at: [0, -0.096, 0.05], w: 0.02, h: 0.016 },
        { at: [0, -0.142, 0.072], w: 0.002, h: 0.002 },
      ], beardSteps);
      const bg = sweep(beardRings, { sides: beardSides, ends: [0.008, 0.001] });
      const bp = bg.getAttribute("position") as BufferAttribute;
      for (let j = 0; j < beardSteps; j++) {
        const c = beardRings[j]!.at;
        for (let i = 0; i < beardSides; i++) {
          const idx = j * beardSides + i;
          const f = i % 2 ? 0.84 : 1.08;
          bp.setX(idx, c[0] + (bp.getX(idx) - c[0]) * f);
          bp.setZ(idx, c[2] + (bp.getZ(idx) - c[2]) * f);
        }
      }
      bg.computeVertexNormals();
      k.add(bg, (x, y) => (Math.sin(x * 180) > 0.2 && y > -0.12 ? HAIR_LIGHT : HAIR));
      k.add(lathe([[0.014, -0.006], [0.0165, -0.003], [0.0175, 0], [0.0165, 0.003], [0.014, 0.006]], 36), GOLD, { y: -0.114, z: 0.058, rx: 0.45, shine: 0.85 });

      // Pleated three-fold silk turban (`0xfdfdfb` & `0xe4e9f2`), gold lower braid, compact plume, beaded ruby brooch & finial.
      for (const [y, r, tilt] of [[0.036, 0.078, 0.2], [0.066, 0.076, -0.22], [0.094, 0.06, 0.12]] as const) {
        const foldG = lathe([
          [r * 0.8, -0.026], [r * 0.89, -0.021], [r * 0.96, -0.016], [r * 0.99, -0.01],
          [r * 1.01, -0.004], [r * 1.03, 0.002], [r * 1.03, 0.007], [r * 1.0, 0.013],
          [r * 0.95, 0.018], [r * 0.89, 0.022], [r * 0.82, 0.026],
        ], 84, { ends: [0, 0.006] });
        const fp = foldG.getAttribute("position") as BufferAttribute;
        for (let i = 0; i < fp.count; i++) {
          const [px, py, pz] = [fp.getX(i), fp.getY(i), fp.getZ(i)];
          const a = Math.atan2(pz, px);
          const pleat = 1 + Math.sin(a * 8 + py * 110) * 0.026;
          fp.setXYZ(i, px * pleat, py, pz * pleat);
        }
        foldG.computeVertexNormals();
        const baseCloth = y > 0.05 && y < 0.09 ? 0xe4e9f2 : 0xfdfdfb;
        k.add(foldG, (_x, py) => (Math.abs(py) > 0.017 ? shade(baseCloth, 0.88) : baseCloth), { y, z: -0.006, rz: tilt, rx: -0.12 });
      }
      // Gold braid along turban base.
      k.add(lathe([[0.077, 0.014], [0.08, 0.018], [0.0815, 0.022], [0.08, 0.026], [0.077, 0.03]], 72), GOLD, { z: -0.006, rz: 0.18, rx: -0.12, shine: 0.8 });
      k.add(lathe([[0.035, 0], [0.034, 0.005], [0.032, 0.01], [0.028, 0.016], [0.022, 0.022], [0.014, 0.032], [0.004, 0.042]], 48), GOLD, { y: 0.115, z: -0.012, shine: 0.85 });
      k.add(new SphereGeometry(0.019, 32, 22), GOLD, { y: 0.056, z: 0.074, s: [1, 1.2, 0.6], shine: 0.85 });
      k.add(new SphereGeometry(0.013, 28, 20), 0xff5a7a, { y: 0.056, z: 0.083, s: [1, 1.2, 0.6], shine: 0.75 });
      for (let b = 0; b < 12; b++) {
        const ba = (b * TAU) / 12;
        k.add(new SphereGeometry(0.0028, 10, 8), shade(GOLD, 1.1), { x: Math.cos(ba) * 0.016, y: 0.056 + Math.sin(ba) * 0.019, z: 0.08, shine: 0.9 });
      }
      // Curved egret feather tucked cleanly behind the ruby brooch (kept inside finial height).
      const featherRows = Array.from({ length: 14 }, (_, j) => {
        const t = j / 13;
        const w = 0.005 + Math.sin(t * Math.PI) * 0.011;
        const fy = 0.068 + t * 0.078;
        const fz = 0.07 - (t ** 1.6) * 0.028;
        return [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((e): V3 => [e * w, fy + (1 - Math.abs(e)) * 0.002, fz + (1 - Math.abs(e)) * 0.002]);
      });
      k.add(sheet(featherRows, 0.0025), (_x, y) => (y > 0.12 ? 0xd9e8f5 : 0xfdfdfb), { thin: 0.3 });
    });
  });
}

function buildHand(k: Kit, s: 1 | -1, at: V3): void {
  k.group({ x: at[0], y: at[1], z: at[2], rx: s < 0 ? -0.25 : 0.9, ry: s < 0 ? 0.3 : -0.3 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.015, 0], w: 0.038, h: 0.03 },
      { at: [0, 0.025, 0.002], w: 0.05, h: 0.03 },
      { at: [0, 0.058, 0.004], w: 0.046, h: 0.025 },
    ], 20), { sides: 44, ends: [0.008, 0.006], square: 2.6 }), SKIN);
    for (const i of [-1.5, -0.5, 0.5, 1.5]) {
      k.add(sweep(smooth([
        { at: [i * 0.024, 0.055, 0.004], w: 0.0145 },
        { at: [i * 0.027, 0.075, 0.007], w: 0.0155 },
        { at: [i * 0.029, 0.095, 0.014], w: 0.0142 },
        { at: [i * 0.031, 0.118, 0.03], w: 0.0105 },
      ], 20), { sides: 26, ends: ["open", 0.007] }), SKIN);
    }
    k.add(sweep(smooth([
      { at: [-s * 0.04, 0.012, 0.01], w: 0.016 },
      { at: [-s * 0.068, 0.04, 0.026], w: 0.0155 },
      { at: [-s * 0.07, 0.066, 0.04], w: 0.011 },
    ], 18), { sides: 26, ends: ["open", 0.007] }), SKIN);

    if (s > 0) return;
    // Radiant multi-ray arcane spell hovering over the right palm with orbiting arcane rings & motes.
    k.part("spark", [0, 0.115, 0.095], () => {
      k.add(shape.rock(0.038, 3), 0xffffff, { y: 0.115, z: 0.095, glow: true });
      for (let i = 0; i < 18; i++) {
        k.group({ y: 0.115, z: 0.095, rz: (i * TAU) / 18, rx: i % 2 ? 0.55 : -0.55, ry: (i % 3) * 0.35 }, () => {
          k.add(shape.cone(0.015, i % 2 ? 0.064 : 0.048, 16), i % 2 ? SPELL : 0x7fe6ff, { y: 0.056, glow: true });
        });
      }
      k.add(new TorusGeometry(0.068, 0.0045, 18, 60), SPELL, { y: 0.115, z: 0.095, rx: 0.85, ry: 0.4, glow: true });
      k.add(new TorusGeometry(0.056, 0.004, 18, 54), 0x8ce8ff, { y: 0.115, z: 0.095, rx: -0.7, ry: 1.1, glow: true });
      k.add(new TorusGeometry(0.046, 0.003, 16, 48), 0xffffff, { y: 0.115, z: 0.095, rx: 0.25, ry: -0.9, glow: true });
      for (let m = 0; m < 10; m++) {
        const a = (m * TAU) / 10;
        k.add(new SphereGeometry(0.0075, 14, 10), 0xffffff, { x: Math.cos(a) * 0.068, y: 0.115 + Math.sin(a) * 0.045, z: 0.095 + Math.sin(a) * 0.05, glow: true });
      }
    });
  });
}

function buildDjinn(k: Kit, banner: number): void {
  // 3-tiered 128-sided swirling whirlwind vortex with layered wind ribbons & arcane wind motes.
  TWISTS.forEach(({ part, x, z, y, r, high }, i) => {
    const w: Whirl = {
      profile: Array.from({ length: 36 }, (_, j) => {
        const t = j / 35;
        return [r[0] + (r[1] - r[0]) * (t ** 1.15) * 0.98, high * t] as const;
      }),
      ridges: 8,
      twist: 0.45,
      deep: 0.115,
      sides: 128,
    };
    k.part(part, [x, y, z], () => {
      k.group({ x, y, z, rz: i % 2 ? -0.08 : 0.06, rx: 0.05 }, () => {
        k.add(whirl(w), windy(w, blend(WIND, DARK, i === 0 ? 0.45 : 0), PALE), { solid: [0.85, 0.65, 0.5][i]! });
        for (let n = 0; n < 10; n++) {
          const from = (n * TAU) / 10 + i * 0.7;
          k.add(streak(from, 2.6, [r[0] * 1.18 + 0.024, high * 0.06], [r[1] * 1.16, high * 0.86], 0.024, 64), n % 2 ? SPELL : 0xffffff, { solid: 0.9 });
        }
        for (let m = 0; m < 12; m++) {
          const t = (m + 0.5) / 12;
          const a = m * 1.3 + i * 1.1;
          const mr = (r[0] + (r[1] - r[0]) * t) * 1.18;
          k.add(new SphereGeometry(0.0055, 10, 8), m % 2 ? SPELL : 0xffffff, { x: Math.sin(a) * mr, y: high * t, z: Math.cos(a) * mr, solid: 0.9 });
        }
      });
    });
  });

  k.part("chest", [0, 0.46, 0], () => {
    // Sculpted genie torso (`88` sides) with pectorals, clavicles, serratus, six-pack abs, obliques, scapulae & trapezius.
    k.add(sweep(TORSO, { sides: 88, ends: ["open", "open"], square: 2.3 }), skinPaint);
    both((s) => {
      k.add(new SphereGeometry(0.072, 36, 24), skinPaint, { x: s * 0.07, y: 0.655, z: 0.09, s: [1.1, 0.78, 0.56], rz: s * 0.12 });
      // Clavicles.
      k.add(sweep(smooth([
        { at: [s * 0.02, 0.742, 0.072], w: 0.011 },
        { at: [s * 0.09, 0.748, 0.052], w: 0.01 },
        { at: [s * 0.165, 0.735, 0.012], w: 0.012 },
      ], 16), { sides: 18, ends: [0.004, 0.004] }), skinPaint);
      // Six-pack abs.
      for (const [py, r] of [[0.515, 0.027], [0.555, 0.029], [0.595, 0.03]] as const) {
        k.add(new SphereGeometry(r, 24, 16), skinPaint, { x: s * 0.03, y: py, z: 0.094 + (py - 0.515) * 0.32, s: [1, 0.74, 0.5] });
      }
      // Serratus anterior ribs & obliques.
      for (const ry of [0.57, 0.605, 0.635]) {
        k.add(new SphereGeometry(0.018, 16, 12), skinPaint, { x: s * 0.115, y: ry, z: 0.048, s: [0.7, 0.55, 1.3], rz: -s * 0.35 });
      }
      k.add(new SphereGeometry(0.032, 16, 12), skinPaint, { x: s * 0.096, y: 0.52, z: 0.038, s: [0.7, 1.2, 0.9], rz: -s * 0.15 });
      // Back scapulae, trapezius & erector spinae.
      k.add(new SphereGeometry(0.062, 32, 22), skinPaint, { x: s * 0.068, y: 0.65, z: -0.078, s: [0.95, 1.15, 0.55], rz: -s * 0.2 });
      k.add(new SphereGeometry(0.045, 24, 16), skinPaint, { x: s * 0.048, y: 0.725, z: -0.055, s: [1.1, 0.9, 0.6], rz: s * 0.25 });
      k.add(new SphereGeometry(0.026, 18, 12), skinPaint, { x: s * 0.028, y: 0.54, z: -0.076, s: [0.85, 1.6, 0.55] });
    });

    // Pleated owner's banner sash with gold edge trim, filigree clasp medallion & gold-fringed billowing sash tails.
    k.add(lathe([
      [0.99, -0.045], [1.03, -0.039], [1.08, -0.032], [1.12, -0.024], [1.14, -0.015],
      [1.13, -0.008], [1.12, 0], [1.13, 0.008], [1.14, 0.015], [1.11, 0.024],
      [1.06, 0.032], [1.02, 0.039], [0.98, 0.045],
    ], 88, { ends: ["open", "open"], square: 2.3 }), (_x, y) => {
      if (Math.abs(y) > 0.036) return GOLD;
      return shade(banner, 0.96 + Math.sin(y * 120) * 0.06);
    }, { y: 0.465, s: [0.13, 1, 0.112], crisp: true });
    k.add(sweep(smooth([
      { at: [0, 0.465, 0.122], w: 0.045, h: 0.037 },
      { at: [0, 0.465, 0.141], w: 0.035, h: 0.028 },
    ], 16), { sides: 48, ends: ["open", 0.006] }), GOLD, { shine: 0.85 });
    k.add(new TorusGeometry(0.037, 0.004, 16, 48), shade(GOLD, 1.1), { y: 0.465, z: 0.14, s: [1.15, 0.95, 0.6], shine: 0.9 });
    k.add(new SphereGeometry(0.014, 24, 16), 0x7fe6ff, { y: 0.465, z: 0.148, s: [1.1, 1.2, 0.6], shine: 0.8 });

    for (const [x, long] of [[0.085, 0.25], [0.12, 0.19]] as const) {
      const tSteps = Array.from({ length: 23 }, (_, i) => i / 22);
      const cols = [-1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1];
      const rows = tSteps.map((t) =>
        cols.map((e): V3 => [
          x + e * 0.032 + t * 0.09,
          0.45 - t * long,
          0.112 + Math.sin(t * 4) * 0.03 + t * 0.03 - e * 0.01 + Math.cos(e * Math.PI) * 0.004,
        ]),
      ).reverse();
      k.add(sheet(rows, 0.005), byCell(cols.length - 1, (row, col) => (row === 0 || col === 0 || col === cols.length - 2 ? GOLD : shade(banner, row % 2 ? 1.05 : 0.95))));
    }

    // Broad chased gold collar with lower rolled gold rim & bezel-set rubies & aquamarines.
    k.add(sweep(TORSO.filter(({ at }) => at[1] > 0.7 && at[1] < 0.8).map((r, i) => ({
      at: [0, r.at[1], r.at[2] + 0.004] as V3,
      w: r.w + 0.012,
      h: r.h! + (i === 0 ? 0.02 : 0.012),
    })), { sides: 88, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y < 0.715 ? shade(GOLD, 1.15) : GOLD), { shine: 0.8, crisp: true });
    for (const [idx, a] of [-0.95, -0.62, -0.31, 0, 0.31, 0.62, 0.95].entries()) {
      const [gx, gy, gz] = [Math.sin(a) * 0.158, 0.722, 0.012 + Math.cos(a) * 0.122];
      k.add(new SphereGeometry(0.0155, 20, 14), shade(GOLD, 1.12), { x: gx, y: gy, z: gz - 0.002, s: [0.95, 1.18, 0.55], shine: 0.85 });
      k.add(new SphereGeometry(0.0125, 22, 16), idx === 3 ? 0xff5a7a : idx % 2 ? 0x7fe6ff : 0xff5a7a, { x: gx, y: gy, z: gz + 0.002, s: [0.9, 1.15, 0.6], shine: 0.75 });
    }

    // Combed flowing ponytail from beneath the turban, held with a filigree gold cuff.
    const tailSteps = 48;
    const tailSides = 44;
    const tailRings = flow([[0, 0.9, -0.065, 0.03], [0, 0.86, -0.13, 0.03], [0.01, 0.75, -0.17, 0.028], [0.03, 0.63, -0.2, 0.02], [0.05, 0.54, -0.25, 0.002]], tailSteps);
    const pg = sweep(tailRings, { sides: tailSides, ends: [0.01, 0.002] });
    const pp = pg.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < tailSteps; j++) {
      const c = tailRings[j]!.at;
      for (let i = 0; i < tailSides; i++) {
        const idx = j * tailSides + i;
        const f = i % 2 ? 0.88 : 1.06;
        pp.setX(idx, c[0] + (pp.getX(idx) - c[0]) * f);
        pp.setZ(idx, c[2] + (pp.getZ(idx) - c[2]) * f);
      }
    }
    pg.computeVertexNormals();
    k.add(pg, (x, y) => (Math.sin(x * 160) > 0.2 && y > 0.6 ? HAIR_LIGHT : HAIR));
    k.add(lathe([[0.034, -0.014], [0.036, -0.007], [0.037, 0], [0.036, 0.007], [0.034, 0.014]], 48), GOLD, { y: 0.84, z: -0.14, rx: 0.4, shine: 0.85 });

    buildHead(k);

    // Arms: right (-1) first, then left (+1), matching ordinary djinn.ts joint order!
    both((s) => {
      const shoulder: V3 = [s * 0.205, 0.71, -0.005];
      const hand: V3 = s < 0 ? [-0.34, 0.86, 0.17] : [0.215, 0.5, 0.2];
      const { mid, end } = elbow(shoulder, hand, 0.17, 0.165, s < 0 ? [-1, -0.7, 0] : [1, -0.3, -0.7]);
      k.part(s > 0 ? "armL" : "armR", shoulder, () => {
        k.add(new SphereGeometry(0.079, 36, 24), skinPaint, { x: shoulder[0], y: shoulder[1] + 0.004, z: shoulder[2], s: [1, 0.95, 0.95] });
        k.add(sweep(smooth([
          { at: between(shoulder, mid, 0), w: 0.067 },
          { at: between(shoulder, mid, 0.35), w: 0.072 },
          { at: between(shoulder, mid, 0.65), w: 0.068 },
          { at: between(shoulder, mid, 1.05), w: 0.05 },
        ], 28), { sides: 52, ends: ["open", 0.015] }), skinPaint);
        const wrap = (a: V3, b: V3, t0: number, t1: number, w: number): void => {
          k.add(sweep([t0, t0, t0 + (t1 - t0) * 0.25, (t0 + t1) / 2, t0 + (t1 - t0) * 0.75, t1, t1].map((t, i) => ({
            at: between(a, b, t + (i === 1 ? 0.03 : i === 5 ? -0.03 : 0)),
            w: i === 0 || i === 6 ? w * 0.92 : i === 3 ? w * 1.04 : w,
          })), { sides: 52, ends: [0, 0] }), GOLD, { shine: 0.85 });
          const midPt = between(a, b, (t0 + t1) / 2);
          k.add(new SphereGeometry(w * 0.14, 18, 12), 0x7fe6ff, { x: midPt[0] + s * w * 0.98, y: midPt[1], z: midPt[2], shine: 0.75 });
        };
        wrap(shoulder, mid, 0.34, 0.58, 0.077);

        k.part(s > 0 ? "foreL" : "foreR", mid, () => {
          k.add(sweep(smooth([
            { at: between(mid, end, -0.08), w: 0.051 },
            { at: between(mid, end, 0.32), w: 0.061 },
            { at: between(mid, end, 0.68), w: 0.048 },
            { at: between(mid, end, 0.95), w: 0.036 },
          ], 28), { sides: 52, ends: ["open", 0.01] }), skinPaint);
          wrap(mid, end, 0.55, 0.88, 0.055);
          buildHand(k, s, end);
        });
      });

      // Layered gold shoulder pauldron with rolled rim and ruby stud.
      const capG = sweep([
        { at: [0, -0.02, 0], w: 0.065 },
        { at: [0, -0.014, 0], w: 0.066 },
        { at: [0, -0.008, 0], w: 0.066 },
        { at: [0, 0.002, 0], w: 0.061 },
        { at: [0, 0.012, 0], w: 0.055 },
        { at: [0, 0.023, 0], w: 0.044 },
        { at: [0, 0.034, 0], w: 0.032 },
      ], { sides: 64, ends: ["open", 0.008] });
      k.add(capG, (_x, y) => (y < -0.008 ? shade(GOLD, 1.15) : GOLD), { x: s * 0.222, y: 0.781, z: -0.005, rz: -s * 0.3, shine: 0.85, crisp: true });
      k.add(new SphereGeometry(0.01, 18, 12), 0xff5a7a, { x: s * 0.242, y: 0.805, z: -0.005, shine: 0.75 });
    });
  });
}

export const djinn: Finished = {
  gait: ordinary.gait,
  ghost: ordinary.ghost,
  lift: ordinary.lift,
  build: (k, banner) => buildDjinn(k, banner),
};

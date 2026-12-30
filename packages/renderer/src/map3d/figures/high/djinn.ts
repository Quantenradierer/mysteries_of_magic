// High-detail Djinn (docs/art/high-detail.md): heroic blue genie with sculpted front and back anatomical
// musculature, gem-bezelled gold collar with scalloped edge, layered gold pauldrons with rolled rims,
// gem-set bicep armlets and wrist bracers, articulated knuckled fingers, and vivid gold-trimmed banner waist
// sash with medallion clasp and billowing sash tails; expressive face with glowing eyes, eyelids, aquiline
// nose, curled moustache, gold-ringed combed beard, hoop-ringed pointed ears, layered pleated silk turban
// with gold braid, feather plume, ruby brooch and finial, and combed ponytail; 3-tiered 48-sided swirling
// whirlwind with layered wind ribbons, and a radiant multi-ray arcane spell with orbiting rings in the right hand.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, plate, sheet, smooth, sweep, type V3 } from "../../shapes";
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
], 22);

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
      ], 12);
      k.add(sweep(headRings, { sides: 24, ends: [0.006, 0.01] }), skinPaint);

      // Aquiline nose with bridge & nostrils.
      k.add(sweep(smooth([
        { at: [0, 0.016, 0.061], w: 0.007, h: 0.006 },
        { at: [0, 0.0, 0.07], w: 0.01, h: 0.01 },
        { at: [0, -0.013, 0.079], w: 0.014, h: 0.012 },
        { at: [0, -0.021, 0.068], w: 0.012, h: 0.008 },
      ], 8), { sides: 12, ends: [0.003, 0.003] }), shade(SKIN, 0.92));

      both((s) => {
        // Large luminous glowing white eyes (matching ordinary size) with deep-blue irises, eyelids & arched brows.
        k.add(new SphereGeometry(0.0128, 12, 8), 0xffffff, { x: s * 0.028, y: 0.004, z: 0.058, s: [1.2, 0.85, 0.6], glow: true });
        k.add(new SphereGeometry(0.0068, 9, 6), 0x10203a, { x: s * 0.027, y: 0.003, z: 0.0665, s: [0.95, 1.0, 0.5] });
        k.add(sweep([
          { at: [s * 0.014, 0.011, 0.061], w: 0.0035 },
          { at: [s * 0.028, 0.014, 0.06], w: 0.0038 },
          { at: [s * 0.042, 0.009, 0.054], w: 0.003 },
        ], { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), DARK);
        k.add(sweep(smooth([
          { at: [s * 0.008, 0.017, 0.069], w: 0.0062 },
          { at: [s * 0.032, 0.028, 0.063], w: 0.0085 },
          { at: [s * 0.058, 0.034, 0.042], w: 0.0022 },
        ], 7), { sides: 8, ends: [0.003, 0.001], side: [0, 1, 0] }), HAIR);

        // Pointed genie ears & thick gold hoop earrings.
        k.add(sweep(smooth([
          { at: [s * 0.058, -0.01, 0], w: 0.018, h: 0.009 },
          { at: [s * 0.084, 0.008, -0.008], w: 0.014, h: 0.007 },
          { at: [s * 0.108, 0.036, -0.018], w: 0.0015 },
        ], 8), { sides: 10, ends: [0, 0.001], side: [0, 1, 0] }), (_x, _y, z) => (z > -0.004 ? shade(SKIN, 0.88) : SKIN));
        k.add(new TorusGeometry(0.0145, 0.0045, 10, 20), GOLD, { x: s * 0.072, y: -0.037, z: 0.002, ry: Math.PI / 2, shine: 0.85 });

        // Upturned curled moustache.
        k.add(sweep(flow([
          [0, -0.034, 0.069, 0.008],
          [s * 0.024, -0.041, 0.066, 0.009],
          [s * 0.048, -0.038, 0.054, 0.006],
          [s * 0.064, -0.02, 0.05, 0.0015],
        ], 10), { sides: 9, ends: ["open", 0.001], side: [0, 1, 0] }), HAIR);
      });

      // Combed pointed beard with sculpted hair locks & gold beard-cuff ring.
      const beardRings = smooth([
        { at: [0, -0.066, 0.034], w: 0.03, h: 0.022 },
        { at: [0, -0.096, 0.05], w: 0.02, h: 0.016 },
        { at: [0, -0.142, 0.072], w: 0.002, h: 0.002 },
      ], 11);
      const bg = sweep(beardRings, { sides: 16, ends: [0.008, 0.001] });
      const bp = bg.getAttribute("position") as BufferAttribute;
      for (let j = 0; j < 11; j++) {
        const c = beardRings[j]!.at;
        for (let i = 0; i < 16; i++) {
          const idx = j * 16 + i;
          const f = i % 2 ? 0.84 : 1.08;
          bp.setX(idx, c[0] + (bp.getX(idx) - c[0]) * f);
          bp.setZ(idx, c[2] + (bp.getZ(idx) - c[2]) * f);
        }
      }
      bg.computeVertexNormals();
      k.add(bg, (x, y) => (Math.sin(x * 180) > 0.2 && y > -0.12 ? HAIR_LIGHT : HAIR));
      k.add(lathe([[0.015, -0.005], [0.017, 0], [0.015, 0.005]], 12), GOLD, { y: -0.114, z: 0.058, rx: 0.45, shine: 0.85 });

      // Pleated three-fold silk turban (`0xfdfdfb` & `0xe4e9f2`), gold lower braid, compact plume, ruby brooch & finial.
      for (const [y, r, tilt] of [[0.036, 0.078, 0.2], [0.066, 0.076, -0.22], [0.094, 0.06, 0.12]] as const) {
        const foldG = lathe([[r * 0.8, -0.026], [r * 0.96, -0.016], [r * 1.01, -0.004], [r * 1.03, 0.007], [r * 0.95, 0.018], [r * 0.82, 0.026]], 28, { ends: [0, 0.006] });
        const fp = foldG.getAttribute("position") as BufferAttribute;
        for (let i = 0; i < fp.count; i++) {
          const [px, py, pz] = [fp.getX(i), fp.getY(i), fp.getZ(i)];
          const a = Math.atan2(pz, px);
          const pleat = 1 + Math.sin(a * 6 + py * 90) * 0.026;
          fp.setXYZ(i, px * pleat, py, pz * pleat);
        }
        foldG.computeVertexNormals();
        const baseCloth = y > 0.05 && y < 0.09 ? 0xe4e9f2 : 0xfdfdfb;
        k.add(foldG, (_x, py) => (Math.abs(py) > 0.017 ? shade(baseCloth, 0.88) : baseCloth), { y, z: -0.006, rz: tilt, rx: -0.12 });
      }
      // Gold braid along turban base.
      k.add(lathe([[0.078, 0.015], [0.081, 0.022], [0.078, 0.029]], 26), GOLD, { z: -0.006, rz: 0.18, rx: -0.12, shine: 0.8 });
      k.add(lathe([[0.035, 0], [0.032, 0.01], [0.022, 0.022], [0.004, 0.042]], 18), GOLD, { y: 0.115, z: -0.012, shine: 0.85 });
      k.add(new SphereGeometry(0.019, 14, 9), GOLD, { y: 0.056, z: 0.074, s: [1, 1.2, 0.6], shine: 0.85 });
      k.add(new SphereGeometry(0.013, 12, 8), 0xff5a7a, { y: 0.056, z: 0.083, s: [1, 1.2, 0.6], shine: 0.75 });
      // Curved egret feather tucked cleanly behind the ruby brooch (kept inside finial height).
      k.add(sheet([
        [[-0.005, 0.068, 0.07], [0, 0.068, 0.072], [0.005, 0.068, 0.07]],
        [[-0.015, 0.11, 0.064], [0, 0.112, 0.067], [0.015, 0.11, 0.064]],
        [[-0.003, 0.146, 0.042], [0, 0.148, 0.044], [0.003, 0.146, 0.042]],
      ], 0.003), (_x, y) => (y > 0.12 ? 0xd9e8f5 : 0xfdfdfb), { thin: 0.3 });
    });
  });
}

function buildHand(k: Kit, s: 1 | -1, at: V3): void {
  k.group({ x: at[0], y: at[1], z: at[2], rx: s < 0 ? -0.25 : 0.9, ry: s < 0 ? 0.3 : -0.3 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.015, 0], w: 0.038, h: 0.03 },
      { at: [0, 0.025, 0.002], w: 0.05, h: 0.03 },
      { at: [0, 0.058, 0.004], w: 0.046, h: 0.025 },
    ], 7), { sides: 16, ends: [0.008, 0.006], square: 2.6 }), SKIN);
    for (const i of [-1.5, -0.5, 0.5, 1.5]) {
      k.add(sweep(smooth([
        { at: [i * 0.024, 0.055, 0.004], w: 0.0145 },
        { at: [i * 0.027, 0.075, 0.007], w: 0.0155 },
        { at: [i * 0.029, 0.095, 0.014], w: 0.0142 },
        { at: [i * 0.031, 0.118, 0.03], w: 0.0105 },
      ], 7), { sides: 9, ends: ["open", 0.007] }), SKIN);
    }
    k.add(sweep(smooth([
      { at: [-s * 0.04, 0.012, 0.01], w: 0.016 },
      { at: [-s * 0.068, 0.04, 0.026], w: 0.0155 },
      { at: [-s * 0.07, 0.066, 0.04], w: 0.011 },
    ], 6), { sides: 9, ends: ["open", 0.007] }), SKIN);

    if (s > 0) return;
    // Radiant multi-ray arcane spell hovering over the right palm with orbiting arcane rings & motes.
    k.part("spark", [0, 0.115, 0.095], () => {
      k.add(shape.rock(0.038, 2), 0xffffff, { y: 0.115, z: 0.095, glow: true });
      for (let i = 0; i < 12; i++) {
        k.group({ y: 0.115, z: 0.095, rz: (i * TAU) / 12, rx: i % 2 ? 0.55 : -0.55, ry: (i % 3) * 0.35 }, () => {
          k.add(shape.cone(0.015, i % 2 ? 0.064 : 0.048, 6), i % 2 ? SPELL : 0x7fe6ff, { y: 0.056, glow: true });
        });
      }
      k.add(new TorusGeometry(0.068, 0.0045, 7, 24), SPELL, { y: 0.115, z: 0.095, rx: 0.85, ry: 0.4, glow: true });
      k.add(new TorusGeometry(0.056, 0.004, 7, 22), 0x8ce8ff, { y: 0.115, z: 0.095, rx: -0.7, ry: 1.1, glow: true });
      for (let m = 0; m < 4; m++) {
        const a = (m * TAU) / 4;
        k.add(shape.gem(0.0085), 0xffffff, { x: Math.cos(a) * 0.068, y: 0.115 + Math.sin(a) * 0.045, z: 0.095 + Math.sin(a) * 0.05, glow: true });
      }
    });
  });
}

function buildDjinn(k: Kit, banner: number): void {
  // 3-tiered 48-sided swirling whirlwind vortex with layered wind ribbons & arcane wind motes.
  TWISTS.forEach(({ part, x, z, y, r, high }, i) => {
    const w: Whirl = {
      profile: Array.from({ length: 10 }, (_, j) => {
        const t = j / 9;
        return [r[0] + (r[1] - r[0]) * (t ** 1.15) * 0.98, high * t] as const;
      }),
      ridges: 6,
      twist: 0.45,
      deep: 0.115,
      sides: 48,
    };
    k.part(part, [x, y, z], () => {
      k.group({ x, y, z, rz: i % 2 ? -0.08 : 0.06, rx: 0.05 }, () => {
        k.add(whirl(w), windy(w, blend(WIND, DARK, i === 0 ? 0.45 : 0), PALE), { solid: [0.85, 0.65, 0.5][i]! });
        for (let n = 0; n < 5; n++) {
          const from = (n * TAU) / 5 + i * 0.7;
          k.add(streak(from, 2.6, [r[0] * 1.18 + 0.024, high * 0.06], [r[1] * 1.16, high * 0.86], 0.026, 26), n % 2 ? SPELL : 0xffffff, { solid: 0.9 });
        }
      });
    });
  });

  k.part("chest", [0, 0.46, 0], () => {
    // Sculpted genie torso (`30` sides) with pectoral muscles, six-pack abs, shoulder blades & back lats.
    k.add(sweep(TORSO, { sides: 30, ends: ["open", "open"], square: 2.3 }), skinPaint);
    both((s) => {
      k.add(new SphereGeometry(0.072, 16, 10), skinPaint, { x: s * 0.07, y: 0.655, z: 0.09, s: [1.1, 0.78, 0.56], rz: s * 0.12 });
      for (const [py, r] of [[0.515, 0.027], [0.555, 0.029], [0.595, 0.03]] as const) {
        k.add(new SphereGeometry(r, 10, 7), skinPaint, { x: s * 0.03, y: py, z: 0.094 + (py - 0.515) * 0.32, s: [1, 0.74, 0.5] });
      }
      // Back scapulae & latissimus definition.
      k.add(new SphereGeometry(0.062, 12, 8), skinPaint, { x: s * 0.068, y: 0.65, z: -0.078, s: [0.95, 1.15, 0.55], rz: -s * 0.2 });
    });

    // Pleated owner's banner sash with gold edge trim, chased clasp medallion & gold-fringed billowing sash tails.
    k.add(lathe([[0.99, -0.045], [1.08, -0.032], [1.14, -0.015], [1.12, 0], [1.14, 0.015], [1.06, 0.032], [0.98, 0.045]], 28, { ends: ["open", "open"], square: 2.3 }), (_x, y) => {
      if (Math.abs(y) > 0.036) return GOLD;
      return shade(banner, 0.96 + Math.sin(y * 120) * 0.06);
    }, { y: 0.465, s: [0.13, 1, 0.112], crisp: true });
    k.add(sweep(smooth([
      { at: [0, 0.465, 0.122], w: 0.045, h: 0.037 },
      { at: [0, 0.465, 0.141], w: 0.035, h: 0.028 },
    ], 6), { sides: 18, ends: ["open", 0.006] }), GOLD, { shine: 0.85 });
    k.add(shape.gem(0.014), 0x7fe6ff, { y: 0.465, z: 0.148, s: [1.1, 1.2, 0.6], shine: 0.8 });

    for (const [x, long] of [[0.085, 0.25], [0.12, 0.19]] as const) {
      const tSteps = [0, 0.16, 0.34, 0.55, 0.76, 0.9, 1];
      const rows = tSteps.map((t) =>
        [-1, -0.5, 0, 0.5, 1].map((e): V3 => [
          x + e * 0.032 + t * 0.09,
          0.45 - t * long,
          0.112 + Math.sin(t * 4) * 0.03 + t * 0.03 - e * 0.01 + (e === 0 ? 0.004 : 0),
        ]),
      ).reverse();
      k.add(sheet(rows, 0.006), byCell(4, (row, col) => (row === 0 || col === 0 || col === 3 ? GOLD : shade(banner, row % 2 ? 1.05 : 0.95))));
    }

    // Broad chased gold collar with lower rolled gold rim & bezel-set rubies & aquamarines.
    k.add(sweep(TORSO.filter(({ at }) => at[1] > 0.7 && at[1] < 0.8).map((r, i) => ({
      at: [0, r.at[1], r.at[2] + 0.004] as V3,
      w: r.w + 0.012,
      h: r.h! + (i === 0 ? 0.02 : 0.012),
    })), { sides: 30, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y < 0.715 ? shade(GOLD, 1.15) : GOLD), { shine: 0.8, crisp: true });
    for (const [idx, a] of [-0.95, -0.62, -0.31, 0, 0.31, 0.62, 0.95].entries()) {
      const [gx, gy, gz] = [Math.sin(a) * 0.158, 0.722, 0.012 + Math.cos(a) * 0.122];
      k.add(new SphereGeometry(0.0155, 8, 6), shade(GOLD, 1.12), { x: gx, y: gy, z: gz - 0.002, s: [0.95, 1.18, 0.55], shine: 0.85 });
      k.add(new SphereGeometry(0.0125, 9, 6), idx === 3 ? 0xff5a7a : idx % 2 ? 0x7fe6ff : 0xff5a7a, { x: gx, y: gy, z: gz + 0.002, s: [0.9, 1.15, 0.6], shine: 0.75 });
    }

    // Combed flowing ponytail from beneath the turban, held with a gold cuff.
    const tailRings = flow([[0, 0.9, -0.065, 0.03], [0, 0.86, -0.13, 0.03], [0.01, 0.75, -0.17, 0.028], [0.03, 0.63, -0.2, 0.02], [0.05, 0.54, -0.25, 0.002]], 15);
    const pg = sweep(tailRings, { sides: 16, ends: [0.01, 0.002] });
    const pp = pg.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < 15; j++) {
      const c = tailRings[j]!.at;
      for (let i = 0; i < 16; i++) {
        const idx = j * 16 + i;
        const f = i % 2 ? 0.88 : 1.06;
        pp.setX(idx, c[0] + (pp.getX(idx) - c[0]) * f);
        pp.setZ(idx, c[2] + (pp.getZ(idx) - c[2]) * f);
      }
    }
    pg.computeVertexNormals();
    k.add(pg, (x, y) => (Math.sin(x * 160) > 0.2 && y > 0.6 ? HAIR_LIGHT : HAIR));
    k.add(lathe([[0.034, -0.014], [0.037, 0], [0.034, 0.014]], 16), GOLD, { y: 0.84, z: -0.14, rx: 0.4, shine: 0.85 });

    buildHead(k);

    // Arms: right (-1) first, then left (+1), matching ordinary djinn.ts joint order!
    both((s) => {
      const shoulder: V3 = [s * 0.205, 0.71, -0.005];
      const hand: V3 = s < 0 ? [-0.34, 0.86, 0.17] : [0.215, 0.5, 0.2];
      const { mid, end } = elbow(shoulder, hand, 0.17, 0.165, s < 0 ? [-1, -0.7, 0] : [1, -0.3, -0.7]);
      k.part(s > 0 ? "armL" : "armR", shoulder, () => {
        k.add(new SphereGeometry(0.079, 16, 10), skinPaint, { x: shoulder[0], y: shoulder[1] + 0.004, z: shoulder[2], s: [1, 0.95, 0.95] });
        k.add(sweep(smooth([
          { at: between(shoulder, mid, 0), w: 0.067 },
          { at: between(shoulder, mid, 0.35), w: 0.072 },
          { at: between(shoulder, mid, 0.65), w: 0.068 },
          { at: between(shoulder, mid, 1.05), w: 0.05 },
        ], 9), { sides: 18, ends: ["open", 0.015] }), skinPaint);
        const wrap = (a: V3, b: V3, t0: number, t1: number, w: number): void => {
          k.add(sweep([t0, t0, (t0 + t1) / 2, t1, t1].map((t, i) => ({
            at: between(a, b, t + (i === 1 ? 0.03 : i === 3 ? -0.03 : 0)),
            w: i === 0 || i === 4 ? w * 0.92 : i === 2 ? w * 1.04 : w,
          })), { sides: 18, ends: [0, 0] }), GOLD, { shine: 0.85 });
          const midPt = between(a, b, (t0 + t1) / 2);
          k.add(shape.gem(w * 0.14), 0x7fe6ff, { x: midPt[0] + s * w * 0.98, y: midPt[1], z: midPt[2], shine: 0.75 });
        };
        wrap(shoulder, mid, 0.34, 0.58, 0.077);

        k.part(s > 0 ? "foreL" : "foreR", mid, () => {
          k.add(sweep(smooth([
            { at: between(mid, end, -0.08), w: 0.051 },
            { at: between(mid, end, 0.32), w: 0.061 },
            { at: between(mid, end, 0.68), w: 0.048 },
            { at: between(mid, end, 0.95), w: 0.036 },
          ], 9), { sides: 18, ends: ["open", 0.01] }), skinPaint);
          wrap(mid, end, 0.55, 0.88, 0.055);
          buildHand(k, s, end);
        });
      });

      // Layered gold shoulder pauldron with rolled rim and ruby stud.
      const capG = sweep([
        { at: [0, -0.02, 0], w: 0.065 },
        { at: [0, -0.008, 0], w: 0.066 },
        { at: [0, 0.012, 0], w: 0.055 },
        { at: [0, 0.034, 0], w: 0.032 },
      ], { sides: 22, ends: ["open", 0.008] });
      k.add(capG, (_x, y) => (y < -0.008 ? shade(GOLD, 1.15) : GOLD), { x: s * 0.222, y: 0.781, z: -0.005, rz: -s * 0.3, shine: 0.85, crisp: true });
      k.add(shape.gem(0.01), 0xff5a7a, { x: s * 0.242, y: 0.805, z: -0.005, shine: 0.75 });
    });
  });
}

export const djinn: Finished = {
  gait: ordinary.gait,
  ghost: ordinary.ghost,
  lift: ordinary.lift,
  build: (k, banner) => buildDjinn(k, banner),
};
